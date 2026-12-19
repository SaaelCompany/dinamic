package ru.saael.dynamicfields.rest;

import org.codehaus.jackson.JsonNode;
import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ObjectNode;

import javax.ws.rs.core.CacheControl;
import javax.ws.rs.core.Response;
import java.io.IOException;

/**
 * Return JSON objects (not a quoted JSON string). Jersey/Jackson may otherwise
 * serialize a {@link String} entity as a JSON string, which breaks clients that
 * {@code JSON.parse} once and expect a layout/branding object.
 */
final class JsonResponses {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private JsonResponses() {
    }

    static Response okJson(String json) throws IOException {
        return Response.ok(parseObject(json)).build();
    }

    static Response okJsonNoCache(String json) throws IOException {
        CacheControl cacheControl = new CacheControl();
        cacheControl.setNoCache(true);
        cacheControl.setNoStore(true);
        return Response.ok(parseObject(json)).cacheControl(cacheControl).build();
    }

    static Response error(Response.Status status, String message) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("error", message == null ? "Error" : message);
        return Response.status(status).entity(node).build();
    }

    private static JsonNode parseObject(String json) throws IOException {
        if (json == null || json.trim().isEmpty()) {
            return MAPPER.createObjectNode();
        }
        JsonNode node = MAPPER.readTree(json);
        if (node != null && node.isObject()) {
            return node;
        }
        // Accidentally double-encoded: "\"{...}\"" → parse again.
        if (node != null && node.isTextual()) {
            JsonNode again = MAPPER.readTree(node.asText());
            if (again != null && again.isObject()) {
                return again;
            }
        }
        ObjectNode wrap = MAPPER.createObjectNode();
        wrap.put("value", json);
        return wrap;
    }
}
