package ru.saael.dynamicfields.portal;

import org.junit.Test;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class CssSanitizerTest {

    @Test
    public void stripsImportAndExpression() {
        String cleaned = CssSanitizer.sanitizeStylesheet("@import url('x'); body{color:red} expression(alert(1))");
        assertFalse(cleaned.toLowerCase().contains("@import"));
        assertFalse(cleaned.toLowerCase().contains("expression"));
        assertTrue(cleaned.contains("body{color:red}"));
    }

    @Test
    public void rejectsDangerousStyleValue() {
        assertEquals("", CssSanitizer.sanitizeStyleValue("red; } * { background:url(javascript:alert(1))"));
        assertEquals("", CssSanitizer.sanitizeStyleValue("expression(alert(1))"));
    }

    @Test
    public void keepsGradient() {
        String gradient = "linear-gradient(135deg,#0052CC,#0747A6)";
        assertEquals(gradient, CssSanitizer.sanitizeStyleValue(gradient));
    }

    @Test
    public void urlAllowList() {
        assertTrue(CssSanitizer.isSafeUrl("/plugins/servlet/dynamic-fields/portal-asset/abc"));
        assertTrue(CssSanitizer.isSafeUrl("https://example.com/logo.png"));
        assertTrue(CssSanitizer.isSafeUrl("data:image/png;base64,aaa"));
        assertFalse(CssSanitizer.isSafeUrl("javascript:alert(1)"));
        assertFalse(CssSanitizer.isSafeUrl("/plugins/../etc/passwd"));
    }
}
