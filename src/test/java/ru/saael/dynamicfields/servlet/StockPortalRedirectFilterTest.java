package ru.saael.dynamicfields.servlet;

import org.junit.Test;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class StockPortalRedirectFilterTest {

    @Test
    public void mapsCreatePath() {
        assertEquals("/desk/9/create/36",
                StockPortalRedirectFilter.mapStockPath("/servicedesk/customer/portal/9/create/36"));
    }

    @Test
    public void mapsDeskPath() {
        assertEquals("/desk/3", StockPortalRedirectFilter.mapStockPath("/servicedesk/customer/portal/3"));
    }

    @Test
    public void mapsIssuePath() {
        assertEquals("/request/HELP-12",
                StockPortalRedirectFilter.mapStockPath("/servicedesk/customer/portal/3/HELP-12"));
    }

    @Test
    public void mapsRequests() {
        assertEquals("/requests",
                StockPortalRedirectFilter.mapStockPath("/servicedesk/customer/user/requests"));
    }

    @Test
    public void mapsProfile() {
        assertEquals("/profile",
                StockPortalRedirectFilter.mapStockPath("/servicedesk/customer/user/profile"));
    }

    @Test
    public void shouldRedirectPortalButNotLoginOrAssets() {
        assertTrue(StockPortalRedirectFilter.shouldRedirect("/servicedesk/customer"));
        assertTrue(StockPortalRedirectFilter.shouldRedirect("/servicedesk/customer/portals"));
        assertTrue(StockPortalRedirectFilter.shouldRedirect("/servicedesk/customer/portal/1"));
        assertTrue(StockPortalRedirectFilter.shouldRedirect("/servicedesk/customer/user/profile"));
        assertFalse(StockPortalRedirectFilter.shouldRedirect("/servicedesk/customer/user/login"));
        assertFalse(StockPortalRedirectFilter.shouldRedirect("/servicedesk/customer/assets/app.js"));
        assertFalse(StockPortalRedirectFilter.shouldRedirect("/servicedesk/customer/foo.js"));
    }
}
