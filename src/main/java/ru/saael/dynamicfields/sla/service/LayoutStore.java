package ru.saael.dynamicfields.sla.service;

import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.sal.api.pluginsettings.PluginSettings;
import com.atlassian.sal.api.pluginsettings.PluginSettingsFactory;
import com.google.gson.JsonSyntaxException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import ru.saael.dynamicfields.portal.PortalBrandingService;
import ru.saael.dynamicfields.sla.layout.LayoutCodec;
import ru.saael.dynamicfields.sla.layout.LayoutSanitizer;
import ru.saael.dynamicfields.sla.layout.PortalSlaLayout;

import javax.inject.Inject;
import javax.inject.Named;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * SLA layout storage for the parallel portal.
 * Prefers per-project settings (like the standalone portal-sla plugin);
 * global settings are only a site-wide fallback / template.
 */
@Named
public class LayoutStore {

    private static final Logger log = LoggerFactory.getLogger(LayoutStore.class);
    static final String GLOBAL_KEY = "portal-sla-layout";
    static final String PROJECT_KEY_PREFIX = "portal-sla-layout.project.";
    private static final String LEGACY_PREFIX = "com.portalsla.portal-sla.project.";
    private static final String LEGACY_ENTRY = "layout";

    private final PluginSettingsFactory settingsFactory;

    @Inject
    public LayoutStore(@ComponentImport PluginSettingsFactory settingsFactory) {
        this.settingsFactory = settingsFactory;
    }

    public Stored loadGlobal() {
        Object raw = settings().get(GLOBAL_KEY);
        if (!(raw instanceof String) || ((String) raw).trim().length() == 0) {
            return Stored.missing();
        }
        return parseStored((String) raw, "global");
    }

    public Stored loadProject(long projectId) {
        Object raw = settings().get(PROJECT_KEY_PREFIX + projectId);
        if (raw instanceof String && ((String) raw).trim().length() > 0) {
            return parseStored((String) raw, "project-" + projectId);
        }
        return loadLegacyProject(projectId);
    }

    public Stored loadLegacyProject(long projectId) {
        Object raw = settingsFactory.createSettingsForKey(LEGACY_PREFIX + projectId).get(LEGACY_ENTRY);
        if (!(raw instanceof String) || ((String) raw).trim().length() == 0) {
            return Stored.missing();
        }
        return parseStored((String) raw, "legacy-project-" + projectId);
    }

    public void saveGlobal(PortalSlaLayout layout) {
        settings().put(GLOBAL_KEY, LayoutCodec.write(layout));
    }

    public void saveProject(long projectId, PortalSlaLayout layout) {
        String json = LayoutCodec.write(layout);
        settings().put(PROJECT_KEY_PREFIX + projectId, json);
        // Keep legacy key in sync so uninstalling/reinstalling standalone portal-sla still sees data.
        settingsFactory.createSettingsForKey(LEGACY_PREFIX + projectId).put(LEGACY_ENTRY, json);
    }

    public String getJson() {
        Stored stored = loadGlobal();
        if (stored.layout != null) {
            return LayoutCodec.write(stored.layout);
        }
        return LayoutCodec.write(defaults());
    }

    public PortalSlaLayout defaults() {
        InputStream in = getClass().getResourceAsStream("/default-layout.json");
        if (in == null) {
            throw new IllegalStateException("default-layout.json is missing");
        }
        try {
            String json = read(in);
            return LayoutSanitizer.sanitize(LayoutCodec.parse(json)).layout;
        } catch (IOException ex) {
            throw new IllegalStateException("default-layout.json cannot be read", ex);
        } finally {
            try {
                in.close();
            } catch (IOException ignored) {
                // already returning or throwing
            }
        }
    }

    private Stored parseStored(String raw, String label) {
        try {
            LayoutSanitizer.Result result = LayoutSanitizer.sanitize(LayoutCodec.parse(raw));
            if (!result.ok()) {
                log.warn("Stored portal SLA layout ({}) is invalid", label);
                return Stored.corrupt();
            }
            return Stored.ok(result.layout);
        } catch (JsonSyntaxException ex) {
            log.warn("Stored portal SLA layout ({}) is not valid JSON", label);
            return Stored.corrupt();
        }
    }

    private PluginSettings settings() {
        return settingsFactory.createSettingsForKey(PortalBrandingService.PLUGIN_KEY);
    }

    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int read;
        while ((read = in.read(buffer)) >= 0) {
            out.write(buffer, 0, read);
        }
        return new String(out.toByteArray(), "UTF-8");
    }

    public static final class Stored {
        public final PortalSlaLayout layout;
        public final boolean corrupt;

        private Stored(PortalSlaLayout layout, boolean corrupt) {
            this.layout = layout;
            this.corrupt = corrupt;
        }

        static Stored missing() {
            return new Stored(null, false);
        }

        static Stored corrupt() {
            return new Stored(null, true);
        }

        static Stored ok(PortalSlaLayout layout) {
            return new Stored(layout, false);
        }
    }
}
