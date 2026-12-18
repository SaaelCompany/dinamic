package ru.saael.dynamicfields.field;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static org.junit.Assert.assertEquals;

public class ScreenOrderTest {

    @Test
    public void questionFieldsGatherInFormOrder() {
        assertEquals(Arrays.asList("summary", "fieldB", "fieldA", "description"),
                ScreenOrder.arrange(
                        Arrays.asList("summary", "fieldA", "description", "fieldB"),
                        Arrays.asList("fieldB", "fieldA")));
    }

    @Test
    public void screenWithoutQuestionsStaysAsItIs() {
        assertEquals(Arrays.asList("summary", "description"),
                ScreenOrder.arrange(Arrays.asList("summary", "description"), Arrays.asList("fieldA")));
        assertEquals(Collections.emptyList(), ScreenOrder.arrange(null, null));
    }

    @Test
    public void questionsSitImmediatelyAfterTheHostField() {
        assertEquals(Arrays.asList("summary", "customfield_10", "fieldB", "fieldA", "description"),
                ScreenOrder.afterHost(
                        Arrays.asList("summary", "fieldA", "customfield_10", "description", "fieldB"),
                        "customfield_10",
                        Arrays.asList("fieldB", "fieldA")));
    }

    @Test
    public void questionsLeaveAScreenThatDoesNotHoldTheHost() {
        assertEquals(Arrays.asList("summary", "description"),
                ScreenOrder.afterHost(
                        Arrays.asList("fieldA", "summary", "description"),
                        "customfield_10",
                        Arrays.asList("fieldA")));
    }

    @Test
    public void eachHostKeepsItsOwnQuestions() {
        List<String> first = ScreenOrder.afterHost(
                Arrays.asList("summary", "hostA", "description", "hostB"),
                "hostA",
                Arrays.asList("qA"));
        assertEquals(Arrays.asList("summary", "hostA", "qA", "description", "hostB", "qB"),
                ScreenOrder.afterHost(first, "hostB", Arrays.asList("qB")));
    }
}
