package ru.saael.dynamicfields.portal;

import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.sal.api.pluginsettings.PluginSettings;
import com.atlassian.sal.api.pluginsettings.PluginSettingsFactory;
import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ArrayNode;
import org.codehaus.jackson.node.ObjectNode;

import javax.inject.Inject;
import javax.inject.Named;
import java.io.IOException;

/**
 * Portal layout document. Supports html-form mode (HTML mockup constructor)
 * and legacy artboard pages.
 * <p>
 * Persists a backup copy so a plugin upgrade / Bandana glitch does not wipe
 * the constructor design.
 */
@Named
public class PortalLayoutService {

    static final String SETTINGS_KEY = "portal-layout";
    static final String BACKUP_KEY = "portal-layout-backup";
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int MAX_JSON = 2000000;

    private final PluginSettingsFactory pluginSettingsFactory;

    @Inject
    public PortalLayoutService(@ComponentImport PluginSettingsFactory pluginSettingsFactory) {
        this.pluginSettingsFactory = pluginSettingsFactory;
    }

    public String getJson() {
        PluginSettings settings = pluginSettings();
        Object raw = settings.get(SETTINGS_KEY);
        if (raw == null || String.valueOf(raw).trim().isEmpty()) {
            Object legacy = pluginSettingsFactory.createGlobalSettings().get(SETTINGS_KEY);
            if (legacy != null && String.valueOf(legacy).trim().length() > 0) {
                settings.put(SETTINGS_KEY, String.valueOf(legacy));
                raw = legacy;
            }
        }
        if (raw == null || String.valueOf(raw).trim().isEmpty() || isEmptyLayout(String.valueOf(raw))) {
            Object backup = settings.get(BACKUP_KEY);
            if (backup != null && !String.valueOf(backup).trim().isEmpty()
                    && !isEmptyLayout(String.valueOf(backup))) {
                settings.put(SETTINGS_KEY, String.valueOf(backup));
                raw = backup;
            }
        }
        if (raw == null || String.valueOf(raw).trim().isEmpty() || isEmptyLayout(String.valueOf(raw))) {
            return defaultJson();
        }
        try {
            return ensureShape(String.valueOf(raw));
        } catch (IOException e) {
            Object backup = settings.get(BACKUP_KEY);
            if (backup != null && !String.valueOf(backup).trim().isEmpty()) {
                try {
                    return ensureShape(String.valueOf(backup));
                } catch (IOException ignored) {
                    // fall through
                }
            }
            return String.valueOf(raw);
        }
    }

    private String ensureShape(String json) throws IOException {
        ObjectNode root = (ObjectNode) MAPPER.readTree(json);
        if (isHtmlPortalMode(root)) {
            if (root.get("portal") == null || !root.get("portal").isObject()) {
                if (root.get("form") != null && root.get("form").isObject()) {
                    root.put("portal", root.get("form"));
                } else {
                    root.put("portal", defaultPortal());
                }
            }
            root.put("mode", "html-portal");
            if (hasAnyPageElements(root)) {
                root.put("freeform", true);
            }
            if (root.get("layoutKind") == null || root.get("layoutKind").isNull()) {
                root.put("layoutKind", "sections");
            }
            fillBoardDefaults(root);
            return MAPPER.writeValueAsString(root);
        }
        if (root.get("pages") == null || !root.get("pages").isObject()) {
            return json;
        }
        ObjectNode pages = (ObjectNode) root.get("pages");
        if (!hasElements(pages.get("profile"))) {
            pages.put("profile", page(
                    el("nav", 40, 24, 1120, 56, 10, propsText("")),
                    el("profileCard", 40, 100, 1120, 280, 20,
                            propsTitle("Профиль", "Данные вашей учётной записи в Jira."))
            ));
            return MAPPER.writeValueAsString(root);
        }
        return json;
    }

    private static boolean hasElements(org.codehaus.jackson.JsonNode page) {
        return page != null && page.get("elements") != null && page.get("elements").isArray()
                && page.get("elements").size() > 0;
    }

    private static boolean hasAnyPageElements(ObjectNode root) {
        if (root == null || root.get("pages") == null || !root.get("pages").isObject()) {
            return false;
        }
        ObjectNode pages = (ObjectNode) root.get("pages");
        java.util.Iterator<String> names = pages.getFieldNames();
        while (names.hasNext()) {
            if (hasElements(pages.get(names.next()))) {
                return true;
            }
        }
        return false;
    }

    private boolean isEmptyLayout(String json) {
        try {
            ObjectNode root = (ObjectNode) MAPPER.readTree(json);
            if (isHtmlPortalMode(root)) {
                boolean noPortal = (root.get("portal") == null || !root.get("portal").isObject())
                        && (root.get("form") == null || !root.get("form").isObject());
                if (!noPortal) {
                    return false;
                }
                // Freeform-only docs (pages without portal) are still valid.
                return !hasAnyPageElements(root);
            }
            if (root.get("pages") == null || !root.get("pages").isObject()) {
                return true;
            }
            ObjectNode pages = (ObjectNode) root.get("pages");
            java.util.Iterator<String> names = pages.getFieldNames();
            while (names.hasNext()) {
                org.codehaus.jackson.JsonNode page = pages.get(names.next());
                if (page != null && page.get("elements") != null && page.get("elements").isArray()
                        && page.get("elements").size() > 0) {
                    return false;
                }
            }
            return true;
        } catch (Exception e) {
            return true;
        }
    }

    public String saveJson(String body) throws IOException {
        String cleaned = normalize(body);
        PluginSettings settings = pluginSettings();
        Object previous = settings.get(SETTINGS_KEY);
        if (previous != null && !String.valueOf(previous).trim().isEmpty()
                && !isEmptyLayout(String.valueOf(previous))) {
            settings.put(BACKUP_KEY, String.valueOf(previous));
        }
        settings.put(SETTINGS_KEY, cleaned);
        settings.put(BACKUP_KEY, cleaned);
        // Mirror into global settings so a key-namespace change after upgrade can recover.
        try {
            pluginSettingsFactory.createGlobalSettings().put(SETTINGS_KEY, cleaned);
        } catch (RuntimeException ignored) {
            // Best-effort mirror.
        }
        return cleaned;
    }

    public String normalize(String body) throws IOException {
        if (body == null || body.trim().isEmpty()) {
            return defaultJson();
        }
        if (body.length() > MAX_JSON) {
            throw new IOException("Layout is too large");
        }
        ObjectNode root = (ObjectNode) MAPPER.readTree(body);
        if (isHtmlPortalMode(root) || "html-form".equals(textOrEmpty(root, "mode"))
                || "html-portal".equals(textOrEmpty(root, "mode"))) {
            if ((root.get("portal") == null || !root.get("portal").isObject())
                    && (root.get("form") == null || !root.get("form").isObject())) {
                throw new IOException("html-portal layout must contain portal config");
            }
            if (root.get("portal") == null || !root.get("portal").isObject()) {
                root.put("portal", root.get("form"));
            }
            int ver = root.has("version") && root.get("version").isNumber()
                    ? root.get("version").getIntValue() : 5;
            root.put("version", Math.max(5, ver));
            root.put("mode", "html-portal");
            if (root.get("freeform") != null && root.get("freeform").getBooleanValue()) {
                root.put("freeform", true);
            } else if (hasAnyPageElements(root)) {
                root.put("freeform", true);
            }
            if (root.get("layoutKind") == null || root.get("layoutKind").isNull()
                    || root.get("layoutKind").getTextValue() == null
                    || root.get("layoutKind").getTextValue().trim().isEmpty()) {
                root.put("layoutKind", "sections");
            }
            fillBoardDefaults(root);
            // pages with freeform elements are allowed alongside portal config
            return MAPPER.writeValueAsString(root);
        }
        if (root.get("pages") == null || !root.get("pages").isObject()) {
            throw new IOException("Layout must contain pages");
        }
        int pageVer = root.has("version") && root.get("version").isNumber()
                ? root.get("version").getIntValue() : 1;
        root.put("version", pageVer);
        fillBoardDefaults(root);
        ObjectNode pages = (ObjectNode) root.get("pages");
        if (!hasElements(pages.get("profile"))) {
            pages.put("profile", page(
                    el("nav", 40, 24, 1120, 56, 10, propsText("")),
                    el("profileCard", 40, 100, 1120, 280, 20,
                            propsTitle("Профиль", "Данные вашей учётной записи в Jira."))
            ));
        }
        return MAPPER.writeValueAsString(root);
    }

    public String defaultJson() {
        try {
            ObjectNode root = MAPPER.createObjectNode();
            root.put("version", 5);
            root.put("mode", "html-portal");
            root.put("freeform", true);
            root.put("layoutKind", "sections");
            root.put("artboardWidth", 960);
            root.put("artboardHeight", 900);
            root.put("boardRadius", 28);
            root.put("autoBoardHeight", true);
            root.put("portal", defaultPortal());
            return MAPPER.writeValueAsString(root);
        } catch (IOException e) {
            return "{\"version\":5,\"mode\":\"html-portal\",\"artboardWidth\":960,\"portal\":{}}";
        }
    }

    /**
     * Fills missing board chrome fields without overwriting saved values.
     * Width default matches the designer ({@code 960}).
     */
    private static void fillBoardDefaults(ObjectNode root) {
        if (root == null) {
            return;
        }
        if (!root.has("artboardWidth") || root.get("artboardWidth").isNull()) {
            root.put("artboardWidth", 960);
        }
        if (!root.has("artboardHeight") || root.get("artboardHeight").isNull()) {
            root.put("artboardHeight", 900);
        }
        if (!root.has("boardRadius") || root.get("boardRadius").isNull()) {
            int fromPortal = 28;
            if (root.get("portal") != null && root.get("portal").isObject()) {
                org.codehaus.jackson.JsonNode cardRadius = root.get("portal").get("cardRadius");
                String raw = textNode(cardRadius);
                if (raw != null && raw.trim().length() > 0) {
                    try {
                        fromPortal = Integer.parseInt(raw.trim());
                    } catch (NumberFormatException ignored) {
                        fromPortal = 28;
                    }
                }
            }
            root.put("boardRadius", fromPortal);
        }
        if (!root.has("autoBoardHeight") || root.get("autoBoardHeight").isNull()) {
            root.put("autoBoardHeight", true);
        }
        if (root.get("portal") != null && root.get("portal").isObject()) {
            ObjectNode portal = (ObjectNode) root.get("portal");
            if (isBlankText(portal.get("cardMaxWidth"))) {
                portal.put("cardMaxWidth", String.valueOf(root.get("artboardWidth").getIntValue()));
            }
            if (isBlankText(portal.get("cardRadius"))) {
                portal.put("cardRadius", String.valueOf(root.get("boardRadius").getIntValue()));
            }
        }
    }

    private static String textNode(org.codehaus.jackson.JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        if (node.isNumber()) {
            return String.valueOf(node.getIntValue());
        }
        return node.getTextValue();
    }

    private static boolean isBlankText(org.codehaus.jackson.JsonNode node) {
        String value = textNode(node);
        return value == null || value.trim().isEmpty();
    }

    private PluginSettings pluginSettings() {
        return pluginSettingsFactory.createSettingsForKey(PortalBrandingService.PLUGIN_KEY);
    }

    private static boolean isHtmlPortalMode(ObjectNode root) {
        String mode = textOrEmpty(root, "mode");
        return "html-portal".equals(mode) || "html-form".equals(mode);
    }

    private static ObjectNode defaultPortal() {
        ObjectNode portal = MAPPER.createObjectNode();
        portal.put("logoText", "Клиника");
        portal.put("logoAccent", "«Будь Здоров»");
        portal.put("homeTitle", "Техническая поддержка");
        portal.put("homeSubtitle", "Выберите проект — заявка будет создана в Jira");
        portal.put("deskSubtitle", "Выберите тип запроса");
        portal.put("createSubtitle", "Заполните форму — заявка уйдёт в Jira");
        portal.put("requestsTitle", "Мои заявки");
        portal.put("requestsSubtitle", "Заявки, созданные вами через портал");
        portal.put("profileTitle", "Профиль");
        portal.put("profileSubtitle", "Данные вашей учётной записи в Jira");
        portal.put("accentFrom", "#0047BB");
        portal.put("accentTo", "#0097D2");
        portal.put("cardMaxWidth", "960");
        portal.put("cardRadius", "28");
        portal.put("cardBg", "#ffffff");
        portal.put("submitLabel", "Отправить заявку");
        return portal;
    }

    /** @deprecated kept for older callers; use defaultPortal */
    private static ObjectNode defaultForm() {
        return defaultPortal();
    }

    private static ObjectNode page(ObjectNode... elements) {
        ObjectNode page = MAPPER.createObjectNode();
        ArrayNode list = page.putArray("elements");
        for (int i = 0; i < elements.length; i++) {
            list.add(elements[i]);
        }
        return page;
    }

    private static ObjectNode el(String type, int x, int y, int w, int h, int z, ObjectNode props) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("id", type + "-" + z + "-" + x);
        node.put("type", type);
        node.put("x", x);
        node.put("y", y);
        node.put("w", w);
        node.put("h", h);
        node.put("z", z);
        node.put("locked", false);
        node.put("hidden", false);
        node.put("name", type);
        node.put("props", props);
        return node;
    }

    private static ObjectNode propsText(String text) {
        ObjectNode props = MAPPER.createObjectNode();
        props.put("text", text);
        props.put("fontSize", 16);
        props.put("color", "#102A33");
        props.put("align", "left");
        props.put("background", "transparent");
        props.put("borderRadius", 0);
        props.put("padding", 0);
        props.put("opacity", 1);
        return props;
    }

    private static ObjectNode propsTitle(String title, String lead) {
        ObjectNode props = propsText("");
        props.put("title", title);
        props.put("lead", lead);
        return props;
    }

    private static String textOrEmpty(ObjectNode root, String field) {
        if (root == null || !root.has(field) || root.get(field).isNull()) {
            return "";
        }
        String value = root.get(field).getTextValue();
        return value == null ? "" : value;
    }
}
