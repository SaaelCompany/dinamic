package ru.saael.dynamicfields.portal;

import org.junit.Test;

import static org.junit.Assert.assertTrue;

public class PortalLayoutServiceTest {

    private final PortalLayoutService service = new PortalLayoutService(null);

    @Test
    public void defaultJsonHasPages() throws Exception {
        String json = service.defaultJson();
        assertTrue(json.contains("\"home\""));
        assertTrue(json.contains("\"create\""));
        assertTrue(json.contains("hero"));
        String normalized = service.normalize(json);
        assertTrue(normalized.contains("artboardWidth"));
    }
}
