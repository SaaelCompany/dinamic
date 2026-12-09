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
        return out;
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
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return false;
        }
        if (node.get(field).isBoolean()) {
            return node.get(field).getBooleanValue();
        }
        String raw = node.get(field).asText();
        return "true".equalsIgnoreCase(raw) || "1".equals(raw) || "yes".equalsIgnoreCase(raw);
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
