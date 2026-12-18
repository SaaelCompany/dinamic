package ru.saael.dynamicfields.portal;

import com.atlassian.sal.api.pluginsettings.PluginSettings;
import com.atlassian.sal.api.pluginsettings.PluginSettingsFactory;
import org.junit.Test;

import java.util.HashMap;
import java.util.Map;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

public class PortalAssetServiceTest {

    @Test
    public void storesAndLoadsPngDataUrl() {
        MemorySettings settings = new MemorySettings();
        PortalAssetService service = new PortalAssetService(settings);
        // 1x1 PNG
        String dataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
        PortalAssetService.StoredAsset stored = service.storeDataUrl(dataUrl);
        assertNotNull(stored.getId());
        assertEquals("image/png", stored.getMime());
        assertTrue(service.publicPath(stored.getId()).contains(stored.getId()));

        PortalAssetService.StoredAsset loaded = service.get(stored.getId());
        assertNotNull(loaded);
        assertEquals("image/png", loaded.getMime());
        assertNotNull(loaded.getBase64());
    }

    private static final class MemorySettings implements PluginSettingsFactory, PluginSettings {
        private final Map<String, Object> map = new HashMap<String, Object>();

        @Override
        public PluginSettings createGlobalSettings() {
            return this;
        }

        @Override
        public PluginSettings createSettingsForKey(String key) {
            return this;
        }

        @Override
        public Object get(String key) {
            return map.get(key);
        }

        @Override
        public Object put(String key, Object value) {
            return map.put(key, value);
        }

        @Override
        public Object remove(String key) {
            return map.remove(key);
        }
    }
}
