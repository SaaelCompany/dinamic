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
        String normalized = service.normalize(json);
        assertTrue(normalized.contains("artboardWidth"));
        assertTrue(normalized.contains("\"html-portal\""));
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
}
