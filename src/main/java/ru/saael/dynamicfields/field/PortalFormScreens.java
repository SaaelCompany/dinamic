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
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Puts each question on the screens that already show its «Динамические поля» field,
 * directly after that field. Screens that do not show the main field do not receive
 * the questions, and questions left there earlier are taken off.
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
        List<String> allQuestions = new ArrayList<String>();
        for (int i = 0; i < groups.size(); i++) {
            HostedQuestions group = groups.get(i);
            if (group == null) {
                continue;
            }
            for (int q = 0; q < group.getQuestionIds().size(); q++) {
                String id = group.getQuestionIds().get(q);
                if (!allQuestions.contains(id)) {
                    allQuestions.add(id);
                }
            }
        }
        if (allQuestions.isEmpty()) {
            return;
        }
        Collection<FieldScreen> screens;
        try {
            screens = fieldScreenManager.getFieldScreens();
        } catch (RuntimeException e) {
            log.warn("Cannot list issue screens for question fields", e);
            return;
        }
        if (screens == null) {
            return;
        }
        for (FieldScreen screen : screens) {
            if (screen == null) {
                continue;
            }
            try {
                align(screen, groups, allQuestions);
            } catch (RuntimeException e) {
                log.warn("Cannot place question fields on screen {}", screen.getName(), e);
            }
        }
    }

    private void align(FieldScreen screen, List<HostedQuestions> groups, List<String> allQuestions) {
        Set<String> keep = new HashSet<String>();
        List<HostedQuestions> here = new ArrayList<HostedQuestions>();
        for (int i = 0; i < groups.size(); i++) {
            HostedQuestions group = groups.get(i);
            if (group == null || group.getParentId().isEmpty() || group.getQuestionIds().isEmpty()) {
                continue;
            }
            if (!screen.containsField(group.getParentId())) {
                continue;
            }
            here.add(group);
            keep.addAll(group.getQuestionIds());
        }
        for (int i = 0; i < allQuestions.size(); i++) {
            String id = allQuestions.get(i);
            if (keep.contains(id) || !screen.containsField(id)) {
                continue;
            }
            screen.removeFieldScreenLayoutItem(id);
            log.info("Removed {} from screen {} because its main field is not on that screen", id, screen.getName());
        }
        for (int i = 0; i < here.size(); i++) {
            HostedQuestions group = here.get(i);
            placeAfter(screen, group.getParentId(), group.getQuestionIds());
        }
    }

    private void placeAfter(FieldScreen screen, String parentId, List<String> questions) {
        FieldScreenTab hostTab = tabWith(screen, parentId);
        if (hostTab == null) {
            return;
        }
        boolean elsewhere = false;
        List<FieldScreenTab> tabs = screen.getTabs();
        if (tabs != null) {
            for (int t = 0; t < tabs.size(); t++) {
                FieldScreenTab tab = tabs.get(t);
                if (tab == null || tab == hostTab) {
                    continue;
                }
                for (int q = 0; q < questions.size(); q++) {
                    if (tab.isContainsField(questions.get(q))) {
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

    private static FieldScreenTab tabWith(FieldScreen screen, String fieldId) {
        List<FieldScreenTab> tabs = screen.getTabs();
        if (tabs == null) {
            return null;
        }
        for (int i = 0; i < tabs.size(); i++) {
            FieldScreenTab tab = tabs.get(i);
            if (tab != null && tab.isContainsField(fieldId)) {
                return tab;
            }
        }
        return null;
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
