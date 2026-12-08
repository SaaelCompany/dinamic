package ru.saael.dynamicfields.servlet;

import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.sal.api.auth.LoginUriProvider;
import com.atlassian.sal.api.message.I18nResolver;
import com.atlassian.templaterenderer.TemplateRenderer;
import com.atlassian.webresource.api.assembler.PageBuilderService;
import ru.saael.dynamicfields.portal.PortalBranding;
import ru.saael.dynamicfields.portal.PortalBrandingService;
import ru.saael.dynamicfields.service.AdminAccess;

import javax.inject.Inject;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.util.HashMap;
import java.util.Map;

/**
 * Admin page for parallel portal branding: {@code /plugins/servlet/dynamic-fields/portal-branding}.
 */
public class PortalBrandingServlet extends HttpServlet {

    private static final String TEMPLATE = "/templates/portal-branding.vm";
    private static final String RESOURCES = "ru.saael.jira.portal-dynamic-fields:portal-branding-resources";

    private final TemplateRenderer templateRenderer;
    private final PageBuilderService pageBuilderService;
    private final LoginUriProvider loginUriProvider;
    private final I18nResolver i18n;
    private final AdminAccess adminAccess;
    private final PortalBrandingService brandingService;

    @Inject
    public PortalBrandingServlet(@ComponentImport TemplateRenderer templateRenderer,
                                 @ComponentImport PageBuilderService pageBuilderService,
                                 @ComponentImport LoginUriProvider loginUriProvider,
                                 @ComponentImport I18nResolver i18n,
                                 AdminAccess adminAccess,
                                 PortalBrandingService brandingService) {
        this.templateRenderer = templateRenderer;
        this.pageBuilderService = pageBuilderService;
        this.loginUriProvider = loginUriProvider;
        this.i18n = i18n;
        this.adminAccess = adminAccess;
        this.brandingService = brandingService;
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response)
            throws ServletException, IOException {
        if (adminAccess.currentUser() == null) {
            response.sendRedirect(loginUriProvider.getLoginUri(requestUri(request)).toASCIIString());
            return;
        }
        if (!adminAccess.isAdmin()) {
            response.sendError(HttpServletResponse.SC_FORBIDDEN, "Jira administrator permission is required");
            return;
        }

        // Full visual editing lives in the WYSIWYG designer; keep this page as a simple fallback.
        if (!"1".equals(request.getParameter("simple"))) {
            response.sendRedirect(request.getContextPath() + "/plugins/servlet/dynamic-fields/portal-designer");
            return;
        }

        PortalBranding branding = brandingService.get();
        Map<String, Object> context = new HashMap<String, Object>();
        context.put("contextPath", request.getContextPath());
        context.put("i18n", i18n);
        context.put("portalPath", request.getContextPath() + CustomPortalServlet.PATH);
        context.put("brandingJson", CustomPortalServlet.escapeHtml(brandingService.toJson(branding)));

        pageBuilderService.assembler().resources().requireWebResource(RESOURCES);
        response.setContentType("text/html;charset=utf-8");
        templateRenderer.render(TEMPLATE, context, response.getWriter());
    }

    private static URI requestUri(HttpServletRequest request) {
        StringBuffer url = request.getRequestURL();
        if (request.getQueryString() != null) {
            url.append('?').append(request.getQueryString());
        }
        return URI.create(url.toString());
    }
}
