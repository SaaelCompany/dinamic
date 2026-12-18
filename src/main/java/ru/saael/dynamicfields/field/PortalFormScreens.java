package ru.saael.dynamicfields.field;

import com.atlassian.jira.issue.fields.screen.FieldScreen;
import com.atlassian.jira.issue.fields.screen.FieldScreenLayoutItem;
import com.atlassian.jira.issue.fields.screen.FieldScreenManager;
import com.atlassian.jira.issue.fields.screen.FieldScreenTab;
import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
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

    @Inject
    public PortalFormScreens(@ComponentImport FieldScreenManager fieldScreenManager) {
        this.fieldScreenManager = fieldScreenManager;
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
        if (groups == null || groups.isEmpty() || fieldScreenManager == null) {
            return;
        }
        try {
            fieldScreenManager.refresh();
        } catch (RuntimeException e) {
            log.warn("Cannot refresh issue screens", e);
        }
        Map<String, Set<Long>> shared = sharedScreens(groups);
        for (int i = 0; i < groups.size(); i++) {
            HostedQuestions group = groups.get(i);
            if (group == null || group.getParentId().isEmpty() || group.getQuestionIds().isEmpty()) {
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
        }
        for (int i = 0; i < hostTabs.size(); i++) {
            placeAfter(hostTabs.get(i), parentId, questions);
        }
    }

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
            if (indexOf(tab, fieldId) < 0) {
                continue;
            }
            found.add(tab);
        }
        return found;
    }

    private void placeAfter(FieldScreenTab hostTab, String parentId, List<String> questions) {
        if (hostTab == null || indexOf(hostTab, parentId) < 0) {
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
            hostTab.addFieldScreenLayoutItem(questions.get(q), at + 1 + q);
        }
        log.info("Placed {} question field(s) after {} on screen {}",
                Integer.valueOf(questions.size()), parentId, screen.getName());
    }

    private static void removeField(FieldScreenTab tab, String fieldId) {
        if (tab == null || fieldId == null) {
            return;
        }
        List<FieldScreenLayoutItem> items = tab.getFieldScreenLayoutItems();
        if (items == null) {
            return;
        }
        for (int i = items.size() - 1; i >= 0; i--) {
            FieldScreenLayoutItem item = items.get(i);
            if (item != null && fieldId.equals(item.getFieldId())) {
                tab.removeFieldScreenLayoutItem(i);
            }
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

    private static List<String> idsOf(FieldScreenTab tab) {
        List<String> ids = new ArrayList<String>();
        List<FieldScreenLayoutItem> items = tab.getFieldScreenLayoutItems();
        if (items == null) {
            return ids;
        }
        for (int i = 0; i < items.size(); i++) {
            FieldScreenLayoutItem item = items.get(i);
            ids.add(item == null ? null : item.getFieldId());
        }
        return ids;
    }

    private static int indexOf(FieldScreenTab tab, String fieldId) {
        List<FieldScreenLayoutItem> items = tab.getFieldScreenLayoutItems();
        if (items == null) {
            return -1;
        }
        for (int i = 0; i < items.size(); i++) {
            FieldScreenLayoutItem item = items.get(i);
            if (item != null && fieldId.equals(item.getFieldId())) {
                return i;
            }
        }
        return -1;
    }
}
