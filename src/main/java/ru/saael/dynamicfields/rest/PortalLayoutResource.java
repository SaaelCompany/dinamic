package ru.saael.dynamicfields.rest;

import com.atlassian.plugins.rest.common.security.AnonymousAllowed;
import ru.saael.dynamicfields.portal.PortalLayoutService;
import ru.saael.dynamicfields.service.AdminAccess;

import javax.inject.Inject;
import javax.ws.rs.Consumes;
import javax.ws.rs.GET;
import javax.ws.rs.PUT;
import javax.ws.rs.Path;
import javax.ws.rs.Produces;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;
import java.io.IOException;

/**
 * {@code /rest/dynamic-fields/1.0/portal-layout}
 */
@Path("/portal-layout")
@Produces(MediaType.APPLICATION_JSON)
public class PortalLayoutResource {

    private final PortalLayoutService layoutService;
    private final AdminAccess adminAccess;

    @Inject
    public PortalLayoutResource(PortalLayoutService layoutService, AdminAccess adminAccess) {
        this.layoutService = layoutService;
        this.adminAccess = adminAccess;
    }

    /** Artboard layouts have pages; html-portal layouts have portal/form. */
    private static boolean looksPersisted(String stored) {
        if (stored.indexOf("html-portal") >= 0 || stored.indexOf("html-form") >= 0) {
            return stored.indexOf("\"portal\"") >= 0 || stored.indexOf("\"form\"") >= 0;
        }
        return stored.indexOf("\"pages\"") >= 0;
    }

    /**
     * Bandana can silently truncate oversized JSON. If the client sent board chrome
     * fields, the round-trip copy must still contain the same values.
     */
    private static boolean boardSettingsSurvived(String requested, String stored) {
        Integer wantWidth = readIntField(requested, "artboardWidth");
        Integer gotWidth = readIntField(stored, "artboardWidth");
        if (wantWidth != null && (gotWidth == null || !wantWidth.equals(gotWidth))) {
            return false;
        }
        Integer wantRadius = readIntField(requested, "boardRadius");
        Integer gotRadius = readIntField(stored, "boardRadius");
        if (wantRadius != null && (gotRadius == null || !wantRadius.equals(gotRadius))) {
            return false;
        }
        return true;
    }

    private static Integer readIntField(String json, String field) {
        if (json == null || field == null) {
            return null;
        }
        String needle = "\"" + field + "\"";
        int at = json.indexOf(needle);
        if (at < 0) {
            return null;
        }
        int colon = json.indexOf(':', at + needle.length());
        if (colon < 0) {
            return null;
        }
        int i = colon + 1;
        while (i < json.length() && Character.isWhitespace(json.charAt(i))) {
            i++;
        }
        int start = i;
        if (i < json.length() && json.charAt(i) == '-') {
            i++;
        }
        while (i < json.length() && Character.isDigit(json.charAt(i))) {
            i++;
        }
        if (start == i || (json.charAt(start) == '-' && start + 1 == i)) {
            return null;
        }
        try {
            return Integer.valueOf(json.substring(start, i));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    @GET
    @AnonymousAllowed
    public Response get() {
        try {
            return JsonResponses.okJsonNoCache(layoutService.getJson());
        } catch (IOException e) {
            return JsonResponses.error(Response.Status.INTERNAL_SERVER_ERROR,
                    e.getMessage() == null ? "Invalid layout" : e.getMessage());
        }
    }

    @PUT
    @Consumes(MediaType.APPLICATION_JSON)
    public Response put(String body) {
        if (!adminAccess.isAdmin()) {
            return JsonResponses.error(Response.Status.FORBIDDEN, "Forbidden");
        }
        try {
            String saved = layoutService.saveJson(body);
            // Round-trip read so a truncated Bandana write cannot look like success.
            String stored = layoutService.getJson();
            if (stored == null || stored.trim().isEmpty() || !looksPersisted(stored)) {
                return JsonResponses.error(Response.Status.INTERNAL_SERVER_ERROR,
                        "Layout was not persisted (storage rejected the payload)");
            }
            if (!boardSettingsSurvived(body, stored)) {
                return JsonResponses.error(Response.Status.INTERNAL_SERVER_ERROR,
                        "Layout board settings were truncated on save — remove large background images and try again");
            }
            return JsonResponses.okJson(saved);
        } catch (IOException e) {
            return JsonResponses.error(Response.Status.BAD_REQUEST,
                    e.getMessage() == null ? "Invalid layout" : e.getMessage());
        } catch (RuntimeException e) {
            return JsonResponses.error(Response.Status.INTERNAL_SERVER_ERROR,
                    e.getMessage() == null ? "Could not save layout" : e.getMessage());
        }
    }
}
