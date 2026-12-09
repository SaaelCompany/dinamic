package ru.saael.dynamicfields.rest;

import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ObjectNode;
import ru.saael.dynamicfields.portal.PortalBranding;
import ru.saael.dynamicfields.portal.PortalBrandingService;
import ru.saael.dynamicfields.portal.PortalLayoutService;
import ru.saael.dynamicfields.service.AdminAccess;
import ru.saael.dynamicfields.sla.layout.LayoutCodec;
import ru.saael.dynamicfields.sla.layout.LayoutSanitizer;
import ru.saael.dynamicfields.sla.layout.PortalSlaLayout;
import ru.saael.dynamicfields.sla.service.LayoutStore;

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
 * Export/import branding + layout for production backup/rollback.
 * {@code /rest/dynamic-fields/1.0/portal-backup}
 */
@Path("/portal-backup")
@Produces(MediaType.APPLICATION_JSON)
public class PortalBackupResource {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final PortalBrandingService brandingService;
    private final PortalLayoutService layoutService;
    private final LayoutStore slaLayoutStore;
    private final AdminAccess adminAccess;

    @Inject
    public PortalBackupResource(PortalBrandingService brandingService,
                                PortalLayoutService layoutService,
                                LayoutStore slaLayoutStore,
                                AdminAccess adminAccess) {
        this.brandingService = brandingService;
        this.layoutService = layoutService;
        this.slaLayoutStore = slaLayoutStore;
        this.adminAccess = adminAccess;
    }

    @GET
    public Response exportBackup() {
        if (!adminAccess.isAdmin()) {
            return forbidden();
        }
        try {
            ObjectNode out = MAPPER.createObjectNode();
            out.put("version", 1);
            out.put("exportedAt", System.currentTimeMillis());
            out.put("branding", MAPPER.readTree(brandingService.toJson(brandingService.get())));
            out.put("layout", MAPPER.readTree(layoutService.getJson()));
            out.put("sla", MAPPER.readTree(slaLayoutStore.getJson()));
            return Response.ok(MAPPER.writeValueAsString(out))
                    .header("Content-Disposition", "attachment; filename=\"portal-backup.json\"")
                    .build();
        } catch (IOException e) {
            return Response.serverError().entity("{\"error\":\"export failed\"}").build();
        }
    }

    @PUT
    @Consumes(MediaType.APPLICATION_JSON)
    public Response importBackup(String body) {
        if (!adminAccess.isAdmin()) {
            return forbidden();
        }
        try {
            ObjectNode root = (ObjectNode) MAPPER.readTree(body == null ? "{}" : body);
            if (root.has("branding")) {
                PortalBranding branding = brandingService.parse(root.get("branding").toString());
                brandingService.save(branding);
            }
            if (root.has("layout")) {
                layoutService.saveJson(root.get("layout").toString());
            }
            if (root.has("sla")) {
                PortalSlaLayout sla = LayoutCodec.parse(root.get("sla").toString());
                LayoutSanitizer.Result cleaned = LayoutSanitizer.sanitize(sla);
                if (!cleaned.ok()) {
                    throw new IllegalArgumentException("Invalid SLA layout");
                }
                slaLayoutStore.saveGlobal(cleaned.layout);
            }
            ObjectNode out = MAPPER.createObjectNode();
            out.put("ok", true);
            return Response.ok(out.toString()).build();
        } catch (Exception e) {
            ObjectNode err = MAPPER.createObjectNode();
            err.put("error", e.getMessage() == null ? "Invalid backup" : e.getMessage());
            return Response.status(Response.Status.BAD_REQUEST).entity(err.toString()).build();
        }
    }

    private Response forbidden() {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("error", "Forbidden");
        return Response.status(Response.Status.FORBIDDEN).entity(node.toString()).build();
    }
}
