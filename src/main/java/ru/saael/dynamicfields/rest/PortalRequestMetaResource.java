package ru.saael.dynamicfields.rest;

import com.atlassian.jira.avatar.Avatar;
import com.atlassian.jira.avatar.AvatarService;
import com.atlassian.jira.component.ComponentAccessor;
import com.atlassian.jira.issue.Issue;
import com.atlassian.jira.issue.IssueManager;
import com.atlassian.jira.security.JiraAuthenticationContext;
import com.atlassian.jira.user.ApplicationUser;
import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.servicedesk.api.ServiceDeskServiceException;
import com.atlassian.servicedesk.api.request.CustomerRequest;
import com.atlassian.servicedesk.api.request.ServiceDeskCustomerRequestService;
import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.inject.Inject;
import javax.inject.Named;
import javax.ws.rs.GET;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.core.CacheControl;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;
import java.net.URI;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Extra request card fields for the custom portal (assignee), visible only when the
 * caller can open the customer request.
 * {@code GET /rest/dynamic-fields/1.0/portal-request/{issueKey}/meta}
 */
@Named
@Path("/portal-request")
@Produces(MediaType.APPLICATION_JSON)
public class PortalRequestMetaResource {

    private static final Logger log = LoggerFactory.getLogger(PortalRequestMetaResource.class);
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Pattern ISSUE_KEY = Pattern.compile("^[A-Z][A-Z0-9]+-\\d+$");

    private final JiraAuthenticationContext authenticationContext;
    private final IssueManager issueManager;
    private final ServiceDeskCustomerRequestService customerRequestService;

    @Inject
    public PortalRequestMetaResource(@ComponentImport JiraAuthenticationContext authenticationContext,
                                     @ComponentImport IssueManager issueManager) {
        this.authenticationContext = authenticationContext;
        this.issueManager = issueManager;
        this.customerRequestService = osgi(ServiceDeskCustomerRequestService.class);
    }

    private static <T> T osgi(Class<T> type) {
        try {
            T instance = ComponentAccessor.getOSGiComponentInstanceOfType(type);
            if (instance == null) {
                instance = ComponentAccessor.getComponentOfType(type);
            }
            return instance;
        } catch (RuntimeException ex) {
            log.warn("Cannot resolve {}", type.getName());
            return null;
        }
    }

    @GET
    @Path("/{issueKey}/meta")
    public Response meta(@PathParam("issueKey") String issueKey) {
        ApplicationUser user = authenticationContext.getLoggedInUser();
        if (user == null) {
            return error(401, "auth");
        }
        if (issueKey == null || !ISSUE_KEY.matcher(issueKey.toUpperCase(Locale.US)).matches()) {
            return error(404, "not-found");
        }
        Issue issue = issueManager.getIssueByCurrentKey(issueKey.toUpperCase(Locale.US));
        if (issue == null || issue.getId() == null) {
            return error(404, "not-found");
        }
        if (customerRequestService == null) {
            return error(503, "unavailable");
        }
        try {
            CustomerRequest request = customerRequestService.getCustomerRequest(user,
                    customerRequestService.newIssueQueryBuilder().issue(issue.getId().longValue()).build());
            if (request == null) {
                return error(404, "not-found");
            }
        } catch (ServiceDeskServiceException ex) {
            return error(404, "not-found");
        } catch (RuntimeException ex) {
            log.debug("Customer request lookup failed for {}", issueKey, ex);
            return error(404, "not-found");
        }

        ObjectNode root = MAPPER.createObjectNode();
        root.put("issueKey", issue.getKey());
        ApplicationUser assignee = issue.getAssignee();
        if (assignee != null) {
            root.put("assignee", userNode(user, assignee));
        } else {
            root.putNull("assignee");
        }
        CacheControl cacheControl = new CacheControl();
        cacheControl.setNoCache(true);
        cacheControl.setNoStore(true);
        try {
            return Response.ok(MAPPER.writeValueAsString(root)).cacheControl(cacheControl).build();
        } catch (Exception ex) {
            log.error("Cannot serialize request meta", ex);
            return error(500, "error");
        }
    }

    private ObjectNode userNode(ApplicationUser viewer, ApplicationUser subject) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("name", subject.getName() == null ? "" : subject.getName());
        node.put("key", subject.getKey() == null ? "" : subject.getKey());
        node.put("displayName", subject.getDisplayName() == null ? subject.getName() : subject.getDisplayName());
        try {
            String email = subject.getEmailAddress();
            if (email != null && !email.isEmpty()) {
                node.put("emailAddress", email);
            }
        } catch (RuntimeException ignored) {
            // Some user directories hide email for the viewer.
        }
        ObjectNode avatars = MAPPER.createObjectNode();
        try {
            AvatarService avatarService = ComponentAccessor.getAvatarService();
            if (avatarService != null) {
                putAvatar(avatars, "16x16", avatarService.getAvatarURL(viewer, subject, Avatar.Size.SMALL));
                putAvatar(avatars, "24x24", avatarService.getAvatarURL(viewer, subject, Avatar.Size.NORMAL));
                putAvatar(avatars, "32x32", avatarService.getAvatarURL(viewer, subject, Avatar.Size.MEDIUM));
                putAvatar(avatars, "48x48", avatarService.getAvatarURL(viewer, subject, Avatar.Size.LARGE));
            }
        } catch (RuntimeException ex) {
            log.debug("Avatar lookup failed for {}", subject.getName(), ex);
        }
        node.put("avatarUrls", avatars);
        return node;
    }

    private static void putAvatar(ObjectNode avatars, String key, URI uri) {
        if (uri != null) {
            avatars.put(key, uri.toString());
        }
    }

    private static Response error(int status, String message) {
        ObjectNode body = MAPPER.createObjectNode();
        body.put("error", message);
        try {
            return Response.status(status)
                    .entity(MAPPER.writeValueAsString(body))
                    .type(MediaType.APPLICATION_JSON + ";charset=UTF-8")
                    .build();
        } catch (Exception ex) {
            return Response.status(status).entity("{\"error\":\"" + message + "\"}").build();
        }
    }
}
