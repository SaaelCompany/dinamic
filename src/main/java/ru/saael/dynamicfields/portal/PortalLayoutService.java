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
 * Visual layout for the parallel portal (WYSIWYG designer document).
 */
@Named
public class PortalLayoutService {

    static final String SETTINGS_KEY = "portal-layout";
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int MAX_JSON = 2000000;

    private final PluginSettingsFactory pluginSettingsFactory;

    @Inject
    public PortalLayoutService(@ComponentImport PluginSettingsFactory pluginSettingsFactory) {
        this.pluginSettingsFactory = pluginSettingsFactory;
    }

    public String getJson() {
        PluginSettings settings = pluginSettingsFactory.createSettingsForKey(PortalBrandingService.PLUGIN_KEY);
        Object raw = settings.get(SETTINGS_KEY);
        if (raw == null || String.valueOf(raw).trim().isEmpty() || isEmptyLayout(String.valueOf(raw))) {
            return defaultJson();
        }
        try {
            return ensureRequiredPages(String.valueOf(raw));
        } catch (IOException e) {
            return String.valueOf(raw);
        }
    }

    private String ensureRequiredPages(String json) throws IOException {
        ObjectNode root = (ObjectNode) MAPPER.readTree(json);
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

    private boolean isEmptyLayout(String json) {
        try {
            ObjectNode root = (ObjectNode) MAPPER.readTree(json);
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
        pluginSettingsFactory.createSettingsForKey(PortalBrandingService.PLUGIN_KEY)
                .put(SETTINGS_KEY, cleaned);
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
        if (root.get("pages") == null || !root.get("pages").isObject()) {
            throw new IOException("Layout must contain pages");
        }
        root.put("version", root.path("version").asInt(1));
        if (!root.has("artboardWidth")) {
            root.put("artboardWidth", 1200);
        }
        if (!root.has("artboardHeight")) {
            root.put("artboardHeight", 900);
        }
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
            root.put("version", 1);
            root.put("artboardWidth", 1200);
            root.put("artboardHeight", 900);
            ObjectNode pages = root.putObject("pages");
            pages.put("home", page(
                    el("nav", 40, 24, 1120, 56, 10, propsText("")),
                    el("hero", 40, 100, 1120, 360, 20, propsHero()),
                    el("portalGrid", 40, 500, 1120, 320, 30, propsTitle("Куда обратиться", "Те же проекты и типы запросов JSM — в собственной оболочке."))
            ));
            pages.put("desk", page(
                    el("nav", 40, 24, 1120, 56, 10, propsText("")),
                    el("text", 40, 100, 1120, 40, 20, propsHeading("Типы запросов")),
                    el("requestTypeGrid", 40, 160, 1120, 520, 30, propsText(""))
            ));
            pages.put("create", page(
                    el("nav", 40, 24, 1120, 56, 10, propsText("")),
                    el("text", 40, 100, 1120, 40, 20, propsHeading("Новая заявка")),
                    el("createForm", 40, 160, 720, 640, 30, propsText(""))
            ));
            pages.put("requests", page(
                    el("nav", 40, 24, 1120, 56, 10, propsText("")),
                    el("text", 40, 100, 1120, 40, 20, propsHeading("Мои заявки")),
                    el("requestList", 40, 160, 1120, 560, 30, propsText(""))
            ));
            pages.put("request", page(
                    el("nav", 40, 24, 1120, 56, 10, propsText("")),
                    el("requestHeader", 40, 100, 760, 110, 20, propsTitle("Заявка", "")),
                    el("requestFields", 40, 226, 760, 280, 21, propsTitle("Детали", "")),
                    el("requestComments", 40, 522, 760, 340, 22, propsTitle("Комментарии", "")),
                    el("slaBlock", 820, 100, 340, 280, 25, propsTitle("SLA", ""))
            ));
            pages.put("profile", page(
                    el("nav", 40, 24, 1120, 56, 10, propsText("")),
                    el("profileCard", 40, 100, 1120, 280, 20,
                            propsTitle("Профиль", "Данные вашей учётной записи в Jira."))
            ));
            return MAPPER.writeValueAsString(root);
        } catch (IOException e) {
            return "{\"version\":1,\"artboardWidth\":1200,\"artboardHeight\":900,\"pages\":{}}";
        }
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

    private static ObjectNode propsHeading(String text) {
        ObjectNode props = propsText(text);
        props.put("fontSize", 28);
        props.put("fontWeight", 700);
        props.put("fontFamily", "Fraunces, Georgia, serif");
        return props;
    }

    private static ObjectNode propsHero() {
        ObjectNode props = propsText("");
        props.put("title", "");
        props.put("subtitle", "");
        props.put("background", "linear-gradient(160deg,#163A45,#0E5F5A 60%,#1FA7A0)");
        props.put("color", "#F7FBFC");
        props.put("borderRadius", 28);
        props.put("padding", 36);
        props.put("useBrand", true);
        return props;
    }

    private static ObjectNode propsTitle(String title, String lead) {
        ObjectNode props = propsText("");
        props.put("title", title);
        props.put("lead", lead);
        return props;
    }
}
