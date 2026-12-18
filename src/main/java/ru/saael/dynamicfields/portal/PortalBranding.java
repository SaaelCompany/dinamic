package ru.saael.dynamicfields.portal;

/**
 * Visual settings for the parallel customer portal.
 * Brand name, page background and header chrome apply to every portal page.
 */
public class PortalBranding {

    public static final String DEFAULT_BRAND = "Niout Help";
    public static final String DEFAULT_TAGLINE = "Заявки в ваш сервис — в оформлении вашей команды";
    public static final String DEFAULT_ACCENT = "#1FA7A0";
    public static final String DEFAULT_INK = "#102A33";
    public static final String DEFAULT_PAGE_BACKGROUND =
            "radial-gradient(1200px 700px at 12% -10%, rgba(31, 167, 160, 0.22), transparent 55%), "
                    + "radial-gradient(900px 600px at 100% 0%, rgba(16, 42, 51, 0.14), transparent 50%), "
                    + "linear-gradient(165deg, #F3F7F8 0%, #E7EEF1 42%, #F7F1EA 100%)";
    public static final String DEFAULT_HEADER_BACKGROUND = "rgba(255,255,255,0.92)";
    public static final String DEFAULT_HEADER_COLOR = "#172B4D";
    public static final String DEFAULT_HEADER_BORDER = "1px solid rgba(16,42,51,0.08)";
    public static final int DEFAULT_HEADER_RADIUS = 16;
    public static final int DEFAULT_BUTTON_RADIUS = 999;
    public static final String DEFAULT_FONT_BODY = "manrope";
    public static final String DEFAULT_FONT_DISPLAY = "fraunces";
    public static final String DEFAULT_SURFACE = "rgba(255,255,255,0.92)";
    public static final String DEFAULT_SURFACE_BORDER = "1px solid rgba(16,42,51,0.08)";
    public static final int DEFAULT_SURFACE_RADIUS = 22;
    public static final String DEFAULT_MUTED = "#5B6B73";
    public static final String DEFAULT_DENSITY = "comfortable";

    private String brandName = DEFAULT_BRAND;
    private String tagline = DEFAULT_TAGLINE;
    private String accentColor = DEFAULT_ACCENT;
    private String inkColor = DEFAULT_INK;
    private String logoUrl = "";
    private String customCss = "";
    private boolean redirectStockPortal;
    private String pageBackground = DEFAULT_PAGE_BACKGROUND;
    private String headerBackground = DEFAULT_HEADER_BACKGROUND;
    private String headerColor = DEFAULT_HEADER_COLOR;
    private String headerBorder = DEFAULT_HEADER_BORDER;
    private int headerBorderRadius = DEFAULT_HEADER_RADIUS;
    private String buttonBackground = DEFAULT_ACCENT;
    private String buttonColor = "#FFFFFF";
    private int buttonRadius = DEFAULT_BUTTON_RADIUS;
    private boolean showBrandName = true;
    private boolean brandCompact;
    private boolean headerFitContent;
    private String navOrder = "portals,requests,profile";
    private String fontBody = DEFAULT_FONT_BODY;
    private String fontDisplay = DEFAULT_FONT_DISPLAY;
    private String surfaceColor = DEFAULT_SURFACE;
    private String surfaceBorder = DEFAULT_SURFACE_BORDER;
    private int surfaceRadius = DEFAULT_SURFACE_RADIUS;
    private String mutedColor = DEFAULT_MUTED;
    private String density = DEFAULT_DENSITY;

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

    public String getPageBackground() {
        return pageBackground;
    }

    public void setPageBackground(String pageBackground) {
        this.pageBackground = pageBackground;
    }

    public String getHeaderBackground() {
        return headerBackground;
    }

    public void setHeaderBackground(String headerBackground) {
        this.headerBackground = headerBackground;
    }

    public String getHeaderColor() {
        return headerColor;
    }

    public void setHeaderColor(String headerColor) {
        this.headerColor = headerColor;
    }

    public String getHeaderBorder() {
        return headerBorder;
    }

    public void setHeaderBorder(String headerBorder) {
        this.headerBorder = headerBorder;
    }

    public int getHeaderBorderRadius() {
        return headerBorderRadius;
    }

    public void setHeaderBorderRadius(int headerBorderRadius) {
        this.headerBorderRadius = headerBorderRadius;
    }

    public String getButtonBackground() {
        return buttonBackground;
    }

    public void setButtonBackground(String buttonBackground) {
        this.buttonBackground = buttonBackground;
    }

    public String getButtonColor() {
        return buttonColor;
    }

    public void setButtonColor(String buttonColor) {
        this.buttonColor = buttonColor;
    }

    public int getButtonRadius() {
        return buttonRadius;
    }

    public void setButtonRadius(int buttonRadius) {
        this.buttonRadius = buttonRadius;
    }

    public boolean isShowBrandName() {
        return showBrandName;
    }

    public void setShowBrandName(boolean showBrandName) {
        this.showBrandName = showBrandName;
    }

    public boolean isBrandCompact() {
        return brandCompact;
    }

    public void setBrandCompact(boolean brandCompact) {
        this.brandCompact = brandCompact;
    }

    public boolean isHeaderFitContent() {
        return headerFitContent;
    }

    public void setHeaderFitContent(boolean headerFitContent) {
        this.headerFitContent = headerFitContent;
    }

    public String getNavOrder() {
        return navOrder;
    }

    public void setNavOrder(String navOrder) {
        this.navOrder = navOrder;
    }

    public String getFontBody() {
        return fontBody;
    }

    public void setFontBody(String fontBody) {
        this.fontBody = fontBody;
    }

    public String getFontDisplay() {
        return fontDisplay;
    }

    public void setFontDisplay(String fontDisplay) {
        this.fontDisplay = fontDisplay;
    }

    public String getSurfaceColor() {
        return surfaceColor;
    }

    public void setSurfaceColor(String surfaceColor) {
        this.surfaceColor = surfaceColor;
    }

    public String getSurfaceBorder() {
        return surfaceBorder;
    }

    public void setSurfaceBorder(String surfaceBorder) {
        this.surfaceBorder = surfaceBorder;
    }

    public int getSurfaceRadius() {
        return surfaceRadius;
    }

    public void setSurfaceRadius(int surfaceRadius) {
        this.surfaceRadius = surfaceRadius;
    }

    public String getMutedColor() {
        return mutedColor;
    }

    public void setMutedColor(String mutedColor) {
        this.mutedColor = mutedColor;
    }

    public String getDensity() {
        return density;
    }

    public void setDensity(String density) {
        this.density = density;
    }
}
