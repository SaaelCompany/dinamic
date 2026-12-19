package ru.saael.dynamicfields.servlet;

import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.sal.api.auth.LoginUriProvider;
import com.atlassian.sal.api.message.I18nResolver;
import com.atlassian.templaterenderer.TemplateRenderer;
import com.atlassian.webresource.api.assembler.PageBuilderService;
import ru.saael.dynamicfields.portal.PortalBrandingService;
import ru.saael.dynamicfields.portal.PortalLayoutService;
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
 * WYSIWYG portal designer: {@code /plugins/servlet/dynamic-fields/portal-designer}.
 */
public class PortalDesignerServlet extends HttpServlet {

    private static final String TEMPLATE = "/templates/portal-designer.vm";
    private static final String RESOURCES = "ru.saael.jira.portal-dynamic-fields:portal-designer-resources";

    private final TemplateRenderer templateRenderer;
    private final PageBuilderService pageBuilderService;
    private final LoginUriProvider loginUriProvider;
    private final I18nResolver i18n;
    private final AdminAccess adminAccess;
    private final PortalBrandingService brandingService;
    private final PortalLayoutService layoutService;

    @Inject
    public PortalDesignerServlet(@ComponentImport TemplateRenderer templateRenderer,
                                 @ComponentImport PageBuilderService pageBuilderService,
                                 @ComponentImport LoginUriProvider loginUriProvider,
                                 @ComponentImport I18nResolver i18n,
                                 AdminAccess adminAccess,
                                 PortalBrandingService brandingService,
                                 PortalLayoutService layoutService) {
        this.templateRenderer = templateRenderer;
        this.pageBuilderService = pageBuilderService;
        this.loginUriProvider = loginUriProvider;
        this.i18n = i18n;
        this.adminAccess = adminAccess;
        this.brandingService = brandingService;
        this.layoutService = layoutService;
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

        Map<String, Object> context = new HashMap<String, Object>();
        context.put("contextPath", request.getContextPath());
        context.put("i18n", i18n);
        context.put("portalPath", request.getContextPath() + CustomPortalServlet.PATH);
        context.put("brandingJson", scriptJson(brandingService.toJson(brandingService.get())));
        context.put("layoutJson", scriptJson(layoutService.getJson()));

        pageBuilderService.assembler().resources().requireWebResource(RESOURCES);
        response.setContentType("text/html;charset=utf-8");
        response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        templateRenderer.render(TEMPLATE, context, response.getWriter());
    }

    private static String scriptJson(String json) {
        if (json == null) {
            return "{}";
        }
        // Escape so Velocity does not interpret $/# and so </script> cannot break out.
        return json
                .replace("<", "\\u003c")
                .replace(">", "\\u003e")
                .replace("$", "\\u0024")
                .replace("#", "\\u0023")
                .replace("\u2028", "")
                .replace("\u2029", "");
    }

    private static URI requestUri(HttpServletRequest request) {
        StringBuffer url = request.getRequestURL();
        if (request.getQueryString() != null) {
            url.append('?').append(request.getQueryString());
        }
        return URI.create(url.toString());
    }
}
