package ru.saael.dynamicfields.rest;

import com.atlassian.plugins.rest.common.security.AnonymousAllowed;
import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ObjectNode;
import ru.saael.dynamicfields.portal.PortalLayoutService;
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
 * {@code /rest/dynamic-fields/1.0/portal-layout}
 */
@Path("/portal-layout")
@Produces(MediaType.APPLICATION_JSON)
public class PortalLayoutResource {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final PortalLayoutService layoutService;
    private final AdminAccess adminAccess;

    @Inject
    public PortalLayoutResource(PortalLayoutService layoutService, AdminAccess adminAccess) {
        this.layoutService = layoutService;
        this.adminAccess = adminAccess;
    }

    @GET
    @AnonymousAllowed
    public Response get() {
        CacheControl cacheControl = new CacheControl();
        cacheControl.setNoCache(true);
        cacheControl.setNoStore(true);
        return Response.ok(layoutService.getJson()).cacheControl(cacheControl).build();
    }

    @PUT
    @Consumes(MediaType.APPLICATION_JSON)
    public Response put(String body) {
        if (!adminAccess.isAdmin()) {
            ObjectNode node = MAPPER.createObjectNode();
            node.put("error", "Forbidden");
            return Response.status(Response.Status.FORBIDDEN).entity(node.toString()).build();
        }
        try {
            return Response.ok(layoutService.saveJson(body)).build();
        } catch (IOException e) {
            ObjectNode node = MAPPER.createObjectNode();
            node.put("error", e.getMessage() == null ? "Invalid layout" : e.getMessage());
            return Response.status(Response.Status.BAD_REQUEST).entity(node.toString()).build();
        }
    }
}
