package ru.saael.dynamicfields.rest;

import com.atlassian.plugins.rest.common.security.AnonymousAllowed;
import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ObjectNode;
import ru.saael.dynamicfields.portal.PortalBranding;
import ru.saael.dynamicfields.portal.PortalBrandingService;
import ru.saael.dynamicfields.service.AdminAccess;

import javax.inject.Inject;
import javax.ws.rs.Consumes;
import javax.ws.rs.GET;
import javax.ws.rs.PUT;
import javax.ws.rs.Path;
import javax.ws.rs.Produces;
import javax.ws.rs.core.CacheControl;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;
import java.io.IOException;

/**
 * {@code /rest/dynamic-fields/1.0/portal-branding}
 */
@Path("/portal-branding")
@Produces(MediaType.APPLICATION_JSON)
public class PortalBrandingResource {

    private static final ObjectMapper MAPPER = new ObjectMapper();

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
        CacheControl cacheControl = new CacheControl();
        cacheControl.setNoCache(true);
        cacheControl.setNoStore(true);
        return Response.ok(brandingService.toJson(brandingService.get())).cacheControl(cacheControl).build();
    }

    @PUT
    @Consumes(MediaType.APPLICATION_JSON)
    public Response put(String body) {
        if (!adminAccess.isAdmin()) {
            ObjectNode node = MAPPER.createObjectNode();
            node.put("error", "Forbidden");
            return Response.status(Response.Status.FORBIDDEN).entity(node.toString()).build();
        }
        PortalBranding branding = brandingService.parse(body);
        PortalBranding saved = brandingService.save(branding);
        return Response.ok(brandingService.toJson(saved)).build();
    }
}
