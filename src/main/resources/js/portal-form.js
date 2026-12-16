/**
 * Full parallel portal UI based on the HTML mockup design system.
 * Pages: home (projects), desk (types), create, requests, profile.
 * Shared by live portal + constructor preview.
 */
(function (window) {
    'use strict';

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function defaultPortal() {
        return {
            logoUrl: '',
            logoText: 'Клиника',
            logoAccent: '«Будь Здоров»',
            accentFrom: '#0047BB',
            accentTo: '#0097D2',
            pageBg: 'linear-gradient(145deg, #f0f5fc 0%, #ffffff 100%)',
            cardBg: '#ffffff',
            cardMaxWidth: '720',
            cardRadius: '28',
            cardPadding: '40',
            fontFamily: 'Montserrat',
            fontSize: '16',
            tileLayout: 'list',
            navStyle: 'pills',
            showBrand: '1',
            showNav: '1',
            chromeOrder: 'brand,nav,body',
            customCss: '',
            navProjects: 'Проекты',
            navRequests: 'Мои заявки',
            navProfile: 'Профиль',
            homeTitle: 'Техническая поддержка',
            homeSubtitle: 'Выберите проект — заявка будет создана в Jira',
            deskSubtitle: 'Выберите тип запроса',
            createSubtitle: 'Заполните форму — заявка уйдёт в Jira',
            requestsTitle: 'Мои заявки',
            requestsSubtitle: 'Заявки, созданные вами через портал',
            profileTitle: 'Профиль',
            profileSubtitle: 'Данные вашей учётной записи в Jira',
            submitLabel: 'Отправить заявку',
            emptyProjects: 'Нет доступных проектов',
            emptyTypes: 'Нет типов запросов',
            emptyRequests: 'Заявок пока нет'
        };
    }

    function mergePortal(raw) {
        var base = defaultPortal();
        var src = raw || {};
        var key;
        for (key in base) {
            if (!base.hasOwnProperty(key)) {
                continue;
            }
            if (src[key] != null && src[key] !== '') {
                base[key] = src[key];
            }
        }
        if (src.logoUrl != null) {
            base.logoUrl = src.logoUrl;
        }
        if (src.customCss != null) {
            base.customCss = src.customCss;
        }
        if (src.chromeOrder != null && src.chromeOrder !== '') {
            base.chromeOrder = src.chromeOrder;
        }
        // legacy html-form keys
        if (!src.homeTitle && src.title) {
            base.homeTitle = src.title;
        }
        if (!src.homeSubtitle && src.subtitle) {
            base.homeSubtitle = src.subtitle;
        }
        if (src.submitLabel) {
            base.submitLabel = src.submitLabel;
        }
        return base;
    }

    function brandRow(p, props) {
        props = props || {};
        var href = props.href || p.brandHref || '#/';
        var logo = p.logoUrl
            ? '<img class="pf-logo-img" src="' + esc(p.logoUrl) + '" alt=""/>'
            : '<div class="pf-logo-mark" aria-hidden="true">'
                + esc((p.logoAccent || p.logoText || 'N').replace(/[«»"]/g, '').charAt(0) || 'N')
                + '</div>';
        return ''
            + '<a class="pf-logo" href="' + esc(href) + '">'
            +   logo
            +   '<div class="pf-logo-text">' + esc(p.logoText || '')
            +     (p.logoAccent ? ' <span>' + esc(p.logoAccent) + '</span>' : '')
            +   '</div>'
            + '</a>';
    }

    function wrapObjectLink(inner, props) {
        props = props || {};
        if (!props.href) {
            return inner;
        }
        return '<a class="pf-obj-link" href="' + esc(props.href) + '">' + inner + '</a>';
    }

    function isChromeType(type) {
        return type === 'brand' || type === 'nav' || type === 'navButton';
    }

    function cloneEl(el) {
        try {
            return JSON.parse(JSON.stringify(el));
        } catch (e) {
            return el;
        }
    }

    function ensureSharedChrome(layout, p) {
        p = mergePortal(p);
        if (!layout) {
            return chromeDefaults('chrome', p);
        }
        if (layout.chrome && layout.chrome.elements && layout.chrome.elements.length) {
            // Keep pages free of duplicated chrome.
            stripChromeFromPages(layout);
            ensureBrandHref(layout.chrome.elements);
            return layout.chrome.elements;
        }
        var names = ['home', 'desk', 'create', 'requests', 'profile', 'request'];
        var found = null;
        var i;
        var j;
        for (i = 0; i < names.length; i++) {
            var page = layout.pages && layout.pages[names[i]];
            if (!page || !page.elements || !page.elements.length) {
                continue;
            }
            var chrome = [];
            for (j = 0; j < page.elements.length; j++) {
                if (page.elements[j] && isChromeType(page.elements[j].type)) {
                    chrome.push(cloneEl(page.elements[j]));
                }
            }
            if (chrome.length) {
                found = chrome;
                break;
            }
        }
        layout.chrome = { elements: found || chromeDefaults('chrome', p) };
        stripChromeFromPages(layout);
        ensureBrandHref(layout.chrome.elements);
        return layout.chrome.elements;
    }

    function ensureBrandHref(els) {
        var i;
        for (i = 0; i < (els || []).length; i++) {
            if (!els[i] || els[i].type !== 'brand') {
                continue;
            }
            els[i].props = els[i].props || {};
            if (els[i].props.href == null || els[i].props.href === '') {
                els[i].props.href = '#/';
            }
        }
    }

    function stripChromeFromPages(layout) {
        if (!layout || !layout.pages) {
            return;
        }
        var name;
        for (name in layout.pages) {
            if (!layout.pages.hasOwnProperty(name)) {
                continue;
            }
            var page = layout.pages[name];
            if (!page || !page.elements) {
                continue;
            }
            page.elements = page.elements.filter(function (el) {
                return el && !isChromeType(el.type);
            });
        }
    }

    function pageBodyElements(layout, pageName, p) {
        p = mergePortal(p);
        var content;
        if (layout && layout.pages && layout.pages[pageName]
                && layout.pages[pageName].elements && layout.pages[pageName].elements.length) {
            content = migrateNavElements(layout.pages[pageName].elements.slice(), pageName, p);
        } else {
            content = defaultPageElements(pageName, p);
        }
        return content.filter(function (el) {
            return el && !isChromeType(el.type);
        });
    }

    function avatarMarkup(url, name, extraClass) {
        var cls = 'pf-nav-avatar' + (extraClass ? ' ' + extraClass : '');
        var label = name || 'Профиль';
        if (url) {
            return '<img class="' + cls + '" src="' + esc(url) + '" alt="" title="' + esc(label) + '"/>';
        }
        return '<span class="' + cls + ' pf-nav-avatar-fallback" aria-hidden="true" title="'
            + esc(label) + '">' + esc((label || '?').charAt(0).toUpperCase()) + '</span>';
    }

    function nav(active, userName, p, userAvatarUrl) {
        p = p || defaultPortal();
        function item(href, key, label) {
            var cls = 'pf-nav-link' + (active === key ? ' is-active' : '');
            return '<a class="' + cls + '" href="' + href + '">' + esc(label) + '</a>';
        }
        var profileInner = avatarMarkup(userAvatarUrl, userName || p.navProfile || 'Профиль');
        return ''
            + '<nav class="pf-nav pf-nav-' + esc(p.navStyle || 'pills') + '" aria-label="Навигация портала">'
            +   item('#/', 'home', p.navProjects || 'Проекты')
            +   item('#/requests', 'requests', p.navRequests || 'Мои заявки')
            +   '<a class="pf-nav-link pf-nav-profile' + (active === 'profile' ? ' is-active' : '')
            +     '" href="#/profile" title="' + esc(userName || p.navProfile || 'Профиль') + '">'
            +     profileInner + '</a>'
            + '</nav>';
    }

    function portalStyleVars(p) {
        return [
            '--pf-accent-from:' + esc(p.accentFrom),
            '--pf-accent-to:' + esc(p.accentTo),
            '--pf-page-bg:' + esc(p.pageBg || 'linear-gradient(145deg, #f0f5fc 0%, #ffffff 100%)'),
            '--pf-card-bg:' + esc(p.cardBg || '#ffffff'),
            '--pf-card-max:' + esc(p.cardMaxWidth || '720') + 'px',
            '--pf-card-radius:' + esc(p.cardRadius || '28') + 'px',
            '--pf-card-pad:' + esc(p.cardPadding || '40') + 'px',
            '--pf-font:' + esc(p.fontFamily || 'Montserrat') + ', "Segoe UI", sans-serif',
            '--pf-font-size:' + esc(p.fontSize || '16') + 'px'
        ].join(';');
    }

    function ensureCustomCss(p) {
        var id = 'pf-portal-custom-css';
        var old = document.getElementById(id);
        var css = p && p.customCss ? String(p.customCss) : '';
        if (!css) {
            if (old && old.parentNode) {
                old.parentNode.removeChild(old);
            }
            return;
        }
        if (!old) {
            old = document.createElement('style');
            old.id = id;
            document.head.appendChild(old);
        }
        old.textContent = css;
    }

    function cardOpen(p) {
        ensureCustomCss(p);
        var stageCls = 'pf-stage'
            + (p.tileLayout === 'grid' ? ' pf-tiles-grid' : ' pf-tiles-list');
        return '<div class="' + stageCls + '" style="' + portalStyleVars(p) + '">'
            + '<div class="pf-container">';
    }

    function cardClose() {
        return '</div></div>';
    }

    function heading(title, subtitle) {
        return ''
            + '<h1 class="pf-title">' + esc(title || '') + '</h1>'
            + (subtitle ? '<p class="pf-subtitle">' + esc(subtitle) + '</p>' : '');
    }

    function crumb(parts) {
        var html = '<div class="pf-crumb">';
        var i;
        for (i = 0; i < parts.length; i++) {
            if (i) {
                html += '<span class="pf-crumb-sep">/</span>';
            }
            if (parts[i].href) {
                html += '<a href="' + esc(parts[i].href) + '">' + esc(parts[i].label) + '</a>';
            } else {
                html += '<span>' + esc(parts[i].label) + '</span>';
            }
        }
        return html + '</div>';
    }

    function iconImgHtml(iconUrl, fallbackUrl, letter) {
        if (iconUrl) {
            var attrs = '';
            if (fallbackUrl) {
                attrs += ' data-fallback="' + esc(fallbackUrl) + '"'
                    + ' onerror="var f=this.getAttribute(\'data-fallback\');'
                    + 'this.removeAttribute(\'data-fallback\');'
                    + 'if(f){this.src=f;}else{this.onerror=null;this.remove();}"';
            } else {
                attrs += ' onerror="this.onerror=null;this.remove();"';
            }
            return '<img class="pf-tile-icon" src="' + esc(iconUrl) + '" alt=""' + attrs + '/>';
        }
        return '<div class="pf-tile-icon pf-tile-fallback" aria-hidden="true">'
            + esc((letter || '?').charAt(0)) + '</div>';
    }

    function mappedIconUrl(tileProps, kind, id) {
        var map = (tileProps && tileProps.iconMap) || {};
        if (!map || id == null || id === '') {
            return '';
        }
        if (kind === 'desk') {
            return map['desk:' + id] || map[String(id)] || '';
        }
        return map['type:' + id] || map[String(id)] || '';
    }

    function typeIconUrl(type) {
        type = type || {};
        var icon = type.icon || {};
        var links = icon._links || icon.links || {};
        var urls = links.iconUrls || icon.iconUrls || icon.urls || {};
        return urls['96x96'] || urls['48x48'] || urls['32x32'] || urls['24x24']
            || urls['16x16'] || type.iconUrl || '';
    }

    function tile(href, title, lead, iconUrl, letter, fallbackUrl) {
        return ''
            + '<a class="pf-tile" href="' + esc(href) + '">'
            +   iconImgHtml(iconUrl, fallbackUrl, letter || title)
            +   '<div class="pf-tile-copy">'
            +     '<strong>' + esc(title || '') + '</strong>'
            +     (lead ? '<span>' + esc(lead) + '</span>' : '')
            +   '</div>'
            + '</a>';
    }

    function requestItemIcon(item) {
        item = item || {};
        var rt = item.requestType || item.type || {};
        return typeIconUrl(rt) || item.iconUrl || '';
    }

    function typeBelongsToGroup(type, groupId) {
        if (!type || groupId == null || groupId === '') {
            return false;
        }
        var gid = String(groupId);
        var ids = type.groupIds || type.groups || [];
        var i;
        if (ids && ids.length) {
            for (i = 0; i < ids.length; i++) {
                var raw = ids[i];
                var id = (raw && typeof raw === 'object' && raw.id != null) ? raw.id : raw;
                if (String(id) === gid) {
                    return true;
                }
            }
            return false;
        }
        if (type.groupId != null) {
            return String(type.groupId) === gid;
        }
        return false;
    }

    function resolveGroupTabsMode(tileProps) {
        var mode = tileProps && tileProps.groupTabs;
        if (mode === 'side' || mode === 'top' || mode === 'pills'
                || mode === 'underline' || mode === 'hidden') {
            return mode;
        }
        return 'side';
    }

    function groupTabsCssVars(tileProps) {
        tileProps = tileProps || {};
        var parts = [];
        var fs = tileProps.groupTabFontSize != null ? tileProps.groupTabFontSize : tileProps.fontSize;
        var fw = tileProps.groupTabFontWeight != null ? tileProps.groupTabFontWeight
            : (tileProps.fontWeight != null ? tileProps.fontWeight : '');
        var afw = tileProps.groupTabActiveFontWeight != null ? tileProps.groupTabActiveFontWeight : 700;
        var ff = tileProps.groupTabFontFamily || tileProps.fontFamily;
        var radius = tileProps.groupTabRadius != null ? tileProps.groupTabRadius : '';
        var color = tileProps.groupTabColor || tileProps.color || '';
        var bg = tileProps.groupTabBg || '';
        var activeColor = tileProps.groupTabActiveColor || '';
        var activeBg = '';
        if (tileProps.groupTabActiveUseGradient) {
            var angle = tileProps.groupTabActiveGradientAngle != null
                ? tileProps.groupTabActiveGradientAngle : 90;
            activeBg = 'linear-gradient(' + angle + 'deg, '
                + (tileProps.groupTabActiveGradientFrom || '#0047BB') + ', '
                + (tileProps.groupTabActiveGradientTo || '#0097D2') + ')';
            if (!activeColor) {
                activeColor = '#ffffff';
            }
        } else if (tileProps.groupTabActiveBg) {
            activeBg = tileProps.groupTabActiveBg;
        }
        var gap = tileProps.groupTabGap != null ? tileProps.groupTabGap : '';
        var pad = tileProps.groupTabPadding != null ? tileProps.groupTabPadding : '';
        if (fs != null && fs !== '') parts.push('--pf-group-fs:' + Number(fs) + 'px');
        if (fw !== '') parts.push('--pf-group-fw:' + fw);
        if (afw !== '') parts.push('--pf-group-active-fw:' + afw);
        if (ff) parts.push('--pf-group-ff:' + ff);
        if (radius !== '') parts.push('--pf-group-radius:' + Number(radius) + 'px');
        if (color) parts.push('--pf-group-color:' + color);
        if (bg) parts.push('--pf-group-bg:' + bg);
        if (activeColor) parts.push('--pf-group-active-color:' + activeColor);
        if (activeBg) parts.push('--pf-group-active-bg:' + activeBg);
        if (gap !== '') parts.push('--pf-group-gap:' + Number(gap) + 'px');
        if (pad !== '') {
            parts.push('--pf-group-pad-y:' + Number(pad) + 'px');
            parts.push('--pf-group-pad-x:' + Math.max(Number(pad) * 1.4, 10) + 'px');
        }
        return parts.join(';');
    }

    function buildDeskGroupsHtml(types, groups, deskId, tileProps) {
        tileProps = tileProps || {};
        var mode = resolveGroupTabsMode(tileProps);
        var list = groups || [];
        var allTypes = types || [];
        if (!list.length || mode === 'hidden') {
            return '<div class="pf-tile-grid">' + buildTypeTilesHtml(allTypes, deskId, tileProps) + '</div>';
        }
        var tabs = '';
        var panels = '';
        var g;
        var firstId = '';
        for (g = 0; g < list.length; g++) {
            var group = list[g] || {};
            var gid = group.id != null ? String(group.id) : '';
            if (!gid) {
                continue;
            }
            var filtered = [];
            var t;
            for (t = 0; t < allTypes.length; t++) {
                if (typeBelongsToGroup(allTypes[t], gid)) {
                    filtered.push(allTypes[t]);
                }
            }
            if (!filtered.length) {
                continue;
            }
            if (!firstId) {
                firstId = gid;
            }
            var active = gid === firstId;
            tabs += '<button type="button" class="pf-desk-group' + (active ? ' is-active' : '')
                + '" data-desk-group="' + esc(gid) + '" role="tab" aria-selected="'
                + (active ? 'true' : 'false') + '">'
                + esc(group.name || ('Группа ' + gid))
                + '</button>';
            panels += '<div class="pf-desk-group-panel" data-desk-group-panel="' + esc(gid) + '"'
                + (active ? '' : ' hidden') + ' role="tabpanel">'
                + '<div class="pf-tile-grid">'
                + buildTypeTilesHtml(filtered, deskId, tileProps)
                + '</div></div>';
        }
        // Stock portal hides request types with no group assignment.
        if (!tabs) {
            return '<div class="pf-tile-grid">' + buildTypeTilesHtml(allTypes, deskId, tileProps) + '</div>';
        }
        var vars = groupTabsCssVars(tileProps);
        return ''
            + '<div class="pf-desk-layout is-' + esc(mode) + '"'
            + (vars ? (' style="' + esc(vars) + '"') : '') + '>'
            +   '<div class="pf-desk-groups" role="tablist">' + tabs + '</div>'
            +   '<div class="pf-desk-types">' + panels + '</div>'
            + '</div>';
    }

    function listRow(href, title, meta, iconUrl, letter) {
        var icon = iconUrl
            ? '<img class="pf-list-icon" src="' + esc(iconUrl) + '" alt=""/>'
            : '<div class="pf-list-icon pf-tile-fallback" aria-hidden="true">'
                + esc((letter || title || '?').charAt(0)) + '</div>';
        return ''
            + '<a class="pf-list-row" href="' + esc(href) + '">'
            +   icon
            +   '<span class="pf-list-row-body">'
            +     '<strong>' + esc(title || '') + '</strong>'
            +     (meta ? '<span class="pf-meta">' + esc(meta) + '</span>' : '')
            +   '</span>'
            + '</a>';
    }

    function requestSummaryOf(item) {
        item = item || {};
        return item.summary
            || (item.requestFieldValues && findSummary(item))
            || 'Заявка';
    }

    function requestReporterOf(item) {
        var reporter = (item && (item.reporter || item.reporterAccount)) || {};
        return reporter.displayName || reporter.name || '';
    }

    function requestDeskNameOf(item, deskNames) {
        item = item || {};
        if (item.serviceDesk && (item.serviceDesk.projectName || item.serviceDesk.name)) {
            return item.serviceDesk.projectName || item.serviceDesk.name;
        }
        var id = item.serviceDeskId != null ? String(item.serviceDeskId) : '';
        if (deskNames && id && deskNames[id]) {
            return deskNames[id];
        }
        return item.serviceDeskName || item.projectName || '';
    }

    function requestIsOpen(item) {
        var cat = String((item && item.currentStatus && item.currentStatus.statusCategory) || '').toUpperCase();
        if (cat === 'COMPLETE' || cat === 'DONE' || cat === 'CLOSED') {
            return false;
        }
        var status = String((item && item.currentStatus && item.currentStatus.status) || item.status || '');
        if (/закрыт|реш[её]н|выполнен|отмен|done|closed|resolved|cancelled|canceled/i.test(status)) {
            return false;
        }
        return true;
    }

    function uniqueRequestTypes(items) {
        var seen = {};
        var out = [];
        var i;
        for (i = 0; i < (items || []).length; i++) {
            var rt = (items[i] && items[i].requestType) || {};
            var id = rt.id != null ? String(rt.id) : '';
            var name = rt.name || '';
            var key = id || name;
            if (!key || seen[key]) {
                continue;
            }
            seen[key] = true;
            out.push({ id: id || key, name: name || key });
        }
        out.sort(function (a, b) {
            return String(a.name).localeCompare(String(b.name), 'ru', { sensitivity: 'base' });
        });
        return out;
    }

    function requestTypeOptionsHtml(items) {
        var types = uniqueRequestTypes(items || []);
        var typeOpts = '<option value="">Любой тип запроса</option>';
        var t;
        for (t = 0; t < types.length; t++) {
            typeOpts += '<option value="' + esc(String(types[t].id)) + '">'
                + esc(types[t].name) + '</option>';
        }
        return typeOpts;
    }

    function buildReqToolbarHtml(items) {
        return ''
            + '<div class="pf-req-toolbar">'
            +   buildReqFilterControlHtml('status', {})
            +   buildReqFilterControlHtml('scope', {})
            +   buildReqFilterControlHtml('type', { typeOptionsHtml: requestTypeOptionsHtml(items) })
            +   buildReqSearchControlHtml({})
            + '</div>';
    }

    function buildReqFilterControlHtml(kind, props) {
        props = props || {};
        var style = styleFromProps(props,
            'box-sizing:border-box;width:100%;height:100%;min-height:36px;cursor:pointer;');
        if (kind === 'status') {
            return '<select class="pf-req-filter pf-req-control" data-req-filter="status"'
                + ' aria-label="Статус запросов" style="' + style + '">'
                +   '<option value="open">Открытые запросы</option>'
                +   '<option value="closed">Закрытые запросы</option>'
                +   '<option value="all">Все запросы</option>'
                + '</select>';
        }
        if (kind === 'scope') {
            return '<select class="pf-req-filter pf-req-control" data-req-filter="scope"'
                + ' aria-label="Автор запросов" style="' + style + '">'
                +   '<option value="mine">Созданные мной</option>'
                + '</select>';
        }
        return '<select class="pf-req-filter pf-req-control" data-req-filter="type"'
            + ' aria-label="Тип запроса" style="' + style + '">'
            + (props.typeOptionsHtml || '<option value="">Любой тип запроса</option>')
            + '</select>';
    }

    function buildReqSearchControlHtml(props) {
        props = props || {};
        var ph = props.placeholder || props.text || 'Поиск запросов';
        var style = styleFromProps(props,
            'box-sizing:border-box;width:100%;height:100%;min-height:36px;');
        return '<input type="search" class="pf-req-search pf-req-control" data-req-search="1"'
            + ' placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '" style="' + style + '"/>';
    }

    function buildHomeSearchControlHtml(props) {
        props = props || {};
        var ph = props.placeholder || props.text || 'Поиск по проектам и заявкам';
        var pad = props.padding != null && Number(props.padding) > 0 ? Number(props.padding) : 12;
        var styleProps = {};
        var key;
        for (key in props) {
            if (props.hasOwnProperty(key)) {
                styleProps[key] = props[key];
            }
        }
        styleProps.padding = pad;
        var style = styleFromProps(styleProps,
            'box-sizing:border-box;width:100%;min-height:40px;');
        return '<div class="pf-home-search-wrap">'
            + '<input type="search" class="pf-home-search pf-home-control" data-home-search="1"'
            + ' placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '" style="' + style + '"/>'
            + '<div class="pf-home-search-hits" hidden></div>'
            + '</div>';
    }

    function pageHasHomeSearchVisible(layout) {
        var els = pageElements(layout, 'home', {});
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'homeSearch' && !els[i].hidden) {
                return true;
            }
        }
        return false;
    }

    function pageHasHomeSearch(layout) {
        return pageHasHomeSearchVisible(layout);
    }

    function ensureHomeSearchElement(layout, portal) {
        if (!layout || !layout.pages || !layout.pages.home) {
            return layout;
        }
        if (pageHasHomeSearchVisible(layout)) {
            return layout;
        }
        // Drop hidden leftovers so a fresh search can be injected.
        var page0 = layout.pages.home;
        var raw0 = page0.elements || [];
        var cleaned = [];
        var ci;
        for (ci = 0; ci < raw0.length; ci++) {
            if (raw0[ci] && raw0[ci].type === 'homeSearch' && raw0[ci].hidden) {
                continue;
            }
            cleaned.push(raw0[ci]);
        }
        page0.elements = cleaned;
        var page = layout.pages.home;
        var els = page.elements || [];
        var listEl = null;
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'projectList') {
                listEl = els[i];
                break;
            }
        }
        var x = listEl ? Number(listEl.x || 40) : 40;
        var y = listEl ? Number(listEl.y || 280) : 280;
        var w = listEl ? Number(listEl.w || 640) : 640;
        var searchEl = {
            id: 'home-search',
            type: 'homeSearch',
            x: x,
            y: y,
            w: w,
            h: 48,
            z: 60,
            locked: false,
            hidden: false,
            name: 'Поиск проектов',
            props: {
                text: 'Поиск по проектам и заявкам',
                fontSize: 14,
                fontWeight: 500,
                color: '#0f172a',
                align: 'left',
                background: '#ffffff',
                borderRadius: 12,
                padding: 12,
                borderWidth: 2,
                borderStyle: 'solid',
                borderColor: '#e2e8f0',
                border: '2px solid #e2e8f0'
            }
        };
        if (listEl) {
            listEl.y = y + 56;
        }
        page.elements = [searchEl].concat(els);
        return layout;
    }

    function pageHasSlaBlock(layout) {
        var els = pageElements(layout, 'request', {});
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'slaBlock') {
                return true;
            }
        }
        return false;
    }

    function ensureSlaBlockElement(layout, portal) {
        if (!layout || !layout.pages || !layout.pages.request) {
            return layout;
        }
        if (pageHasSlaBlock(layout)) {
            return layout;
        }
        var page = layout.pages.request;
        var els = page.elements || [];
        var bodyEl = null;
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'requestBody') {
                bodyEl = els[i];
                break;
            }
        }
        var x = bodyEl ? Number(bodyEl.x || 40) : 40;
        var y = bodyEl ? Number(bodyEl.y || 230) : 230;
        var w = bodyEl ? Number(bodyEl.w || 640) : 640;
        var slaEl = {
            id: 'rq-sla',
            type: 'slaBlock',
            x: x,
            y: y,
            w: w,
            h: 120,
            z: 45,
            locked: false,
            hidden: false,
            name: 'SLA',
            props: {
                title: 'SLA',
                background: 'transparent',
                borderRadius: 12,
                padding: 0,
                autoHeight: true
            }
        };
        if (bodyEl) {
            bodyEl.y = y + 136;
        }
        page.elements = els.concat([slaEl]);
        return layout;
    }

    function buildRequestsTableHtml(items, opts) {
        opts = opts || {};
        var deskNames = opts.deskNames || {};
        var emptyLabel = opts.emptyLabel || 'Заявок пока нет';
        var omitToolbar = !!opts.omitToolbar;
        var toolbar = omitToolbar ? '' : buildReqToolbarHtml(items);

        var head = ''
            + '<thead><tr>'
            +   '<th class="pf-req-col-type">Тип</th>'
            +   '<th class="pf-req-col-key">Ссылка</th>'
            +   '<th class="pf-req-col-summary">Сводка</th>'
            +   '<th class="pf-req-col-desk">Проект службы поддержки</th>'
            +   '<th class="pf-req-col-status">Статус</th>'
            +   '<th class="pf-req-col-reporter">Инициатор запроса</th>'
            + '</tr></thead>';

        var body = '<tbody>';
        var i;
        var total = (items || []).length;
        for (i = 0; i < total; i++) {
            var it = items[i] || {};
            var key = it.issueKey || it.key || '';
            var summary = requestSummaryOf(it);
            var status = (it.currentStatus && it.currentStatus.status) || it.status || '';
            var typeName = (it.requestType && it.requestType.name) || '';
            var typeId = (it.requestType && it.requestType.id != null)
                ? String(it.requestType.id) : typeName;
            var iconUrl = requestItemIcon(it);
            var letter = typeName || summary || key || '?';
            var icon = iconUrl
                ? '<img class="pf-req-type-icon" src="' + esc(iconUrl) + '" alt="'
                    + esc(typeName || 'Тип') + '" title="' + esc(typeName || '') + '"/>'
                : '<div class="pf-req-type-icon pf-req-type-fallback" title="'
                    + esc(typeName || '') + '" aria-hidden="true">'
                    + esc(String(letter).charAt(0)) + '</div>';
            var desk = requestDeskNameOf(it, deskNames);
            var reporter = requestReporterOf(it) || opts.userName || '';
            var open = requestIsOpen(it) ? '1' : '0';
            var hay = [key, summary, status, typeName, desk, reporter].join(' ').toLowerCase();
            body += '<tr class="pf-req-row" data-href="#/request/' + esc(encodeURIComponent(key))
                + '" data-open="' + open + '" data-type="' + esc(typeId)
                + '" data-hay="' + esc(hay) + '">'
                +   '<td class="pf-req-col-type" data-label="Тип">' + icon + '</td>'
                +   '<td class="pf-req-col-key" data-label="Ссылка"><a class="pf-req-key" href="#/request/'
                +     esc(encodeURIComponent(key)) + '">' + esc(key) + '</a></td>'
                +   '<td class="pf-req-col-summary" data-label="Сводка">' + esc(summary) + '</td>'
                +   '<td class="pf-req-col-desk" data-label="Проект">' + esc(desk) + '</td>'
                +   '<td class="pf-req-col-status" data-label="Статус"><span class="pf-req-status" title="'
                +     esc(status) + '">' + esc(status) + '</span></td>'
                +   '<td class="pf-req-col-reporter" data-label="Инициатор">' + esc(reporter) + '</td>'
                + '</tr>';
        }
        body += '</tbody>';

        if (!total) {
            return toolbar
                + '<div class="pf-req-panel" data-req-total="0">'
                +   '<p class="pf-empty pf-req-empty">' + esc(emptyLabel) + '</p>'
                +   '<div class="pf-req-footer" hidden></div>'
                + '</div>';
        }

        return ''
            + toolbar
            + '<div class="pf-req-panel" data-req-total="' + total + '">'
            +   '<div class="pf-req-table-wrap">'
            +     '<table class="pf-req-table">' + head + body + '</table>'
            +   '</div>'
            +   '<p class="pf-empty pf-req-empty-filter" hidden>Ничего не найдено</p>'
            +   '<div class="pf-req-footer">1–' + total + ' из ' + total + '</div>'
            + '</div>';
    }

    function shell(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var body = opts.bodyHtml || '';
        var parts = {
            brand: (p.showBrand === '0' || p.showBrand === false) ? '' : brandRow(p),
            nav: (opts.showNav === false || p.showNav === '0' || p.showNav === false)
                ? ''
                : nav(opts.active || 'home', opts.userName, p, opts.userAvatarUrl),
            body: body
        };
        var order = String(p.chromeOrder || 'brand,nav,body').split(',');
        var html = cardOpen(p);
        var i;
        var seen = {};
        for (i = 0; i < order.length; i++) {
            var key = String(order[i] || '').replace(/^\s+|\s+$/g, '');
            if (!parts.hasOwnProperty(key) || seen[key]) {
                continue;
            }
            seen[key] = true;
            html += parts[key];
        }
        if (!seen.brand) {
            html += parts.brand;
        }
        if (!seen.nav) {
            html += parts.nav;
        }
        if (!seen.body) {
            html += parts.body;
        }
        return html + cardClose();
    }

    function renderHome(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var projects = opts.projects || [];
        var layout = opts.layout ? ensureHomeSearchElement(opts.layout, p) : opts.layout;
        if (hasFreeform(layout)) {
            return freeformShell({
                portal: p,
                layout: layout,
                pageName: 'home',
                active: 'home',
                userName: opts.userName,
                userAvatarUrl: opts.userAvatarUrl,
                heading: p.homeTitle,
                projects: projects
            });
        }
        var tiles = buildTilesHtml(projects);
        if (!tiles) {
            tiles = '<p class="pf-empty">' + esc(p.emptyProjects) + '</p>';
        }
        return shell({
            portal: p,
            active: 'home',
            userName: opts.userName,
            userAvatarUrl: opts.userAvatarUrl,
            bodyHtml: heading(p.homeTitle, p.homeSubtitle)
                + '<div class="pf-home-search-wrap">'
                +   '<input type="search" class="pf-home-search" placeholder="Поиск по проектам и заявкам"'
                +   ' aria-label="Поиск по проектам и заявкам"/>'
                +   '<div class="pf-home-search-hits" hidden></div>'
                + '</div>'
                + '<div class="pf-tile-grid">' + tiles + '</div>'
        });
    }

    function findPageElementProps(layout, pageName, type) {
        var els = pageElements(layout, pageName, {});
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === type && !els[i].hidden) {
                return els[i].props || {};
            }
        }
        return {};
    }

    function renderDesk(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var types = opts.types || [];
        var groups = opts.groups || [];
        var deskId = opts.deskId || '';
        var deskTitle = opts.deskTitle || 'Проект';
        var typeListProps = findPageElementProps(opts.layout, 'desk', 'typeList');
        var body = types.length
            ? buildDeskGroupsHtml(types, groups, deskId, typeListProps)
            : '<p class="pf-empty">' + esc(p.emptyTypes) + '</p>';
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'desk',
                active: 'home',
                userName: opts.userName,
                userAvatarUrl: opts.userAvatarUrl,
                heading: deskTitle,
                types: types,
                groups: groups,
                deskId: deskId
            });
        }
        return shell({
            portal: p,
            active: 'home',
            userName: opts.userName,
            userAvatarUrl: opts.userAvatarUrl,
            bodyHtml: crumb([
                    { href: '#/', label: 'Проекты' },
                    { label: deskTitle }
                ])
                + heading(deskTitle, p.deskSubtitle)
                + body
        });
    }

    function pageHasReqControls(layout, pageName) {
        var els = pageElements(layout, pageName || 'requests', {});
        var i;
        for (i = 0; i < els.length; i++) {
            var t = els[i] && els[i].type;
            if (t === 'reqFilterStatus' || t === 'reqFilterScope'
                    || t === 'reqFilterType' || t === 'reqSearch') {
                return true;
            }
        }
        return false;
    }

    function ensureReqControlElements(layout, portal) {
        if (!layout || !layout.pages || !layout.pages.requests) {
            return layout;
        }
        var page = layout.pages.requests;
        var els = page.elements || [];
        if (pageHasReqControls(layout, 'requests')) {
            return layout;
        }
        var listEl = null;
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'requestList') {
                listEl = els[i];
                break;
            }
        }
        var x = listEl ? Number(listEl.x || 40) : 40;
        var y = listEl ? Number(listEl.y || 280) : 280;
        var w = listEl ? Number(listEl.w || 640) : 640;
        function ctrl(extra) {
            var out = {
                fontSize: 14, fontWeight: 500, color: '#172b4d', align: 'left',
                background: '#ffffff', borderRadius: 8, padding: 0,
                borderWidth: 1, borderStyle: 'solid', borderColor: '#dfe1e6',
                border: '1px solid #dfe1e6'
            };
            var k;
            if (extra) {
                for (k in extra) {
                    if (extra.hasOwnProperty(k)) out[k] = extra[k];
                }
            }
            return out;
        }
        var inject = [
            { id: 'req-filter-status', type: 'reqFilterStatus', x: x, y: y, w: Math.min(200, w), h: 36, z: 45,
                locked: false, hidden: false, name: 'Фильтр статуса', props: ctrl() },
            { id: 'req-filter-scope', type: 'reqFilterScope', x: x + Math.min(212, w * 0.33), y: y,
                w: Math.min(180, w), h: 36, z: 46, locked: false, hidden: false, name: 'Фильтр автора', props: ctrl() },
            { id: 'req-filter-type', type: 'reqFilterType', x: x + Math.min(404, w * 0.66), y: y,
                w: Math.min(236, w), h: 36, z: 47, locked: false, hidden: false, name: 'Фильтр типа', props: ctrl() },
            { id: 'req-search', type: 'reqSearch', x: x, y: y + 48, w: w, h: 36, z: 48,
                locked: false, hidden: false, name: 'Поиск заявок', props: ctrl({ text: 'Поиск запросов' }) }
        ];
        if (listEl) {
            listEl.y = y + 96;
        }
        page.elements = inject.concat(els);
        return layout;
    }

    function renderRequests(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var items = opts.items || [];
        var layout = opts.layout ? ensureReqControlElements(opts.layout, p) : opts.layout;
        var omitToolbar = pageHasReqControls(layout, 'requests');
        var table = buildRequestsTableHtml(items, {
            deskNames: opts.deskNames || {},
            userName: opts.userName,
            emptyLabel: p.emptyRequests,
            omitToolbar: omitToolbar
        });
        if (hasFreeform(layout)) {
            return freeformShell({
                portal: p,
                layout: layout,
                pageName: 'requests',
                active: 'requests',
                userName: opts.userName,
                userAvatarUrl: opts.userAvatarUrl,
                heading: p.requestsTitle,
                listHtml: table,
                items: items,
                reqTypeOptionsHtml: requestTypeOptionsHtml(items),
                omitReqToolbar: omitToolbar
            });
        }
        return shell({
            portal: p,
            active: 'requests',
            userName: opts.userName,
            userAvatarUrl: opts.userAvatarUrl,
            bodyHtml: heading(p.requestsTitle, p.requestsSubtitle) + table
        });
    }

    function findSummary(item) {
        var vals = item.requestFieldValues || [];
        var i;
        for (i = 0; i < vals.length; i++) {
            if (vals[i] && (vals[i].fieldId === 'summary' || vals[i].label === 'Summary')) {
                return vals[i].value || '';
            }
        }
        return '';
    }

    function renderProfile(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var name = opts.name || 'Пользователь';
        var email = opts.email || '';
        var key = opts.key || '';
        var avatar = opts.avatarUrl
            ? '<img class="pf-avatar" src="' + esc(opts.avatarUrl) + '" alt=""/>'
            : '<div class="pf-avatar pf-tile-fallback" aria-hidden="true">'
                + esc(name.charAt(0)) + '</div>';
        var profileHtml = ''
            + '<div class="pf-profile-user">'
            +   avatar
            +   '<div>'
            +     '<div class="pf-profile-name">' + esc(name) + '</div>'
            +     (email ? '<div class="pf-meta">' + esc(email) + '</div>' : '')
            +     (key ? '<div class="pf-meta">' + esc(String(key)) + '</div>' : '')
            +   '</div>'
            + '</div>';
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'profile',
                active: 'profile',
                userName: opts.userName || name,
                userAvatarUrl: opts.userAvatarUrl || opts.avatarUrl,
                heading: p.profileTitle,
                profileHtml: profileHtml
            });
        }
        return shell({
            portal: p,
            active: 'profile',
            userName: opts.userName || name,
            userAvatarUrl: opts.userAvatarUrl || opts.avatarUrl,
            bodyHtml: heading(p.profileTitle, p.profileSubtitle)
                + '<div class="pf-profile">' + profileHtml + '</div>'
        });
    }

    function renderCreate(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var deskTitle = opts.deskTitle || 'Проект';
        var typeTitle = opts.typeTitle || 'Заявка';
        var deskId = opts.deskId || '';
        var fieldsHtml = opts.fieldsHtml || '<p class="pf-empty">Загрузка полей…</p>';
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'create',
                active: 'home',
                userName: opts.userName,
                userAvatarUrl: opts.userAvatarUrl,
                heading: typeTitle,
                fieldsHtml: fieldsHtml
            });
        }
        return shell({
            portal: p,
            active: 'home',
            userName: opts.userName,
            userAvatarUrl: opts.userAvatarUrl,
            bodyHtml: crumb([
                    { href: '#/', label: 'Проекты' },
                    { href: '#/desk/' + encodeURIComponent(deskId), label: deskTitle },
                    { label: typeTitle }
                ])
                + heading(typeTitle, p.createSubtitle)
                + '<div class="pf-create-host">' + fieldsHtml + '</div>'
        });
    }

    function renderRequest(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var key = opts.issueKey || '';
        var body = opts.bodyHtml || '';
        var layout = opts.layout;
        if (hasFreeform(layout)) {
            return freeformShell({
                portal: p,
                layout: layout,
                pageName: 'request',
                active: 'requests',
                userName: opts.userName,
                userAvatarUrl: opts.userAvatarUrl,
                heading: key,
                bodyHtml: body
            });
        }
        return shell({
            portal: p,
            active: 'requests',
            userName: opts.userName,
            userAvatarUrl: opts.userAvatarUrl,
            bodyHtml: crumb([
                    { href: '#/requests', label: 'Мои заявки' },
                    { label: key }
                ])
                + heading(key, opts.summary || '')
                + '<div class="pf-request-host">' + body + '</div>'
        });
    }



    function resolveBackground(props) {
        props = props || {};
        if (props.useGradient) {
            var angle = props.gradientAngle != null ? props.gradientAngle : 135;
            var from = props.gradientFrom || props.background || '#0047BB';
            var to = props.gradientTo || '#0097D2';
            return 'linear-gradient(' + angle + 'deg, ' + from + ', ' + to + ')';
        }
        return props.background || '';
    }

    function resolveBorder(props) {
        props = props || {};
        if (props.border != null && props.border !== '') {
            return props.border;
        }
        var width = props.borderWidth;
        if (width == null || width === '' || Number(width) === 0 || isNaN(Number(width))) {
            return '';
        }
        return Number(width) + 'px ' + (props.borderStyle || 'solid') + ' '
            + (props.borderColor || '#e2e8f0');
    }

    function styleFromProps(props, extra) {
        props = props || {};
        var parts = [];
        if (props.fontSize != null) parts.push('font-size:' + Number(props.fontSize) + 'px');
        if (props.fontWeight != null) parts.push('font-weight:' + props.fontWeight);
        if (props.fontFamily) parts.push('font-family:' + props.fontFamily);
        if (props.color) parts.push('color:' + props.color);
        if (props.align) parts.push('text-align:' + props.align);
        var bg = resolveBackground(props);
        if (bg) parts.push('background:' + bg);
        if (props.borderRadius != null && props.borderRadius !== '') {
            parts.push('border-radius:' + Number(props.borderRadius) + 'px');
        }
        if (props.padding != null && props.padding !== '') {
            parts.push('padding:' + Number(props.padding) + 'px');
        }
        if (props.opacity != null && props.opacity !== 1) parts.push('opacity:' + props.opacity);
        if (props.lineHeight) parts.push('line-height:' + props.lineHeight);
        var border = resolveBorder(props);
        if (border) parts.push('border:' + border);
        if (props.boxShadow) parts.push('box-shadow:' + props.boxShadow);
        if (extra) parts.push(extra);
        return parts.join(';');
    }

    function navButtonDefaults(pageName, p) {
        p = mergePortal(p);
        var y = 100;
        var h = 40;
        return [
            { id: pageName + '-nav-projects', type: 'navButton', x: 40, y: y, w: 120, h: h, z: 20,
                locked: false, hidden: false, name: 'Кнопка: Проекты',
                props: { text: p.navProjects || 'Проекты', href: '#/', navKey: 'home',
                    fontSize: 14, fontWeight: 600, color: '#334155', align: 'center',
                    background: '#eef2f7', useGradient: false,
                    inactiveBackground: '#eef2f7', inactiveColor: '#334155',
                    activeUseGradient: true, activeColor: '#ffffff',
                    gradientFrom: p.accentFrom || '#0047BB',
                    gradientTo: p.accentTo || '#0097D2', gradientAngle: 90,
                    borderRadius: 999, padding: 8 } },
            { id: pageName + '-nav-requests', type: 'navButton', x: 172, y: y, w: 140, h: h, z: 21,
                locked: false, hidden: false, name: 'Кнопка: Мои заявки',
                props: { text: p.navRequests || 'Мои заявки', href: '#/requests', navKey: 'requests',
                    fontSize: 14, fontWeight: 600, color: '#334155', align: 'center',
                    background: '#eef2f7', useGradient: false,
                    inactiveBackground: '#eef2f7', inactiveColor: '#334155',
                    activeUseGradient: true, activeColor: '#ffffff',
                    gradientFrom: p.accentFrom || '#0047BB',
                    gradientTo: p.accentTo || '#0097D2', gradientAngle: 90,
                    borderRadius: 999, padding: 8 } },
            { id: pageName + '-nav-profile', type: 'navButton', x: 324, y: y, w: 44, h: h, z: 22,
                locked: false, hidden: false, name: 'Кнопка: Профиль',
                props: { text: '', href: '#/profile', navKey: 'profile', showLabel: false,
                    fontSize: 14, fontWeight: 600, color: '#334155', align: 'center',
                    background: '#eef2f7', useGradient: false,
                    inactiveBackground: '#eef2f7', inactiveColor: '#334155',
                    activeUseGradient: true, activeColor: '#ffffff',
                    gradientFrom: p.accentFrom || '#0047BB',
                    gradientTo: p.accentTo || '#0097D2', gradientAngle: 90,
                    borderRadius: 999, padding: 4 } }
        ];
    }

    function chromeDefaults(pageName, p) {
        p = mergePortal(p);
        var prefix = (pageName === 'chrome' || pageName === 'shared') ? 'chrome' : pageName;
        var W = 640;
        var x = 40;
        return [
            { id: prefix + '-brand', type: 'brand', x: x, y: 36, w: W, h: 52, z: 10,
                locked: false, hidden: false, name: 'Бренд',
                props: { fontSize: 18, fontWeight: 700, color: '#0f172a', align: 'left',
                    borderRadius: 0, href: '#/' } }
        ].concat(navButtonDefaults(prefix, p));
    }

    function defaultPageElements(pageName, p) {
        p = mergePortal(p);
        var W = 640;
        var x = 40;
        var base = chromeDefaults(pageName, p);
        if (pageName === 'home') {
            return base.concat([
                { id: 'home-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: p.homeTitle, fontSize: 30, fontWeight: 700, color: '#0f172a', align: 'left', borderRadius: 0 } },
                { id: 'home-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                    props: { text: p.homeSubtitle, fontSize: 15, fontWeight: 500, color: '#475569', align: 'left',
                        background: 'transparent', accentBar: true, borderRadius: 0 } },
                { id: 'home-search', type: 'homeSearch', x: x, y: 268, w: W, h: 48, z: 60, locked: false, hidden: false,
                    name: 'Поиск проектов',
                    props: { text: 'Поиск по проектам и заявкам', fontSize: 14, fontWeight: 500, color: '#0f172a',
                        align: 'left', background: '#ffffff', borderRadius: 12, padding: 12,
                        borderWidth: 2, borderStyle: 'solid', borderColor: '#e2e8f0',
                        border: '2px solid #e2e8f0' } },
                { id: 'home-tiles', type: 'projectList', x: x, y: 332, w: W, h: 200, z: 50, locked: false, hidden: false, name: 'Проекты',
                    props: { layout: 'list', autoHeight: true, tileRadius: 16, tileGap: 10, tileBg: '#ffffff',
                        tileBorder: '1px solid #e2e8f0', columns: 2, background: 'transparent',
                        borderRadius: 0, padding: 0 } }
            ]);
        }
        if (pageName === 'desk') {
            return base.concat([
                { id: 'desk-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: '', fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left', borderRadius: 0 } },
                { id: 'desk-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                    props: { text: p.deskSubtitle, fontSize: 15, color: '#475569', align: 'left', accentBar: true, borderRadius: 0 } },
                { id: 'desk-tiles', type: 'typeList', x: x, y: 280, w: W, h: 200, z: 50, locked: false, hidden: false, name: 'Типы запросов',
                    props: { layout: 'list', autoHeight: true, tileRadius: 16, tileGap: 10, tileBg: '#ffffff',
                        tileBorder: '1px solid #e2e8f0', columns: 2, background: 'transparent',
                        borderRadius: 0, padding: 0, groupTabs: 'side', groupTabGap: 6,
                        groupTabRadius: 6, groupTabFontSize: 14 } }
            ]);
        }
        if (pageName === 'create') {
            return base.concat([
                { id: 'create-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: '', fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left', borderRadius: 0 } },
                { id: 'create-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                    props: { text: p.createSubtitle, fontSize: 15, color: '#475569', align: 'left', accentBar: true, borderRadius: 0 } },
                { id: 'create-form', type: 'createForm', x: x, y: 280, w: W, h: 480, z: 50, locked: false, hidden: false, name: 'Форма',
                    props: { background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true } }
            ]);
        }
        if (pageName === 'requests') {
            function reqCtrlProps(extra) {
                var out = {
                    fontSize: 14, fontWeight: 500, color: '#172b4d', align: 'left',
                    background: '#ffffff', borderRadius: 8, padding: 0,
                    borderWidth: 1, borderStyle: 'solid', borderColor: '#dfe1e6',
                    border: '1px solid #dfe1e6'
                };
                var k;
                if (extra) {
                    for (k in extra) {
                        if (extra.hasOwnProperty(k)) {
                            out[k] = extra[k];
                        }
                    }
                }
                return out;
            }
            return base.concat([
                { id: 'req-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: p.requestsTitle, fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left', borderRadius: 0 } },
                { id: 'req-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                    props: { text: p.requestsSubtitle, fontSize: 15, color: '#475569', align: 'left', accentBar: true, borderRadius: 0 } },
                { id: 'req-filter-status', type: 'reqFilterStatus', x: x, y: 268, w: 200, h: 36, z: 45, locked: false, hidden: false,
                    name: 'Фильтр статуса', props: reqCtrlProps() },
                { id: 'req-filter-scope', type: 'reqFilterScope', x: x + 212, y: 268, w: 180, h: 36, z: 46, locked: false, hidden: false,
                    name: 'Фильтр автора', props: reqCtrlProps() },
                { id: 'req-filter-type', type: 'reqFilterType', x: x + 404, y: 268, w: 236, h: 36, z: 47, locked: false, hidden: false,
                    name: 'Фильтр типа', props: reqCtrlProps() },
                { id: 'req-search', type: 'reqSearch', x: x, y: 316, w: W, h: 36, z: 48, locked: false, hidden: false,
                    name: 'Поиск заявок', props: reqCtrlProps({ text: 'Поиск запросов' }) },
                { id: 'req-list', type: 'requestList', x: x, y: 368, w: W, h: 200, z: 50, locked: false, hidden: false, name: 'Список заявок',
                    props: { layout: 'list', autoHeight: true, tileRadius: 16, tileGap: 8, background: 'transparent',
                        borderRadius: 0, padding: 0 } }
            ]);
        }
        if (pageName === 'request') {
            return base.concat([
                { id: 'rq-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: '', fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left', borderRadius: 0 } },
                { id: 'rq-sla', type: 'slaBlock', x: x, y: 220, w: W, h: 120, z: 45, locked: false, hidden: false, name: 'SLA',
                    props: { title: 'SLA', background: 'transparent', borderRadius: 12, padding: 0, autoHeight: true } },
                { id: 'rq-body', type: 'requestBody', x: x, y: 356, w: W, h: 420, z: 50, locked: false, hidden: false, name: 'Тело заявки',
                    props: { background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true } }
            ]);
        }
        return base.concat([
            { id: 'prof-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                props: { text: p.profileTitle, fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left', borderRadius: 0 } },
            { id: 'prof-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                props: { text: p.profileSubtitle, fontSize: 15, color: '#475569', align: 'left', accentBar: true, borderRadius: 0 } },
            { id: 'prof-card', type: 'profileCard', x: x, y: 280, w: W, h: 160, z: 50, locked: false, hidden: false, name: 'Карточка профиля',
                props: { background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true } }
        ]);
    }

    function migrateNavElements(els, pageName, p) {
        var out = [];
        var i;
        var hadNav = false;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'nav') {
                if (!hadNav) {
                    var btns = navButtonDefaults(pageName, p);
                    var y = els[i].y != null ? els[i].y : 100;
                    var x0 = els[i].x != null ? els[i].x : 40;
                    btns[0].x = x0; btns[0].y = y;
                    btns[1].x = x0 + 132; btns[1].y = y;
                    btns[2].x = x0 + 284; btns[2].y = y;
                    out = out.concat(btns);
                    hadNav = true;
                }
            } else {
                var el = els[i];
                if (el && el.type === 'navButton' && el.props) {
                    if (el.props.navKey === 'profile' && el.props.showLabel == null) {
                        el.props.showLabel = false;
                    }
                    if (el.props.activeUseGradient == null && !el.props.activeBackground) {
                        el.props.activeUseGradient = true;
                        if (!el.props.activeColor) {
                            el.props.activeColor = '#ffffff';
                        }
                    }
                    if (!el.props.inactiveBackground) {
                        el.props.inactiveBackground = '#eef2f7';
                    }
                    if (!el.props.inactiveColor) {
                        el.props.inactiveColor = '#334155';
                    }
                }
                out.push(el);
            }
        }
        return out;
    }

    function pageElements(layout, pageName, p) {
        p = mergePortal(p);
        var chrome = ensureSharedChrome(layout, p);
        var body = pageBodyElements(layout, pageName, p);
        if (layout && layout.pages) {
            if (!layout.pages[pageName]) {
                layout.pages[pageName] = { elements: body.slice() };
            } else {
                layout.pages[pageName].elements = body.slice();
            }
        }
        return chrome.concat(body);
    }

    function hasFreeform(layout) {
        if (!layout) {
            return false;
        }
        if (layout.freeform) {
            return true;
        }
        // Upgrades sometimes drop the flag while pages stay — keep freeform UI.
        if (layout.pages && typeof layout.pages === 'object') {
            var name;
            for (name in layout.pages) {
                if (!layout.pages.hasOwnProperty(name)) {
                    continue;
                }
                var page = layout.pages[name];
                if (page && page.elements && page.elements.length) {
                    return true;
                }
            }
        }
        return false;
    }

    function tileClass(layoutMode) {
        if (layoutMode === 'grid') return 'pf-tile pf-tile-grid-item';
        if (layoutMode === 'cards') return 'pf-tile pf-tile-card';
        return 'pf-tile';
    }

    function styledTile(href, title, lead, iconUrl, letter, tileProps, fallbackUrl) {
        tileProps = tileProps || {};
        var radius = tileProps.tileRadius != null ? tileProps.tileRadius : 16;
        var bg = tileProps.tileBg || '#ffffff';
        var border = tileProps.tileBorder || '1px solid #e2e8f0';
        return ''
            + '<a class="' + tileClass(tileProps.layout) + '" href="' + esc(href) + '" style="'
            + 'border-radius:' + Number(radius) + 'px;background:' + bg + ';border:' + border + '">'
            +   iconImgHtml(iconUrl, fallbackUrl, letter || title)
            +   '<div class="pf-tile-copy">'
            +     '<strong>' + esc(title || '') + '</strong>'
            +     (lead ? '<span>' + esc(lead) + '</span>' : '')
            +   '</div>'
            + '</a>';
    }

    function buildTilesHtml(projects, tileProps) {
        tileProps = tileProps || {};
        var tiles = '';
        var i;
        for (i = 0; i < (projects || []).length; i++) {
            var d = projects[i] || {};
            var title = d.projectName || d.name || ('Проект ' + d.id);
            var lead = d.description || d.projectKey || 'Открыть типы запросов';
            var custom = mappedIconUrl(tileProps, 'desk', d.id);
            tiles += styledTile('#/desk/' + encodeURIComponent(d.id), title, lead,
                custom || d.iconUrl, title, tileProps, custom ? '' : (d.fallbackIconUrl || ''));
        }
        return tiles;
    }

    function buildTypeTilesHtml(types, deskId, tileProps) {
        tileProps = tileProps || {};
        var tiles = '';
        var i;
        for (i = 0; i < (types || []).length; i++) {
            var t = types[i] || {};
            var title = t.name || ('Тип ' + t.id);
            var lead = t.description || t.helpText || 'Создать заявку';
            var custom = mappedIconUrl(tileProps, 'type', deskId + ':' + t.id)
                || mappedIconUrl(tileProps, 'type', t.id);
            tiles += styledTile(
                '#/desk/' + encodeURIComponent(deskId) + '/create/' + encodeURIComponent(t.id),
                title, lead, custom || typeIconUrl(t), title, tileProps
            );
        }
        return tiles;
    }

    function listHostStyle(props) {
        props = props || {};
        var layoutMode = props.layout || 'list';
        var gap = props.tileGap != null ? props.tileGap : 10;
        var cols = Number(props.columns || 2) || 2;
        var extra = 'width:100%;box-sizing:border-box;overflow:visible;';
        if (props.autoHeight !== false) {
            extra += 'height:auto;min-height:' + (props.minHeight || 40) + 'px;';
        } else {
            extra += 'height:100%;overflow:auto;';
        }
        if (layoutMode === 'grid' || layoutMode === 'cards') {
            extra += 'display:grid;grid-template-columns:repeat(' + cols + ',minmax(0,1fr));gap:' + gap + 'px;';
        } else {
            extra += 'display:flex;flex-direction:column;gap:' + gap + 'px;';
        }
        return styleFromProps(props, extra);
    }

    function renderElement(el, ctx) {
        if (!el || el.hidden) {
            return '';
        }
        var p = ctx.portal;
        var props = el.props || {};
        var inner = '';
        var type = el.type;
        // Content hosts always auto-height on live pages — fixed designer h is only a min.
        var autoH = props.autoHeight !== false && (type === 'projectList' || type === 'typeList'
            || type === 'requestList' || type === 'createForm' || type === 'requestBody'
            || type === 'profileCard' || type === 'heading' || type === 'text'
            || type === 'reqFilterStatus' || type === 'reqFilterScope'
            || type === 'reqFilterType' || type === 'reqSearch'
            || type === 'homeSearch' || type === 'slaBlock');
        if (type === 'createForm' || type === 'requestBody' || type === 'profileCard'
                || type === 'projectList' || type === 'typeList' || type === 'requestList'
                || type === 'slaBlock') {
            autoH = true;
        }

        if (type === 'brand') {
            if (props.href == null || props.href === '') {
                props.href = '#/';
            }
            inner = '<div class="pf-brand-wrap" style="' + styleFromProps(props,
                'width:100%;height:100%;box-sizing:border-box;display:flex;align-items:center;')
                + '">' + brandRow(p, props) + '</div>';
        } else if (type === 'nav') {
            inner = nav(ctx.active || 'home', ctx.userName, p, ctx.userAvatarUrl);
        } else if (type === 'navButton') {
            var isActive = props.navKey && props.navKey === (ctx.active || 'home');
            var isProfileNav = props.navKey === 'profile';
            var showProfileLabel = isProfileNav && props.showLabel === true;
            var label = props.text || '';
            if (isProfileNav && showProfileLabel && ctx.userName
                    && (!label || label === 'admin' || label === (p.navProfile || 'Профиль'))) {
                label = ctx.userName;
            }
            var btnProps = {};
            var key;
            for (key in props) {
                if (props.hasOwnProperty(key)) btnProps[key] = props[key];
            }
            if (isActive) {
                var useActiveGrad = props.activeUseGradient != null
                    ? !!props.activeUseGradient
                    : (props.activeBackground ? false : true);
                btnProps.useGradient = useActiveGrad;
                if (useActiveGrad) {
                    btnProps.gradientFrom = props.activeGradientFrom || props.gradientFrom
                        || p.accentFrom || '#0047BB';
                    btnProps.gradientTo = props.activeGradientTo || props.gradientTo
                        || p.accentTo || '#0097D2';
                    btnProps.gradientAngle = props.gradientAngle != null ? props.gradientAngle : 90;
                    btnProps.background = '';
                } else {
                    btnProps.background = props.activeBackground || props.background
                        || (p.accentFrom || '#0047BB');
                }
                btnProps.color = props.activeColor || '#ffffff';
            } else {
                btnProps.useGradient = false;
                btnProps.background = props.inactiveBackground || props.background || '#eef2f7';
                btnProps.color = props.inactiveColor || (props.color === '#ffffff' ? '#334155' : (props.color || '#334155'));
            }
            var profileTitle = ctx.userName || p.navProfile || 'Профиль';
            var innerHtml;
            if (isProfileNav && !showProfileLabel) {
                innerHtml = avatarMarkup(ctx.userAvatarUrl, profileTitle);
            } else {
                innerHtml = esc(label);
            }
            inner = '<a class="pf-nav-btn' + (isActive ? ' is-active' : '')
                + (isProfileNav && !showProfileLabel ? ' pf-nav-btn-avatar' : '')
                + '" href="' + esc(props.href || '#/')
                + '" title="' + esc(isProfileNav ? profileTitle : (label || ''))
                + '" style="' + styleFromProps(btnProps,
                    'display:flex;align-items:center;justify-content:center;width:100%;height:100%;'
                    + 'text-decoration:none;box-sizing:border-box;white-space:nowrap;')
                + '">' + innerHtml + '</a>';
        } else if (type === 'heading') {
            var title = props.text != null && props.text !== '' ? props.text : (ctx.heading || '');
            inner = wrapObjectLink(
                '<h1 class="pf-title pf-free-heading" style="' + styleFromProps(props) + '">' + esc(title) + '</h1>',
                props
            );
        } else if (type === 'text') {
            var t = props.text != null ? props.text : '';
            var bar = props.accentBar ? ' pf-free-accent' : '';
            inner = wrapObjectLink(
                '<p class="pf-subtitle pf-free-text' + bar + '" style="' + styleFromProps(props) + '">' + esc(t) + '</p>',
                props
            );
        } else if (type === 'image') {
            var imgRadius = props.borderRadius != null ? Number(props.borderRadius) : 12;
            if (props.src) {
                inner = '<img class="pf-free-image" src="' + esc(props.src) + '" alt="' + esc(props.alt || '') + '"'
                    + ' style="width:100%;height:100%;object-fit:' + esc(props.objectFit || 'contain')
                    + ';border-radius:' + imgRadius + 'px;display:block"/>';
            } else {
                inner = '<div class="pf-free-image-ph">Картинка</div>';
            }
            inner = '<div class="pf-image-wrap" style="' + styleFromProps(props,
                'width:100%;height:100%;box-sizing:border-box;overflow:hidden;')
                + '">' + inner + '</div>';
            inner = wrapObjectLink(inner, props);
        } else if (type === 'button') {
            var bprops = {};
            for (key in props) {
                if (props.hasOwnProperty(key)) bprops[key] = props[key];
            }
            if (!bprops.background && !bprops.useGradient) {
                bprops.useGradient = true;
                bprops.gradientFrom = bprops.gradientFrom || p.accentFrom;
                bprops.gradientTo = bprops.gradientTo || p.accentTo;
                bprops.color = bprops.color || '#ffffff';
            }
            if (bprops.borderRadius == null) bprops.borderRadius = 999;
            inner = '<a class="pf-free-btn" href="' + esc(props.href || '#/') + '" style="'
                + styleFromProps(bprops, 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;'
                    + 'text-decoration:none;box-sizing:border-box;font-weight:600')
                + '">' + esc(props.text || 'Кнопка') + '</a>';
        } else if (type === 'panel') {
            inner = wrapObjectLink(
                '<div class="pf-free-panel" style="' + styleFromProps(props,
                    'width:100%;height:100%;box-sizing:border-box;') + '">' + esc(props.text || '') + '</div>',
                props
            );
        } else if (type === 'projectList') {
            var projHtml = ctx.tilesHtml;
            if (!projHtml && ctx.projects) {
                projHtml = buildTilesHtml(ctx.projects, props);
            }
            inner = '<div class="pf-tile-grid pf-free-host" style="' + listHostStyle(props) + '">'
                + (projHtml || '<p class="pf-empty">' + esc(p.emptyProjects) + '</p>') + '</div>';
        } else if (type === 'homeSearch') {
            inner = buildHomeSearchControlHtml(props);
        } else if (type === 'slaBlock') {
            inner = '<div class="cp-sla-host cp-sla-canvas pf-free-host" data-cp-sla-slot="canvas"'
                + ' style="' + listHostStyle(props) + '" aria-live="polite"></div>';
        } else if (type === 'typeList') {
            var typeHtml = ctx.tilesHtml;
            if (!typeHtml && ctx.types) {
                typeHtml = buildDeskGroupsHtml(ctx.types, ctx.groups || [], ctx.deskId || '', props);
            }
            inner = '<div class="pf-free-host pf-desk-host" style="' + listHostStyle(props) + '">'
                + (typeHtml || '<p class="pf-empty">' + esc(p.emptyTypes) + '</p>') + '</div>';
        } else if (type === 'reqFilterStatus') {
            inner = buildReqFilterControlHtml('status', props);
        } else if (type === 'reqFilterScope') {
            inner = buildReqFilterControlHtml('scope', props);
        } else if (type === 'reqFilterType') {
            inner = buildReqFilterControlHtml('type', {
                fontSize: props.fontSize,
                fontWeight: props.fontWeight,
                fontFamily: props.fontFamily,
                color: props.color,
                background: props.background,
                useGradient: props.useGradient,
                gradientFrom: props.gradientFrom,
                gradientTo: props.gradientTo,
                gradientAngle: props.gradientAngle,
                borderRadius: props.borderRadius,
                padding: props.padding,
                border: props.border,
                borderWidth: props.borderWidth,
                borderStyle: props.borderStyle,
                borderColor: props.borderColor,
                boxShadow: props.boxShadow,
                typeOptionsHtml: ctx.reqTypeOptionsHtml || requestTypeOptionsHtml(ctx.items || [])
            });
        } else if (type === 'reqSearch') {
            inner = buildReqSearchControlHtml(props);
        } else if (type === 'requestList') {
            var listHtml = ctx.listHtml;
            if (!listHtml) {
                listHtml = buildRequestsTableHtml([], {
                    emptyLabel: p.emptyRequests,
                    omitToolbar: !!ctx.omitReqToolbar
                });
            }
            inner = '<div class="pf-req-host pf-free-host" style="' + listHostStyle(props) + '">'
                + listHtml + '</div>';
        } else if (type === 'createForm') {
            inner = '<div class="pf-create-host pf-free-host" style="' + listHostStyle(props) + '">'
                + (ctx.fieldsHtml || '') + '</div>';
        } else if (type === 'profileCard') {
            inner = '<div class="pf-profile pf-free-host" style="' + styleFromProps(props,
                'width:100%;box-sizing:border-box;' + (autoH ? 'height:auto;min-height:100%;' : 'height:100%;')) + '">'
                + (ctx.profileHtml || '') + '</div>';
        } else if (type === 'requestBody') {
            inner = '<div class="pf-request-host pf-free-host" style="' + listHostStyle(props) + '">'
                + (ctx.bodyHtml || '') + '</div>';
        } else {
            inner = '<div style="' + styleFromProps(props) + '">' + esc(props.text || el.name || type) + '</div>';
        }

        var box = 'position:absolute;left:' + Number(el.x || 0) + 'px;top:' + Number(el.y || 0) + 'px;width:'
            + Number(el.w || 100) + 'px;z-index:' + Number(el.z || 1) + ';box-sizing:border-box;';
        if (autoH) {
            box += 'height:auto;min-height:' + Number(el.h || 40) + 'px;';
        } else {
            box += 'height:' + Number(el.h || 40) + 'px;';
        }
        return '<div class="pf-layer" data-el-id="' + esc(el.id) + '" data-el-type="' + esc(type)
            + '" data-auto-height="' + (autoH ? '1' : '0') + '" style="' + box + '">' + inner + '</div>';
    }

    function contentBottom(els) {
        var max = 0;
        var i;
        for (i = 0; i < els.length; i++) {
            if (!els[i] || els[i].hidden) continue;
            max = Math.max(max, Number(els[i].y || 0) + Number(els[i].h || 0));
        }
        return max;
    }

    function freeformShell(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var layout = opts.layout || null;
        var pageName = opts.pageName || 'home';
        var els = pageElements(layout, pageName, p);
        // Page body only — shared chrome lives in layout.chrome
        if (layout && layout.pages && layout.pages[pageName]) {
            layout.pages[pageName].elements = pageBodyElements(layout, pageName, p);
        }
        var boardW = (layout && layout.artboardWidth) || Number(p.cardMaxWidth || 720) || 720;
        var boardH = (layout && layout.artboardHeight) || 900;
        var autoBoard = !layout || layout.autoBoardHeight !== false;
        var bottom = contentBottom(els) + 40;
        if (autoBoard) {
            boardH = Math.max(boardH, bottom);
        }
        var boardBg = (layout && layout.boardBackground) || p.cardBg || '#ffffff';
        if (layout && layout.boardUseGradient) {
            boardBg = 'linear-gradient(' + (layout.boardGradientAngle || 160) + 'deg, '
                + (layout.boardGradientFrom || '#ffffff') + ', ' + (layout.boardGradientTo || '#f0f5fc') + ')';
        }
        var boardRadius = (layout && layout.boardRadius != null) ? layout.boardRadius : (p.cardRadius || 28);
        ensureCustomCss(p);
        var stageStyle = portalStyleVars(p);
        if (p.pageBg) {
            stageStyle += ';background:' + p.pageBg;
        }
        var html = '<div class="pf-stage pf-freeform" style="' + stageStyle + '">'
            + '<div class="pf-container pf-free-board" data-pf-board="1" data-auto-fit="' + (autoBoard ? '1' : '0') + '" style="position:relative;width:' + boardW
            + 'px;max-width:100%;min-height:' + boardH + 'px;margin:0 auto;background:' + boardBg + ';'
            + 'border-radius:' + Number(boardRadius) + 'px;box-shadow:0 18px 50px rgba(15,23,42,0.08);'
            + 'overflow:visible;padding-bottom:24px;">';
        var i;
        var sorted = els.slice().sort(function (a, b) {
            return Number(a.z || 0) - Number(b.z || 0);
        });
        // sync board panel size if present
        for (i = 0; i < sorted.length; i++) {
            if (sorted[i].props && sorted[i].props.isBoard) {
                sorted[i].w = boardW;
                sorted[i].h = boardH;
                sorted[i].x = 0;
                sorted[i].y = 0;
            }
            html += renderElement(sorted[i], opts);
        }
        html += '</div></div>';
        return html;
    }

    var fitBoardTimer = null;
    var fitBoardListening = false;
    var fitBoardBusy = false;

    function boardContentBottom(board) {
        if (!board || !board.getBoundingClientRect) {
            return 0;
        }
        var boardRect = board.getBoundingClientRect();
        var boardTop = boardRect.top;
        var max = 0;
        var i;

        function consider(node) {
            if (!node || !node.getBoundingClientRect || node === board) {
                return;
            }
            if (node.hasAttribute && node.hasAttribute('hidden')) {
                return;
            }
            var style = window.getComputedStyle ? window.getComputedStyle(node) : null;
            if (style && (style.display === 'none' || style.visibility === 'hidden')) {
                return;
            }
            var rect = node.getBoundingClientRect();
            if (!rect || (rect.height <= 0 && rect.width <= 0)) {
                return;
            }
            max = Math.max(max, rect.bottom - boardTop);
        }

        var layers = board.querySelectorAll('.pf-layer');
        for (i = 0; i < layers.length; i++) {
            var layer = layers[i];
            consider(layer);
            // Prefer content size over CSS min-height when layer is auto-height.
            if (layer.getAttribute('data-auto-height') === '1') {
                max = Math.max(max, (layer.offsetTop || 0)
                    + Math.max(layer.offsetHeight || 0, layer.scrollHeight || 0));
            } else {
                max = Math.max(max, (layer.offsetTop || 0) + (layer.offsetHeight || 0));
            }
        }

        // Dropdowns / status / actions that may sit in overflow:visible
        var extra = board.querySelectorAll(
            '.pf-free-host, .cp-form, .cp-actions, .cp-status,'
            + '.cp-ah-list, .cp-ah-card, .cp-dd-panel, .cp-picker-results,'
            + '.cp-ah-mine, .cp-ah-mine-block, .asset-tree-portal-mine,'
            + '.pf-home-search-wrap, .pf-home-search-hits,'
            + '.pf-comments, .cp-detail, .cp-attrs, .cp-sla-host, .cp-participants'
        );
        for (i = 0; i < extra.length; i++) {
            consider(extra[i]);
        }
        return max;
    }

    /** Grow white board so every page's content stays inside the card. */
    function fitFreeformBoard(root) {
        if (fitBoardBusy) {
            return;
        }
        fitBoardBusy = true;
        try {
            var scope = root && root.querySelector ? root : document;
            var boards = scope.querySelectorAll
                ? scope.querySelectorAll('.pf-free-board[data-pf-board="1"]')
                : [];
            var b;
            for (b = 0; b < boards.length; b++) {
                var board = boards[b];
                // Live portal always auto-fits; designer can set data-auto-fit="0".
                if (board.getAttribute('data-auto-fit') === '0'
                        && board.getAttribute('data-force-fit') !== '1') {
                    continue;
                }
                var max = boardContentBottom(board);
                if (max <= 0) {
                    continue;
                }
                var need = Math.ceil(max + 48);
                var cur = parseInt(board.style.minHeight, 10) || 0;
                if (Math.abs(need - cur) > 1) {
                    board.style.minHeight = need + 'px';
                }
            }
        } finally {
            fitBoardBusy = false;
        }
    }

    function scheduleFitFreeformBoard(root) {
        var scope = root || document;
        if (fitBoardTimer) {
            clearTimeout(fitBoardTimer);
        }
        fitBoardTimer = setTimeout(function () {
            fitBoardTimer = null;
            fitFreeformBoard(scope);
        }, 40);
    }

    /**
     * Keep board height in sync when forms grow (AssetsHub list, comments,
     * dynamic fields, dropdowns). Call after every paintHtml.
     */
    function ensureFreeformAutoFit(root) {
        var scope = root && root.querySelector ? root : document;
        var boards = scope.querySelectorAll
            ? scope.querySelectorAll('.pf-free-board[data-pf-board="1"]')
            : [];
        var b;
        for (b = 0; b < boards.length; b++) {
            var board = boards[b];
            board.setAttribute('data-force-fit', '1');
            board.setAttribute('data-auto-fit', '1');
            if (board.getAttribute('data-pf-fit-watch') === '1') {
                continue;
            }
            board.setAttribute('data-pf-fit-watch', '1');
            if (typeof ResizeObserver !== 'undefined') {
                try {
                    var ro = new ResizeObserver(function () {
                        scheduleFitFreeformBoard(document);
                    });
                    ro.observe(board);
                    var watch = board.querySelectorAll('.pf-layer, .pf-free-host, .cp-form');
                    var w;
                    for (w = 0; w < watch.length; w++) {
                        ro.observe(watch[w]);
                    }
                } catch (eRo) {}
            }
            if (typeof MutationObserver !== 'undefined') {
                try {
                    var mo = new MutationObserver(function () {
                        scheduleFitFreeformBoard(document);
                    });
                    mo.observe(board, {
                        childList: true,
                        subtree: true,
                        attributes: true,
                        attributeFilter: ['hidden', 'style', 'class', 'open']
                    });
                } catch (eMo) {}
            }
        }
        if (!fitBoardListening && typeof window !== 'undefined') {
            fitBoardListening = true;
            window.addEventListener('resize', function () {
                scheduleFitFreeformBoard(document);
            });
            if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
                document.fonts.ready.then(function () {
                    scheduleFitFreeformBoard(document);
                });
            }
        }
        fitFreeformBoard(scope);
        scheduleFitFreeformBoard(scope);
        setTimeout(function () {
            fitFreeformBoard(document);
        }, 120);
        setTimeout(function () {
            fitFreeformBoard(document);
        }, 400);
    }

    // Back-compat alias used by older bits
    function defaultForm() {
        var p = defaultPortal();
        return {
            logoUrl: p.logoUrl,
            logoText: p.logoText,
            logoAccent: p.logoAccent,
            title: p.homeTitle,
            subtitle: p.homeSubtitle,
            accentFrom: p.accentFrom,
            accentTo: p.accentTo,
            submitLabel: p.submitLabel
        };
    }

    function listPortalTemplates() {
        return [
            {
                id: 'clinic',
                name: 'Клиника',
                blurb: 'Классика: бренд слева, пилюли меню, поиск, список, группы сбоку.',
                swatch: ['#0047BB', '#0097D2', '#f0f5fc']
            },
            {
                id: 'night',
                name: 'Ночная смена',
                blurb: 'Тёмная сетка 3×, меню справа, пилюли групп, фильтры столбиком.',
                swatch: ['#0b1220', '#22d3ee', '#111827']
            },
            {
                id: 'aurora',
                name: 'Аврора',
                blurb: 'Карточки, декоративная панель, капсульный поиск, группы-пилюли.',
                swatch: ['#0f766e', '#34d399', '#ecfdf5']
            },
            {
                id: 'studio',
                name: 'Студия',
                blurb: 'Широкий холст, бренд+меню в одну линию, вкладки сверху, без скруглений.',
                swatch: ['#1e293b', '#f97316', '#f8fafc']
            },
            {
                id: 'harbor',
                name: 'Гавань',
                blurb: 'Плотный список, underline-группы, SLA сверху карточки, компактные фильтры.',
                swatch: ['#0c2340', '#d4a017', '#e8eef6']
            }
        ];
    }

    function tplEl(id, type, x, y, w, h, z, name, props) {
        return {
            id: id, type: type, x: x, y: y, w: w, h: h, z: z,
            locked: false, hidden: false, name: name || type, props: props || {}
        };
    }

    function tplNav(p, cfg) {
        cfg = cfg || {};
        var y = cfg.y != null ? cfg.y : 100;
        var h = cfg.h != null ? cfg.h : 40;
        var radius = cfg.radius != null ? cfg.radius : 999;
        var idleBg = cfg.idleBg || '#eef2f7';
        var idleColor = cfg.idleColor || '#334155';
        var activeColor = cfg.activeColor || '#ffffff';
        var x0 = cfg.x0 != null ? cfg.x0 : 40;
        var gap = cfg.gap != null ? cfg.gap : 12;
        var w1 = cfg.w1 != null ? cfg.w1 : 120;
        var w2 = cfg.w2 != null ? cfg.w2 : 140;
        var w3 = cfg.w3 != null ? cfg.w3 : 44;
        function navProps(text, href, navKey, w) {
            return {
                text: text, href: href, navKey: navKey,
                showLabel: navKey === 'profile' ? !!cfg.showProfileLabel : undefined,
                fontSize: cfg.fontSize || 14, fontWeight: 600,
                color: idleColor, align: 'center',
                background: idleBg, useGradient: false,
                inactiveBackground: idleBg, inactiveColor: idleColor,
                activeUseGradient: cfg.activeGradient !== false,
                activeBackground: cfg.activeBg || '',
                activeColor: activeColor,
                gradientFrom: p.accentFrom, gradientTo: p.accentTo, gradientAngle: 90,
                borderRadius: radius, padding: cfg.pad != null ? cfg.pad : 8
            };
        }
        return [
            tplEl('chrome-nav-projects', 'navButton', x0, y, w1, h, 20, 'Кнопка: Проекты',
                navProps(p.navProjects || 'Проекты', '#/', 'home', w1)),
            tplEl('chrome-nav-requests', 'navButton', x0 + w1 + gap, y, w2, h, 21, 'Кнопка: Мои заявки',
                navProps(p.navRequests || 'Мои заявки', '#/requests', 'requests', w2)),
            tplEl('chrome-nav-profile', 'navButton', x0 + w1 + gap + w2 + gap, y, w3, h, 22, 'Кнопка: Профиль',
                navProps('', '#/profile', 'profile', w3))
        ];
    }

    function tplCtrl(extra) {
        var out = {
            fontSize: 14, fontWeight: 500, color: '#172b4d', align: 'left',
            background: '#ffffff', borderRadius: 8, padding: 10,
            borderWidth: 1, borderStyle: 'solid', borderColor: '#dfe1e6',
            border: '1px solid #dfe1e6'
        };
        var k;
        if (extra) {
            for (k in extra) {
                if (extra.hasOwnProperty(k)) out[k] = extra[k];
            }
            if (extra.borderColor && !extra.border) {
                out.border = (out.borderWidth || 1) + 'px solid ' + extra.borderColor;
            }
        }
        return out;
    }

    function finishTemplate(templateId, portal, board, chrome, pages) {
        portal.cardMaxWidth = String(board.width || 960);
        portal.cardRadius = String(board.radius != null ? board.radius : 28);
        portal.cardBg = board.background || portal.cardBg;
        return {
            version: 5,
            mode: 'html-portal',
            freeform: true,
            artboardWidth: Number(board.width || 960) || 960,
            artboardHeight: Number(board.height || 900) || 900,
            autoBoardHeight: true,
            boardBackground: board.background || '#ffffff',
            boardRadius: Number(board.radius != null ? board.radius : 28) || 28,
            boardUseGradient: !!board.useGradient,
            boardGradientFrom: board.gradientFrom || '#ffffff',
            boardGradientTo: board.gradientTo || '#f0f5fc',
            boardGradientAngle: board.gradientAngle != null ? board.gradientAngle : 160,
            portal: portal,
            pages: pages,
            chrome: { elements: chrome },
            templateId: templateId
        };
    }

    function templateClinic(portal) {
        var W = 880;
        var x = 40;
        var chrome = [
            tplEl('chrome-brand', 'brand', x, 36, 420, 52, 10, 'Бренд', {
                fontSize: 18, fontWeight: 700, color: '#0f172a', align: 'left', borderRadius: 0, href: '#/'
            })
        ].concat(tplNav(portal, { x0: x, y: 100, radius: 999 }));
        var home = [
            tplEl('home-title', 'heading', x, 168, W, 44, 30, 'Заголовок', {
                text: portal.homeTitle, fontSize: 30, fontWeight: 700, color: '#0f172a', align: 'left'
            }),
            tplEl('home-sub', 'text', x, 220, W, 36, 40, 'Подзаголовок', {
                text: portal.homeSubtitle, fontSize: 15, fontWeight: 500, color: '#475569',
                align: 'left', background: 'transparent', accentBar: true
            }),
            tplEl('home-search', 'homeSearch', x, 268, W, 48, 60, 'Поиск проектов', tplCtrl({
                text: 'Поиск по проектам и заявкам', borderRadius: 12, padding: 12,
                borderWidth: 2, borderColor: '#e2e8f0', border: '2px solid #e2e8f0'
            })),
            tplEl('home-tiles', 'projectList', x, 332, W, 200, 50, 'Проекты', {
                layout: 'list', autoHeight: true, tileRadius: 16, tileGap: 10, tileBg: '#ffffff',
                tileBorder: '1px solid #e2e8f0', columns: 2, background: 'transparent'
            })
        ];
        var desk = [
            tplEl('desk-title', 'heading', x, 168, W, 44, 30, 'Заголовок', {
                text: '', fontSize: 28, fontWeight: 700, color: '#0f172a'
            }),
            tplEl('desk-sub', 'text', x, 220, W, 36, 40, 'Подзаголовок', {
                text: portal.deskSubtitle, fontSize: 15, color: '#475569', accentBar: true
            }),
            tplEl('desk-tiles', 'typeList', x, 280, W, 200, 50, 'Типы запросов', {
                layout: 'list', autoHeight: true, tileRadius: 16, tileGap: 10, tileBg: '#ffffff',
                tileBorder: '1px solid #e2e8f0', columns: 2, groupTabs: 'side',
                groupTabGap: 6, groupTabRadius: 6, groupTabFontSize: 14, groupTabColor: '#0052cc'
            })
        ];
        var create = [
            tplEl('create-title', 'heading', x, 168, W, 44, 30, 'Заголовок', {
                text: '', fontSize: 28, fontWeight: 700, color: '#0f172a'
            }),
            tplEl('create-sub', 'text', x, 220, W, 36, 40, 'Подзаголовок', {
                text: portal.createSubtitle, fontSize: 15, color: '#475569', accentBar: true
            }),
            tplEl('create-form', 'createForm', x, 280, W, 480, 50, 'Форма', {
                background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true
            })
        ];
        var requests = [
            tplEl('req-title', 'heading', x, 168, W, 44, 30, 'Заголовок', {
                text: portal.requestsTitle, fontSize: 28, fontWeight: 700, color: '#0f172a'
            }),
            tplEl('req-sub', 'text', x, 220, W, 36, 40, 'Подзаголовок', {
                text: portal.requestsSubtitle, fontSize: 15, color: '#475569', accentBar: true
            }),
            tplEl('req-filter-status', 'reqFilterStatus', x, 268, 200, 40, 45, 'Фильтр статуса', tplCtrl()),
            tplEl('req-filter-scope', 'reqFilterScope', x + 212, 268, 180, 40, 46, 'Фильтр автора', tplCtrl()),
            tplEl('req-filter-type', 'reqFilterType', x + 404, 268, 236, 40, 47, 'Фильтр типа', tplCtrl()),
            tplEl('req-search', 'reqSearch', x, 320, W, 40, 48, 'Поиск заявок',
                tplCtrl({ text: 'Поиск запросов', borderRadius: 8 })),
            tplEl('req-list', 'requestList', x, 376, W, 200, 50, 'Список заявок', {
                layout: 'list', autoHeight: true, tileRadius: 16, tileGap: 8
            })
        ];
        var request = [
            tplEl('rq-title', 'heading', x, 168, W, 44, 30, 'Заголовок', {
                text: '', fontSize: 28, fontWeight: 700, color: '#0f172a'
            }),
            tplEl('rq-sla', 'slaBlock', x, 220, W, 100, 45, 'SLA', {
                title: 'SLA', background: 'transparent', borderRadius: 12, autoHeight: true
            }),
            tplEl('rq-body', 'requestBody', x, 340, W, 420, 50, 'Тело заявки', {
                background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true
            })
        ];
        var profile = [
            tplEl('prof-title', 'heading', x, 168, W, 44, 30, 'Заголовок', {
                text: portal.profileTitle, fontSize: 28, fontWeight: 700, color: '#0f172a'
            }),
            tplEl('prof-sub', 'text', x, 220, W, 36, 40, 'Подзаголовок', {
                text: portal.profileSubtitle, fontSize: 15, color: '#475569', accentBar: true
            }),
            tplEl('prof-card', 'profileCard', x, 280, W, 160, 50, 'Карточка профиля', {
                background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true
            })
        ];
        return finishTemplate('clinic', portal, { width: 960, radius: 28, background: '#ffffff' }, chrome, {
            home: { elements: home }, desk: { elements: desk }, create: { elements: create },
            requests: { elements: requests }, request: { elements: request }, profile: { elements: profile }
        });
    }

    function templateNight(portal) {
        var boardW = 1080;
        var contentW = 1000;
        var x = 40;
        var darkCtrl = tplCtrl({
            background: '#1f2937', color: '#e2e8f0', borderColor: '#334155',
            border: '1px solid #334155', borderRadius: 10, padding: 12
        });
        var chrome = [
            tplEl('chrome-brand', 'brand', x, 28, 320, 48, 10, 'Бренд', {
                fontSize: 20, fontWeight: 700, color: '#f8fafc', align: 'left', href: '#/'
            })
        ].concat(tplNav(portal, {
            x0: boardW - 40 - 120 - 12 - 140 - 12 - 44, y: 32, radius: 12,
            idleBg: '#1f2937', idleColor: '#cbd5e1', activeColor: '#0b1220',
            activeGradient: true, pad: 8
        }));
        var home = [
            tplEl('home-panel', 'panel', x, 100, contentW, 120, 5, 'Подложка героя', {
                text: '', background: '#1f2937', borderRadius: 18,
                border: '1px solid #334155', borderWidth: 1, borderColor: '#334155', padding: 0
            }),
            tplEl('home-title', 'heading', x + 24, 118, contentW - 48, 44, 30, 'Заголовок', {
                text: portal.homeTitle, fontSize: 32, fontWeight: 700, color: '#f8fafc',
                fontFamily: 'Manrope', align: 'left'
            }),
            tplEl('home-sub', 'text', x + 24, 168, contentW - 48, 32, 40, 'Подзаголовок', {
                text: portal.homeSubtitle, fontSize: 15, color: '#94a3b8', fontFamily: 'Manrope'
            }),
            tplEl('home-search', 'homeSearch', x, 240, contentW, 48, 60, 'Поиск проектов', darkCtrl),
            tplEl('home-tiles', 'projectList', x, 304, contentW, 220, 50, 'Проекты', {
                layout: 'grid', autoHeight: true, tileRadius: 14, tileGap: 14, columns: 3,
                tileBg: '#1f2937', tileBorder: '1px solid #334155', background: 'transparent'
            })
        ];
        var desk = [
            tplEl('desk-title', 'heading', x, 110, contentW, 40, 30, 'Заголовок', {
                text: '', fontSize: 26, fontWeight: 700, color: '#f8fafc', fontFamily: 'Manrope'
            }),
            tplEl('desk-tiles', 'typeList', x, 168, contentW, 240, 50, 'Типы запросов', {
                layout: 'grid', autoHeight: true, tileRadius: 14, tileGap: 12, columns: 3,
                tileBg: '#1f2937', tileBorder: '1px solid #334155',
                groupTabs: 'pills', groupTabRadius: 999, groupTabGap: 8, groupTabFontSize: 13,
                groupTabColor: '#94a3b8', groupTabBg: '#1f2937',
                groupTabActiveColor: '#0b1220', groupTabActiveBg: '#22d3ee',
                groupTabActiveUseGradient: true,
                groupTabActiveGradientFrom: portal.accentFrom, groupTabActiveGradientTo: portal.accentTo
            })
        ];
        var create = [
            tplEl('create-title', 'heading', x, 110, contentW, 40, 30, 'Заголовок', {
                text: '', fontSize: 26, fontWeight: 700, color: '#f8fafc'
            }),
            tplEl('create-form', 'createForm', x, 168, contentW, 480, 50, 'Форма', {
                background: '#1f2937', borderRadius: 16, padding: 18, autoHeight: true,
                border: '1px solid #334155', borderWidth: 1, borderColor: '#334155'
            })
        ];
        var requests = [
            tplEl('req-title', 'heading', x, 110, 640, 40, 30, 'Заголовок', {
                text: portal.requestsTitle, fontSize: 26, fontWeight: 700, color: '#f8fafc'
            }),
            tplEl('req-filter-status', 'reqFilterStatus', x, 168, 220, 40, 45, 'Фильтр статуса', darkCtrl),
            tplEl('req-filter-scope', 'reqFilterScope', x, 220, 220, 40, 46, 'Фильтр автора', darkCtrl),
            tplEl('req-filter-type', 'reqFilterType', x, 272, 220, 40, 47, 'Фильтр типа', darkCtrl),
            tplEl('req-search', 'reqSearch', x, 324, 220, 40, 48, 'Поиск заявок', tplCtrl({
                text: 'Поиск запросов', background: '#1f2937', color: '#e2e8f0',
                borderColor: '#334155', border: '1px solid #334155', borderRadius: 10, padding: 12
            })),
            tplEl('req-list', 'requestList', x + 248, 168, contentW - 248, 360, 50, 'Список заявок', {
                layout: 'list', autoHeight: true, tileRadius: 12, tileGap: 8,
                tileBg: '#1f2937', tileBorder: '1px solid #334155'
            })
        ];
        var request = [
            tplEl('rq-title', 'heading', x, 110, contentW, 40, 30, 'Заголовок', {
                text: '', fontSize: 26, fontWeight: 700, color: '#f8fafc'
            }),
            tplEl('rq-sla', 'slaBlock', x, 164, contentW, 110, 45, 'SLA', {
                title: 'SLA', background: '#1f2937', borderRadius: 14, autoHeight: true,
                border: '1px solid #334155', borderWidth: 1, borderColor: '#334155', padding: 8
            }),
            tplEl('rq-body', 'requestBody', x, 292, contentW, 420, 50, 'Тело заявки', {
                background: '#1f2937', borderRadius: 16, padding: 16, autoHeight: true,
                border: '1px solid #334155', borderWidth: 1, borderColor: '#334155'
            })
        ];
        var profile = [
            tplEl('prof-title', 'heading', x, 110, contentW, 40, 30, 'Заголовок', {
                text: portal.profileTitle, fontSize: 26, fontWeight: 700, color: '#f8fafc'
            }),
            tplEl('prof-card', 'profileCard', x, 168, contentW, 180, 50, 'Карточка профиля', {
                background: '#1f2937', borderRadius: 16, padding: 16, autoHeight: true,
                border: '1px solid #334155', borderWidth: 1, borderColor: '#334155'
            })
        ];
        return finishTemplate('night', portal, {
            width: boardW, radius: 20, background: '#111827',
            useGradient: true, gradientFrom: '#111827', gradientTo: '#0f172a', gradientAngle: 160
        }, chrome, {
            home: { elements: home }, desk: { elements: desk }, create: { elements: create },
            requests: { elements: requests }, request: { elements: request }, profile: { elements: profile }
        });
    }

    function templateAurora(portal) {
        var boardW = 1000;
        var W = 920;
        var x = 40;
        var soft = tplCtrl({
            borderRadius: 999, padding: 12, borderColor: '#a7f3d0',
            border: '1px solid #a7f3d0', color: '#064e3b'
        });
        var chrome = [
            tplEl('chrome-brand', 'brand', (boardW - 360) / 2, 28, 360, 52, 10, 'Бренд', {
                fontSize: 22, fontWeight: 700, color: '#064e3b', align: 'center', href: '#/'
            })
        ].concat(tplNav(portal, {
            x0: (boardW - (130 + 12 + 150 + 12 + 48)) / 2, y: 96, radius: 999,
            w1: 130, w2: 150, w3: 48, idleBg: '#d1fae5', idleColor: '#065f46'
        }));
        var home = [
            tplEl('home-panel', 'panel', x, 168, W, 88, 5, 'Декор', {
                text: '', background: '#ecfdf5', borderRadius: 28,
                border: '1px solid #a7f3d0', borderWidth: 1, borderColor: '#a7f3d0'
            }),
            tplEl('home-title', 'heading', x + 28, 180, W - 56, 40, 30, 'Заголовок', {
                text: portal.homeTitle, fontSize: 28, fontWeight: 700, color: '#064e3b',
                fontFamily: 'Manrope', align: 'center'
            }),
            tplEl('home-sub', 'text', x + 28, 222, W - 56, 28, 40, 'Подзаголовок', {
                text: portal.homeSubtitle, fontSize: 14, color: '#047857',
                fontFamily: 'Manrope', align: 'center'
            }),
            tplEl('home-search', 'homeSearch', x + 80, 276, W - 160, 48, 60, 'Поиск проектов', soft),
            tplEl('home-tiles', 'projectList', x, 344, W, 240, 50, 'Проекты', {
                layout: 'cards', autoHeight: true, tileRadius: 22, tileGap: 16, columns: 2,
                tileBg: '#ffffff', tileBorder: '1px solid #a7f3d0'
            })
        ];
        var desk = [
            tplEl('desk-title', 'heading', x, 168, W, 40, 30, 'Заголовок', {
                text: '', fontSize: 26, fontWeight: 700, color: '#064e3b', align: 'center'
            }),
            tplEl('desk-tiles', 'typeList', x, 224, W, 260, 50, 'Типы запросов', {
                layout: 'cards', autoHeight: true, tileRadius: 22, tileGap: 14, columns: 2,
                tileBg: '#ffffff', tileBorder: '1px solid #a7f3d0',
                groupTabs: 'pills', groupTabRadius: 999, groupTabGap: 10, groupTabFontSize: 14,
                groupTabColor: '#047857', groupTabBg: '#ecfdf5',
                groupTabActiveColor: '#ffffff', groupTabActiveBg: '#0f766e',
                groupTabActiveUseGradient: true,
                groupTabActiveGradientFrom: portal.accentFrom, groupTabActiveGradientTo: portal.accentTo
            })
        ];
        var create = [
            tplEl('create-title', 'heading', x, 168, W, 40, 30, 'Заголовок', {
                text: '', fontSize: 26, fontWeight: 700, color: '#064e3b', align: 'center'
            }),
            tplEl('create-form', 'createForm', x, 224, W, 480, 50, 'Форма', {
                background: '#ffffff', borderRadius: 24, padding: 20, autoHeight: true,
                border: '1px solid #a7f3d0', borderWidth: 1, borderColor: '#a7f3d0'
            })
        ];
        var requests = [
            tplEl('req-title', 'heading', x, 168, W, 40, 30, 'Заголовок', {
                text: portal.requestsTitle, fontSize: 26, fontWeight: 700, color: '#064e3b', align: 'center'
            }),
            tplEl('req-search', 'reqSearch', x, 224, W, 44, 48, 'Поиск заявок',
                tplCtrl({ text: 'Поиск запросов', borderRadius: 999, padding: 12,
                    borderColor: '#a7f3d0', border: '1px solid #a7f3d0', color: '#064e3b' })),
            tplEl('req-filter-status', 'reqFilterStatus', x, 284, 280, 40, 45, 'Фильтр статуса', soft),
            tplEl('req-filter-scope', 'reqFilterScope', x + 300, 284, 280, 40, 46, 'Фильтр автора', soft),
            tplEl('req-filter-type', 'reqFilterType', x + 600, 284, W - 600, 40, 47, 'Фильтр типа', soft),
            tplEl('req-list', 'requestList', x, 344, W, 220, 50, 'Список заявок', {
                layout: 'cards', autoHeight: true, tileRadius: 18, tileGap: 12, columns: 1,
                tileBg: '#ffffff', tileBorder: '1px solid #a7f3d0'
            })
        ];
        var request = [
            tplEl('rq-title', 'heading', x, 168, W, 40, 30, 'Заголовок', {
                text: '', fontSize: 26, fontWeight: 700, color: '#064e3b'
            }),
            tplEl('rq-body', 'requestBody', x, 224, W, 420, 50, 'Тело заявки', {
                background: '#ffffff', borderRadius: 24, padding: 18, autoHeight: true,
                border: '1px solid #a7f3d0', borderWidth: 1, borderColor: '#a7f3d0'
            })
        ];
        var profile = [
            tplEl('prof-title', 'heading', x, 168, W, 40, 30, 'Заголовок', {
                text: portal.profileTitle, fontSize: 26, fontWeight: 700, color: '#064e3b', align: 'center'
            }),
            tplEl('prof-card', 'profileCard', x, 224, W, 180, 50, 'Карточка профиля', {
                background: '#ffffff', borderRadius: 24, padding: 18, autoHeight: true,
                border: '1px solid #a7f3d0', borderWidth: 1, borderColor: '#a7f3d0'
            })
        ];
        return finishTemplate('aurora', portal, {
            width: boardW, radius: 32, background: '#ffffff',
            useGradient: true, gradientFrom: '#ffffff', gradientTo: '#ecfdf5', gradientAngle: 180
        }, chrome, {
            home: { elements: home }, desk: { elements: desk }, create: { elements: create },
            requests: { elements: requests }, request: { elements: request }, profile: { elements: profile }
        });
    }

    function templateStudio(portal) {
        var boardW = 1200;
        var W = 1120;
        var x = 40;
        var sharp = tplCtrl({
            borderRadius: 8, padding: 10, borderColor: '#cbd5e1',
            border: '1px solid #cbd5e1', color: '#0f172a'
        });
        var chrome = [
            tplEl('chrome-brand', 'brand', x, 28, 280, 44, 10, 'Бренд', {
                fontSize: 18, fontWeight: 800, color: '#0f172a', align: 'left', href: '#/'
            })
        ].concat(tplNav(portal, {
            x0: boardW - 40 - 110 - 10 - 130 - 10 - 44, y: 28, radius: 8,
            w1: 110, w2: 130, w3: 44, idleBg: '#e2e8f0', idleColor: '#1e293b', pad: 6
        }));
        var home = [
            tplEl('home-title', 'heading', x, 100, 720, 52, 30, 'Заголовок', {
                text: portal.homeTitle, fontSize: 36, fontWeight: 800, color: '#0f172a', align: 'left'
            }),
            tplEl('home-sub', 'text', x, 158, 640, 28, 40, 'Подзаголовок', {
                text: portal.homeSubtitle, fontSize: 15, color: '#64748b'
            }),
            tplEl('home-search', 'homeSearch', boardW - 40 - 320, 112, 320, 44, 60, 'Поиск проектов', sharp),
            tplEl('home-tiles', 'projectList', x, 220, W, 260, 50, 'Проекты', {
                layout: 'cards', autoHeight: true, tileRadius: 8, tileGap: 16, columns: 3,
                tileBg: '#f8fafc', tileBorder: '1px solid #cbd5e1'
            })
        ];
        var desk = [
            tplEl('desk-title', 'heading', x, 100, W, 40, 30, 'Заголовок', {
                text: '', fontSize: 28, fontWeight: 800, color: '#0f172a'
            }),
            tplEl('desk-tiles', 'typeList', x, 156, W, 280, 50, 'Типы запросов', {
                layout: 'cards', autoHeight: true, tileRadius: 8, tileGap: 14, columns: 3,
                tileBg: '#f8fafc', tileBorder: '1px solid #cbd5e1',
                groupTabs: 'top', groupTabRadius: 8, groupTabGap: 8, groupTabFontSize: 14,
                groupTabColor: '#475569', groupTabBg: 'transparent',
                groupTabActiveColor: '#ea580c', groupTabActiveBg: 'transparent'
            })
        ];
        var create = [
            tplEl('create-title', 'heading', x, 100, W, 40, 30, 'Заголовок', {
                text: '', fontSize: 28, fontWeight: 800, color: '#0f172a'
            }),
            tplEl('create-form', 'createForm', x, 156, W, 480, 50, 'Форма', {
                background: '#ffffff', borderRadius: 8, padding: 18, autoHeight: true,
                border: '1px solid #e2e8f0', borderWidth: 1, borderColor: '#e2e8f0'
            })
        ];
        var requests = [
            tplEl('req-title', 'heading', x, 100, 480, 40, 30, 'Заголовок', {
                text: portal.requestsTitle, fontSize: 28, fontWeight: 800, color: '#0f172a'
            }),
            tplEl('req-search', 'reqSearch', boardW - 40 - 360, 100, 360, 40, 48, 'Поиск заявок',
                tplCtrl({ text: 'Поиск запросов', borderRadius: 8, padding: 10,
                    borderColor: '#cbd5e1', border: '1px solid #cbd5e1' })),
            tplEl('req-filter-status', 'reqFilterStatus', x, 160, 240, 40, 45, 'Фильтр статуса', sharp),
            tplEl('req-filter-scope', 'reqFilterScope', x + 256, 160, 220, 40, 46, 'Фильтр автора', sharp),
            tplEl('req-filter-type', 'reqFilterType', x + 492, 160, 280, 40, 47, 'Фильтр типа', sharp),
            tplEl('req-list', 'requestList', x, 220, W, 280, 50, 'Список заявок', {
                layout: 'list', autoHeight: true, tileRadius: 8, tileGap: 10,
                tileBg: '#f8fafc', tileBorder: '1px solid #cbd5e1'
            })
        ];
        var request = [
            tplEl('rq-title', 'heading', x, 100, 760, 40, 30, 'Заголовок', {
                text: '', fontSize: 28, fontWeight: 800, color: '#0f172a'
            }),
            tplEl('rq-sla', 'slaBlock', boardW - 40 - 320, 100, 320, 160, 45, 'SLA', {
                title: 'SLA', background: '#f8fafc', borderRadius: 8, autoHeight: true,
                border: '1px solid #cbd5e1', borderWidth: 1, borderColor: '#cbd5e1', padding: 10
            }),
            tplEl('rq-body', 'requestBody', x, 160, W - 340, 480, 50, 'Тело заявки', {
                background: '#ffffff', borderRadius: 8, padding: 16, autoHeight: true,
                border: '1px solid #e2e8f0', borderWidth: 1, borderColor: '#e2e8f0'
            })
        ];
        var profile = [
            tplEl('prof-title', 'heading', x, 100, W, 40, 30, 'Заголовок', {
                text: portal.profileTitle, fontSize: 28, fontWeight: 800, color: '#0f172a'
            }),
            tplEl('prof-card', 'profileCard', x, 160, W, 180, 50, 'Карточка профиля', {
                background: '#ffffff', borderRadius: 8, padding: 16, autoHeight: true,
                border: '1px solid #e2e8f0', borderWidth: 1, borderColor: '#e2e8f0'
            })
        ];
        return finishTemplate('studio', portal, { width: boardW, radius: 8, background: '#ffffff' }, chrome, {
            home: { elements: home }, desk: { elements: desk }, create: { elements: create },
            requests: { elements: requests }, request: { elements: request }, profile: { elements: profile }
        });
    }

    function templateHarbor(portal) {
        var boardW = 920;
        var W = 840;
        var x = 40;
        var tight = tplCtrl({
            borderRadius: 6, padding: 8, borderColor: '#c9d4e3',
            border: '1px solid #c9d4e3', color: '#0c2340', fontSize: 13
        });
        var chrome = [
            tplEl('chrome-brand', 'brand', x, 24, W, 44, 10, 'Бренд', {
                fontSize: 17, fontWeight: 700, color: '#0c2340', align: 'left',
                fontFamily: 'PT Sans', href: '#/'
            })
        ].concat(tplNav(portal, {
            x0: x, y: 78, radius: 6, idleBg: '#e8eef6', idleColor: '#0c2340',
            w1: 110, w2: 130, w3: 40, gap: 8, pad: 6
        }));
        var home = [
            tplEl('home-title', 'heading', x, 140, W, 36, 30, 'Заголовок', {
                text: portal.homeTitle, fontSize: 24, fontWeight: 700, color: '#0c2340',
                fontFamily: 'PT Sans'
            }),
            tplEl('home-search', 'homeSearch', x, 184, W, 42, 60, 'Поиск проектов', tight),
            tplEl('home-tiles', 'projectList', x, 238, W, 220, 50, 'Проекты', {
                layout: 'list', autoHeight: true, tileRadius: 10, tileGap: 8, columns: 1,
                tileBg: '#ffffff', tileBorder: '1px solid #c9d4e3'
            })
        ];
        var desk = [
            tplEl('desk-title', 'heading', x, 140, W, 36, 30, 'Заголовок', {
                text: '', fontSize: 22, fontWeight: 700, color: '#0c2340', fontFamily: 'PT Sans'
            }),
            tplEl('desk-tiles', 'typeList', x, 188, W, 260, 50, 'Типы запросов', {
                layout: 'list', autoHeight: true, tileRadius: 10, tileGap: 8, columns: 1,
                tileBg: '#ffffff', tileBorder: '1px solid #c9d4e3',
                groupTabs: 'underline', groupTabRadius: 0, groupTabGap: 4, groupTabFontSize: 13,
                groupTabColor: '#5c6b7a', groupTabBg: 'transparent',
                groupTabActiveColor: '#0c2340', groupTabActiveBg: 'transparent'
            })
        ];
        var create = [
            tplEl('create-title', 'heading', x, 140, W, 36, 30, 'Заголовок', {
                text: '', fontSize: 22, fontWeight: 700, color: '#0c2340'
            }),
            tplEl('create-form', 'createForm', x, 188, W, 460, 50, 'Форма', {
                background: '#ffffff', borderRadius: 12, padding: 14, autoHeight: true,
                border: '1px solid #c9d4e3', borderWidth: 1, borderColor: '#c9d4e3'
            })
        ];
        var requests = [
            tplEl('req-title', 'heading', x, 140, W, 36, 30, 'Заголовок', {
                text: portal.requestsTitle, fontSize: 22, fontWeight: 700, color: '#0c2340'
            }),
            tplEl('req-filter-status', 'reqFilterStatus', x, 184, 160, 36, 45, 'Фильтр статуса', tight),
            tplEl('req-filter-scope', 'reqFilterScope', x + 168, 184, 150, 36, 46, 'Фильтр автора', tight),
            tplEl('req-filter-type', 'reqFilterType', x + 326, 184, 200, 36, 47, 'Фильтр типа', tight),
            tplEl('req-search', 'reqSearch', x + 534, 184, W - 534, 36, 48, 'Поиск заявок',
                tplCtrl({ text: 'Поиск', borderRadius: 6, padding: 8, borderColor: '#c9d4e3',
                    border: '1px solid #c9d4e3', color: '#0c2340', fontSize: 13 })),
            tplEl('req-list', 'requestList', x, 236, W, 260, 50, 'Список заявок', {
                layout: 'list', autoHeight: true, tileRadius: 8, tileGap: 6
            })
        ];
        var request = [
            tplEl('rq-title', 'heading', x, 140, W, 36, 30, 'Заголовок', {
                text: '', fontSize: 22, fontWeight: 700, color: '#0c2340'
            }),
            tplEl('rq-sla', 'slaBlock', x, 184, W, 90, 55, 'SLA', {
                title: 'SLA', background: '#f7f5ef', borderRadius: 10, autoHeight: true,
                border: '1px solid #c9d4e3', borderWidth: 1, borderColor: '#c9d4e3', padding: 8
            }),
            tplEl('rq-body', 'requestBody', x, 290, W, 420, 50, 'Тело заявки', {
                background: '#ffffff', borderRadius: 12, padding: 14, autoHeight: true,
                border: '1px solid #c9d4e3', borderWidth: 1, borderColor: '#c9d4e3'
            })
        ];
        var profile = [
            tplEl('prof-title', 'heading', x, 140, W, 36, 30, 'Заголовок', {
                text: portal.profileTitle, fontSize: 22, fontWeight: 700, color: '#0c2340'
            }),
            tplEl('prof-card', 'profileCard', x, 188, W, 160, 50, 'Карточка профиля', {
                background: '#ffffff', borderRadius: 12, padding: 14, autoHeight: true,
                border: '1px solid #c9d4e3', borderWidth: 1, borderColor: '#c9d4e3'
            })
        ];
        return finishTemplate('harbor', portal, {
            width: boardW, radius: 16, background: '#ffffff',
            useGradient: true, gradientFrom: '#ffffff', gradientTo: '#f7f5ef', gradientAngle: 200
        }, chrome, {
            home: { elements: home }, desk: { elements: desk }, create: { elements: create },
            requests: { elements: requests }, request: { elements: request }, profile: { elements: profile }
        });
    }

    function buildPortalTemplate(templateId, keepLogo) {
        var portalMaps = {
            clinic: {
                logoText: 'Клиника', logoAccent: '«Будь Здоров»',
                accentFrom: '#0047BB', accentTo: '#0097D2',
                pageBg: 'linear-gradient(145deg, #f0f5fc 0%, #ffffff 100%)',
                cardBg: '#ffffff', fontFamily: 'Montserrat',
                homeTitle: 'Техническая поддержка',
                homeSubtitle: 'Выберите проект — заявка будет создана в Jira'
            },
            night: {
                logoText: 'Niout', logoAccent: 'Night Ops',
                accentFrom: '#22d3ee', accentTo: '#06b6d4',
                pageBg: 'radial-gradient(1200px 600px at 10% -10%, #1e293b 0%, #0b1220 55%, #020617 100%)',
                cardBg: '#111827', fontFamily: 'Manrope',
                homeTitle: 'Центр поддержки',
                homeSubtitle: 'Круглосуточный доступ к сервисам и заявкам'
            },
            aurora: {
                logoText: 'Aurora', logoAccent: 'Service',
                accentFrom: '#0f766e', accentTo: '#34d399',
                pageBg: 'linear-gradient(160deg, #ecfdf5 0%, #f0fdfa 40%, #ffffff 100%)',
                cardBg: '#ffffff', fontFamily: 'Manrope',
                homeTitle: 'Сервисный портал',
                homeSubtitle: 'Мягкий интерфейс для быстрых обращений'
            },
            studio: {
                logoText: 'Studio', logoAccent: 'Desk',
                accentFrom: '#f97316', accentTo: '#ea580c',
                pageBg: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
                cardBg: '#ffffff', fontFamily: 'Montserrat',
                homeTitle: 'Рабочий стол поддержки',
                homeSubtitle: 'Геометрия, акцент и широкий холст'
            },
            harbor: {
                logoText: 'Harbor', logoAccent: 'ITSM',
                accentFrom: '#0c2340', accentTo: '#d4a017',
                pageBg: 'linear-gradient(160deg, #e8eef6 0%, #f7f5ef 55%, #ffffff 100%)',
                cardBg: '#ffffff', fontFamily: 'PT Sans',
                homeTitle: 'Портал службы',
                homeSubtitle: 'Плотный список и SLA на виду'
            }
        };
        var id = portalMaps[templateId] ? templateId : 'clinic';
        var portal = mergePortal(portalMaps[id]);
        if (keepLogo && keepLogo.logoUrl) {
            portal.logoUrl = keepLogo.logoUrl;
        }
        if (id === 'night') return templateNight(portal);
        if (id === 'aurora') return templateAurora(portal);
        if (id === 'studio') return templateStudio(portal);
        if (id === 'harbor') return templateHarbor(portal);
        return templateClinic(portal);
    }

    window.PortalForm = {
        defaultPortal: defaultPortal,
        mergePortal: mergePortal,
        defaultForm: defaultForm,
        mergeForm: function (raw) {
            return mergePortal(raw);
        },
        defaultPageElements: defaultPageElements,
        pageElements: pageElements,
        pageBodyElements: pageBodyElements,
        chromeDefaults: chromeDefaults,
        ensureSharedChrome: ensureSharedChrome,
        isChromeType: isChromeType,
        migrateNavElements: migrateNavElements,
        hasFreeform: hasFreeform,
        freeformShell: freeformShell,
        fitFreeformBoard: fitFreeformBoard,
        scheduleFitFreeformBoard: scheduleFitFreeformBoard,
        ensureFreeformAutoFit: ensureFreeformAutoFit,
        buildTilesHtml: buildTilesHtml,
        buildTypeTilesHtml: buildTypeTilesHtml,
        buildDeskGroupsHtml: buildDeskGroupsHtml,
        buildRequestsTableHtml: buildRequestsTableHtml,
        ensureReqControlElements: ensureReqControlElements,
        ensureHomeSearchElement: ensureHomeSearchElement,
        ensureSlaBlockElement: ensureSlaBlockElement,
        pageHasReqControls: pageHasReqControls,
        pageHasHomeSearch: pageHasHomeSearch,
        listPortalTemplates: listPortalTemplates,
        buildPortalTemplate: buildPortalTemplate,
        requestItemIcon: requestItemIcon,
        shell: shell,
        renderHome: renderHome,
        renderDesk: renderDesk,
        renderRequests: renderRequests,
        renderProfile: renderProfile,
        renderCreate: renderCreate,
        renderRequest: renderRequest,
        // legacy single-form render kept for demos
        render: function (config, opts) {
            opts = opts || {};
            var p = mergePortal(config);
            return renderHome({
                portal: p,
                userName: opts.userName,
                projects: opts.projects || []
            });
        },
        wire: function () { /* create wiring lives in custom-portal */ }
    };
})(window);
