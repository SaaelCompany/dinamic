package ru.saael.dynamicfields.sla.rest;

import com.atlassian.jira.security.JiraAuthenticationContext;
import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.plugins.rest.common.security.AnonymousAllowed;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import ru.saael.dynamicfields.service.AdminAccess;
import ru.saael.dynamicfields.sla.PortalSlaException;
import ru.saael.dynamicfields.sla.layout.LayoutCodec;
import ru.saael.dynamicfields.sla.service.PortalSlaService;

import javax.inject.Inject;
import javax.inject.Named;
import javax.ws.rs.Consumes;
import javax.ws.rs.GET;
import javax.ws.rs.POST;
import javax.ws.rs.PUT;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

/**
 * Built-in portal SLA API (merged from SaaelCompany/sla).
 * {@code /rest/dynamic-fields/1.0/portal-sla/...}
 */
@Named
@Path("/portal-sla")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class PortalSlaResource {

    private static final Logger log = LoggerFactory.getLogger(PortalSlaResource.class);

    private final PortalSlaService service;
    private final AdminAccess adminAccess;
    private final JiraAuthenticationContext authenticationContext;

    @Inject
    public PortalSlaResource(PortalSlaService service,
                             AdminAccess adminAccess,
                             @ComponentImport JiraAuthenticationContext authenticationContext) {
        this.service = service;
        this.adminAccess = adminAccess;
        this.authenticationContext = authenticationContext;
    }

    @GET
    @AnonymousAllowed
    @Path("/portal/request/{issueKey}")
    public Response request(@PathParam("issueKey") String issueKey) {
        try {
            return RestResponses.json(service.portalJson(authenticationContext.getLoggedInUser(), issueKey));
        } catch (PortalSlaException ex) {
            return RestResponses.error(ex);
        } catch (RuntimeException ex) {
            return RestResponses.failure(log, ex);
        }
    }

    @POST
    @Path("/portal/requests")
    public Response requests(String body) {
        try {
            return RestResponses.json(service.bulkJson(authenticationContext.getLoggedInUser(), body));
        } catch (PortalSlaException ex) {
            return RestResponses.error(ex);
        } catch (RuntimeException ex) {
            return RestResponses.failure(log, ex);
        }
    }

    @GET
    @Path("/projects")
    public Response projects() {
        if (!adminAccess.isAdmin()) {
            return RestResponses.error(new PortalSlaException(403, "forbidden"));
        }
        try {
            return RestResponses.json(LayoutCodec.write(service.listProjects(adminAccess.currentUser())));
        } catch (RuntimeException ex) {
            return RestResponses.failure(log, ex);
        }
    }

    @GET
    @Path("/config")
    public Response getConfig(@QueryParam("projectKey") String projectKey) {
        if (!adminAccess.isAdmin()) {
            return RestResponses.error(new PortalSlaException(403, "forbidden"));
        }
        try {
            return RestResponses.json(service.configJson(adminAccess.currentUser(), projectKey));
        } catch (PortalSlaException ex) {
            return RestResponses.error(ex);
        } catch (RuntimeException ex) {
            return RestResponses.failure(log, ex);
        }
    }

    @PUT
    @Path("/config")
    public Response putConfig(@QueryParam("projectKey") String projectKey, String body) {
        if (!adminAccess.isAdmin()) {
            return RestResponses.error(new PortalSlaException(403, "forbidden"));
        }
        try {
            if (projectKey != null && projectKey.trim().length() > 0) {
                service.saveProject(adminAccess.currentUser(), projectKey, body);
                return RestResponses.json(service.configJson(adminAccess.currentUser(), projectKey));
            }
            service.saveGlobal(adminAccess.currentUser(), body);
            return RestResponses.json(service.configJsonGlobal(adminAccess.currentUser()));
        } catch (PortalSlaException ex) {
            return RestResponses.error(ex);
        } catch (RuntimeException ex) {
            return RestResponses.failure(log, ex);
        }
    }

    @GET
    @Path("/preview/{issueKey}")
    public Response preview(@PathParam("issueKey") String issueKey) {
        if (!adminAccess.isAdmin()) {
            return RestResponses.error(new PortalSlaException(403, "forbidden"));
        }
        try {
            return RestResponses.json(service.previewJson(adminAccess.currentUser(), issueKey));
        } catch (PortalSlaException ex) {
            return RestResponses.error(ex);
        } catch (RuntimeException ex) {
            return RestResponses.failure(log, ex);
        }
    }
}
