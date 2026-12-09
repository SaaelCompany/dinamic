package ru.saael.dynamicfields.servlet;

import ru.saael.dynamicfields.portal.PortalBrandingService;

import javax.inject.Inject;
import javax.servlet.Filter;
import javax.servlet.FilterChain;
import javax.servlet.FilterConfig;
import javax.servlet.ServletException;
import javax.servlet.ServletRequest;
import javax.servlet.ServletResponse;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;

/**
 * Optional redirect from the stock JSM customer portal onto the parallel portal.
 * Runs early ({@code after-encoding}) and is backed by a customerportal JS redirect.
 */
public class StockPortalRedirectFilter implements Filter {

    private final PortalBrandingService brandingService;

    @Inject
    public StockPortalRedirectFilter(PortalBrandingService brandingService) {
        this.brandingService = brandingService;
    }

    @Override
    public void init(FilterConfig filterConfig) {
        // no-op
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        if (!(request instanceof HttpServletRequest) || !(response instanceof HttpServletResponse)) {
            chain.doFilter(request, response);
            return;
        }
        HttpServletRequest http = (HttpServletRequest) request;
        HttpServletResponse httpResponse = (HttpServletResponse) response;
        if (!brandingService.isRedirectStockPortal()) {
            chain.doFilter(request, response);
            return;
        }
        String relative = relativePath(http);
        if (!shouldRedirect(relative)) {
            chain.doFilter(request, response);
            return;
        }
        String context = http.getContextPath() == null ? "" : http.getContextPath();
        String target = context + CustomPortalServlet.PATH;
        String hash = mapStockPath(relative);
        if (hash != null && !hash.isEmpty()) {
            target = target + "#" + hash;
        }
        httpResponse.setStatus(HttpServletResponse.SC_MOVED_TEMPORARILY);
        httpResponse.setHeader("Location", httpResponse.encodeRedirectURL(target));
        httpResponse.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    }

    static boolean shouldRedirect(String relative) {
        if (relative == null || relative.isEmpty()) {
            return false;
        }
        if (!relative.startsWith("/servicedesk/customer")) {
            return false;
        }
        // Keep login / signup / REST-ish customer APIs on stock JSM.
        // Profile itself is mapped onto the parallel portal (#/profile).
        if (relative.startsWith("/servicedesk/customer/user/")) {
            return relative.startsWith("/servicedesk/customer/user/profile");
        }
        if (relative.startsWith("/servicedesk/customer/api/")
                || relative.startsWith("/servicedesk/customer/assets/")
                || relative.contains("/download/")
                || relative.endsWith(".js")
                || relative.endsWith(".css")
                || relative.endsWith(".map")
                || relative.endsWith(".png")
                || relative.endsWith(".svg")
                || relative.endsWith(".jpg")
                || relative.endsWith(".jpeg")
                || relative.endsWith(".gif")
                || relative.endsWith(".woff")
                || relative.endsWith(".woff2")
                || relative.endsWith(".ttf")
                || relative.endsWith(".ico")) {
            return false;
        }
        return true;
    }

    static String relativePath(HttpServletRequest http) {
        String path = http.getRequestURI();
        String context = http.getContextPath() == null ? "" : http.getContextPath();
        String relative = path != null && path.startsWith(context) ? path.substring(context.length()) : path;
        if (relative == null || relative.isEmpty()) {
            return "/";
        }
        return relative;
    }

    static String mapStockPath(String relative) {
        if (relative == null) {
            return "";
        }
        java.util.regex.Matcher create = java.util.regex.Pattern
                .compile("/servicedesk/customer/portal/(\\d+)/create/(\\d+)")
                .matcher(relative);
        if (create.find()) {
            return "/desk/" + create.group(1) + "/create/" + create.group(2);
        }
        java.util.regex.Matcher request = java.util.regex.Pattern
                .compile("/servicedesk/customer/portal/\\d+/([A-Z][A-Z0-9]+-\\d+)")
                .matcher(relative);
        if (request.find()) {
            return "/request/" + request.group(1);
        }
        java.util.regex.Matcher desk = java.util.regex.Pattern
                .compile("/servicedesk/customer/portal/(\\d+)(?:/)?$")
                .matcher(relative);
        if (desk.find()) {
            return "/desk/" + desk.group(1);
        }
        if (relative.contains("/user/requests") || relative.endsWith("/requests")) {
            return "/requests";
        }
        if (relative.startsWith("/servicedesk/customer/user/profile")) {
            return "/profile";
        }
        return "";
    }

    @Override
    public void destroy() {
        // no-op
    }
}
