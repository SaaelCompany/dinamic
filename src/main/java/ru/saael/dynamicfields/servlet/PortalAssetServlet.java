package ru.saael.dynamicfields.servlet;

import ru.saael.dynamicfields.portal.PortalAssetService;

import javax.inject.Inject;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Base64;

/**
 * Serves stored portal images: {@code /plugins/servlet/dynamic-fields/portal-asset/{id}}.
 */
public class PortalAssetServlet extends HttpServlet {

    private final PortalAssetService assetService;

    @Inject
    public PortalAssetServlet(PortalAssetService assetService) {
        this.assetService = assetService;
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response)
            throws ServletException, IOException {
        String path = request.getPathInfo();
        if (path == null || path.length() < 2) {
            response.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        String id = path.startsWith("/") ? path.substring(1) : path;
        if (id.contains("/")) {
            id = id.substring(0, id.indexOf('/'));
        }
        PortalAssetService.StoredAsset asset = assetService.get(id);
        if (asset == null || asset.getBase64() == null) {
            response.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(asset.getBase64());
        } catch (IllegalArgumentException e) {
            response.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        response.setStatus(HttpServletResponse.SC_OK);
        response.setContentType(asset.getMime());
        response.setHeader("Cache-Control", "public, max-age=86400");
        response.setContentLength(bytes.length);
        response.getOutputStream().write(bytes);
    }
}
