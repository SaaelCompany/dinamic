package ru.saael.dynamicfields.servlet;

import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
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
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Parallel customer portal: {@code /plugins/servlet/custom-portal}.
 * Same JSM projects and request types, fully custom HTML/CSS/JS shell.
 */
public class CustomPortalServlet extends HttpServlet {

    public static final String PATH = "/plugins/servlet/custom-portal";
    private static final String TEMPLATE = "/templates/custom-portal.vm";
    private static final String RESOURCES = "ru.saael.jira.portal-dynamic-fields:custom-portal-resources";

    private final TemplateRenderer templateRenderer;
    private final PageBuilderService pageBuilderService;
    private final I18nResolver i18n;
    private final AdminAccess adminAccess;
    private final PortalBrandingService brandingService;

    @Inject
    public CustomPortalServlet(@ComponentImport TemplateRenderer templateRenderer,
                               @ComponentImport PageBuilderService pageBuilderService,
                               @ComponentImport I18nResolver i18n,
                               AdminAccess adminAccess,
                               PortalBrandingService brandingService) {
        this.templateRenderer = templateRenderer;
        this.pageBuilderService = pageBuilderService;
        this.i18n = i18n;
        this.adminAccess = adminAccess;
        this.brandingService = brandingService;
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response)
            throws ServletException, IOException {
        if (adminAccess.currentUser() == null) {
            response.sendRedirect(customerLogin(request));
            return;
        }

        PortalBranding branding = brandingService.get();
        Map<String, Object> context = new HashMap<String, Object>();
        context.put("contextPath", request.getContextPath());
        context.put("i18n", i18n);
        context.put("brandName", escapeHtml(branding.getBrandName()));
        context.put("tagline", escapeHtml(branding.getTagline()));
        context.put("accentColor", escapeHtml(branding.getAccentColor()));
        context.put("inkColor", escapeHtml(branding.getInkColor()));
        context.put("logoUrl", escapeHtml(branding.getLogoUrl()));
        context.put("pageBackground", escapeHtml(branding.getPageBackground()));
        context.put("brandingJson", escapeHtml(brandingService.toJson(branding)));
        context.put("userDisplayName", escapeHtml(displayName()));
        // Stay inside the parallel portal SPA — stock /user/profile opens the old JSM shell.
        context.put("profileUrl", request.getContextPath() + CustomPortalServlet.PATH + "#/profile");

        pageBuilderService.assembler().resources().requireWebResource(RESOURCES);
        response.setContentType("text/html;charset=utf-8");
        response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        templateRenderer.render(TEMPLATE, context, response.getWriter());
    }

    private String displayName() {
        if (adminAccess.currentUser() == null || adminAccess.currentUser().getDisplayName() == null) {
            return "";
        }
        return adminAccess.currentUser().getDisplayName();
    }

    private static String customerLogin(HttpServletRequest request) throws IOException {
        String destination = PATH;
        String query = request.getQueryString();
        if (query != null && !query.isEmpty()) {
            destination = destination + "?" + query;
        }
        String hash = request.getParameter("hash");
        if (hash != null && !hash.isEmpty()) {
            destination = destination + "#" + hash;
        }
        return request.getContextPath()
                + "/servicedesk/customer/user/login?destination="
                + URLEncoder.encode(destination, StandardCharsets.UTF_8.name());
    }

    static String escapeHtml(String text) {
        if (text == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(text.length() + 16);
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            switch (c) {
                case '&':
                    sb.append("&amp;");
                    break;
                case '<':
                    sb.append("&lt;");
                    break;
                case '>':
                    sb.append("&gt;");
                    break;
                case '"':
                    sb.append("&quot;");
                    break;
                case '\'':
                    sb.append("&#39;");
                    break;
                default:
                    sb.append(c);
            }
        }
        return sb.toString();
    }
}
