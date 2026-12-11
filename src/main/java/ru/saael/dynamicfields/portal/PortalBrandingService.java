package ru.saael.dynamicfields.portal;

import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.sal.api.pluginsettings.PluginSettings;
import com.atlassian.sal.api.pluginsettings.PluginSettingsFactory;
import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ObjectNode;

import javax.inject.Inject;
import javax.inject.Named;
import java.io.IOException;
import java.util.regex.Pattern;

/**
 * Stores branding for the parallel customer portal in plugin settings.
 */
@Named
public class PortalBrandingService {

    public static final String PLUGIN_KEY = "ru.saael.jira.portal-dynamic-fields";
    static final String SETTINGS_KEY = "portal-branding";
    private static final long CACHE_MS = 3000L;
    private static final Pattern HEX = Pattern.compile("^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final PluginSettingsFactory pluginSettingsFactory;
    private volatile PortalBranding cached;
    private volatile long cachedAt;

    @Inject
    public PortalBrandingService(@ComponentImport PluginSettingsFactory pluginSettingsFactory) {
        this.pluginSettingsFactory = pluginSettingsFactory;
    }

    public boolean isRedirectStockPortal() {
        return get().isRedirectStockPortal();
    }

    public PortalBranding get() {
        long now = System.currentTimeMillis();
        PortalBranding hit = cached;
        if (hit != null && now - cachedAt < CACHE_MS) {
            return hit;
        }
        PluginSettings settings = pluginSettings();
        Object raw = settings.get(SETTINGS_KEY);
        if (raw == null) {
            Object legacy = pluginSettingsFactory.createGlobalSettings().get(SETTINGS_KEY);
            if (legacy != null) {
                settings.put(SETTINGS_KEY, String.valueOf(legacy));
                raw = legacy;
            }
        }
        PortalBranding branding = raw == null ? new PortalBranding() : parse(String.valueOf(raw));
        cached = branding;
        cachedAt = now;
        return branding;
    }

    public PortalBranding save(PortalBranding incoming) {
        PortalBranding cleaned = normalize(incoming == null ? new PortalBranding() : incoming);
        pluginSettings().put(SETTINGS_KEY, toJson(cleaned));
        cached = cleaned;
        cachedAt = System.currentTimeMillis();
        return cleaned;
    }

    public void invalidateCache() {
        cached = null;
        cachedAt = 0L;
    }

    public String toJson(PortalBranding branding) {
        PortalBranding value = branding == null ? new PortalBranding() : branding;
        ObjectNode node = MAPPER.createObjectNode();
        node.put("brandName", nullToEmpty(value.getBrandName()));
        node.put("tagline", nullToEmpty(value.getTagline()));
        node.put("accentColor", nullToEmpty(value.getAccentColor()));
        node.put("inkColor", nullToEmpty(value.getInkColor()));
        node.put("logoUrl", nullToEmpty(value.getLogoUrl()));
        node.put("customCss", nullToEmpty(value.getCustomCss()));
        node.put("redirectStockPortal", value.isRedirectStockPortal());
        node.put("pageBackground", nullToEmpty(value.getPageBackground()));
        node.put("headerBackground", nullToEmpty(value.getHeaderBackground()));
        node.put("headerColor", nullToEmpty(value.getHeaderColor()));
        node.put("headerBorder", nullToEmpty(value.getHeaderBorder()));
        node.put("headerBorderRadius", value.getHeaderBorderRadius());
        node.put("buttonBackground", nullToEmpty(value.getButtonBackground()));
        node.put("buttonColor", nullToEmpty(value.getButtonColor()));
        node.put("buttonRadius", value.getButtonRadius());
        node.put("showBrandName", value.isShowBrandName());
        node.put("brandCompact", value.isBrandCompact());
        node.put("headerFitContent", value.isHeaderFitContent());
        node.put("navOrder", nullToEmpty(value.getNavOrder()));
        node.put("fontBody", nullToEmpty(value.getFontBody()));
        node.put("fontDisplay", nullToEmpty(value.getFontDisplay()));
        node.put("surfaceColor", nullToEmpty(value.getSurfaceColor()));
        node.put("surfaceBorder", nullToEmpty(value.getSurfaceBorder()));
        node.put("surfaceRadius", value.getSurfaceRadius());
        node.put("mutedColor", nullToEmpty(value.getMutedColor()));
        node.put("density", nullToEmpty(value.getDensity()));
        try {
            return MAPPER.writeValueAsString(node);
        } catch (IOException e) {
            return "{}";
        }
    }

    public PortalBranding parse(String json) {
        if (json == null || json.trim().isEmpty()) {
            return new PortalBranding();
        }
        try {
            ObjectNode node = (ObjectNode) MAPPER.readTree(json);
            PortalBranding branding = new PortalBranding();
            branding.setBrandName(text(node, "brandName", PortalBranding.DEFAULT_BRAND));
            branding.setTagline(text(node, "tagline", PortalBranding.DEFAULT_TAGLINE));
            branding.setAccentColor(text(node, "accentColor", PortalBranding.DEFAULT_ACCENT));
            branding.setInkColor(text(node, "inkColor", PortalBranding.DEFAULT_INK));
            branding.setLogoUrl(text(node, "logoUrl", ""));
            branding.setCustomCss(text(node, "customCss", ""));
            branding.setRedirectStockPortal(bool(node, "redirectStockPortal"));
            branding.setPageBackground(text(node, "pageBackground", PortalBranding.DEFAULT_PAGE_BACKGROUND));
            branding.setHeaderBackground(text(node, "headerBackground", PortalBranding.DEFAULT_HEADER_BACKGROUND));
            branding.setHeaderColor(text(node, "headerColor", PortalBranding.DEFAULT_HEADER_COLOR));
            branding.setHeaderBorder(text(node, "headerBorder", PortalBranding.DEFAULT_HEADER_BORDER));
            branding.setHeaderBorderRadius(intValue(node, "headerBorderRadius", PortalBranding.DEFAULT_HEADER_RADIUS));
            branding.setButtonBackground(text(node, "buttonBackground", PortalBranding.DEFAULT_ACCENT));
            branding.setButtonColor(text(node, "buttonColor", "#FFFFFF"));
            branding.setButtonRadius(intValue(node, "buttonRadius", PortalBranding.DEFAULT_BUTTON_RADIUS));
            branding.setShowBrandName(bool(node, "showBrandName", true));
            branding.setBrandCompact(bool(node, "brandCompact"));
            branding.setHeaderFitContent(bool(node, "headerFitContent"));
            branding.setNavOrder(text(node, "navOrder", "portals,requests,profile"));
            branding.setFontBody(text(node, "fontBody", PortalBranding.DEFAULT_FONT_BODY));
            branding.setFontDisplay(text(node, "fontDisplay", PortalBranding.DEFAULT_FONT_DISPLAY));
            branding.setSurfaceColor(text(node, "surfaceColor", PortalBranding.DEFAULT_SURFACE));
            branding.setSurfaceBorder(text(node, "surfaceBorder", PortalBranding.DEFAULT_SURFACE_BORDER));
            branding.setSurfaceRadius(intValue(node, "surfaceRadius", PortalBranding.DEFAULT_SURFACE_RADIUS));
            branding.setMutedColor(text(node, "mutedColor", PortalBranding.DEFAULT_MUTED));
            branding.setDensity(text(node, "density", PortalBranding.DEFAULT_DENSITY));
            return normalize(branding);
        } catch (Exception e) {
            return new PortalBranding();
        }
    }

    public PortalBranding normalize(PortalBranding branding) {
        PortalBranding out = branding == null ? new PortalBranding() : branding;
        out.setBrandName(clip(out.getBrandName(), 80, PortalBranding.DEFAULT_BRAND));
        out.setTagline(clip(out.getTagline(), 240, PortalBranding.DEFAULT_TAGLINE));
        out.setAccentColor(safeColor(out.getAccentColor(), PortalBranding.DEFAULT_ACCENT));
        out.setInkColor(safeColor(out.getInkColor(), PortalBranding.DEFAULT_INK));
        out.setLogoUrl(safeLogoUrl(nullToEmpty(out.getLogoUrl())));
        out.setCustomCss(CssSanitizer.sanitizeStylesheet(nullToEmpty(out.getCustomCss())));
        out.setPageBackground(safeBackground(out.getPageBackground(), PortalBranding.DEFAULT_PAGE_BACKGROUND));
        out.setHeaderBackground(safeStyle(out.getHeaderBackground(), PortalBranding.DEFAULT_HEADER_BACKGROUND));
        out.setHeaderColor(safeStyle(out.getHeaderColor(), PortalBranding.DEFAULT_HEADER_COLOR));
        out.setHeaderBorder(safeStyle(out.getHeaderBorder(), PortalBranding.DEFAULT_HEADER_BORDER));
        out.setHeaderBorderRadius(clampRadius(out.getHeaderBorderRadius(), PortalBranding.DEFAULT_HEADER_RADIUS));
        out.setButtonBackground(safeStyle(out.getButtonBackground(), out.getAccentColor()));
        out.setButtonColor(safeStyle(out.getButtonColor(), "#FFFFFF"));
        out.setButtonRadius(clampRadius(out.getButtonRadius(), PortalBranding.DEFAULT_BUTTON_RADIUS));
        out.setNavOrder(normalizeNavOrder(out.getNavOrder()));
        out.setFontBody(safeFontBody(out.getFontBody()));
        out.setFontDisplay(safeFontDisplay(out.getFontDisplay()));
        out.setSurfaceColor(safeStyle(out.getSurfaceColor(), PortalBranding.DEFAULT_SURFACE));
        out.setSurfaceBorder(safeStyle(out.getSurfaceBorder(), PortalBranding.DEFAULT_SURFACE_BORDER));
        out.setSurfaceRadius(clampRadius(out.getSurfaceRadius(), PortalBranding.DEFAULT_SURFACE_RADIUS));
        out.setMutedColor(safeColor(out.getMutedColor(), PortalBranding.DEFAULT_MUTED));
        out.setDensity(safeDensity(out.getDensity()));
        return out;
    }

    private static String safeFontBody(String value) {
        String key = nullToEmpty(value).trim().toLowerCase();
        if ("manrope".equals(key) || "dm-sans".equals(key) || "ibm-plex".equals(key)
                || "source-sans".equals(key) || "system".equals(key)) {
            return key;
        }
        return PortalBranding.DEFAULT_FONT_BODY;
    }

    private static String safeFontDisplay(String value) {
        String key = nullToEmpty(value).trim().toLowerCase();
        if ("fraunces".equals(key) || "source-serif".equals(key) || "ibm-plex".equals(key)
                || "literata".equals(key) || "georgia".equals(key)) {
            return key;
        }
        return PortalBranding.DEFAULT_FONT_DISPLAY;
    }

    private static String safeDensity(String value) {
        String key = nullToEmpty(value).trim().toLowerCase();
        if ("compact".equals(key) || "comfortable".equals(key)) {
            return key;
        }
        return PortalBranding.DEFAULT_DENSITY;
    }

    private static String normalizeNavOrder(String raw) {
        String[] allowed = new String[]{"portals", "requests", "profile"};
        java.util.LinkedHashSet<String> ordered = new java.util.LinkedHashSet<String>();
        String source = nullToEmpty(raw);
        String[] parts = source.split(",");
        for (int i = 0; i < parts.length; i++) {
            String key = parts[i].trim().toLowerCase();
            for (int a = 0; a < allowed.length; a++) {
                if (allowed[a].equals(key)) {
                    ordered.add(allowed[a]);
                }
            }
        }
        for (int a = 0; a < allowed.length; a++) {
            ordered.add(allowed[a]);
        }
        StringBuilder sb = new StringBuilder();
        for (String key : ordered) {
            if (sb.length() > 0) {
                sb.append(',');
            }
            sb.append(key);
        }
        return sb.toString();
    }

    private static String safeBackground(String value, String fallback) {
        String cleaned = CssSanitizer.sanitizeBackground(nullToEmpty(value));
        return cleaned.isEmpty() ? fallback : cleaned;
    }

    private static String safeStyle(String value, String fallback) {
        String cleaned = CssSanitizer.sanitizeStyleValue(nullToEmpty(value));
        return cleaned.isEmpty() ? fallback : cleaned;
    }

    private static int clampRadius(int value, int fallback) {
        if (value < 0) {
            return fallback;
        }
        return Math.min(value, 999);
    }

    private static int intValue(ObjectNode node, String field, int fallback) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return fallback;
        }
        if (node.get(field).isNumber()) {
            return node.get(field).getIntValue();
        }
        try {
            return Integer.parseInt(node.get(field).asText().trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private static String safeLogoUrl(String value) {
        String raw = nullToEmpty(value).trim();
        if (raw.isEmpty()) {
            return "";
        }
        // Prefer short servlet/http URLs. Oversized data-URLs belong in PortalAssetService.
        if (raw.startsWith("data:")) {
            if (!CssSanitizer.isSafeUrl(raw) || raw.length() > 450000) {
                return "";
            }
            return raw.length() <= 450000 ? raw : "";
        }
        if (!CssSanitizer.isSafeUrl(raw)) {
            return "";
        }
        return clip(raw, 1000, "");
    }

    private PluginSettings pluginSettings() {
        return pluginSettingsFactory.createSettingsForKey(PLUGIN_KEY);
    }

    private static boolean bool(ObjectNode node, String field) {
        return bool(node, field, false);
    }

    private static boolean bool(ObjectNode node, String field, boolean fallback) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return fallback;
        }
        if (node.get(field).isBoolean()) {
            return node.get(field).getBooleanValue();
        }
        String raw = node.get(field).asText();
        if ("true".equalsIgnoreCase(raw) || "1".equals(raw) || "yes".equalsIgnoreCase(raw)) {
            return true;
        }
        if ("false".equalsIgnoreCase(raw) || "0".equals(raw) || "no".equalsIgnoreCase(raw)) {
            return false;
        }
        return fallback;
    }

    private static String text(ObjectNode node, String field, String fallback) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return fallback;
        }
        String value = node.get(field).asText();
        return value == null || value.trim().isEmpty() ? fallback : value.trim();
    }

    private static String safeColor(String value, String fallback) {
        String raw = nullToEmpty(value).trim();
        return HEX.matcher(raw).matches() ? raw : fallback;
    }

    private static String clip(String value, int max, String fallback) {
        String raw = nullToEmpty(value).trim();
        if (raw.isEmpty()) {
            return fallback;
        }
        return raw.length() <= max ? raw : raw.substring(0, max);
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }
}
