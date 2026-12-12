package ru.saael.dynamicfields.rest;

import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ObjectNode;
import ru.saael.dynamicfields.portal.PortalAssetService;
import ru.saael.dynamicfields.service.AdminAccess;

import javax.inject.Inject;
import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.POST;
import javax.ws.rs.Path;
import javax.ws.rs.Produces;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

/**
 * {@code POST /rest/dynamic-fields/1.0/portal-asset}
 */
@Path("/portal-asset")
@Produces(MediaType.APPLICATION_JSON)
public class PortalAssetResource {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final PortalAssetService assetService;
    private final AdminAccess adminAccess;

    @Inject
    public PortalAssetResource(PortalAssetService assetService, AdminAccess adminAccess) {
        this.assetService = assetService;
        this.adminAccess = adminAccess;
    }

    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    public Response upload(String body, @Context HttpServletRequest request) {
        if (!adminAccess.isAdmin()) {
            return forbidden();
        }
        try {
            ObjectNode in = (ObjectNode) MAPPER.readTree(body == null ? "{}" : body);
            String dataUrl = in.path("dataUrl").asText();
            if (dataUrl == null) {
                dataUrl = "";
            }
            PortalAssetService.StoredAsset asset = assetService.storeDataUrl(dataUrl);
            String path = assetService.publicPath(asset.getId());
            String context = request.getContextPath() == null ? "" : request.getContextPath();
            ObjectNode out = MAPPER.createObjectNode();
            out.put("id", asset.getId());
            out.put("url", context + path);
            out.put("mime", asset.getMime());
            return Response.ok(out.toString()).build();
        } catch (IllegalArgumentException e) {
            ObjectNode err = MAPPER.createObjectNode();
            err.put("error", e.getMessage() == null ? "Invalid asset" : e.getMessage());
            return Response.status(Response.Status.BAD_REQUEST).entity(err.toString()).build();
        } catch (Exception e) {
            ObjectNode err = MAPPER.createObjectNode();
            err.put("error", "Could not store asset");
            return Response.status(Response.Status.BAD_REQUEST).entity(err.toString()).build();
        }
    }

    private Response forbidden() {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("error", "Forbidden");
        return Response.status(Response.Status.FORBIDDEN).entity(node.toString()).build();
    }
}
