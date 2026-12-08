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
        if (!brandingService.get().isRedirectStockPortal()) {
            chain.doFilter(request, response);
            return;
        }
        String path = http.getRequestURI();
        String context = http.getContextPath() == null ? "" : http.getContextPath();
        String relative = path.startsWith(context) ? path.substring(context.length()) : path;
        if (relative.startsWith("/servicedesk/customer")
                && !relative.startsWith("/servicedesk/customer/user/")
                && !relative.contains("/assets/")
                && !relative.endsWith(".js")
                && !relative.endsWith(".css")
                && !relative.endsWith(".png")
                && !relative.endsWith(".svg")) {
            String target = context + CustomPortalServlet.PATH;
            String hash = mapStockPath(relative);
            if (hash != null && !hash.isEmpty()) {
                target = target + "#" + hash;
            }
            httpResponse.sendRedirect(target);
            return;
        }
        chain.doFilter(request, response);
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
        return "";
    }

    @Override
    public void destroy() {
        // no-op
    }
}
