package ru.saael.dynamicfields.service;

import org.junit.Test;
import ru.saael.dynamicfields.model.FormBlock;
import ru.saael.dynamicfields.model.FormField;
import ru.saael.dynamicfields.model.RulesConfig;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

public class IssueFieldSyncTest {

    @Test
    public void questionNameBecomesTheJiraFieldName() {
        assertEquals("Специальность", IssueFieldSync.fieldName(null, "Специальность", "field5", new HashSet<String>()));
    }

    @Test
    public void blankQuestionUsesItsId() {
        assertEquals("field5", IssueFieldSync.fieldName(null, "  ", "field5", new HashSet<String>()));
    }

    @Test
    public void customIssueNameWinsOverTheQuestion() {
        assertEquals("Филиал", IssueFieldSync.fieldName("Филиал", "Специальность", "field5", new HashSet<String>()));
    }

    @Test
    public void blankIssueNameUsesTheQuestion() {
        assertEquals("Специальность", IssueFieldSync.fieldName("  ", "Специальность", "field5", new HashSet<String>()));
    }

    @Test
    public void duplicateNamesGetASuffix() {
        assertEquals("Специальность 2", IssueFieldSync.fieldName(
                null, "Специальность", "field9", new HashSet<String>(Arrays.asList("специальность"))));
    }

    @Test
    public void nextFreeSuffixIsUsedWhenTheFirstIsTaken() {
        Set<String> taken = new HashSet<String>(Arrays.asList("специальность", "специальность 2"));
        assertEquals("Специальность 3", IssueFieldSync.fieldName(null, "Специальность", "field9", taken));
    }

    @Test
    public void sharedPluginNameIsRenamedExceptTheOldestRow() {
        List<IssueFieldSync.StoredName> rows = new ArrayList<IssueFieldSync.StoredName>();
        rows.add(new IssueFieldSync.StoredName(Long.valueOf(10), "Телефон", null));
        rows.add(new IssueFieldSync.StoredName(Long.valueOf(20), "Телефон", "sdf:main:field1"));
        rows.add(new IssueFieldSync.StoredName(Long.valueOf(30), "Телефон", "sdf:main:field2"));
        assertFalse(IssueFieldSync.renameBecauseShared(rows.get(0), rows));
        assertTrue(IssueFieldSync.renameBecauseShared(rows.get(1), rows));
        assertTrue(IssueFieldSync.renameBecauseShared(rows.get(2), rows));
    }

    @Test
    public void uniquePluginNameStays() {
        List<IssueFieldSync.StoredName> rows = Collections.singletonList(
                new IssueFieldSync.StoredName(Long.valueOf(20), "Телефон", "sdf:main:field1"));
        assertFalse(IssueFieldSync.renameBecauseShared(rows.get(0), rows));
    }

    @Test
    public void pluginFieldYieldsWhenAJiraFieldAlreadyHasTheName() {
        List<IssueFieldSync.StoredName> rows = Arrays.asList(
                new IssueFieldSync.StoredName(Long.valueOf(10), "Телефон", "sdf:main:field1"),
                new IssueFieldSync.StoredName(Long.valueOf(20), "Телефон", null));
        assertTrue(IssueFieldSync.renameBecauseShared(rows.get(0), rows));
        assertFalse(IssueFieldSync.renameBecauseShared(rows.get(1), rows));
    }

    @Test
    public void olderPluginFieldKeepsTheNameWhenOnlyCopiesAreOurs() {
        List<IssueFieldSync.StoredName> rows = Arrays.asList(
                new IssueFieldSync.StoredName(Long.valueOf(10), "Телефон", "sdf:main:field1"),
                new IssueFieldSync.StoredName(Long.valueOf(30), "Телефон", "sdf:main:field2"));
        assertFalse(IssueFieldSync.renameBecauseShared(rows.get(0), rows));
        assertTrue(IssueFieldSync.renameBecauseShared(rows.get(1), rows));
    }

    @Test
    public void markerFindsTheOldestStoredField() {
        List<IssueFieldSync.StoredName> rows = Arrays.asList(
                new IssueFieldSync.StoredName(Long.valueOf(30), "Телефон 2", "sdf:main:field1"),
                new IssueFieldSync.StoredName(Long.valueOf(12), "Телефон", "sdf:main:field1"),
                new IssueFieldSync.StoredName(Long.valueOf(4), "Другое", "sdf:main:field2"));
        assertEquals(Long.valueOf(12), IssueFieldSync.lowestIdForMarker(rows, "sdf:main:field1"));
        assertNull(IssueFieldSync.lowestIdForMarker(rows, "sdf:missing"));
    }

    @Test
    public void storedNamesSkipTheFieldBeingRenamed() {
        Set<String> taken = new HashSet<String>();
        List<IssueFieldSync.StoredName> rows = Arrays.asList(
                new IssueFieldSync.StoredName(Long.valueOf(12), "Телефон", "sdf:main:field1"),
                new IssueFieldSync.StoredName(Long.valueOf(4), "Город", null));
        IssueFieldSync.addNames(taken, rows, Long.valueOf(12));
        assertFalse(taken.contains("телефон"));
        assertTrue(taken.contains("город"));
        assertEquals("Телефон", IssueFieldSync.fieldName(null, "Телефон", "field1", taken));
        assertEquals("Город 2", IssueFieldSync.fieldName(null, "Город", "field2", taken));
    }

    @Test
    public void sameQuestionIdInAnotherBlockIsADifferentField() {
        assertFalse(IssueFieldSync.marker("main", "field1").equals(IssueFieldSync.marker("block1", "field1")));
    }

    @Test
    public void questionStillInTheFormKeepsItsJiraField() {
        assertFalse(IssueFieldSync.orphan("sdf:main:field1", Collections.singleton("sdf:main:field1")));
    }

    @Test
    public void deletedQuestionIsRemovedFromJiraFields() {
        assertTrue(IssueFieldSync.orphan("sdf:main:field1", Collections.singleton("sdf:main:field2")));
        assertTrue(IssueFieldSync.orphan("sdf:main:field1", Collections.<String>emptySet()));
        assertTrue(IssueFieldSync.orphan("sdf:main:field1", null));
    }

    @Test
    public void fieldsThisPluginDidNotCreateStay() {
        Set<String> kept = Collections.emptySet();
        assertFalse(IssueFieldSync.orphan(null, kept));
        assertFalse(IssueFieldSync.orphan("", kept));
        assertFalse(IssueFieldSync.orphan("Организации", kept));
        assertFalse(IssueFieldSync.orphan("sdf", kept));
    }

    @Test
    public void keptMarkersIgnoreBlankQuestionsAndKeepTheRest() {
        RulesConfig config = new RulesConfig();
        FormBlock block = new FormBlock();
        block.setId("main");
        FormField kept = new FormField();
        kept.setId("field1");
        FormField blank = new FormField();
        blank.setId("  ");
        block.getFields().add(kept);
        block.getFields().add(blank);
        block.getFields().add(null);
        config.getBlocks().add(block);
        FormBlock other = new FormBlock();
        other.setId("block1");
        FormField sameId = new FormField();
        sameId.setId("field1");
        other.getFields().add(sameId);
        config.getBlocks().add(other);

        Set<String> markers = IssueFieldSync.keptMarkers(config);
        assertEquals(2, markers.size());
        assertTrue(markers.contains("sdf:main:field1"));
        assertTrue(markers.contains("sdf:block1:field1"));
        assertFalse(IssueFieldSync.orphan("sdf:main:field1", markers));
        assertTrue(IssueFieldSync.orphan("sdf:main:field9", markers));
    }

    @Test
    public void existingJiraFieldIsNotDeletedWithTheCanvasNode() {
        RulesConfig config = new RulesConfig();
        FormBlock block = new FormBlock();
        block.setId("main");
        FormField node = new FormField();
        node.setId("field1");
        node.setPortalFieldId("customfield_10100");
        block.getFields().add(node);
        config.getBlocks().add(block);

        Set<String> ids = IssueFieldSync.existingFieldIds(config);
        assertTrue(ids.contains("customfield_10100"));
        assertFalse(IssueFieldSync.orphan("Организации", IssueFieldSync.keptMarkers(config)));
        assertFalse(IssueFieldSync.orphan("customfield_10100", IssueFieldSync.keptMarkers(config)));

        node.setPortalFieldId(null);
        assertTrue(IssueFieldSync.existingFieldIds(config).isEmpty());
        assertTrue(IssueFieldSync.existingFieldIds(null).isEmpty());
    }

    @Test
    public void existingCustomFieldFollowsTheHostScreenWithTheQuestions() {
        FormBlock block = new FormBlock();
        block.setId("main");
        block.setCustomFieldId("customfield_10");
        FormField question = new FormField();
        question.setId("field1");
        FormField existing = new FormField();
        existing.setId("field2");
        existing.setPortalFieldId("customfield_20");
        FormField again = new FormField();
        again.setId("field3");
        again.setPortalFieldId("customfield_20");
        FormField system = new FormField();
        system.setId("field4");
        system.setPortalFieldId("summary");
        FormField root = new FormField();
        root.setId("field5");
        root.setPortalFieldId("customfield_10");
        FormField next = new FormField();
        next.setId("field6");
        block.getFields().add(question);
        block.getFields().add(existing);
        block.getFields().add(again);
        block.getFields().add(system);
        block.getFields().add(root);
        block.getFields().add(next);

        Map<String, String> located = new HashMap<String, String>();
        located.put("field1", "customfield_11");
        located.put("field6", "customfield_12");

        assertEquals(Arrays.asList("customfield_11", "customfield_20", "customfield_12"),
                IssueFieldSync.hostedIds(block, located));
        assertTrue(IssueFieldSync.hostedIds(null, null).isEmpty());
        assertFalse(IssueFieldSync.customFieldId("summary"));
        assertFalse(IssueFieldSync.customFieldId("customfield_"));
        assertTrue(IssueFieldSync.customFieldId("customfield_20"));
        assertEquals("customfield_10", IssueFieldSync.parentFieldId(block));
        block.setCustomFieldId("");
        block.setId("f10123");
        assertEquals("customfield_10123", IssueFieldSync.parentFieldId(block));
        block.setId("main");
        assertEquals("", IssueFieldSync.parentFieldId(block));
        assertEquals("", IssueFieldSync.parentFieldId(null));
    }

    @Test
    public void checkboxQuestionBecomesACheckboxField() {
        assertEquals(IssueFieldSync.CHECKBOX_TYPE, IssueFieldSync.fieldTypeKey("checkbox"));
        assertEquals(IssueFieldSync.MULTI_TYPE, IssueFieldSync.fieldTypeKey("multiselect"));
        assertEquals(IssueFieldSync.CHECKBOX_SEARCHER, IssueFieldSync.searcherKeyFor("checkbox"));
        assertTrue(IssueFieldSync.checks("checkbox"));
        assertTrue(IssueFieldSync.pluginType(IssueFieldSync.CHECKBOX_TYPE));
    }

    @Test
    public void eachQuestionBecomesTheMatchingJiraField() {
        assertEquals(IssueFieldSync.TEXT_TYPE, IssueFieldSync.fieldTypeKey("text"));
        assertEquals(IssueFieldSync.TEXT_TYPE, IssueFieldSync.fieldTypeKey("time"));
        assertEquals(IssueFieldSync.TYPE_KEY, IssueFieldSync.fieldTypeKey("textarea"));
        assertEquals(IssueFieldSync.DATE_TYPE, IssueFieldSync.fieldTypeKey("date"));
        assertEquals(IssueFieldSync.DATETIME_TYPE, IssueFieldSync.fieldTypeKey("datetime"));
        assertEquals(IssueFieldSync.NUMBER_TYPE, IssueFieldSync.fieldTypeKey("number"));
        assertEquals(IssueFieldSync.URL_TYPE, IssueFieldSync.fieldTypeKey("url"));
        assertEquals(IssueFieldSync.SELECT_TYPE, IssueFieldSync.fieldTypeKey("select"));
        assertEquals(IssueFieldSync.RADIO_TYPE, IssueFieldSync.fieldTypeKey("radio"));
        assertEquals(IssueFieldSync.DATE_SEARCHER, IssueFieldSync.searcherKeyFor("date"));
        assertEquals(IssueFieldSync.DATETIME_SEARCHER, IssueFieldSync.searcherKeyFor("datetime"));
        assertEquals(IssueFieldSync.NUMBER_SEARCHER, IssueFieldSync.searcherKeyFor("number"));
        assertEquals(IssueFieldSync.URL_SEARCHER, IssueFieldSync.searcherKeyFor("url"));
        assertEquals(IssueFieldSync.CHECKBOX_SEARCHER, IssueFieldSync.searcherKeyFor("select"));
        assertEquals(IssueFieldSync.SEARCHER_KEY, IssueFieldSync.searcherKeyFor("time"));
        assertEquals(IssueFieldSync.TYPE_KEY, IssueFieldSync.fieldTypeKey("unknown"));
        assertFalse(IssueFieldSync.checks("radio"));
        assertTrue(IssueFieldSync.options("select"));
        assertTrue(IssueFieldSync.pluginType(IssueFieldSync.DATE_TYPE));
        assertTrue(IssueFieldSync.pluginType(IssueFieldSync.DATETIME_TYPE));
        assertTrue(IssueFieldSync.pluginType(IssueFieldSync.SELECT_TYPE));
        assertTrue(IssueFieldSync.pluginType(IssueFieldSync.TYPE_KEY));
        assertFalse(IssueFieldSync.pluginType("com.atlassian.jira.plugin.system.customfieldtypes:userpicker"));
        assertFalse(IssueFieldSync.pluginType("ru.saael.jira.portal-dynamic-fields:portal-form"));
        assertFalse(IssueFieldSync.pluginType(null));
    }

    @Test
    public void storedTextStaysWhenTheQuestionBecomesASingleLine() {
        assertTrue(IssueFieldSync.keepStoredType(IssueFieldSync.TYPE_KEY, IssueFieldSync.TEXT_TYPE));
        assertTrue(IssueFieldSync.keepStoredType(IssueFieldSync.TEXT_TYPE, IssueFieldSync.TYPE_KEY));
        assertFalse(IssueFieldSync.keepStoredType(IssueFieldSync.TYPE_KEY, IssueFieldSync.DATE_TYPE));
        assertFalse(IssueFieldSync.keepStoredType(IssueFieldSync.CHECKBOX_TYPE, IssueFieldSync.SELECT_TYPE));
    }

    @Test
    public void dateAndListMoveOnlyWhenEveryStoredAnswerFits() {
        assertEquals(Collections.singletonList("2026-11-06"),
                IssueFieldSync.movedValues("date", Collections.singletonList("2026-11-06"), null));
        assertNull(IssueFieldSync.movedValues("date", Collections.singletonList("вчера"), null));
        assertEquals(Double.valueOf(3.5), IssueFieldSync.parseNumber(
                IssueFieldSync.movedValues("number", Collections.singletonList("3,5"), null).get(0)));
        assertNull(IssueFieldSync.movedValues("url", Collections.singletonList("кабинет"), null));
        assertEquals(Collections.singletonList("https://example.test"),
                IssueFieldSync.movedValues("url", Collections.singletonList("https://example.test"), null));

        List<String> options = Arrays.asList("Врач", "Медсестра");
        assertEquals(options, IssueFieldSync.movedValues("checkbox", Collections.singletonList("Врач, Медсестра"), options));
        assertEquals(Collections.singletonList("Врач"),
                IssueFieldSync.movedValues("select", Collections.singletonList("Врач"), options));
        assertNull(IssueFieldSync.movedValues("select", Collections.singletonList("Врач, Медсестра"), options));
        assertNull(IssueFieldSync.movedValues("select", Collections.singletonList("Архив"), options));

        Map<Long, List<String>> snapshot = new java.util.LinkedHashMap<Long, List<String>>();
        snapshot.put(Long.valueOf(1L), Collections.singletonList("2026-11-06"));
        assertTrue(IssueFieldSync.canMove("date", snapshot, null));
        snapshot.put(Long.valueOf(2L), Collections.singletonList("нет"));
        assertFalse(IssueFieldSync.canMove("date", snapshot, null));
    }

    @Test
    public void dateNumberAndTimeValuesKeepTheirShape() {
        Date date = IssueFieldSync.parseDate("2026-11-06");
        Calendar calendar = Calendar.getInstance();
        calendar.setTime(date);
        assertEquals(2026, calendar.get(Calendar.YEAR));
        assertEquals(Calendar.NOVEMBER, calendar.get(Calendar.MONTH));
        assertEquals(6, calendar.get(Calendar.DAY_OF_MONTH));
        assertEquals(0, calendar.get(Calendar.HOUR_OF_DAY));

        Date stamp = IssueFieldSync.parseDateTime("2026-11-06T18:30");
        calendar.setTime(stamp);
        assertEquals(18, calendar.get(Calendar.HOUR_OF_DAY));
        assertEquals(30, calendar.get(Calendar.MINUTE));
        Date shown = IssueFieldSync.parseDateTime("19/дек/26 20:13");
        calendar.setTime(shown);
        assertEquals(2026, calendar.get(Calendar.YEAR));
        assertEquals(Calendar.DECEMBER, calendar.get(Calendar.MONTH));
        assertEquals(19, calendar.get(Calendar.DAY_OF_MONTH));
        assertEquals(20, calendar.get(Calendar.HOUR_OF_DAY));
        assertEquals(13, calendar.get(Calendar.MINUTE));
        Date dotted = IssueFieldSync.parseDate("06.11.2026");
        calendar.setTime(dotted);
        assertEquals(6, calendar.get(Calendar.DAY_OF_MONTH));
        assertEquals(Calendar.NOVEMBER, calendar.get(Calendar.MONTH));
        assertNull(IssueFieldSync.parseDate("  "));
        assertNull(IssueFieldSync.parseDateTime(""));
        assertEquals(Double.valueOf(3.5), IssueFieldSync.parseNumber("3,5"));
        assertNull(IssueFieldSync.parseNumber("  "));
        try {
            IssueFieldSync.parseDate("не дата");
            fail("a date must contain a calendar day");
        } catch (IllegalArgumentException expected) {
            assertEquals("не дата", expected.getMessage());
        }
        try {
            IssueFieldSync.parseDateTime("2026-11-06");
            fail("a date and time must contain a clock time");
        } catch (IllegalArgumentException expected) {
            assertEquals("2026-11-06", expected.getMessage());
        }
    }

    @Test
    public void bareHostBecomesHttps() {
        assertEquals("https://example.test/guide", IssueFieldSync.normalizeUrl("example.test/guide"));
        assertEquals("https://example.test", IssueFieldSync.normalizeUrl("https://example.test"));
        assertEquals("mailto:a@example.test", IssueFieldSync.normalizeUrl("mailto:a@example.test"));
        assertNull(IssueFieldSync.normalizeUrl("javascript:alert(1)"));
        assertNull(IssueFieldSync.normalizeUrl("  "));
    }

    @Test
    public void emptyFormKeepsNoQuestionMarkers() {
        assertTrue(IssueFieldSync.keptMarkers(new RulesConfig()).isEmpty());
        assertTrue(IssueFieldSync.keptMarkers(null).isEmpty());
    }
}
