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

    /** Artboard layouts have pages; html-form layouts have mode+form. */
    private static boolean looksPersisted(String stored) {
        if (stored.indexOf("\"mode\":\"html-form\"") >= 0
                || stored.indexOf("\"mode\" : \"html-form\"") >= 0) {
            return stored.indexOf("\"form\"") >= 0;
        }
        return stored.indexOf("\"pages\"") >= 0;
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
