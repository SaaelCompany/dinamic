/**
 * Client-side backup redirect for the stock JSM SPA.
 * The server filter should catch the first HTML hit; this covers soft navigations
 * and cases where the filter does not run for a particular customer request.
 */
(function () {
    'use strict';

    var path = String(location.pathname || '');
    if (path.indexOf('/servicedesk/customer') === -1) {
        return;
    }
    // Keep login/signup on stock JSM; profile is remapped onto the custom portal.
    if (path.indexOf('/servicedesk/customer/user/') !== -1
            && path.indexOf('/servicedesk/customer/user/profile') === -1) {
        return;
    }
    if (/\.(js|css|map|png|svg|jpe?g|gif|woff2?|ttf|ico)$/i.test(path)) {
        return;
    }
    if (window.__sdfRedirectChecked) {
        return;
    }
    window.__sdfRedirectChecked = true;

    function contextPath() {
        if (window.AJS && AJS.contextPath) {
            return AJS.contextPath();
        }
        var match = path.match(/^(.*?)\/servicedesk\/customer/);
        return match ? match[1] : '';
    }

    function mapHash(pathname) {
        var create = pathname.match(/\/portal\/(\d+)\/create\/(\d+)/);
        if (create) {
            return '/desk/' + create[1] + '/create/' + create[2];
        }
        var issue = pathname.match(/\/portal\/\d+\/([A-Z][A-Z0-9]+-\d+)/i);
        if (issue) {
            return '/request/' + issue[1].toUpperCase();
        }
        var desk = pathname.match(/\/portal\/(\d+)\/?$/);
        if (desk) {
            return '/desk/' + desk[1];
        }
        if (/\/requests/.test(pathname)) {
            return '/requests';
        }
        if (/\/user\/profile/.test(pathname)) {
            return '/profile';
        }
        return '';
    }

    function go(branding) {
        if (!branding || !branding.redirectStockPortal) {
            return;
        }
        var hash = mapHash(path);
        var target = contextPath() + '/plugins/servlet/custom-portal' + (hash ? '#' + hash : '');
        if (location.href.indexOf('/plugins/servlet/custom-portal') !== -1) {
            return;
        }
        location.replace(target);
    }

    try {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', contextPath() + '/rest/dynamic-fields/1.0/portal-branding', false);
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.send(null);
        if (xhr.status >= 200 && xhr.status < 300) {
            go(JSON.parse(xhr.responseText || '{}'));
            return;
        }
    } catch (syncErr) {
        // fall through to async
    }

    try {
        var async = new XMLHttpRequest();
        async.open('GET', contextPath() + '/rest/dynamic-fields/1.0/portal-branding', true);
        async.setRequestHeader('Accept', 'application/json');
        async.setRequestHeader('X-Atlassian-Token', 'no-check');
        async.onreadystatechange = function () {
            if (async.readyState === 4 && async.status >= 200 && async.status < 300) {
                try {
                    go(JSON.parse(async.responseText || '{}'));
                } catch (e) {
                    // ignore
                }
            }
        };
        async.send(null);
    } catch (asyncErr) {
        // ignore
    }
})();
