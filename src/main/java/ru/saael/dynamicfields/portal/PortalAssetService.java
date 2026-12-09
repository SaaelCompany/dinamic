package ru.saael.dynamicfields.portal;

import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.sal.api.pluginsettings.PluginSettings;
import com.atlassian.sal.api.pluginsettings.PluginSettingsFactory;
import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ArrayNode;
import org.codehaus.jackson.node.ObjectNode;

import javax.inject.Inject;
import javax.inject.Named;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Stores portal images outside the layout/branding JSON (PluginSettings keys per asset).
 */
@Named
public class PortalAssetService {

    static final String INDEX_KEY = "portal-asset-index";
    static final String ASSET_PREFIX = "portal-asset-";
    private static final int MAX_BYTES = 450000;
    private static final int MAX_ASSETS = 40;
    private static final Pattern DATA_URL = Pattern.compile(
            "^data:(image/(?:png|jpeg|jpg|gif|webp|svg\\+xml));base64,([A-Za-z0-9+/=\\r\\n]+)$",
            Pattern.CASE_INSENSITIVE);
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final PluginSettingsFactory pluginSettingsFactory;

    @Inject
    public PortalAssetService(@ComponentImport PluginSettingsFactory pluginSettingsFactory) {
        this.pluginSettingsFactory = pluginSettingsFactory;
    }

    public StoredAsset storeDataUrl(String dataUrl) {
        if (dataUrl == null) {
            throw new IllegalArgumentException("Empty asset");
        }
        String raw = dataUrl.trim();
        Matcher matcher = DATA_URL.matcher(raw);
        if (!matcher.matches()) {
            throw new IllegalArgumentException("Only image data URLs are allowed");
        }
        String mime = matcher.group(1).toLowerCase();
        if ("image/jpg".equals(mime)) {
            mime = "image/jpeg";
        }
        String base64 = matcher.group(2).replaceAll("\\s", "");
        // Rough size check without decoding the whole payload twice.
        int approxBytes = (base64.length() * 3) / 4;
        if (approxBytes > MAX_BYTES) {
            throw new IllegalArgumentException("Asset is too large (max ~450KB)");
        }

        PluginSettings settings = settings();
        List<String> index = readIndex(settings);
        while (index.size() >= MAX_ASSETS) {
            String oldest = index.remove(0);
            settings.remove(ASSET_PREFIX + oldest);
        }

        String id = UUID.randomUUID().toString().replace("-", "");
        ObjectNode node = MAPPER.createObjectNode();
        node.put("id", id);
        node.put("mime", mime);
        node.put("data", base64);
        try {
            settings.put(ASSET_PREFIX + id, MAPPER.writeValueAsString(node));
        } catch (Exception e) {
            throw new IllegalArgumentException("Could not store asset");
        }
        index.add(id);
        writeIndex(settings, index);
        return new StoredAsset(id, mime);
    }

    public StoredAsset get(String id) {
        if (id == null || !id.matches("^[a-f0-9]{16,64}$")) {
            return null;
        }
        Object raw = settings().get(ASSET_PREFIX + id);
        if (raw == null) {
            return null;
        }
        try {
            ObjectNode node = (ObjectNode) MAPPER.readTree(String.valueOf(raw));
            String mime = node.path("mime").asText();
            String data = node.path("data").asText();
            if (mime == null || mime.isEmpty() || data == null || data.isEmpty()) {
                return null;
            }
            return new StoredAsset(id, mime, data);
        } catch (Exception e) {
            return null;
        }
    }

    public String publicPath(String id) {
        return "/plugins/servlet/dynamic-fields/portal-asset/" + id;
    }

    private PluginSettings settings() {
        return pluginSettingsFactory.createSettingsForKey(PortalBrandingService.PLUGIN_KEY);
    }

    private List<String> readIndex(PluginSettings settings) {
        List<String> out = new ArrayList<String>();
        Object raw = settings.get(INDEX_KEY);
        if (raw == null) {
            return out;
        }
        try {
            ArrayNode arr = (ArrayNode) MAPPER.readTree(String.valueOf(raw));
            Iterator<org.codehaus.jackson.JsonNode> it = arr.getElements();
            while (it.hasNext()) {
                String id = it.next().asText();
                if (id != null && id.matches("^[a-f0-9]{16,64}$")) {
                    out.add(id);
                }
            }
        } catch (Exception ignored) {
            // start fresh index
        }
        return out;
    }

    private void writeIndex(PluginSettings settings, List<String> index) {
        ArrayNode arr = MAPPER.createArrayNode();
        for (String id : index) {
            arr.add(id);
        }
        try {
            settings.put(INDEX_KEY, MAPPER.writeValueAsString(arr));
        } catch (Exception ignored) {
            // best-effort index
        }
    }

    public static final class StoredAsset {
        private final String id;
        private final String mime;
        private final String base64;

        public StoredAsset(String id, String mime) {
            this(id, mime, null);
        }

        public StoredAsset(String id, String mime, String base64) {
            this.id = id;
            this.mime = mime;
            this.base64 = base64;
        }

        public String getId() {
            return id;
        }

        public String getMime() {
            return mime;
        }

        public String getBase64() {
            return base64;
        }
    }
}
