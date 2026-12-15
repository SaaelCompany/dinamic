package ru.saael.dynamicfields.rest;

import org.codehaus.jackson.JsonNode;
import org.codehaus.jackson.map.ObjectMapper;
import org.codehaus.jackson.node.ArrayNode;
import org.codehaus.jackson.node.ObjectNode;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.GET;
import javax.ws.rs.Path;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Customer-portal friendly Assets/Insight object search.
 * Proxies Insight/Assets REST with the caller's session cookies.
 * {@code GET /rest/dynamic-fields/1.0/insight/search?query=...&fieldId=123}
 */
@Path("/insight")
@Produces(MediaType.APPLICATION_JSON)
public class InsightSearchResource {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int CONNECT_MS = 4000;
    private static final int READ_MS = 8000;

    @GET
    @Path("/search")
    public Response search(@QueryParam("query") String query,
                           @QueryParam("fieldId") String fieldId,
                           @QueryParam("max") Integer max,
                           @Context HttpServletRequest request) {
        String q = query == null ? "" : query.trim();
        if (q.length() < 1) {
            return empty();
        }
        int limit = max == null ? 12 : Math.max(1, Math.min(30, max.intValue()));
        String cfId = digits(fieldId);
        String base = requestBase(request);
        String cookie = request.getHeader("Cookie");
        String safe = q.replace("\"", "");

        List<String> urls = new ArrayList<String>();
        if (cfId.length() > 0) {
            urls.add(base + "/rest/insight/1.0/customfield/" + cfId + "/objects?query="
                    + enc(q) + "&maxResults=" + limit);
            urls.add(base + "/rest/assets/1.0/customfield/" + cfId + "/objects?query="
                    + enc(q) + "&maxResults=" + limit);
            urls.add(base + "/rest/insight/1.0/customfield/" + cfId + "/object?query=" + enc(q));
        }
        urls.add(base + "/rest/insight/1.0/object/picker?query=" + enc(q) + "&maxObjects=" + limit);
        urls.add(base + "/rest/assets/1.0/object/picker?query=" + enc(q) + "&maxObjects=" + limit);
        String aql = "Name LIKE \"" + safe + "\" OR Label LIKE \"" + safe + "\" OR Key = \"" + safe + "\"";
        urls.add(base + "/rest/insight/1.0/aql/objects?aql=" + enc(aql)
                + "&resultPerPage=" + limit + "&includeAttributes=false");
        urls.add(base + "/rest/insight/1.0/iql/objects?iql=" + enc(aql)
                + "&resultPerPage=" + limit + "&includeAttributes=false");
        urls.add(base + "/rest/assets/1.0/aql/objects?aql=" + enc(aql)
                + "&resultPerPage=" + limit + "&includeAttributes=false");
        urls.add(base + "/rest/assets/1.0/iql/objects?iql=" + enc(aql)
                + "&resultPerPage=" + limit + "&includeAttributes=false");

        Map<String, ObjectNode> found = new LinkedHashMap<String, ObjectNode>();
        for (String url : urls) {
            JsonNode body = fetchJson(url, cookie);
            if (body == null) {
                continue;
            }
            collect(body, found, limit);
            if (found.size() >= limit) {
                break;
            }
        }

        ObjectNode out = MAPPER.createObjectNode();
        ArrayNode objects = out.putArray("objects");
        for (ObjectNode item : found.values()) {
            objects.add(item);
            if (objects.size() >= limit) {
                break;
            }
        }
        return Response.ok(out).build();
    }

    private static Response empty() {
        ObjectNode out = MAPPER.createObjectNode();
        out.putArray("objects");
        return Response.ok(out).build();
    }

    private static void collect(JsonNode body, Map<String, ObjectNode> found, int limit) {
        if (body == null || found.size() >= limit) {
            return;
        }
        if (body.isArray()) {
            for (JsonNode n : body) {
                addObject(n, found);
                if (found.size() >= limit) {
                    return;
                }
            }
            return;
        }
        JsonNode list = body.get("objects");
        if (list == null) {
            list = body.get("objectEntries");
        }
        if (list == null) {
            list = body.get("values");
        }
        if (list != null && list.isArray()) {
            for (JsonNode n : list) {
                addObject(n, found);
                if (found.size() >= limit) {
                    return;
                }
            }
        } else if (body.isObject() && (body.has("objectKey") || body.has("key") || body.has("id"))) {
            addObject(body, found);
        }
    }

    private static void addObject(JsonNode n, Map<String, ObjectNode> found) {
        if (n == null || !n.isObject()) {
            return;
        }
        String key = text(n, "objectKey");
        if (key.length() == 0) {
            key = text(n, "key");
        }
        String id = text(n, "id");
        if (id.length() == 0) {
            id = text(n, "objectId");
        }
        String label = text(n, "label");
        if (label.length() == 0) {
            label = text(n, "name");
        }
        if (label.length() == 0) {
            label = key.length() > 0 ? key : id;
        }
        String dedupe = key.length() > 0 ? key : id;
        if (dedupe.length() == 0 || found.containsKey(dedupe)) {
            return;
        }
        ObjectNode item = MAPPER.createObjectNode();
        if (key.length() > 0) {
            item.put("key", key);
            item.put("objectKey", key);
        }
        if (id.length() > 0) {
            item.put("id", id);
        }
        item.put("label", label);
        item.put("name", label);
        found.put(dedupe, item);
    }

    private static JsonNode fetchJson(String url, String cookie) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(CONNECT_MS);
            conn.setReadTimeout(READ_MS);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("X-Atlassian-Token", "no-check");
            if (cookie != null && cookie.length() > 0) {
                conn.setRequestProperty("Cookie", cookie);
            }
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                return null;
            }
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            reader.close();
            if (sb.length() == 0) {
                return null;
            }
            return MAPPER.readTree(sb.toString());
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static String requestBase(HttpServletRequest request) {
        String scheme = request.getScheme();
        String host = request.getServerName();
        int port = request.getServerPort();
        String context = request.getContextPath() == null ? "" : request.getContextPath();
        boolean defaultPort = ("http".equals(scheme) && port == 80)
                || ("https".equals(scheme) && port == 443);
        return scheme + "://" + host + (defaultPort ? "" : (":" + port)) + context;
    }

    private static String digits(String raw) {
        if (raw == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (c >= '0' && c <= '9') {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String text(JsonNode n, String field) {
        JsonNode v = n.get(field);
        if (v == null || v.isNull()) {
            return "";
        }
        if (v.isNumber()) {
            return v.asText();
        }
        String s = v.asText();
        return s == null ? "" : s.trim();
    }

    private static String enc(String value) {
        try {
            return java.net.URLEncoder.encode(value, "UTF-8");
        } catch (Exception e) {
            return value;
        }
    }
}
