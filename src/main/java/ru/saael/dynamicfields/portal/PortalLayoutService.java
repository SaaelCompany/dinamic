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
            return ensureShape(String.valueOf(raw));
        } catch (IOException e) {
            return String.valueOf(raw);
        }
    }

    private String ensureShape(String json) throws IOException {
        ObjectNode root = (ObjectNode) MAPPER.readTree(json);
        if ("html-form".equals(textOrEmpty(root, "mode"))) {
            if (root.get("form") == null || !root.get("form").isObject()) {
                root.put("form", defaultForm());
            }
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

    private boolean isEmptyLayout(String json) {
        try {
            ObjectNode root = (ObjectNode) MAPPER.readTree(json);
            if ("html-form".equals(textOrEmpty(root, "mode"))) {
                return root.get("form") == null || !root.get("form").isObject();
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
        if ("html-form".equals(textOrEmpty(root, "mode"))) {
            if (root.get("form") == null || !root.get("form").isObject()) {
                throw new IOException("html-form layout must contain form");
            }
            int ver = root.has("version") && root.get("version").isNumber()
                    ? root.get("version").getIntValue() : 3;
            root.put("version", Math.max(3, ver));
            root.put("mode", "html-form");
            return MAPPER.writeValueAsString(root);
        }
        if (root.get("pages") == null || !root.get("pages").isObject()) {
            throw new IOException("Layout must contain pages");
        }
        int pageVer = root.has("version") && root.get("version").isNumber()
                ? root.get("version").getIntValue() : 1;
        root.put("version", pageVer);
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
            root.put("version", 3);
            root.put("mode", "html-form");
            root.put("form", defaultForm());
            return MAPPER.writeValueAsString(root);
        } catch (IOException e) {
            return "{\"version\":3,\"mode\":\"html-form\",\"form\":{}}";
        }
    }

    private static ObjectNode defaultForm() {
        ObjectNode form = MAPPER.createObjectNode();
        form.put("logoText", "Клиника");
        form.put("logoAccent", "«Будь Здоров»");
        form.put("title", "Техническая поддержка");
        form.put("subtitle", "Заполните форму – заявка будет создана в Jira");
        form.put("accentFrom", "#0047BB");
        form.put("accentTo", "#0097D2");
        form.put("emailDomain", "@bzklinika.ru");
        form.put("submitLabel", "Отправить заявку");
        form.put("footnote", "* — поля обязательны для заполнения");
        form.put("serviceDeskId", "");
        form.put("requestTypeId", "");
        form.put("showLogin", true);
        form.put("showSubject", true);
        form.put("showRoom", true);
        form.put("showPhone", true);
        form.put("showMessage", true);
        form.put("showBranch", true);
        ArrayNode branches = form.putArray("branches");
        branches.add("Москва");
        branches.add("Санкт-Петербург");
        branches.add("Уфа");
        branches.add("Усть-Лабинск");
        branches.add("Казань");
        branches.add("Нижний Новгород");
        return form;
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
