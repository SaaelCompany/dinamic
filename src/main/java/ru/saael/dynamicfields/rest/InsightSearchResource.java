package ru.saael.dynamicfields.rest;

import com.atlassian.jira.component.ComponentAccessor;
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
import java.lang.reflect.Method;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Customer-portal Assets/Insight object search.
 * Tries Insight Java API (if plugin present), then REST with the caller's cookies.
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
        String safe = q.replace("\"", "").replace("*", "");

        Map<String, ObjectNode> found = new LinkedHashMap<String, ObjectNode>();
        searchViaJavaApi(safe, limit, found);

        if (found.size() < limit) {
            String base = requestBase(request);
            String cookie = request.getHeader("Cookie");
            List<String> urls = buildUrls(base, cfId, q, safe, limit, cookie);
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

    private static List<String> buildUrls(String base, String cfId, String q, String safe, int limit, String cookie) {
        List<String> urls = new ArrayList<String>();
        if (cfId.length() > 0) {
            urls.add(base + "/rest/insight/1.0/customfield/" + cfId + "/objects?query="
                    + enc(q) + "&maxResults=" + limit);
            urls.add(base + "/rest/assets/1.0/customfield/" + cfId + "/objects?query="
                    + enc(q) + "&maxResults=" + limit);
            urls.add(base + "/rest/insight/1.0/customfield/" + cfId + "/object?query=" + enc(q));
            urls.add(base + "/rest/servicedesk/1/servicedesk/insight/" + cfId + "/objects?query=" + enc(q));
        }
        urls.add(base + "/rest/insight/1.0/object/picker?query=" + enc(q) + "&maxObjects=" + limit);
        urls.add(base + "/rest/assets/1.0/object/picker?query=" + enc(q) + "&maxObjects=" + limit);
        urls.add(base + "/rest/insight/1.0/object/find?query=" + enc(q));

        String iql = "Name LIKE \"*" + safe + "*\" OR Label LIKE \"*" + safe
                + "*\" OR Name LIKE \"" + safe + "\" OR Label LIKE \"" + safe
                + "\" OR Key = \"" + safe + "\" OR objectKey = \"" + safe + "\" OR \"Name\" LIKE \"*"
                + safe + "*\"";
        urls.add(base + "/rest/insight/1.0/iql/objects?iql=" + enc(iql)
                + "&resultPerPage=" + limit + "&includeAttributes=false");
        urls.add(base + "/rest/insight/1.0/aql/objects?aql=" + enc(iql)
                + "&resultPerPage=" + limit + "&includeAttributes=false");
        urls.add(base + "/rest/assets/1.0/iql/objects?iql=" + enc(iql)
                + "&resultPerPage=" + limit + "&includeAttributes=false");
        urls.add(base + "/rest/assets/1.0/aql/objects?aql=" + enc(iql)
                + "&resultPerPage=" + limit + "&includeAttributes=false");

        // Expand with schemas when possible
        JsonNode schemas = fetchJson(base + "/rest/insight/1.0/objectschema/list", cookie);
        if (schemas == null) {
            schemas = fetchJson(base + "/rest/assets/1.0/objectschema/list", cookie);
        }
        if (schemas != null) {
            JsonNode list = schemas.isArray() ? schemas : schemas.get("objectschemas");
            if (list == null) {
                list = schemas.get("values");
            }
            if (list != null && list.isArray()) {
                int n = 0;
                for (JsonNode schema : list) {
                    if (n >= 5) {
                        break;
                    }
                    String sid = text(schema, "id");
                    if (sid.length() == 0) {
                        continue;
                    }
                    urls.add(base + "/rest/insight/1.0/object/picker?query=" + enc(q)
                            + "&schema=" + enc(sid) + "&maxObjects=" + limit);
                    urls.add(base + "/rest/insight/1.0/iql/objects?objectSchemaId=" + enc(sid)
                            + "&iql=" + enc(iql) + "&resultPerPage=" + limit + "&includeAttributes=false");
                    n++;
                }
            }
        }
        return urls;
    }

    /**
     * Optional Insight/Assets Java API — works even when customer REST is restricted.
     */
    private static void searchViaJavaApi(String safe, int limit, Map<String, ObjectNode> found) {
        if (safe == null || safe.length() == 0) {
            return;
        }
        String[] facadeNames = new String[] {
                "com.riadalabs.jira.plugins.insight.channel.external.api.facade.ObjectFacade",
                "com.atlassian.jira.plugins.insight.channel.external.api.facade.ObjectFacade"
        };
        String iql = "Name LIKE \"*" + safe + "*\" OR Label LIKE \"*" + safe + "*\" OR Key = \"" + safe + "\"";
        for (String className : facadeNames) {
            try {
                Class<?> facadeClass = Class.forName(className);
                Object facade = ComponentAccessor.getOSGiComponentInstanceOfType(facadeClass);
                if (facade == null) {
                    continue;
                }
                Object result = invokeFind(facade, iql, limit);
                if (result == null) {
                    continue;
                }
                collectJavaResult(result, found, limit);
                if (!found.isEmpty()) {
                    return;
                }
            } catch (Throwable ignored) {
                // Insight may be absent — fall back to REST.
            }
        }
    }

    private static Object invokeFind(Object facade, String iql, int limit) {
        String[] methods = new String[] {
                "findObjects", "findObjectBeans", "loadObjects", "findObjectByIQL"
        };
        for (String name : methods) {
            try {
                for (Method m : facade.getClass().getMethods()) {
                    if (!name.equals(m.getName())) {
                        continue;
                    }
                    Class<?>[] pts = m.getParameterTypes();
                    Object[] args;
                    if (pts.length == 1 && pts[0] == String.class) {
                        args = new Object[] { iql };
                    } else if (pts.length == 2 && pts[0] == String.class && (pts[1] == int.class || pts[1] == Integer.class)) {
                        args = new Object[] { iql, Integer.valueOf(limit) };
                    } else if (pts.length == 3 && pts[0] == String.class) {
                        args = new Object[] { iql, Integer.valueOf(1), Integer.valueOf(limit) };
                    } else {
                        continue;
                    }
                    m.setAccessible(true);
                    return m.invoke(facade, args);
                }
            } catch (Throwable ignored) {
                // try next
            }
        }
        return null;
    }

    private static void collectJavaResult(Object result, Map<String, ObjectNode> found, int limit) {
        if (result == null) {
            return;
        }
        if (result instanceof Collection) {
            for (Object item : (Collection<?>) result) {
                addJavaObject(item, found);
                if (found.size() >= limit) {
                    return;
                }
            }
            return;
        }
        try {
            Method getObjects = result.getClass().getMethod("getObjects");
            Object list = getObjects.invoke(result);
            if (list instanceof Collection) {
                for (Object item : (Collection<?>) list) {
                    addJavaObject(item, found);
                    if (found.size() >= limit) {
                        return;
                    }
                }
            }
        } catch (Throwable ignored) {
            addJavaObject(result, found);
        }
    }

    private static void addJavaObject(Object obj, Map<String, ObjectNode> found) {
        if (obj == null) {
            return;
        }
        try {
            String key = invokeString(obj, "getObjectKey");
            if (key.length() == 0) {
                key = invokeString(obj, "getKey");
            }
            String id = invokeString(obj, "getId");
            String label = invokeString(obj, "getLabel");
            if (label.length() == 0) {
                label = invokeString(obj, "getName");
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
        } catch (Throwable ignored) {
            // skip
        }
    }

    private static String invokeString(Object obj, String method) {
        try {
            Method m = obj.getClass().getMethod(method);
            Object v = m.invoke(obj);
            return v == null ? "" : String.valueOf(v).trim();
        } catch (Throwable e) {
            return "";
        }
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
        JsonNode list = firstArray(body, "objects", "objectEntries", "values", "results", "objectBeans");
        if (list != null) {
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

    private static JsonNode firstArray(JsonNode body, String... names) {
        for (String name : names) {
            JsonNode n = body.get(name);
            if (n != null && n.isArray()) {
                return n;
            }
        }
        return null;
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
