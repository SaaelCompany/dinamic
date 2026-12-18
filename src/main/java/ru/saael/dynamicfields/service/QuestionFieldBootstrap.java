package ru.saael.dynamicfields.service;

import com.atlassian.plugin.spring.scanner.annotation.export.ExportAsService;
import com.atlassian.sal.api.lifecycle.LifecycleAware;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import ru.saael.dynamicfields.field.PortalFormScreens;
import ru.saael.dynamicfields.model.RulesConfig;

import javax.inject.Inject;
import javax.inject.Named;

/**
 * Creates the Jira field for every saved question when the plugin starts,
 * so a new request does not wait for another save in the builder.
 * Question fields are placed on the same screens as the field that owns them.
 * The work runs again when Jira finishes enabling the plugin, because the
 * screen list is not ready while this object is being constructed.
 */
@ExportAsService(LifecycleAware.class)
@Named
public class QuestionFieldBootstrap implements LifecycleAware {

    private static final Logger log = LoggerFactory.getLogger(QuestionFieldBootstrap.class);

    private final RulesService rulesService;
    private final PortalFormScreens portalFormScreens;

    @Inject
    public QuestionFieldBootstrap(RulesService rulesService, PortalFormScreens portalFormScreens) {
        this.rulesService = rulesService;
        this.portalFormScreens = portalFormScreens;
        prepare();
    }

    @Override
    public void onStart() {
        prepare();
    }

    @Override
    public void onStop() {
    }

    private synchronized void prepare() {
        try {
            if (portalFormScreens != null) {
                portalFormScreens.repairDuplicateItems();
            }
        } catch (RuntimeException e) {
            log.warn("Cannot remove duplicate screen fields", e);
        }
        try {
            RulesConfig config = rulesService.getConfig();
            if (config.fieldCount() == 0) {
                return;
            }
            // Saving writes the Jira field id onto each question and moves each
            // question onto the screens of its root field.
            rulesService.saveConfigJson(rulesService.toJson(config));
            log.info("Question fields now follow the screens of their root field");
        } catch (InvalidRulesException e) {
            log.warn("Cannot prepare question fields: {}", e.getMessage());
        } catch (RuntimeException e) {
            log.warn("Cannot prepare question fields", e);
        }
    }
}
