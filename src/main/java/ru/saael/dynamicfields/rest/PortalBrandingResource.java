package ru.saael.dynamicfields.rest;

import com.atlassian.plugins.rest.common.security.AnonymousAllowed;
import ru.saael.dynamicfields.portal.PortalBranding;
import ru.saael.dynamicfields.portal.PortalBrandingService;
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
 * {@code /rest/dynamic-fields/1.0/portal-branding}
 */
@Path("/portal-branding")
@Produces(MediaType.APPLICATION_JSON)
public class PortalBrandingResource {

    private final PortalBrandingService brandingService;
    private final AdminAccess adminAccess;

    @Inject
    public PortalBrandingResource(PortalBrandingService brandingService, AdminAccess adminAccess) {
        this.brandingService = brandingService;
        this.adminAccess = adminAccess;
    }

    @GET
    @AnonymousAllowed
    public Response get() {
        try {
            return JsonResponses.okJsonNoCache(brandingService.toJson(brandingService.get()));
        } catch (IOException e) {
            return JsonResponses.error(Response.Status.INTERNAL_SERVER_ERROR,
                    e.getMessage() == null ? "Invalid branding" : e.getMessage());
        }
    }

    @PUT
    @Consumes(MediaType.APPLICATION_JSON)
    public Response put(String body) {
        if (!adminAccess.isAdmin()) {
            return JsonResponses.error(Response.Status.FORBIDDEN, "Forbidden");
        }
        try {
            PortalBranding branding = brandingService.parse(body);
            PortalBranding saved = brandingService.save(branding);
            return JsonResponses.okJson(brandingService.toJson(saved));
        } catch (IOException e) {
            return JsonResponses.error(Response.Status.BAD_REQUEST,
                    e.getMessage() == null ? "Invalid branding" : e.getMessage());
        } catch (RuntimeException e) {
            return JsonResponses.error(Response.Status.INTERNAL_SERVER_ERROR,
                    e.getMessage() == null ? "Could not save branding" : e.getMessage());
        }
    }
}
