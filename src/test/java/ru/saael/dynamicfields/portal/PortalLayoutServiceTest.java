package ru.saael.dynamicfields.portal;

import org.junit.Test;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class PortalLayoutServiceTest {

    private final PortalLayoutService service = new PortalLayoutService(null);

    @Test
    public void defaultJsonIsHtmlPortal() throws Exception {
        String json = service.defaultJson();
        assertTrue(json.contains("\"html-portal\""));
        assertTrue(json.contains("\"portal\""));
        assertTrue(json.contains("\"artboardWidth\":960"));
        String normalized = service.normalize(json);
        assertTrue(normalized.contains("artboardWidth"));
        assertTrue(normalized.contains("\"html-portal\""));
        assertTrue(normalized.contains("\"boardRadius\""));
        assertTrue(json.contains("\"layoutKind\":\"sections\""));
    }

    @Test
    public void normalizeKeepsSectionLayout() throws Exception {
        String body = "{"
                + "\"version\":5,"
                + "\"mode\":\"html-portal\","
                + "\"layoutKind\":\"sections\","
                + "\"portal\":{\"logoText\":\"X\"},"
                + "\"pages\":{\"home\":{\"elements\":[{\"id\":\"a\",\"type\":\"heading\",\"x\":0,\"y\":0,\"w\":100,\"h\":40,\"z\":1}],"
                + "\"sections\":[{\"id\":\"sec-1\",\"columns\":[{\"id\":\"col-1\",\"width\":100,\"blocks\":[\"a\"]}]}]}}"
                + "}";
        String normalized = service.normalize(body);
        assertTrue(normalized.contains("\"layoutKind\":\"sections\""));
        assertTrue(normalized.contains("\"sec-1\""));
        assertTrue(normalized.contains("\"col-1\""));
    }

    @Test
    public void normalizeKeepsFreeformWhenPagesPresent() throws Exception {
        String body = "{"
                + "\"version\":5,"
                + "\"mode\":\"html-portal\","
                + "\"portal\":{\"logoText\":\"X\"},"
                + "\"pages\":{\"home\":{\"elements\":[{\"id\":\"a\",\"type\":\"heading\",\"x\":0,\"y\":0,\"w\":100,\"h\":40,\"z\":1}]}}"
                + "}";
        String normalized = service.normalize(body);
        assertTrue(normalized.contains("\"freeform\":true"));
        assertTrue(normalized.contains("\"home\""));
        assertFalse(normalized.contains("\"freeform\":false"));
    }

    @Test
    public void normalizePreservesSavedBoardChrome() throws Exception {
        String body = "{"
                + "\"version\":5,"
                + "\"mode\":\"html-portal\","
                + "\"artboardWidth\":1200,"
                + "\"boardRadius\":16,"
                + "\"portal\":{\"logoText\":\"X\",\"cardMaxWidth\":\"1200\",\"cardRadius\":\"16\"},"
                + "\"pages\":{\"home\":{\"elements\":[{\"id\":\"a\",\"type\":\"heading\",\"x\":0,\"y\":0,\"w\":100,\"h\":40,\"z\":1}]}}"
                + "}";
        String normalized = service.normalize(body);
        assertTrue(normalized.contains("\"artboardWidth\":1200"));
        assertTrue(normalized.contains("\"boardRadius\":16"));
        assertTrue(normalized.contains("\"cardMaxWidth\":\"1200\""));
        assertTrue(normalized.contains("\"cardRadius\":\"16\""));
    }

    @Test
    public void normalizeHydratesBoardRadiusFromPortal() throws Exception {
        String body = "{"
                + "\"version\":5,"
                + "\"mode\":\"html-portal\","
                + "\"artboardWidth\":1440,"
                + "\"portal\":{\"logoText\":\"X\",\"cardRadius\":\"12\"}"
                + "}";
        String normalized = service.normalize(body);
        assertTrue(normalized.contains("\"boardRadius\":12"));
        assertTrue(normalized.contains("\"artboardWidth\":1440"));
    }
}
