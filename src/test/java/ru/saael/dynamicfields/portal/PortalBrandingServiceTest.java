package ru.saael.dynamicfields.portal;

import org.junit.Test;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class PortalBrandingServiceTest {

    private final PortalBrandingService service = new PortalBrandingService(null);

    @Test
    public void parseRoundTrip() {
        PortalBranding branding = new PortalBranding();
        branding.setBrandName("Acme Care");
        branding.setTagline("Help that looks like us");
        branding.setAccentColor("#0EA5A0");
        branding.setInkColor("#123");
        branding.setLogoUrl("https://example.com/logo.svg");
        branding.setCustomCss(".x{color:red}");
        branding.setRedirectStockPortal(true);

        String json = service.toJson(branding);
        PortalBranding again = service.parse(json);

        assertEquals("Acme Care", again.getBrandName());
        assertEquals("Help that looks like us", again.getTagline());
        assertEquals("#0EA5A0", again.getAccentColor());
        assertEquals("#123", again.getInkColor());
        assertEquals("https://example.com/logo.svg", again.getLogoUrl());
        assertEquals(".x{color:red}", again.getCustomCss());
        assertTrue(again.isRedirectStockPortal());
    }

    @Test
    public void normalizeRejectsBadColor() {
        PortalBranding branding = new PortalBranding();
        branding.setAccentColor("red");
        branding.setInkColor("not-a-color");
        PortalBranding cleaned = service.normalize(branding);
        assertEquals(PortalBranding.DEFAULT_ACCENT, cleaned.getAccentColor());
        assertEquals(PortalBranding.DEFAULT_INK, cleaned.getInkColor());
        assertFalse(cleaned.isRedirectStockPortal());
    }

    @Test
    public void parseEmptyFallsBack() {
        PortalBranding branding = service.parse("");
        assertEquals(PortalBranding.DEFAULT_BRAND, branding.getBrandName());
        assertFalse(branding.isRedirectStockPortal());
    }

    @Test
    public void normalizeKeepsDataUrlLogo() {
        StringBuilder sb = new StringBuilder("data:image/png;base64,");
        for (int i = 0; i < 2000; i++) {
            sb.append('A');
        }
        PortalBranding branding = new PortalBranding();
        branding.setLogoUrl(sb.toString());
        PortalBranding cleaned = service.normalize(branding);
        assertEquals(sb.toString(), cleaned.getLogoUrl());
    }
}
