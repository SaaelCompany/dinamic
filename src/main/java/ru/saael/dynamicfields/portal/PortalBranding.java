package ru.saael.dynamicfields.portal;

/**
 * Visual settings for the parallel customer portal.
 */
public class PortalBranding {

    public static final String DEFAULT_BRAND = "Niout Help";
    public static final String DEFAULT_TAGLINE = "Заявки в ваш сервис — в оформлении вашей команды";
    public static final String DEFAULT_ACCENT = "#1FA7A0";
    public static final String DEFAULT_INK = "#102A33";

    private String brandName = DEFAULT_BRAND;
    private String tagline = DEFAULT_TAGLINE;
    private String accentColor = DEFAULT_ACCENT;
    private String inkColor = DEFAULT_INK;
    private String logoUrl = "";
    private String customCss = "";
    private boolean redirectStockPortal;

    public String getBrandName() {
        return brandName;
    }

    public void setBrandName(String brandName) {
        this.brandName = brandName;
    }

    public String getTagline() {
        return tagline;
    }

    public void setTagline(String tagline) {
        this.tagline = tagline;
    }

    public String getAccentColor() {
        return accentColor;
    }

    public void setAccentColor(String accentColor) {
        this.accentColor = accentColor;
    }

    public String getInkColor() {
        return inkColor;
    }

    public void setInkColor(String inkColor) {
        this.inkColor = inkColor;
    }

    public String getLogoUrl() {
        return logoUrl;
    }

    public void setLogoUrl(String logoUrl) {
        this.logoUrl = logoUrl;
    }

    public String getCustomCss() {
        return customCss;
    }

    public void setCustomCss(String customCss) {
        this.customCss = customCss;
    }

    public boolean isRedirectStockPortal() {
        return redirectStockPortal;
    }

    public void setRedirectStockPortal(boolean redirectStockPortal) {
        this.redirectStockPortal = redirectStockPortal;
    }
}
