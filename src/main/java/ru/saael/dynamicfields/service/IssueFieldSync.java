package ru.saael.dynamicfields.service;

import com.atlassian.event.api.EventPublisher;
import com.atlassian.jira.event.issue.IssueEvent;
import com.atlassian.jira.event.type.EventDispatchOption;
import com.atlassian.jira.exception.RemoveException;
import com.atlassian.jira.issue.CustomFieldManager;
import com.atlassian.jira.issue.Issue;
import com.atlassian.jira.issue.IssueManager;
import com.atlassian.jira.issue.context.GlobalIssueContext;
import com.atlassian.jira.issue.context.JiraContextNode;
import com.atlassian.jira.issue.customfields.CustomFieldSearcher;
import com.atlassian.jira.issue.customfields.CustomFieldType;
import com.atlassian.jira.issue.customfields.manager.OptionsManager;
import com.atlassian.jira.issue.customfields.option.Option;
import com.atlassian.jira.issue.customfields.option.Options;
import com.atlassian.jira.issue.fields.CustomField;
import com.atlassian.jira.issue.fields.config.FieldConfig;
import com.atlassian.jira.issue.fields.config.FieldConfigScheme;
import com.atlassian.jira.issue.fields.FieldManager;
import com.atlassian.jira.issue.index.IssueIndexingService;
import com.atlassian.jira.issue.issuetype.IssueType;
import com.atlassian.jira.issue.priority.Priority;
import com.atlassian.jira.ofbiz.OfBizDelegator;
import com.atlassian.jira.user.ApplicationUser;
import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import org.ofbiz.core.entity.GenericEntityException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import ru.saael.dynamicfields.field.PortalFormScreens;
import ru.saael.dynamicfields.model.FormBlock;
import ru.saael.dynamicfields.model.FormField;
import ru.saael.dynamicfields.model.RulesConfig;

import org.ofbiz.core.entity.GenericValue;

import javax.inject.Inject;
import javax.inject.Named;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collection;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Turns each portal question into a Jira field of the same kind, named after the question,
 * copies the customer's answer into that field, and deletes the Jira field
 * when the question is removed from the saved form.
 * A field that already existed in Jira is never created again and never deleted.
 */
@Named
public class IssueFieldSync {

    private static final Logger log = LoggerFactory.getLogger(IssueFieldSync.class);

    private static final String SYSTEM = "com.atlassian.jira.plugin.system.customfieldtypes:";

    static final String TEXT_TYPE = SYSTEM + "textfield";
    static final String TYPE_KEY = SYSTEM + "textarea";
    static final String DATE_TYPE = SYSTEM + "datepicker";
    static final String DATETIME_TYPE = SYSTEM + "datetime";
    static final String NUMBER_TYPE = SYSTEM + "float";
    static final String URL_TYPE = SYSTEM + "url";
    static final String SELECT_TYPE = SYSTEM + "select";
    static final String RADIO_TYPE = SYSTEM + "radiobuttons";
    static final String MULTI_TYPE = SYSTEM + "multiselect";
    static final String CHECKBOX_TYPE = SYSTEM + "multicheckboxes";

    static final String SEARCHER_KEY = SYSTEM + "textsearcher";
    static final String DATE_SEARCHER = SYSTEM + "daterange";
    static final String DATETIME_SEARCHER = SYSTEM + "datetimerange";
    static final String NUMBER_SEARCHER = SYSTEM + "exactnumber";
    static final String URL_SEARCHER = SYSTEM + "exacttextsearcher";
    static final String CHECKBOX_SEARCHER = SYSTEM + "multiselectsearcher";

    private final CustomFieldManager customFieldManager;
    private final OptionsManager optionsManager;
    private final FieldManager fieldManager;
    private final IssueManager issueManager;
    private final IssueIndexingService indexingService;
    private final EventPublisher eventPublisher;
    private final OfBizDelegator ofBizDelegator;

    @Inject
    public IssueFieldSync(@ComponentImport CustomFieldManager customFieldManager,
                          @ComponentImport OptionsManager optionsManager,
                          @ComponentImport FieldManager fieldManager,
                          @ComponentImport IssueManager issueManager,
                          @ComponentImport IssueIndexingService indexingService,
                          @ComponentImport EventPublisher eventPublisher,
                          @ComponentImport OfBizDelegator ofBizDelegator) {
        this.customFieldManager = customFieldManager;
        this.optionsManager = optionsManager;
        this.fieldManager = fieldManager;
        this.issueManager = issueManager;
        this.indexingService = indexingService;
        this.eventPublisher = eventPublisher;
        this.ofBizDelegator = ofBizDelegator;
    }

    /**
     * Creates or renames the Jira field for every question, stores its id on the question,
     * then removes Jira fields whose questions are no longer in the form.
     */
    public void ensureFields(RulesConfig config) throws InvalidRulesException {
        if (customFieldManager.getCustomFieldType(TYPE_KEY) == null) {
            throw new InvalidRulesException(Collections.singletonList(
                    "Jira text field type is not available, so the questions cannot become issue fields"));
        }
        separateDuplicateNames();
        List<String> errors = new ArrayList<String>();
        Set<String> reserved = new HashSet<String>();
        if (config != null && config.getBlocks() != null) {
            for (int b = 0; b < config.getBlocks().size(); b++) {
                FormBlock block = config.getBlocks().get(b);
                if (block == null || block.getFields() == null) {
                    continue;
                }
                for (int i = 0; i < block.getFields().size(); i++) {
                    FormField field = block.getFields().get(i);
                    if (field == null || field.getId() == null || field.getId().trim().isEmpty()) {
                        continue;
                    }
                    if (field.getPortalFieldId() != null && field.getPortalFieldId().trim().length() > 0) {
                        continue;
                    }
                    try {
                        bind(block.getId(), field, reserved);
                    } catch (GenericEntityException e) {
                        errors.add("Cannot create the Jira field for \"" + display(field) + "\": " + e.getMessage());
                    } catch (RuntimeException e) {
                        errors.add("Cannot create the Jira field for \"" + display(field) + "\": " + e.getMessage());
                    }
                }
            }
        }
        if (!errors.isEmpty()) {
            throw new InvalidRulesException(errors);
        }
        removeGoneFields(config, errors);
        customFieldManager.refresh();
        fieldManager.refresh();
        if (!errors.isEmpty()) {
            throw new InvalidRulesException(errors);
        }
    }

    /**
     * Deletes textarea fields this plugin created for questions that are not in {@code config}.
     * A field is ours when its description is {@code sdf:blockId:fieldId}. Other custom fields stay.
     */
    private void removeGoneFields(RulesConfig config, List<String> errors) {
        if (config == null || config.getBlocks() == null) {
            return;
        }
        Set<String> kept = keptMarkers(config);
        Set<String> existingIds = existingFieldIds(config);
        List<CustomField> existing = customFieldManager.getCustomFieldObjects();
        if (existing == null || existing.isEmpty()) {
            return;
        }
        List<CustomField> snapshot = new ArrayList<CustomField>(existing);
        for (int i = 0; i < snapshot.size(); i++) {
            CustomField candidate = snapshot.get(i);
            if (candidate == null || existingIds.contains(candidate.getId())) {
                continue;
            }
            if (!ownedByPlugin(candidate) || !orphan(candidate.getDescription(), kept)) {
                continue;
            }
            try {
                customFieldManager.removeCustomField(candidate);
                log.info("Removed Jira field {} ({}) because its portal question was deleted",
                        candidate.getId(), candidate.getName());
            } catch (RemoveException e) {
                errors.add(deleteError(candidate, e.getMessage()));
            } catch (RuntimeException e) {
                errors.add(deleteError(candidate, e.getMessage()));
            }
        }
    }

    private static boolean ownedByPlugin(CustomField field) {
        if (field.getDescription() == null || !field.getDescription().startsWith("sdf:")) {
            return false;
        }
        if (field.getCustomFieldType() == null || field.getCustomFieldType().getKey() == null) {
            return false;
        }
        return pluginType(field.getCustomFieldType().getKey());
    }

    private static String deleteError(CustomField field, String message) {
        String name = field.getName() == null || field.getName().trim().isEmpty() ? field.getId() : field.getName();
        return "Cannot delete the Jira field \"" + name + "\": " + message;
    }

    /**
     * Markers of questions that must keep their Jira field. A blank question id was never bound.
     */
    static Set<String> keptMarkers(RulesConfig config) {
        Set<String> kept = new HashSet<String>();
        if (config == null || config.getBlocks() == null) {
            return kept;
        }
        for (int b = 0; b < config.getBlocks().size(); b++) {
            FormBlock block = config.getBlocks().get(b);
            if (block == null || block.getFields() == null) {
                continue;
            }
            for (int i = 0; i < block.getFields().size(); i++) {
                FormField field = block.getFields().get(i);
                if (field == null || field.getId() == null || field.getId().trim().isEmpty()) {
                    continue;
                }
                kept.add(marker(block.getId(), field.getId()));
            }
        }
        return kept;
    }

    /**
     * Jira fields placed on the canvas as existing fields. Removing the node must not delete them.
     * Only a field this plugin created, marked {@code sdf:blockId:fieldId}, can be removed.
     */
    static Set<String> existingFieldIds(RulesConfig config) {
        Set<String> ids = new HashSet<String>();
        if (config == null || config.getBlocks() == null) {
            return ids;
        }
        for (int b = 0; b < config.getBlocks().size(); b++) {
            FormBlock block = config.getBlocks().get(b);
            if (block == null || block.getFields() == null) {
                continue;
            }
            for (int i = 0; i < block.getFields().size(); i++) {
                FormField field = block.getFields().get(i);
                if (field == null || field.getPortalFieldId() == null) {
                    continue;
                }
                String id = field.getPortalFieldId().trim();
                if (!id.isEmpty()) {
                    ids.add(id);
                }
            }
        }
        return ids;
    }

    /**
     * True when {@code description} is a marker of a question that is no longer saved.
     * Descriptions this plugin did not write are never orphans.
     */
    static boolean orphan(String description, Set<String> kept) {
        if (description == null || !description.startsWith("sdf:")) {
            return false;
        }
        return kept == null || !kept.contains(description);
    }

    /**
     * Writes each answer into its Jira field and publishes an issue-updated event
     * so an automation rule can see the values.
     */
    public void writeAnswers(Issue issue, RulesConfig form, Map<String, Map<String, List<String>>> blocks, ApplicationUser user) {
        if (issue == null || form == null || form.getBlocks() == null) {
            return;
        }
        boolean changed = false;
        for (int b = 0; b < form.getBlocks().size(); b++) {
            FormBlock block = form.getBlocks().get(b);
            if (block == null || block.getFields() == null) {
                continue;
            }
            Map<String, List<String>> values = blocks == null || block.getId() == null ? null : blocks.get(block.getId());
            for (int i = 0; i < block.getFields().size(); i++) {
                FormField field = block.getFields().get(i);
                if (field == null) {
                    continue;
                }
                CustomField customField = locate(block.getId(), field);
                if (customField == null) {
                    continue;
                }
                List<String> selected = values == null ? null : values.get(field.getId());
                try {
                    if (!writeStored(customField, field, issue, selected)) {
                        continue;
                    }
                    changed = true;
                } catch (RuntimeException e) {
                    log.warn("Cannot write portal answer into {} on {}", customField.getId(), issue.getKey(), e);
                }
            }
        }
        if (!changed) {
            return;
        }
        Issue fresh = issueManager.getIssueObject(issue.getId());
        if (fresh == null) {
            fresh = issue;
        }
        try {
            indexingService.reIndex(fresh);
        } catch (RuntimeException e) {
            log.warn("Cannot reindex {} after portal answers", issue.getKey(), e);
        } catch (com.atlassian.jira.issue.index.IndexException e) {
            log.warn("Cannot reindex {} after portal answers", issue.getKey(), e);
        }
        try {
            Map<String, Object> params = new HashMap<String, Object>();
            eventPublisher.publish(new IssueEvent(
                    fresh, params, user, EventDispatchOption.ISSUE_UPDATED.getEventTypeId(), false));
        } catch (RuntimeException e) {
            log.warn("Cannot publish an update for {} after portal answers", issue.getKey(), e);
        }
    }

    private void bind(String blockId, FormField field, Set<String> reserved) throws GenericEntityException {
        String wanted = fieldTypeKey(field.getType());
        CustomField current = locate(blockId, field);
        CustomFieldType type = customFieldManager.getCustomFieldType(wanted);
        String searcherKey = searcherKeyFor(field.getType());
        if (type == null) {
            type = customFieldManager.getCustomFieldType(TYPE_KEY);
            searcherKey = SEARCHER_KEY;
            wanted = TYPE_KEY;
        }
        Map<Long, List<String>> carried = null;
        if (current != null && !sameType(current, wanted)) {
            if (keepStoredType(typeKey(current), wanted)) {
                log.info("Keeping {} for \"{}\" so the stored text stays", current.getId(), display(field));
            } else {
                Map<Long, List<String>> snapshot = snapshotValues(current);
                if (snapshot == null || !canMove(field.getType(), snapshot, field.getOptions())) {
                    log.warn("Keeping {} for \"{}\" so existing answers are not lost", current.getId(), display(field));
                } else {
                    try {
                        customFieldManager.removeCustomField(current);
                        log.info("Replacing {} with {} and moving {} stored answer(s) for \"{}\"",
                                current.getId(), wanted, Integer.valueOf(snapshot.size()), display(field));
                        carried = snapshot;
                        current = null;
                        customFieldManager.refresh();
                    } catch (RemoveException e) {
                        log.warn("Cannot replace {}: {}", current.getId(), e.getMessage());
                    }
                }
            }
        }
        CustomFieldSearcher searcher = customFieldManager.getCustomFieldSearcher(searcherKey);
        if (searcher == null && type != null) {
            searcher = customFieldManager.getDefaultSearcher(type);
        }
        if (current != null && !sameType(current, wanted)) {
            type = current.getCustomFieldType();
            CustomFieldSearcher kept = type == null ? null : customFieldManager.getDefaultSearcher(type);
            if (kept != null) {
                searcher = kept;
            }
        }
        if (type == null || searcher == null) {
            throw new GenericEntityException("Jira field type is not available");
        }
        Set<String> taken = new HashSet<String>(reserved);
        List<CustomField> existing = customFieldManager.getCustomFieldObjects();
        if (existing != null) {
            for (int i = 0; i < existing.size(); i++) {
                CustomField other = existing.get(i);
                if (other == null || other.getName() == null) {
                    continue;
                }
                if (current != null && current.getId().equals(other.getId())) {
                    continue;
                }
                taken.add(other.getName().trim().toLowerCase());
            }
        }
        List<StoredName> stored = readStored();
        addNames(taken, stored, current == null ? null : current.getIdAsLong());
        String description = marker(blockId, field.getId());
        if (current == null) {
            Long existingId = lowestIdForMarker(stored, description);
            if (existingId != null) {
                current = customFieldManager.getCustomFieldObject(existingId);
                if (current == null) {
                    customFieldManager.refresh();
                    current = customFieldManager.getCustomFieldObject(existingId);
                }
                if (current == null) {
                    throw new GenericEntityException(
                            "Jira already has a field for this question (id " + existingId
                                    + "). It was not created again.");
                }
                if (current.getName() != null) {
                    taken.remove(current.getName().trim().toLowerCase());
                }
            }
        }
        String name = fieldName(field.getIssueName(), field.getLabel(), field.getId(), taken);
        if (taken.contains(name.toLowerCase())) {
            throw new GenericEntityException(
                    "The name \"" + name + "\" is already used by another Jira field");
        }
        reserved.add(name.toLowerCase());
        if (current == null) {
            List<JiraContextNode> contexts = Collections.singletonList(GlobalIssueContext.getInstance());
            List<IssueType> issueTypes = new ArrayList<IssueType>();
            issueTypes.add(null);
            try {
                current = customFieldManager.createCustomField(name, description, type, searcher, contexts, issueTypes);
            } catch (GenericEntityException e) {
                current = recoverCreated(description);
                if (current == null) {
                    throw e;
                }
            } catch (RuntimeException e) {
                current = recoverCreated(description);
                if (current == null) {
                    throw e;
                }
            }
            log.info("Created Jira field {} ({}) for portal question {}", current.getId(), name, field.getId());
        } else if (!name.equals(current.getName()) || !description.equals(current.getDescription())) {
            customFieldManager.updateCustomField(current.getIdAsLong(), name, description, searcher);
            log.info("Renamed Jira field {} to {}", current.getId(), name);
        }
        field.setJiraFieldId(current.getId());
        if (options(field.getType()) && optionField(current)) {
            syncOptions(current, field.getOptions());
        }
        if (carried != null) {
            restore(current, field, carried);
        }
    }

    /**
     * A text question that already lives in a text or text-area field stays there.
     * Replacing it would drop the answers already stored on requests.
     */
    static boolean keepStoredType(String current, String wanted) {
        return textFamily(current) && textFamily(wanted);
    }

    static boolean textFamily(String typeKey) {
        return TEXT_TYPE.equals(typeKey) || TYPE_KEY.equals(typeKey);
    }

    /**
     * @return {@code false} when a stored answer cannot be written into the new field type
     */
    static boolean canMove(String questionType, Map<Long, List<String>> snapshot, List<String> options) {
        if (snapshot == null) {
            return false;
        }
        for (List<String> stored : snapshot.values()) {
            if (movedValues(questionType, stored, options) == null) {
                return false;
            }
        }
        return true;
    }

    /**
     * Values to write into the new field. {@code null} means at least one stored answer does not fit.
     */
    static List<String> movedValues(String questionType, List<String> stored, List<String> options) {
        List<String> source = stored == null ? new ArrayList<String>() : stored;
        if (FormField.DATE.equals(questionType)) {
            return parses(source, true, false, false) ? source : null;
        }
        if (FormField.DATETIME.equals(questionType)) {
            return parses(source, false, true, false) ? source : null;
        }
        if (FormField.NUMBER.equals(questionType)) {
            return parses(source, false, false, true) ? source : null;
        }
        if (FormField.URL.equals(questionType)) {
            for (int i = 0; i < source.size(); i++) {
                String text = source.get(i) == null ? "" : source.get(i).trim();
                if (!text.isEmpty() && !looksLikeUrl(text)) {
                    return null;
                }
            }
            return source;
        }
        if (options(questionType)) {
            return optionPieces(questionType, source, options);
        }
        return source;
    }

    private static boolean parses(List<String> source, boolean date, boolean dateTime, boolean number) {
        for (int i = 0; i < source.size(); i++) {
            String text = source.get(i) == null ? "" : source.get(i).trim();
            if (text.isEmpty()) {
                continue;
            }
            try {
                if (date) {
                    parseDate(text);
                } else if (dateTime) {
                    parseDateTime(text);
                } else if (number) {
                    parseNumber(text);
                }
            } catch (RuntimeException e) {
                return false;
            }
        }
        return true;
    }

    private static boolean looksLikeUrl(String value) {
        String text = value.toLowerCase();
        return text.startsWith("http://") || text.startsWith("https://") || text.startsWith("mailto:");
    }

    private static List<String> optionPieces(String questionType, List<String> stored, List<String> options) {
        Set<String> allowed = new HashSet<String>();
        if (options != null) {
            for (int i = 0; i < options.size(); i++) {
                String text = optionText(options.get(i));
                if (!text.isEmpty()) {
                    allowed.add(text);
                }
            }
        }
        List<String> out = new ArrayList<String>();
        for (int i = 0; i < stored.size(); i++) {
            String text = optionText(stored.get(i));
            if (text.isEmpty()) {
                continue;
            }
            if (allowed.contains(text)) {
                if (!out.contains(text)) {
                    out.add(text);
                }
                continue;
            }
            if (!checks(questionType) || text.indexOf(", ") < 0) {
                return null;
            }
            String[] parts = text.split(", ");
            for (int p = 0; p < parts.length; p++) {
                String part = optionText(parts[p]);
                if (part.isEmpty() || !allowed.contains(part)) {
                    return null;
                }
                if (!out.contains(part)) {
                    out.add(part);
                }
            }
        }
        return out;
    }

    private static String optionText(String value) {
        String text = value == null ? "" : value.trim();
        if (text.length() > 255) {
            text = text.substring(0, 255);
        }
        return text;
    }

    private Map<Long, List<String>> snapshotValues(CustomField field) {
        if (field == null || field.getIdAsLong() == null || ofBizDelegator == null) {
            return null;
        }
        try {
            Map<String, Object> where = new HashMap<String, Object>();
            where.put("customfield", field.getIdAsLong());
            List<GenericValue> rows = ofBizDelegator.findByAnd("CustomFieldValue", where);
            Set<Long> issueIds = new LinkedHashSet<Long>();
            if (rows != null) {
                for (int i = 0; i < rows.size(); i++) {
                    GenericValue row = rows.get(i);
                    Long issueId = row == null ? null : row.getLong("issue");
                    if (issueId != null) {
                        issueIds.add(issueId);
                    }
                }
            }
            Map<Long, List<String>> snapshot = new LinkedHashMap<Long, List<String>>();
            for (Long issueId : issueIds) {
                Issue issue = issueManager.getIssueObject(issueId);
                if (issue == null) {
                    continue;
                }
                List<String> texts = textsOf(field.getValue(issue));
                if (!texts.isEmpty()) {
                    snapshot.put(issueId, texts);
                }
            }
            return snapshot;
        } catch (RuntimeException e) {
            log.warn("Cannot read stored answers of {}", field.getId(), e);
            return null;
        }
    }

    private void restore(CustomField field, FormField question, Map<Long, List<String>> snapshot) {
        for (Map.Entry<Long, List<String>> entry : snapshot.entrySet()) {
            Issue issue = issueManager.getIssueObject(entry.getKey());
            if (issue == null) {
                continue;
            }
            List<String> values = movedValues(question.getType(), entry.getValue(), question.getOptions());
            if (values == null) {
                continue;
            }
            try {
                writeStored(field, question, issue, values);
                indexingService.reIndex(issue);
            } catch (RuntimeException e) {
                log.warn("Cannot move an answer of {} onto {}", field.getId(), issue.getKey(), e);
            } catch (com.atlassian.jira.issue.index.IndexException e) {
                log.warn("Cannot reindex {} after moving {}", issue.getKey(), field.getId(), e);
            }
        }
    }

    /**
     * Values of an existing Jira field that a condition on the canvas can see.
     */
    public Map<String, List<String>> portalAnswers(Issue issue, RulesConfig form) {
        Map<String, List<String>> values = new LinkedHashMap<String, List<String>>();
        if (issue == null) {
            return values;
        }
        Set<String> ids = RequiredAnswers.portalIds(form);
        for (String id : ids) {
            values.put(id, readIssueField(issue, id));
        }
        return values;
    }

    private List<String> readIssueField(Issue issue, String fieldId) {
        CustomField customField = customFieldManager.getCustomFieldObject(fieldId);
        if (customField != null) {
            return textsOf(customField.getValue(issue));
        }
        if ("priority".equals(fieldId)) {
            Priority priority = issue.getPriority();
            if (priority != null && priority.getName() != null) {
                return Collections.singletonList(priority.getName());
            }
        }
        return Collections.emptyList();
    }

    static List<String> textsOf(Object value) {
        List<String> out = new ArrayList<String>();
        collectTexts(value, out);
        return out;
    }

    private static void collectTexts(Object value, List<String> out) {
        if (value == null) {
            return;
        }
        if (value instanceof Option) {
            String text = ((Option) value).getValue();
            if (text != null && text.trim().length() > 0) {
                out.add(text.trim());
            }
            return;
        }
        if (value instanceof Collection) {
            for (Object item : (Collection<?>) value) {
                collectTexts(item, out);
            }
            return;
        }
        if (value instanceof Map) {
            for (Object item : ((Map<?, ?>) value).values()) {
                collectTexts(item, out);
            }
            return;
        }
        if (value instanceof Date) {
            out.add(formatDate((Date) value));
            return;
        }
        if (value instanceof Number) {
            out.add(plainNumber((Number) value));
            return;
        }
        String text = String.valueOf(value).trim();
        if (!text.isEmpty()) {
            out.add(text);
        }
    }

    private static String formatDate(Date date) {
        Calendar calendar = Calendar.getInstance();
        calendar.setTime(date);
        String day = String.format("%04d-%02d-%02d",
                Integer.valueOf(calendar.get(Calendar.YEAR)),
                Integer.valueOf(calendar.get(Calendar.MONTH) + 1),
                Integer.valueOf(calendar.get(Calendar.DAY_OF_MONTH)));
        int hour = calendar.get(Calendar.HOUR_OF_DAY);
        int minute = calendar.get(Calendar.MINUTE);
        int second = calendar.get(Calendar.SECOND);
        if (hour == 0 && minute == 0 && second == 0) {
            return day;
        }
        return day + String.format("T%02d:%02d", Integer.valueOf(hour), Integer.valueOf(minute));
    }

    private static String plainNumber(Number number) {
        double value = number.doubleValue();
        if (!Double.isInfinite(value) && value == Math.rint(value)) {
            return String.valueOf(number.longValue());
        }
        return String.valueOf(value);
    }

    private boolean writeStored(CustomField customField, FormField field, Issue issue, List<String> selected) {
        if (options(field.getType()) && optionField(customField)) {
            if (multiField(customField)) {
                if (sameChoices(customField, issue, selected)) {
                    return false;
                }
                updateChoices(customField, issue, selected);
            } else if (sameSingle(customField, issue, selected)) {
                return false;
            } else {
                updateSingle(customField, issue, selected);
            }
        } else {
            Object next = scalar(customField, selected);
            if (sameObject(customField, issue, next)) {
                return false;
            }
            updateObject(customField, issue, next);
        }
        return true;
    }

    private static String typeKey(CustomField field) {
        if (field == null || field.getCustomFieldType() == null) {
            return "";
        }
        return field.getCustomFieldType().getKey() == null ? "" : field.getCustomFieldType().getKey();
    }

    /**
     * Questions of each «Динамические поля» field, in form order, plus existing Jira
     * fields placed on that canvas. Screen placement keeps every one of them only on
     * the screens that already show the main field. System fields such as summary are
     * left where Jira put them.
     */
    public List<PortalFormScreens.HostedQuestions> hostedQuestions(RulesConfig config) {
        List<PortalFormScreens.HostedQuestions> groups = new ArrayList<PortalFormScreens.HostedQuestions>();
        if (config == null || config.getBlocks() == null) {
            return groups;
        }
        for (int b = 0; b < config.getBlocks().size(); b++) {
            FormBlock block = config.getBlocks().get(b);
            if (block == null || block.getFields() == null) {
                continue;
            }
            Map<String, String> located = new HashMap<String, String>();
            for (int i = 0; i < block.getFields().size(); i++) {
                FormField field = block.getFields().get(i);
                if (field == null || field.getId() == null || field.getId().trim().isEmpty()) {
                    continue;
                }
                if (field.getPortalFieldId() != null && field.getPortalFieldId().trim().length() > 0) {
                    continue;
                }
                CustomField customField = locate(block.getId(), field);
                if (customField != null && customField.getId() != null) {
                    located.put(field.getId(), customField.getId());
                }
            }
            List<String> ids = hostedIds(block, located);
            if (!ids.isEmpty()) {
                groups.add(new PortalFormScreens.HostedQuestions(parentFieldId(block), ids));
            }
        }
        return groups;
    }

    /**
     * Jira ids that follow the block's main field onto its screens.
     * {@code located} maps a plugin question id to the custom field created for it.
     * An existing field is included by its own id. The main field itself is not included,
     * and neither is a system field.
     */
    static List<String> hostedIds(FormBlock block, Map<String, String> located) {
        List<String> ids = new ArrayList<String>();
        if (block == null || block.getFields() == null) {
            return ids;
        }
        String parent = parentFieldId(block);
        Map<String, String> found = located == null ? new HashMap<String, String>() : located;
        for (int i = 0; i < block.getFields().size(); i++) {
            FormField field = block.getFields().get(i);
            if (field == null) {
                continue;
            }
            String portalId = field.getPortalFieldId() == null ? "" : field.getPortalFieldId().trim();
            if (!portalId.isEmpty()) {
                addHosted(ids, parent, portalId);
                continue;
            }
            if (field.getId() == null) {
                continue;
            }
            addHosted(ids, parent, found.get(field.getId()));
        }
        return ids;
    }

    private static void addHosted(List<String> ids, String parent, String raw) {
        if (raw == null) {
            return;
        }
        String id = raw.trim();
        if (!customFieldId(id) || id.equals(parent) || ids.contains(id)) {
            return;
        }
        ids.add(id);
    }

    /**
     * The «Динамические поля» field that owns the block.
     * When the saved id is missing, a block id {@code f10123} is {@code customfield_10123}.
     */
    static String parentFieldId(FormBlock block) {
        if (block == null) {
            return "";
        }
        String id = block.getCustomFieldId() == null ? "" : block.getCustomFieldId().trim();
        if (customFieldId(id)) {
            return id;
        }
        String blockId = block.getId() == null ? "" : block.getId().trim();
        if (blockId.startsWith("f")) {
            String recovered = "customfield_" + blockId.substring(1);
            if (customFieldId(recovered)) {
                return recovered;
            }
        }
        return "";
    }

    static boolean customFieldId(String id) {
        if (id == null || !id.startsWith("customfield_")) {
            return false;
        }
        String tail = id.substring("customfield_".length());
        if (tail.isEmpty()) {
            return false;
        }
        for (int i = 0; i < tail.length(); i++) {
            char ch = tail.charAt(i);
            if (ch < '0' || ch > '9') {
                return false;
            }
        }
        return true;
    }

    static boolean checks(String questionType) {
        return FormField.CHECKBOX.equals(questionType) || FormField.MULTISELECT.equals(questionType);
    }

    static boolean options(String questionType) {
        return checks(questionType) || FormField.SELECT.equals(questionType) || FormField.RADIO.equals(questionType);
    }

    /**
     * Jira custom field type for a question. Time has no field of its own in Jira, so it is a text field.
     * An unknown type stays a text area, which is what older versions of this plugin created.
     */
    static String fieldTypeKey(String questionType) {
        if (FormField.TEXT.equals(questionType) || FormField.TIME.equals(questionType)) {
            return TEXT_TYPE;
        }
        if (FormField.DATE.equals(questionType)) {
            return DATE_TYPE;
        }
        if (FormField.DATETIME.equals(questionType)) {
            return DATETIME_TYPE;
        }
        if (FormField.NUMBER.equals(questionType)) {
            return NUMBER_TYPE;
        }
        if (FormField.URL.equals(questionType)) {
            return URL_TYPE;
        }
        if (FormField.SELECT.equals(questionType)) {
            return SELECT_TYPE;
        }
        if (FormField.RADIO.equals(questionType)) {
            return RADIO_TYPE;
        }
        if (FormField.MULTISELECT.equals(questionType)) {
            return MULTI_TYPE;
        }
        if (FormField.CHECKBOX.equals(questionType)) {
            return CHECKBOX_TYPE;
        }
        return TYPE_KEY;
    }

    static String searcherKeyFor(String questionType) {
        String type = fieldTypeKey(questionType);
        if (DATE_TYPE.equals(type)) {
            return DATE_SEARCHER;
        }
        if (DATETIME_TYPE.equals(type)) {
            return DATETIME_SEARCHER;
        }
        if (NUMBER_TYPE.equals(type)) {
            return NUMBER_SEARCHER;
        }
        if (URL_TYPE.equals(type)) {
            return URL_SEARCHER;
        }
        if (SELECT_TYPE.equals(type) || RADIO_TYPE.equals(type) || MULTI_TYPE.equals(type) || CHECKBOX_TYPE.equals(type)) {
            return CHECKBOX_SEARCHER;
        }
        return SEARCHER_KEY;
    }

    /**
     * Types this plugin creates. A Jira field is removed only when its description is an {@code sdf:}
     * marker and its type is one of these. Any other field, including one placed on the canvas as an
     * existing field, stays.
     */
    static boolean pluginType(String typeKey) {
        return TEXT_TYPE.equals(typeKey) || TYPE_KEY.equals(typeKey)
                || DATE_TYPE.equals(typeKey) || DATETIME_TYPE.equals(typeKey)
                || NUMBER_TYPE.equals(typeKey) || URL_TYPE.equals(typeKey)
                || SELECT_TYPE.equals(typeKey) || RADIO_TYPE.equals(typeKey)
                || MULTI_TYPE.equals(typeKey) || CHECKBOX_TYPE.equals(typeKey);
    }

    private static boolean sameType(CustomField field, String typeKey) {
        return field != null && field.getCustomFieldType() != null && typeKey.equals(field.getCustomFieldType().getKey());
    }

    private static boolean optionField(CustomField field) {
        return sameType(field, SELECT_TYPE) || sameType(field, RADIO_TYPE)
                || sameType(field, MULTI_TYPE) || sameType(field, CHECKBOX_TYPE);
    }

    private static boolean multiField(CustomField field) {
        return sameType(field, MULTI_TYPE) || sameType(field, CHECKBOX_TYPE);
    }

    private void syncOptions(CustomField field, List<String> wanted) {
        FieldConfig config = onlyConfig(field);
        if (config == null || wanted == null) {
            return;
        }
        Options options = optionsManager.getOptions(config);
        if (options == null) {
            return;
        }
        List<String> keep = new ArrayList<String>();
        for (int i = 0; i < wanted.size(); i++) {
            String value = optionText(wanted.get(i));
            if (!value.isEmpty() && !keep.contains(value)) {
                keep.add(value);
            }
        }
        for (int i = 0; i < keep.size(); i++) {
            String value = keep.get(i);
            Option option = findOption(options, value);
            if (option == null) {
                optionsManager.createOption(config, null, Long.valueOf(i), value);
            } else {
                if (Boolean.TRUE.equals(option.getDisabled())) {
                    optionsManager.enableOption(option);
                }
                if (option.getSequence() == null || option.getSequence().longValue() != i) {
                    option.setSequence(Long.valueOf(i));
                    option.store();
                }
            }
        }
        options = optionsManager.getOptions(config);
        if (options == null) {
            return;
        }
        List<Option> existing = options.getRootOptions();
        if (existing == null) {
            return;
        }
        for (int i = 0; i < existing.size(); i++) {
            Option option = existing.get(i);
            if (option == null || option.getValue() == null) {
                continue;
            }
            if (!keep.contains(option.getValue()) && !Boolean.TRUE.equals(option.getDisabled())) {
                optionsManager.disableOption(option);
            }
        }
    }

    private static Option findOption(Options options, String value) {
        Option found = options.getOptionForValue(value, null);
        if (found != null) {
            return found;
        }
        List<Option> existing = options.getRootOptions();
        if (existing == null) {
            return null;
        }
        for (int i = 0; i < existing.size(); i++) {
            Option option = existing.get(i);
            if (option != null && value.equals(option.getValue())) {
                return option;
            }
        }
        return null;
    }

    private void updateChoices(CustomField field, Issue issue, List<String> values) {
        FieldConfig config = field.getRelevantConfig(issue);
        if (config == null) {
            config = onlyConfig(field);
        }
        if (config == null) {
            return;
        }
        Options options = optionsManager.getOptions(config);
        if (options == null) {
            return;
        }
        Collection<Option> selected = new ArrayList<Option>();
        if (values != null) {
            for (int i = 0; i < values.size(); i++) {
                String text = values.get(i) == null ? "" : values.get(i).trim();
                if (text.isEmpty()) {
                    continue;
                }
                Option option = options.getOptionForValue(text, null);
                if (option != null && !selected.contains(option)) {
                    selected.add(option);
                }
            }
        }
        field.getCustomFieldType().updateValue(field, issue, selected);
    }

    private void updateSingle(CustomField field, Issue issue, List<String> values) {
        FieldConfig config = field.getRelevantConfig(issue);
        if (config == null) {
            config = onlyConfig(field);
        }
        if (config == null) {
            return;
        }
        Options options = optionsManager.getOptions(config);
        if (options == null) {
            return;
        }
        Option selected = null;
        String wanted = firstValue(values);
        if (!wanted.isEmpty()) {
            selected = options.getOptionForValue(wanted, null);
            if (selected == null) {
                throw new IllegalArgumentException(wanted);
            }
        }
        field.getCustomFieldType().updateValue(field, issue, selected);
    }

    private boolean sameSingle(CustomField field, Issue issue, List<String> values) {
        String wanted = firstValue(values);
        Object current = field.getValue(issue);
        String have = "";
        if (current instanceof Option) {
            have = ((Option) current).getValue() == null ? "" : ((Option) current).getValue();
        } else if (current != null) {
            have = String.valueOf(current).trim();
        }
        return have.equals(wanted);
    }

    private boolean sameChoices(CustomField field, Issue issue, List<String> values) {
        Set<String> wanted = new HashSet<String>();
        if (values != null) {
            for (int i = 0; i < values.size(); i++) {
                if (values.get(i) != null && values.get(i).trim().length() > 0) {
                    wanted.add(values.get(i).trim());
                }
            }
        }
        Set<String> have = new HashSet<String>();
        Object current = field.getValue(issue);
        if (current instanceof Collection) {
            Collection<?> items = (Collection<?>) current;
            for (Object item : items) {
                if (item instanceof Option) {
                    have.add(((Option) item).getValue());
                } else if (item != null) {
                    have.add(String.valueOf(item));
                }
            }
        }
        return have.equals(wanted);
    }

    private static FieldConfig onlyConfig(CustomField field) {
        List<FieldConfigScheme> schemes = field.getConfigurationSchemes();
        if (schemes == null) {
            return null;
        }
        for (int i = 0; i < schemes.size(); i++) {
            FieldConfig config = schemes.get(i).getOneAndOnlyConfig();
            if (config != null) {
                return config;
            }
        }
        return null;
    }

    private CustomField locate(String blockId, FormField field) {
        String expected = marker(blockId, field.getId());
        if (field.getJiraFieldId() != null && field.getJiraFieldId().trim().length() > 0) {
            CustomField byId = customFieldManager.getCustomFieldObject(field.getJiraFieldId().trim());
            if (byId != null && expected.equals(byId.getDescription())) {
                return byId;
            }
        }
        if (field.getId() == null) {
            return null;
        }
        List<CustomField> all = customFieldManager.getCustomFieldObjects();
        for (int i = 0; i < all.size(); i++) {
            CustomField candidate = all.get(i);
            if (candidate != null && expected.equals(candidate.getDescription())) {
                return candidate;
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private static void updateObject(CustomField customField, Issue issue, Object value) {
        CustomFieldType type = customField.getCustomFieldType();
        type.updateValue(customField, issue, value);
    }

    /**
     * Value stored in Jira for a text, number, date, date-time, link, or time question.
     * A date field receives a {@link Date}, a number field a {@link Double}, and the rest a string.
     * Time is a string because Jira has no time custom field.
     */
    static Object scalar(CustomField customField, List<String> values) {
        String actual = customField == null || customField.getCustomFieldType() == null
                ? "" : customField.getCustomFieldType().getKey();
        if (DATE_TYPE.equals(actual)) {
            return stamp(parseDate(firstValue(values)));
        }
        if (DATETIME_TYPE.equals(actual)) {
            return stamp(parseDateTime(firstValue(values)));
        }
        if (NUMBER_TYPE.equals(actual)) {
            return parseNumber(firstValue(values));
        }
        if (URL_TYPE.equals(actual)) {
            return normalizeUrl(text(values));
        }
        return text(values);
    }

    /** A bare host becomes https://. Script and data addresses are dropped. */
    static String normalizeUrl(String raw) {
        if (raw == null) {
            return null;
        }
        String text = raw.trim();
        if (text.isEmpty()) {
            return null;
        }
        String lower = text.toLowerCase();
        if (lower.startsWith("javascript:") || lower.startsWith("data:") || lower.startsWith("vbscript:")) {
            return null;
        }
        if (lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("mailto:")) {
            return text;
        }
        if (text.indexOf(' ') >= 0 || text.indexOf('.') < 0) {
            return text;
        }
        return "https://" + text;
    }

    static Date parseDate(String raw) {
        String text = raw == null ? "" : raw.trim();
        if (text.isEmpty()) {
            return null;
        }
        String day = dayOf(text);
        if (day == null) {
            throw new IllegalArgumentException(text);
        }
        return at(day, 0, 0, 0);
    }

    static Date parseDateTime(String raw) {
        String text = raw == null ? "" : raw.trim();
        if (text.isEmpty()) {
            return null;
        }
        String day = dayOf(text);
        int[] time = timeOf(text);
        if (day == null || time == null) {
            throw new IllegalArgumentException(text);
        }
        return at(day, time[0], time[1], time[2]);
    }

    /** Jira stores a date custom field as a timestamp. */
    private static Timestamp stamp(Date value) {
        return value == null ? null : new Timestamp(value.getTime());
    }

    /**
     * Calendar day in {@code yyyy-MM-dd}. Accepts the ISO value the portal stores
     * and the day the picker shows, for example {@code 19/дек/26} or {@code 19.12.2026}.
     */
    static String dayOf(String raw) {
        String text = raw == null ? "" : raw.trim();
        if (text.length() >= 10 && text.charAt(4) == '-' && text.charAt(7) == '-'
                && digits(text, 0, 4) && digits(text, 5, 7) && digits(text, 8, 10)) {
            return text.substring(0, 10);
        }
        int slash = text.indexOf('/');
        int dot = text.indexOf('.');
        if (slash > 0 && (dot < 0 || slash < dot)) {
            return namedOrNumericDay(text, '/');
        }
        if (dot > 0) {
            return namedOrNumericDay(text, '.');
        }
        return null;
    }

    private static String namedOrNumericDay(String text, char separator) {
        int first = text.indexOf(separator);
        int second = text.indexOf(separator, first + 1);
        if (first <= 0 || second <= first + 1) {
            return null;
        }
        String dayText = text.substring(0, first);
        String monthText = text.substring(first + 1, second);
        int yearEnd = second + 1;
        while (yearEnd < text.length() && text.charAt(yearEnd) >= '0' && text.charAt(yearEnd) <= '9') {
            yearEnd++;
        }
        if (!digits(dayText, 0, dayText.length()) || yearEnd == second + 1) {
            return null;
        }
        int day = Integer.parseInt(dayText);
        int month = monthNumber(monthText);
        int year = Integer.parseInt(text.substring(second + 1, yearEnd));
        if (year < 100) {
            year += 2000;
        }
        if (month < 1 || day < 1 || day > 31 || year < 1000) {
            return null;
        }
        return String.format("%04d-%02d-%02d", Integer.valueOf(year), Integer.valueOf(month), Integer.valueOf(day));
    }

    private static int monthNumber(String raw) {
        String text = raw == null ? "" : raw.trim().toLowerCase();
        if (text.isEmpty()) {
            return -1;
        }
        if (digits(text, 0, text.length())) {
            return Integer.parseInt(text);
        }
        String[][] names = {
                {"янв", "января", "jan", "january"},
                {"фев", "февраля", "feb", "february"},
                {"мар", "марта", "mar", "march"},
                {"апр", "апреля", "apr", "april"},
                {"мая", "май", "may"},
                {"июн", "июня", "jun", "june"},
                {"июл", "июля", "jul", "july"},
                {"авг", "августа", "aug", "august"},
                {"сен", "сентября", "sep", "september"},
                {"окт", "октября", "oct", "october"},
                {"ноя", "ноября", "nov", "november"},
                {"дек", "декабря", "dec", "december"}
        };
        for (int i = 0; i < names.length; i++) {
            for (int n = 0; n < names[i].length; n++) {
                if (names[i][n].equals(text)) {
                    return i + 1;
                }
            }
        }
        return -1;
    }

    /** Hour, minute and second. {@code null} when the text has no clock time. */
    static int[] timeOf(String raw) {
        String text = raw == null ? "" : raw.trim();
        for (int i = 0; i < text.length(); i++) {
            if (text.charAt(i) != ':' || i < 1 || i + 2 >= text.length()) {
                continue;
            }
            int start = i - 1;
            if (start > 0 && text.charAt(start - 1) >= '0' && text.charAt(start - 1) <= '9') {
                start--;
            }
            if (!digits(text, start, i) || !digits(text, i + 1, i + 3)) {
                continue;
            }
            int hour = Integer.parseInt(text.substring(start, i));
            int minute = Integer.parseInt(text.substring(i + 1, i + 3));
            int second = 0;
            if (i + 5 < text.length() && text.charAt(i + 3) == ':' && digits(text, i + 4, i + 6)) {
                second = Integer.parseInt(text.substring(i + 4, i + 6));
            }
            if (hour > 23 || minute > 59 || second > 59) {
                return null;
            }
            return new int[] {hour, minute, second};
        }
        return null;
    }

    private static boolean digits(String text, int from, int to) {
        if (text == null || from < 0 || to > text.length() || from >= to) {
            return false;
        }
        for (int i = from; i < to; i++) {
            char c = text.charAt(i);
            if (c < '0' || c > '9') {
                return false;
            }
        }
        return true;
    }

    static Double parseNumber(String raw) {
        String text = raw == null ? "" : raw.trim().replace(',', '.');
        if (text.isEmpty()) {
            return null;
        }
        return Double.valueOf(text);
    }

    private static Date at(String day, int hour, int minute, int second) {
        Calendar calendar = Calendar.getInstance();
        calendar.setLenient(false);
        calendar.set(Calendar.YEAR, Integer.parseInt(day.substring(0, 4)));
        calendar.set(Calendar.MONTH, Integer.parseInt(day.substring(5, 7)) - 1);
        calendar.set(Calendar.DAY_OF_MONTH, Integer.parseInt(day.substring(8, 10)));
        calendar.set(Calendar.HOUR_OF_DAY, hour);
        calendar.set(Calendar.MINUTE, minute);
        calendar.set(Calendar.SECOND, second);
        calendar.set(Calendar.MILLISECOND, 0);
        return calendar.getTime();
    }

    private static boolean sameObject(CustomField customField, Issue issue, Object next) {
        Object current = customField.getValue(issue);
        if (next instanceof Date && current instanceof Date) {
            return ((Date) next).getTime() == ((Date) current).getTime();
        }
        if (next instanceof Number && current instanceof Number) {
            return Double.compare(((Number) next).doubleValue(), ((Number) current).doubleValue()) == 0;
        }
        if (next == null) {
            return current == null || textOf(current).isEmpty();
        }
        return textOf(current).equals(textOf(next));
    }

    private static String firstValue(List<String> values) {
        if (values == null) {
            return "";
        }
        for (int i = 0; i < values.size(); i++) {
            if (values.get(i) != null && values.get(i).trim().length() > 0) {
                return values.get(i).trim();
            }
        }
        return "";
    }

    private static String text(List<String> values) {
        if (values == null || values.isEmpty()) {
            return null;
        }
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < values.size(); i++) {
            String item = values.get(i) == null ? "" : values.get(i).trim();
            if (item.isEmpty()) {
                continue;
            }
            if (out.length() > 0) {
                out.append(", ");
            }
            out.append(item);
        }
        return out.length() == 0 ? null : out.toString();
    }

    private static String textOf(Object value) {
        if (value == null) {
            return "";
        }
        return String.valueOf(value).trim();
    }

    private static String display(FormField field) {
        String named = fieldName(field.getIssueName(), field.getLabel(), field.getId(), null);
        return named == null || named.trim().isEmpty() ? field.getId() : named;
    }

    static String marker(String blockId, String fieldId) {
        String block = blockId == null || blockId.trim().isEmpty() ? "block" : blockId.trim();
        String field = fieldId == null ? "" : fieldId.trim();
        return "sdf:" + block + ":" + field;
    }

    /**
     * Name shown in the automation field list. A custom name wins, then the question, then the id.
     * A repeated name gets a numeric suffix. The result is never a name already in {@code takenLower}.
     */
    static String fieldName(String issueName, String label, String id, Set<String> takenLower) {
        String base = firstText(issueName, label, id);
        if (base.isEmpty()) {
            base = "portal";
        }
        if (base.length() > 240) {
            base = base.substring(0, 240);
        }
        String name = base;
        int n = 2;
        while (takenLower != null && takenLower.contains(name.toLowerCase())) {
            name = withSuffix(base, " " + n);
            n++;
            if (n > 500) {
                String tail = " " + (id == null || id.trim().isEmpty() ? "field" : id.trim());
                name = withSuffix(base, tail);
                int extra = 2;
                while (takenLower.contains(name.toLowerCase()) && extra < 1000) {
                    name = withSuffix(base, tail + " " + extra);
                    extra++;
                }
                break;
            }
        }
        return name;
    }

    private static String withSuffix(String base, String suffix) {
        int room = 255 - suffix.length();
        if (room < 1) {
            room = 1;
        }
        String stem = base.length() > room ? base.substring(0, room) : base;
        String name = stem + suffix;
        if (name.length() > 255) {
            name = name.substring(0, 255);
        }
        return name;
    }

    /**
     * One row of the customfield table. Used to see a name that the field cache skipped.
     */
    static final class StoredName {
        final Long id;
        final String name;
        final String description;
        final GenericValue row;

        StoredName(Long id, String name, String description) {
            this(id, name, description, null);
        }

        StoredName(Long id, String name, String description, GenericValue row) {
            this.id = id;
            this.name = name;
            this.description = description;
            this.row = row;
        }
    }

    /**
     * True when this plugin field shares its name with another row.
     * A field this plugin did not create is never renamed. When the other row is also ours,
     * the oldest id keeps the name and the rest are renamed.
     */
    static boolean renameBecauseShared(StoredName row, List<StoredName> all) {
        if (row == null || row.id == null || row.description == null || !row.description.startsWith("sdf:")) {
            return false;
        }
        if (row.name == null || row.name.trim().isEmpty() || all == null) {
            return false;
        }
        String key = row.name.trim().toLowerCase();
        long lowest = Long.MAX_VALUE;
        boolean shared = false;
        boolean blockedByOther = false;
        for (int i = 0; i < all.size(); i++) {
            StoredName other = all.get(i);
            if (other == null || other.id == null || other.name == null) {
                continue;
            }
            if (!key.equals(other.name.trim().toLowerCase())) {
                continue;
            }
            if (other.id.longValue() < lowest) {
                lowest = other.id.longValue();
            }
            if (other.id.equals(row.id)) {
                continue;
            }
            shared = true;
            if (other.description == null || !other.description.startsWith("sdf:")) {
                blockedByOther = true;
            }
        }
        if (!shared) {
            return false;
        }
        if (blockedByOther) {
            return true;
        }
        return row.id.longValue() != lowest;
    }

    /** Lowest custom field id whose description is exactly {@code marker}. */
    static Long lowestIdForMarker(List<StoredName> rows, String marker) {
        if (rows == null || marker == null) {
            return null;
        }
        Long found = null;
        for (int i = 0; i < rows.size(); i++) {
            StoredName row = rows.get(i);
            if (row == null || row.id == null || !marker.equals(row.description)) {
                continue;
            }
            if (found == null || row.id.longValue() < found.longValue()) {
                found = row.id;
            }
        }
        return found;
    }

    /** Adds stored field names, except the field that is being renamed. */
    static void addNames(Set<String> taken, List<StoredName> rows, Long exceptId) {
        if (taken == null || rows == null) {
            return;
        }
        for (int i = 0; i < rows.size(); i++) {
            StoredName row = rows.get(i);
            if (row == null || row.name == null || row.name.trim().isEmpty()) {
                continue;
            }
            if (exceptId != null && exceptId.equals(row.id)) {
                continue;
            }
            taken.add(row.name.trim().toLowerCase());
        }
    }

    /**
     * Two custom fields with the same name make Jira fail to open the field list.
     * A field this plugin created is renamed so the name is unique again. Other fields stay.
     */
    private void separateDuplicateNames() {
        List<StoredName> stored = readStored();
        if (stored.isEmpty()) {
            return;
        }
        Set<String> taken = new HashSet<String>();
        addNames(taken, stored, null);
        boolean changed = false;
        for (int i = 0; i < stored.size(); i++) {
            StoredName row = stored.get(i);
            if (!renameBecauseShared(row, stored)) {
                continue;
            }
            String next = fieldName(row.name, null, "cf" + row.id, taken);
            if (next.equalsIgnoreCase(row.name.trim())) {
                next = fieldName(row.name + " " + row.id, null, "cf" + row.id, taken);
            }
            try {
                if (!renameStored(row, next)) {
                    continue;
                }
                taken.add(next.toLowerCase());
                changed = true;
                log.info("Renamed duplicate Jira field {} from \"{}\" to \"{}\"", row.id, row.name, next);
            } catch (RuntimeException e) {
                log.warn("Cannot rename duplicate field {}", row.id, e);
            }
        }
        if (changed) {
            customFieldManager.refresh();
        }
    }

    private boolean renameStored(StoredName row, String next) {
        try {
            CustomField loaded = customFieldManager.getCustomFieldObject(row.id);
            CustomFieldSearcher searcher = loaded == null ? null : loaded.getCustomFieldSearcher();
            if (loaded != null && searcher != null) {
                customFieldManager.updateCustomField(row.id, next, row.description, searcher);
                return true;
            }
        } catch (RuntimeException e) {
            log.warn("Cannot rename {} through the field manager", row.id, e);
        }
        if (row.row == null || ofBizDelegator == null) {
            return false;
        }
        row.row.setString("cfname", next);
        ofBizDelegator.store(row.row);
        return true;
    }

    private CustomField recoverCreated(String description) {
        try {
            customFieldManager.refresh();
        } catch (RuntimeException e) {
            log.warn("Cannot refresh fields after a failed create", e);
        }
        Long id = lowestIdForMarker(readStored(), description);
        if (id == null) {
            return null;
        }
        return customFieldManager.getCustomFieldObject(id);
    }

    private List<StoredName> readStored() {
        List<StoredName> out = new ArrayList<StoredName>();
        if (ofBizDelegator == null) {
            return out;
        }
        try {
            List<GenericValue> rows = ofBizDelegator.findAll("CustomField");
            if (rows == null) {
                return out;
            }
            for (int i = 0; i < rows.size(); i++) {
                GenericValue row = rows.get(i);
                if (row == null) {
                    continue;
                }
                out.add(new StoredName(row.getLong("id"), row.getString("cfname"), row.getString("description"), row));
            }
        } catch (RuntimeException e) {
            log.warn("Cannot read custom field names", e);
        }
        return out;
    }

    private static String firstText(String... parts) {
        if (parts == null) {
            return "";
        }
        for (int i = 0; i < parts.length; i++) {
            if (parts[i] != null && parts[i].trim().length() > 0) {
                return parts[i].trim();
            }
        }
        return "";
    }
}
