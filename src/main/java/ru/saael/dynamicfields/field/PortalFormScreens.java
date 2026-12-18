package ru.saael.dynamicfields.field;

import com.atlassian.jira.issue.fields.CustomField;
import com.atlassian.jira.issue.fields.screen.FieldScreenManager;
import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.inject.Inject;
import javax.inject.Named;
import java.util.List;

/**
 * Question fields exist so automation can read the answer. They are not put on
 * create, edit or view screens. A field this plugin placed on a screen earlier
 * is taken off, so it does not stay on every screen of every project.
 * The «Динамические поля» field itself is left where the administrator put it.
 */
@Named
public class PortalFormScreens {

    private static final Logger log = LoggerFactory.getLogger(PortalFormScreens.class);

    private final FieldScreenManager fieldScreenManager;

    @Inject
    public PortalFormScreens(@ComponentImport FieldScreenManager fieldScreenManager) {
        this.fieldScreenManager = fieldScreenManager;
    }

    /**
     * Takes each question field off every issue screen.
     */
    public void clearQuestionScreens(List<CustomField> fields) {
        if (fields == null || fields.isEmpty() || fieldScreenManager == null) {
            return;
        }
        for (int i = 0; i < fields.size(); i++) {
            CustomField field = fields.get(i);
            if (field == null || field.getDescription() == null || !field.getDescription().startsWith("sdf:")) {
                continue;
            }
            try {
                fieldScreenManager.removeFieldScreenItems(field.getId());
            } catch (RuntimeException e) {
                log.warn("Cannot take {} off issue screens", field.getId(), e);
            }
        }
    }
}
