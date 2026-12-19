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
        branding.setPageBackground("linear-gradient(180deg,#E8F0FE,#FFF8F0)");
        branding.setHeaderBackground("rgba(255,255,255,0.95)");
        branding.setHeaderColor("#172B4D");
        branding.setHeaderBorder("1px solid #DFE1E6");
        branding.setHeaderBorderRadius(20);
        branding.setButtonBackground("#0052CC");
        branding.setButtonColor("#FFFFFF");
        branding.setButtonRadius(12);
        branding.setShowBrandName(false);
        branding.setBrandCompact(true);
        branding.setHeaderFitContent(true);
        branding.setNavOrder("profile,requests,portals");
        branding.setFontBody("dm-sans");
        branding.setFontDisplay("literata");
        branding.setSurfaceColor("rgba(255,255,255,0.96)");
        branding.setSurfaceBorder("1px solid #E5E7EB");
        branding.setSurfaceRadius(10);
        branding.setMutedColor("#6B7280");
        branding.setDensity("compact");

        String json = service.toJson(branding);
        PortalBranding again = service.parse(json);

        assertEquals("Acme Care", again.getBrandName());
        assertEquals("Help that looks like us", again.getTagline());
        assertEquals("#0EA5A0", again.getAccentColor());
        assertEquals("#123", again.getInkColor());
        assertEquals("https://example.com/logo.svg", again.getLogoUrl());
        assertEquals(".x{color:red}", again.getCustomCss());
        assertTrue(again.isRedirectStockPortal());
        assertEquals("linear-gradient(180deg,#E8F0FE,#FFF8F0)", again.getPageBackground());
        assertEquals("rgba(255,255,255,0.95)", again.getHeaderBackground());
        assertEquals("#172B4D", again.getHeaderColor());
        assertEquals("1px solid #DFE1E6", again.getHeaderBorder());
        assertEquals(20, again.getHeaderBorderRadius());
        assertEquals("#0052CC", again.getButtonBackground());
        assertEquals("#FFFFFF", again.getButtonColor());
        assertEquals(12, again.getButtonRadius());
        assertFalse(again.isShowBrandName());
        assertTrue(again.isBrandCompact());
        assertTrue(again.isHeaderFitContent());
        assertEquals("profile,requests,portals", again.getNavOrder());
        assertEquals("dm-sans", again.getFontBody());
        assertEquals("literata", again.getFontDisplay());
        assertEquals("rgba(255,255,255,0.96)", again.getSurfaceColor());
        assertEquals("1px solid #E5E7EB", again.getSurfaceBorder());
        assertEquals(10, again.getSurfaceRadius());
        assertEquals("#6B7280", again.getMutedColor());
        assertEquals("compact", again.getDensity());
    }

    @Test
    public void normalizeRejectsUnknownFontsAndDensity() {
        PortalBranding branding = new PortalBranding();
        branding.setFontBody("comic-sans");
        branding.setFontDisplay("papyrus");
        branding.setDensity("ultra");
        PortalBranding cleaned = service.normalize(branding);
        assertEquals(PortalBranding.DEFAULT_FONT_BODY, cleaned.getFontBody());
        assertEquals(PortalBranding.DEFAULT_FONT_DISPLAY, cleaned.getFontDisplay());
        assertEquals(PortalBranding.DEFAULT_DENSITY, cleaned.getDensity());
    }

    @Test
    public void normalizeKeepsShortBrandName() {
        PortalBranding branding = new PortalBranding();
        branding.setBrandName("N");
        PortalBranding cleaned = service.normalize(branding);
        assertEquals("N", cleaned.getBrandName());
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
