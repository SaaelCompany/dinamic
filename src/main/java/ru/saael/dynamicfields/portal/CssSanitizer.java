package ru.saael.dynamicfields.portal;

import java.util.regex.Pattern;

/**
 * Strips the most dangerous constructs from admin-provided CSS before injection.
 */
public final class CssSanitizer {

    private static final Pattern DANGEROUS = Pattern.compile(
            "(?i)(@import|expression\\s*\\(|javascript:|vbscript:|-moz-binding|behavior\\s*:|"
                    + "url\\s*\\(\\s*['\"]?\\s*javascript:|</style|</script|<script)");

    private CssSanitizer() {
    }

    public static String sanitizeStylesheet(String css) {
        if (css == null || css.trim().isEmpty()) {
            return "";
        }
        String cleaned = DANGEROUS.matcher(css).replaceAll("/*blocked*/");
        // Keep payload bounded for PluginSettings.
        if (cleaned.length() > 20000) {
            cleaned = cleaned.substring(0, 20000);
        }
        return cleaned;
    }

    public static String sanitizeStyleValue(String value) {
        if (value == null) {
            return "";
        }
        String raw = value.trim();
        if (raw.isEmpty()) {
            return "";
        }
        if (DANGEROUS.matcher(raw).find()) {
            return "";
        }
        // Disallow breaking out of an inline style attribute.
        if (raw.indexOf(';') >= 0 || raw.indexOf('{') >= 0 || raw.indexOf('}') >= 0
                || raw.indexOf('<') >= 0 || raw.indexOf('>') >= 0 || raw.indexOf('"') >= 0) {
            // Allow multi-stop gradients/shadows that use commas but not braces.
            if (raw.indexOf('{') >= 0 || raw.indexOf('}') >= 0 || raw.indexOf('<') >= 0
                    || raw.indexOf('>') >= 0 || raw.indexOf('"') >= 0) {
                return "";
            }
        }
        if (raw.length() > 500) {
            return raw.substring(0, 500);
        }
        return raw;
    }

    public static boolean isSafeUrl(String url) {
        if (url == null || url.trim().isEmpty()) {
            return true;
        }
        String raw = url.trim();
        if (raw.startsWith("/")) {
            return !raw.contains("..");
        }
        String lower = raw.toLowerCase();
        return lower.startsWith("https://")
                || lower.startsWith("http://")
                || lower.startsWith("data:image/png;base64,")
                || lower.startsWith("data:image/jpeg;base64,")
                || lower.startsWith("data:image/jpg;base64,")
                || lower.startsWith("data:image/gif;base64,")
                || lower.startsWith("data:image/webp;base64,")
                || lower.startsWith("data:image/svg+xml;base64,");
    }
}
