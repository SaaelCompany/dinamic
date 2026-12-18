package ru.saael.dynamicfields.field;

import com.atlassian.jira.issue.fields.screen.FieldScreen;
import com.atlassian.jira.issue.fields.screen.FieldScreenLayoutItem;
import com.atlassian.jira.issue.fields.screen.FieldScreenManager;
import com.atlassian.jira.issue.fields.screen.FieldScreenTab;
import com.atlassian.jira.ofbiz.OfBizDelegator;
import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import org.ofbiz.core.entity.GenericValue;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.inject.Inject;
import javax.inject.Named;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Puts each question, and each existing Jira field used on the canvas, on the screens
 * that already show its «Динамические поля» field, directly after that field.
 * Screens that do not show the main field lose those fields.
 * One existing field used by several blocks stays on every screen that holds one of those blocks.
 */
@Named
public class PortalFormScreens {

    private static final Logger log = LoggerFactory.getLogger(PortalFormScreens.class);

    private final FieldScreenManager fieldScreenManager;
    private final OfBizDelegator ofBizDelegator;

    @Inject
    public PortalFormScreens(@ComponentImport FieldScreenManager fieldScreenManager,
                             @ComponentImport OfBizDelegator ofBizDelegator) {
        this.fieldScreenManager = fieldScreenManager;
        this.ofBizDelegator = ofBizDelegator;
    }

    /**
     * Jira refuses to open a request form when one tab lists the same field twice.
     * A previous run could insert that second row. Drop the extra rows, then reload
     * the screen cache so the portal works without a Jira restart.
     */
    public void repairDuplicateItems() {
        if (ofBizDelegator == null) {
            return;
        }
        List<GenericValue> rows;
        try {
            rows = ofBizDelegator.findAll("FieldScreenLayoutItem");
        } catch (RuntimeException e) {
            log.warn("Cannot read screen layout items", e);
            return;
        }
        if (rows == null || rows.isEmpty()) {
            return;
        }
        Map<String, GenericValue> keep = new HashMap<String, GenericValue>();
        List<GenericValue> drop = new ArrayList<GenericValue>();
        for (int i = 0; i < rows.size(); i++) {
            GenericValue row = rows.get(i);
            if (row == null) {
                continue;
            }
            Long tabId = row.getLong("fieldscreentab");
            String fieldId = row.getString("fieldidentifier");
            if (tabId == null || fieldId == null || fieldId.isEmpty()) {
                continue;
            }
            String key = tabId.toString() + '\0' + fieldId;
            GenericValue previous = keep.get(key);
            if (previous == null) {
                keep.put(key, row);
                continue;
            }
            Long previousId = previous.getLong("id");
            Long id = row.getLong("id");
            if (id != null && (previousId == null || id.longValue() < previousId.longValue())) {
                drop.add(previous);
                keep.put(key, row);
            } else {
                drop.add(row);
            }
        }
        int removed = 0;
        for (int i = 0; i < drop.size(); i++) {
            GenericValue row = drop.get(i);
            try {
                ofBizDelegator.removeValue(row);
                removed++;
                log.info("Removed duplicate {} from screen tab {}", row.getString("fieldidentifier"), row.getLong("fieldscreentab"));
            } catch (RuntimeException e) {
                log.warn("Cannot remove duplicate {} from screen tab {}",
                        row.getString("fieldidentifier"), row.getLong("fieldscreentab"), e);
            }
        }
        if (removed > 0) {
            log.info("Removed {} duplicate screen field row(s)", Integer.valueOf(removed));
            refreshScreens();
        }
    }

    /**
     * Questions of one main field, in form order. {@code parentId} is the Jira id of
     * the «Динамические поля» field, for example {@code customfield_10138}.
     */
    public static final class HostedQuestions {
        private final String parentId;
        private final List<String> questionIds;

        public HostedQuestions(String parentId, List<String> questionIds) {
            this.parentId = parentId == null ? "" : parentId.trim();
            this.questionIds = new ArrayList<String>();
            if (questionIds == null) {
                return;
            }
            for (int i = 0; i < questionIds.size(); i++) {
                String id = questionIds.get(i);
                if (id == null || id.trim().isEmpty() || this.questionIds.contains(id)) {
                    continue;
                }
                this.questionIds.add(id.trim());
            }
        }

        public String getParentId() {
            return parentId;
        }

        public List<String> getQuestionIds() {
            return questionIds;
        }
    }

    public void placeOnHostScreens(List<HostedQuestions> groups) {
        repairDuplicateItems();
        if (groups == null || groups.isEmpty() || fieldScreenManager == null) {
            return;
        }
        refreshScreens();
        Map<String, Set<Long>> shared = sharedScreens(groups);
        for (int i = 0; i < groups.size(); i++) {
            HostedQuestions group = groups.get(i);
            if (group == null || group.getParentId().isEmpty() || group.getQuestionIds().isEmpty()) {
                if (group != null && group.getParentId().isEmpty() && !group.getQuestionIds().isEmpty()) {
                    log.warn("A block has question fields but no root field. Their screens were left unchanged.");
                }
                continue;
            }
            try {
                align(group, shared);
            } catch (RuntimeException e) {
                log.warn("Cannot place questions of {} on its screens", group.getParentId(), e);
            }
        }
    }

    /**
     * Screens that already hold each field's main field, read before anything is moved.
     * A field listed under two blocks keeps the screens of both.
     */
    private Map<String, Set<Long>> sharedScreens(List<HostedQuestions> groups) {
        Map<String, Set<Long>> shared = new HashMap<String, Set<Long>>();
        for (int i = 0; i < groups.size(); i++) {
            HostedQuestions group = groups.get(i);
            if (group == null || group.getParentId().isEmpty()) {
                continue;
            }
            Set<Long> screens = screenIds(tabsContaining(group.getParentId()));
            List<String> questions = group.getQuestionIds();
            for (int q = 0; q < questions.size(); q++) {
                String questionId = questions.get(q);
                Set<Long> bag = shared.get(questionId);
                if (bag == null) {
                    bag = new HashSet<Long>();
                    shared.put(questionId, bag);
                }
                bag.addAll(screens);
            }
        }
        return shared;
    }

    private static Set<Long> screenIds(List<FieldScreenTab> tabs) {
        Set<Long> screens = new HashSet<Long>();
        if (tabs == null) {
            return screens;
        }
        for (int i = 0; i < tabs.size(); i++) {
            Long screenId = screenId(tabs.get(i));
            if (screenId != null) {
                screens.add(screenId);
            }
        }
        return screens;
    }

    /**
     * Reads the screens of the main field the same way Jira lists them, puts the
     * questions on those screens, and takes the questions off every other screen.
     */
    private void align(HostedQuestions group, Map<String, Set<Long>> shared) {
        String parentId = group.getParentId();
        List<FieldScreenTab> hostTabs = tabsContaining(parentId);
        Set<Long> hostScreens = screenIds(hostTabs);
        List<String> questions = group.getQuestionIds();
        if (hostTabs.isEmpty()) {
            if (screensWereListed() && !anyScreenContains(parentId)) {
                for (int q = 0; q < questions.size(); q++) {
                    removeEverywhere(questions.get(q), parentId);
                }
            } else {
                log.warn("Could not read the screens of {}. Question screens were left unchanged.", parentId);
            }
            return;
        }
        int screenCount = hostScreens.isEmpty() ? hostTabs.size() : hostScreens.size();
        log.info("Root field {} is on {} screen(s). {} question field(s) follow those screens.",
                parentId, Integer.valueOf(screenCount), Integer.valueOf(questions.size()));
        for (int q = 0; q < questions.size(); q++) {
            String questionId = questions.get(q);
            Set<Long> allowed = shared == null ? null : shared.get(questionId);
            List<FieldScreenTab> present = tabsContaining(questionId);
            for (int t = 0; t < present.size(); t++) {
                FieldScreenTab tab = present.get(t);
                if (ScreenOrder.onAnyHost(screenId(tab), hostScreens, allowed)) {
                    continue;
                }
                removeField(tab, questionId);
                log.info("Removed {} from screen {} because {} is not on that screen",
                        questionId, screenName(tab), parentId);
            }
            removeFromOtherScreens(questionId, parentId, hostScreens, allowed);
        }
        for (int i = 0; i < hostTabs.size(); i++) {
            placeAfter(hostTabs.get(i), parentId, questions);
        }
    }

    /**
     * Tabs Jira stores for this field id. The lookup itself is the proof: a cached
     * layout list on the tab can be empty even when the field is on that tab.
     */
    private List<FieldScreenTab> tabsContaining(String fieldId) {
        List<FieldScreenTab> found = new ArrayList<FieldScreenTab>();
        if (fieldId == null || fieldId.isEmpty()) {
            return found;
        }
        Collection<FieldScreenTab> tabs;
        try {
            tabs = fieldScreenManager.getFieldScreenTabs(fieldId);
        } catch (RuntimeException e) {
            log.warn("Cannot list screens for {}", fieldId, e);
            return found;
        }
        if (tabs == null) {
            return found;
        }
        Set<Long> seen = new LinkedHashSet<Long>();
        for (FieldScreenTab tab : tabs) {
            if (tab == null || tab.getId() == null || !seen.add(tab.getId())) {
                continue;
            }
            found.add(tab);
        }
        return found;
    }

    private void removeFromOtherScreens(String questionId, String parentId, Set<Long> hostScreens, Set<Long> allowed) {
        Collection<FieldScreen> screens = allScreens();
        if (screens == null) {
            return;
        }
        for (FieldScreen screen : screens) {
            if (screen == null || ScreenOrder.onAnyHost(screen.getId(), hostScreens, allowed)) {
                continue;
            }
            try {
                if (!screen.containsField(questionId)) {
                    continue;
                }
                screen.removeFieldScreenLayoutItem(questionId);
                screen.store();
                log.info("Removed {} from screen {} because {} is not on that screen",
                        questionId, screen.getName(), parentId);
            } catch (RuntimeException e) {
                log.warn("Cannot remove {} from screen {}", questionId, screen.getName(), e);
            }
        }
    }

    private void removeEverywhere(String questionId, String parentId) {
        try {
            fieldScreenManager.removeFieldScreenItems(questionId);
            log.info("Removed {} from every screen because {} is not on a screen", questionId, parentId);
        } catch (RuntimeException e) {
            log.warn("Cannot remove {} from screens", questionId, e);
        }
    }

    private boolean screensWereListed() {
        Collection<FieldScreen> screens = allScreens();
        return screens != null && !screens.isEmpty();
    }

    private boolean anyScreenContains(String fieldId) {
        Collection<FieldScreen> screens = allScreens();
        if (screens == null) {
            return false;
        }
        for (FieldScreen screen : screens) {
            if (screen == null) {
                continue;
            }
            try {
                if (screen.containsField(fieldId)) {
                    return true;
                }
            } catch (RuntimeException e) {
                log.warn("Cannot read screen {}", screen.getName(), e);
            }
        }
        return false;
    }

    private Collection<FieldScreen> allScreens() {
        try {
            return fieldScreenManager.getFieldScreens();
        } catch (RuntimeException e) {
            log.warn("Cannot list issue screens", e);
            return null;
        }
    }

    private void placeAfter(FieldScreenTab hostTab, String parentId, List<String> questions) {
        if (hostTab == null) {
            return;
        }
        if (indexOf(hostTab, parentId) < 0) {
            log.warn("Root field {} is on a screen, but its position could not be read. Questions on that screen were left in place.", parentId);
            return;
        }
        FieldScreen screen = hostTab.getFieldScreen();
        if (screen == null) {
            return;
        }
        boolean elsewhere = false;
        List<FieldScreenTab> tabs = screen.getTabs();
        if (tabs != null) {
            for (int t = 0; t < tabs.size(); t++) {
                FieldScreenTab tab = tabs.get(t);
                if (tab == null || sameTab(tab, hostTab)) {
                    continue;
                }
                for (int q = 0; q < questions.size(); q++) {
                    if (indexOf(tab, questions.get(q)) >= 0) {
                        elsewhere = true;
                    }
                }
            }
        }
        List<String> current = idsOf(hostTab);
        List<String> desired = ScreenOrder.afterHost(current, parentId, questions);
        if (desired.equals(current) && !elsewhere) {
            return;
        }
        for (int q = 0; q < questions.size(); q++) {
            String id = questions.get(q);
            if (screen.containsField(id)) {
                screen.removeFieldScreenLayoutItem(id);
            }
        }
        int at = indexOf(hostTab, parentId);
        if (at < 0) {
            return;
        }
        for (int q = 0; q < questions.size(); q++) {
            String id = questions.get(q);
            if (storedOnTab(hostTab.getId(), id)) {
                continue;
            }
            hostTab.addFieldScreenLayoutItem(id, at + 1 + q);
        }
        try {
            screen.store();
        } catch (RuntimeException e) {
            log.warn("Cannot store screen {}", screen.getName(), e);
        }
        log.info("Placed {} question field(s) after {} on screen {}",
                Integer.valueOf(questions.size()), parentId, screen.getName());
    }

    private void removeField(FieldScreenTab tab, String fieldId) {
        if (tab == null || fieldId == null) {
            return;
        }
        List<FieldScreenLayoutItem> items = freshItems(tab);
        boolean removed = false;
        for (int i = items.size() - 1; i >= 0; i--) {
            FieldScreenLayoutItem item = items.get(i);
            if (item != null && fieldId.equals(item.getFieldId())) {
                fieldScreenManager.removeFieldScreenLayoutItem(item);
                removed = true;
            }
        }
        FieldScreen screen = tab.getFieldScreen();
        if (screen == null) {
            return;
        }
        try {
            if (!removed || screen.containsField(fieldId)) {
                screen.removeFieldScreenLayoutItem(fieldId);
            }
            screen.store();
        } catch (RuntimeException e) {
            log.warn("Cannot remove {} from screen {}", fieldId, screen.getName(), e);
        }
    }

    private List<FieldScreenLayoutItem> freshItems(FieldScreenTab tab) {
        if (tab == null) {
            return new ArrayList<FieldScreenLayoutItem>();
        }
        try {
            List<FieldScreenLayoutItem> loaded = fieldScreenManager.getFieldScreenLayoutItems(tab);
            if (loaded != null) {
                return loaded;
            }
        } catch (RuntimeException e) {
            log.warn("Cannot read fields on a screen tab", e);
        }
        try {
            List<FieldScreenLayoutItem> cached = tab.getFieldScreenLayoutItems();
            if (cached != null) {
                return cached;
            }
        } catch (RuntimeException e) {
            log.warn("Cannot read fields on a screen tab", e);
        }
        return new ArrayList<FieldScreenLayoutItem>();
    }

    private void refreshScreens() {
        if (fieldScreenManager == null) {
            return;
        }
        try {
            fieldScreenManager.refresh();
        } catch (RuntimeException e) {
            log.warn("Cannot refresh issue screens", e);
        }
    }

    private boolean storedOnTab(Long tabId, String fieldId) {
        if (ofBizDelegator == null || tabId == null || fieldId == null || fieldId.isEmpty()) {
            return false;
        }
        try {
            Map<String, Object> where = new HashMap<String, Object>();
            where.put("fieldscreentab", tabId);
            where.put("fieldidentifier", fieldId);
            List<GenericValue> rows = ofBizDelegator.findByAnd("FieldScreenLayoutItem", where);
            return rows != null && !rows.isEmpty();
        } catch (RuntimeException e) {
            log.warn("Cannot read screen layout for {}", fieldId, e);
            return false;
        }
    }

    private static boolean sameTab(FieldScreenTab left, FieldScreenTab right) {
        if (left == right) {
            return true;
        }
        return left.getId() != null && left.getId().equals(right.getId());
    }

    private static Long screenId(FieldScreenTab tab) {
        if (tab == null || tab.getFieldScreen() == null) {
            return null;
        }
        return tab.getFieldScreen().getId();
    }

    private static String screenName(FieldScreenTab tab) {
        if (tab == null || tab.getFieldScreen() == null || tab.getFieldScreen().getName() == null) {
            return "";
        }
        return tab.getFieldScreen().getName();
    }

    private List<String> idsOf(FieldScreenTab tab) {
        List<String> ids = new ArrayList<String>();
        List<FieldScreenLayoutItem> items = freshItems(tab);
        for (int i = 0; i < items.size(); i++) {
            FieldScreenLayoutItem item = items.get(i);
            ids.add(item == null ? null : item.getFieldId());
        }
        return ids;
    }

    private int indexOf(FieldScreenTab tab, String fieldId) {
        List<FieldScreenLayoutItem> items = freshItems(tab);
        for (int i = 0; i < items.size(); i++) {
            FieldScreenLayoutItem item = items.get(i);
            if (item != null && fieldId.equals(item.getFieldId())) {
                return i;
            }
        }
        return -1;
    }
}
