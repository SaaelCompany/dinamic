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
            pageBgImage: '',
            pageBgSize: 'cover',
            pageBgPosition: 'center',
            cardBg: '#ffffff',
            cardMaxWidth: '960',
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
        if (src.pageBgImage != null) {
            base.pageBgImage = src.pageBgImage;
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
        var logoText = Object.prototype.hasOwnProperty.call(props, 'logoText')
            ? String(props.logoText == null ? '' : props.logoText)
            : (p.logoText || '');
        var logoAccent = Object.prototype.hasOwnProperty.call(props, 'logoAccent')
            ? String(props.logoAccent == null ? '' : props.logoAccent)
            : (p.logoAccent || '');
        var markLetter = (logoAccent || logoText || 'N').replace(/[«»"]/g, '').charAt(0) || 'N';
        var logo = (props.logoUrl || p.logoUrl)
            ? '<img class="pf-logo-img" src="' + esc(props.logoUrl || p.logoUrl) + '" alt=""/>'
            : '<div class="pf-logo-mark" aria-hidden="true">' + esc(markLetter) + '</div>';
        var styleBits = [];
        if (props.color) {
            styleBits.push('--pf-logo-color:' + props.color);
        }
        if (props.fontSize != null && props.fontSize !== '') {
            styleBits.push('--pf-logo-size:' + Number(props.fontSize) + 'px');
        }
        if (props.fontWeight != null && props.fontWeight !== '') {
            styleBits.push('--pf-logo-weight:' + props.fontWeight);
        }
        var accentFrom = props.accentColor || props.accentFrom || '';
        var accentTo = props.accentTo || accentFrom;
        if (accentFrom) {
            styleBits.push('--pf-logo-accent-from:' + accentFrom);
            styleBits.push('--pf-logo-accent-to:' + accentTo);
        }
        var styleAttr = styleBits.length ? (' style="' + esc(styleBits.join(';')) + '"') : '';
        return ''
            + '<a class="pf-logo" href="' + esc(href) + '"' + styleAttr + '>'
            +   logo
            +   '<div class="pf-logo-text"><span class="pf-logo-name" data-pd-edit="logoText">' + esc(logoText) + '</span>'
            +     (logoAccent ? ' <span class="pf-logo-accent" data-pd-edit="logoAccent">' + esc(logoAccent) + '</span>' : '')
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

    var REQUEST_PART_TYPES = {
        reqDescription: 'Описание',
        reqAssignee: 'Исполнитель',
        reqParticipants: 'Участники',
        reqAttachments: 'Вложения',
        reqFields: 'Поля заявки',
        reqCommentList: 'Комментарий',
        reqCommentCompose: 'Добавление комментария',
        reqAssets: 'Активы',
        reqCommentInput: 'Поле комментария',
        reqCommentSend: 'Кнопка отправки',
        reqCommentAttach: 'Скрепка'
    };

    function isRequestPart(type) {
        return !!REQUEST_PART_TYPES[type];
    }

    var PAGE_PART_TYPES = {
        profileAvatar: 'Аватар',
        profileName: 'Имя',
        profileEmail: 'Почта',
        profileLogin: 'Логин',
        createSubmit: 'Кнопка заявки',
        createCancel: 'Отмена'
    };

    function isPagePart(type) {
        return !!PAGE_PART_TYPES[type];
    }

    function pageHasElement(layout, pageName, type) {
        var page = layout && layout.pages && layout.pages[pageName];
        var els = page && page.elements;
        var i;
        if (!els) {
            return false;
        }
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === type && !els[i].hidden) {
                return true;
            }
        }
        return false;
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

    /**
     * Defaults are drawn for a 720px card (40px margins, 640px content).
     * On a wider board stretch the page body horizontally so it does not
     * leave an empty right third. Chrome keeps its left-aligned size.
     */
    function fitDefaultsToBoard(els, layout) {
        var boardW = layout && Number(layout.artboardWidth);
        if (!boardW || boardW <= 720) {
            return els;
        }
        var left = 40;
        var factor = (boardW - left * 2) / 640;
        var i;
        for (i = 0; i < els.length; i++) {
            var el = els[i];
            if (!el || isChromeType(el.type)) {
                continue;
            }
            el.x = Math.round(left + (Number(el.x || left) - left) * factor);
            el.w = Math.round(Number(el.w || 0) * factor);
        }
        return els;
    }

    function pageBodyElements(layout, pageName, p) {
        p = mergePortal(p);
        var content;
        if (layout && layout.pages && layout.pages[pageName]
                && layout.pages[pageName].elements && layout.pages[pageName].elements.length) {
            content = migrateNavElements(layout.pages[pageName].elements.slice(), pageName, p);
        } else {
            content = fitDefaultsToBoard(defaultPageElements(pageName, p), layout);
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

    // A dead avatar URL would leave the profile pill blank; swap in initials.
    if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('error', function (e) {
            var img = e.target;
            if (!img || img.tagName !== 'IMG' || !img.classList
                    || !img.classList.contains('pf-nav-avatar') || !img.parentNode) {
                return;
            }
            var label = img.getAttribute('title') || 'Профиль';
            var span = document.createElement('span');
            span.className = img.className + ' pf-nav-avatar-fallback';
            span.setAttribute('aria-hidden', 'true');
            span.setAttribute('title', label);
            span.textContent = label.charAt(0).toUpperCase();
            img.parentNode.replaceChild(span, img);
        }, true);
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
        var pad = props.padding != null && props.padding !== '' ? Number(props.padding) : 0;
        if (isNaN(pad) || pad < 0) {
            pad = 0;
        }
        // Keep readable horizontal inset even when designer padding is 0.
        var padX = Math.max(pad, 10);
        var styleProps = {};
        var key;
        for (key in props) {
            if (props.hasOwnProperty(key) && key !== 'padding') {
                styleProps[key] = props[key];
            }
        }
        var style = styleFromProps(styleProps,
            'box-sizing:border-box;width:100%;height:100%;min-height:36px;cursor:pointer;'
            + 'padding:0 ' + padX + 'px;--pf-ctrl-pad-x:' + padX + 'px;');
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
                + ' aria-label="Связь с запросами" style="' + style + '">'
                +   '<option value="involved">Связанные со мной</option>'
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
        var pad = props.padding != null && props.padding !== '' ? Number(props.padding) : 0;
        if (isNaN(pad) || pad < 0) {
            pad = 0;
        }
        // Keep readable horizontal inset even when designer padding is 0.
        var padX = Math.max(pad, 12);
        var styleProps = {};
        var key;
        for (key in props) {
            if (props.hasOwnProperty(key) && key !== 'padding') {
                styleProps[key] = props[key];
            }
        }
        var style = styleFromProps(styleProps,
            'box-sizing:border-box;width:100%;height:100%;min-height:36px;'
            + 'padding:0 ' + padX + 'px;--pf-ctrl-pad-x:' + padX + 'px;');
        return '<input type="search" class="pf-req-search pf-req-control" data-req-search="1" data-pd-edit="text"'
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
            + '<input type="search" class="pf-home-search pf-home-control" data-home-search="1" data-pd-edit="text"'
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

    function ensureSlaBlockElement(layout) {
        // The request page starts with an SLA block in the default layout.
        // Once it is deleted, do not put it back.
        return layout;
    }

    function pageHasVisibleHost(layout, pageName, type) {
        var els = pageElements(layout, pageName, {});
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === type && !els[i].hidden) {
                return true;
            }
        }
        return false;
    }

    function unhideOrDropHiddenHost(page, type) {
        var els = (page && page.elements) || [];
        var out = [];
        var i;
        var unhid = false;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === type) {
                if (els[i].hidden) {
                    els[i].hidden = false;
                    unhid = true;
                }
                out.push(els[i]);
            } else {
                out.push(els[i]);
            }
        }
        if (page) {
            page.elements = out;
        }
        return unhid;
    }

    function ensureRequestBodyElement(layout, portal) {
        if (!layout || !layout.pages || !layout.pages.request) {
            return layout;
        }
        if (pageHasVisibleHost(layout, 'request', 'requestBody')) {
            return layout;
        }
        var page = layout.pages.request;
        if (unhideOrDropHiddenHost(page, 'requestBody')
                && pageHasVisibleHost(layout, 'request', 'requestBody')) {
            return layout;
        }
        // Drop leftover hidden hosts, then inject a fresh one.
        var cleaned = [];
        var els = page.elements || [];
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'requestBody') {
                continue;
            }
            cleaned.push(els[i]);
        }
        page.elements = cleaned;
        els = cleaned;
        var anchor = null;
        for (i = 0; i < els.length; i++) {
            if (els[i] && (els[i].type === 'slaBlock' || els[i].type === 'heading')) {
                anchor = els[i];
            }
        }
        var p = mergePortal(portal || (layout && layout.portal));
        var W = Number((layout && layout.artboardWidth) || p.cardMaxWidth || 720) || 720;
        var x = 40;
        var y = 356;
        var w = Math.max(280, W - 80);
        if (anchor) {
            x = Number(anchor.x || x);
            w = Number(anchor.w || w);
            y = Number(anchor.y || 0) + Number(anchor.h || 40) + 16;
        }
        page.elements = els.concat([{
            id: 'rq-body',
            type: 'requestBody',
            x: x,
            y: y,
            w: w,
            h: 280,
            z: 50,
            locked: false,
            hidden: false,
            name: 'Описание заявки',
            props: {
                background: '#ffffff',
                borderRadius: 18,
                padding: 16,
                autoHeight: true,
                detailsLayout: 'columns',
                showAssignee: true,
                showPeople: true,
                showAttachments: true,
                showMeta: true,
                descTitle: 'Описание',
                assigneeTitle: 'Исполнитель',
                peopleTitle: 'Участники'
            }
        }]);
        return layout;
    }

    function ensureRequestCommentsElement(layout, portal) {
        if (!layout || !layout.pages || !layout.pages.request) {
            return layout;
        }
        if (pageHasVisibleHost(layout, 'request', 'requestComments')) {
            return layout;
        }
        if (pageHasVisibleHost(layout, 'request', 'reqCommentList')
                || pageHasVisibleHost(layout, 'request', 'reqCommentCompose')) {
            return layout;
        }
        var page = layout.pages.request;
        if (unhideOrDropHiddenHost(page, 'requestComments')
                && pageHasVisibleHost(layout, 'request', 'requestComments')) {
            return layout;
        }
        var cleaned = [];
        var els = page.elements || [];
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'requestComments') {
                continue;
            }
            cleaned.push(els[i]);
        }
        page.elements = cleaned;
        els = cleaned;
        var bodyEl = null;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'requestBody') {
                bodyEl = els[i];
                if (bodyEl.name === 'Тело заявки') {
                    bodyEl.name = 'Описание заявки';
                }
                break;
            }
        }
        var p = mergePortal(portal || (layout && layout.portal));
        var W = Number((layout && layout.artboardWidth) || p.cardMaxWidth || 720) || 720;
        var x = bodyEl ? Number(bodyEl.x || 40) : 40;
        var w = bodyEl ? Number(bodyEl.w || Math.max(280, W - 80)) : Math.max(280, W - 80);
        var y = bodyEl
            ? Number(bodyEl.y || 0) + Number(bodyEl.h || 280) + 16
            : 520;
        page.elements = els.concat([{
            id: 'rq-comments',
            type: 'requestComments',
            x: x,
            y: y,
            w: w,
            h: 320,
            z: 55,
            locked: false,
            hidden: false,
            name: 'Комментарии',
            props: {
                background: '#ffffff',
                borderRadius: 18,
                padding: 16,
                autoHeight: true,
                attachStyle: 'toolbar',
                buttonMode: 'text',
                buttonSplit: false,
                buttonText: 'Отправить'
            }
        }]);
        return layout;
    }

    function requestCardProps(extra) {
        var props = {
            background: '#ffffff',
            borderRadius: 18,
            padding: 16,
            autoHeight: true,
            fontSize: 14,
            fontWeight: 600,
            color: '#0f172a',
            align: 'left'
        };
        var key;
        extra = extra || {};
        for (key in extra) {
            if (Object.prototype.hasOwnProperty.call(extra, key) && extra[key] != null) {
                props[key] = extra[key];
            }
        }
        return props;
    }

    function visiblePageEl(els, type) {
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === type && !els[i].hidden) {
                return els[i];
            }
        }
        return null;
    }

    /**
     * Request page: details, assets, comment thread and the composer
     * are four blocks. Runs once per loaded layout.
     */
    function ensureRequestRegionBlocks(layout, portal) {
        if (!layout || !layout.pages || !layout.pages.request) {
            return layout;
        }
        if (layout.requestRegionsSplit) {
            return layout;
        }
        var page = layout.pages.request;
        var els = page.elements || [];
        var body = visiblePageEl(els, 'requestBody');
        var comments = visiblePageEl(els, 'requestComments');
        var p = mergePortal(portal || layout.portal);
        var boardW = Number(layout.artboardWidth || p.cardMaxWidth || 720) || 720;
        var x = body ? Number(body.x || 40) : 40;
        var w = body ? Number(body.w || Math.max(280, boardW - 80)) : Math.max(280, boardW - 80);
        var y = body ? Number(body.y || 0) + Number(body.h || 280) + 16 : 360;
        var changed = false;
        var commentProps = (comments && comments.props) || {};
        if (body && (body.name === 'Карточка целиком' || body.name === 'Описание заявки'
                || body.name === 'Тело заявки')) {
            body.name = 'Детали заявки';
            changed = true;
        }
        if (!visiblePageEl(els, 'reqAssets')) {
            els.push({
                id: 'rq-assets',
                type: 'reqAssets',
                x: x,
                y: y,
                w: w,
                h: 88,
                z: 56,
                locked: false,
                hidden: false,
                name: 'Активы',
                props: requestCardProps({ text: 'Активы', padding: 6 })
            });
            y += 104;
            changed = true;
        }
        var list = visiblePageEl(els, 'reqCommentList');
        if (!list) {
            var listY = comments ? Number(comments.y || y) : y;
            if (listY < y) {
                listY = y;
            }
            list = {
                id: 'rq-comment-list',
                type: 'reqCommentList',
                x: comments ? Number(comments.x || x) : x,
                y: listY,
                w: comments ? Number(comments.w || w) : w,
                h: comments ? Math.max(160, Number(comments.h || 220)) : 220,
                z: comments ? Number(comments.z || 60) : 60,
                locked: false,
                hidden: false,
                name: 'Комментарий',
                props: requestCardProps({
                    text: 'Комментарий',
                    background: commentProps.background,
                    borderRadius: commentProps.borderRadius,
                    padding: commentProps.padding,
                    commentRadius: commentProps.commentRadius,
                    commentBg: commentProps.commentBg,
                    commentPadX: commentProps.commentPadX,
                    commentPadY: commentProps.commentPadY
                })
            };
            els.push(list);
            changed = true;
        }
        if (!visiblePageEl(els, 'reqCommentCompose')) {
            els.push({
                id: 'rq-comment-compose',
                type: 'reqCommentCompose',
                x: Number(list.x || x),
                y: Number(list.y || 0) + Number(list.h || 200) + 16,
                w: Number(list.w || w),
                h: 180,
                z: Number(list.z || 60) + 1,
                locked: false,
                hidden: false,
                name: 'Добавление комментария',
                props: requestCardProps({
                    text: 'Добавление комментария',
                    background: commentProps.background,
                    borderRadius: commentProps.borderRadius,
                    padding: commentProps.padding,
                    attachStyle: commentProps.attachStyle || 'toolbar',
                    buttonMode: commentProps.buttonMode || 'text',
                    buttonSplit: commentProps.buttonSplit === true,
                    buttonText: commentProps.buttonText || 'Отправить',
                    buttonRadius: commentProps.buttonRadius != null ? commentProps.buttonRadius : 8,
                    buttonBg: commentProps.buttonBg,
                    buttonColor: commentProps.buttonColor || '#ffffff',
                    inputRadius: commentProps.inputRadius,
                    inputBg: commentProps.inputBg,
                    inputBorder: commentProps.inputBorder
                })
            });
            changed = true;
        }
        if (comments && (visiblePageEl(els, 'reqCommentList') || list)
                && visiblePageEl(els, 'reqCommentCompose')) {
            comments.hidden = true;
            changed = true;
        }
        page.elements = els;
        layout.requestRegionsSplit = true;
        if (changed) {
            layout._requestRegionsDirty = true;
            layout._layoutNote = 'Детали, активы и комментарии разложены по блокам. Сохраните макет.';
        }
        return layout;
    }

    function requestPeopleCard(extra) {
        return requestCardProps(extra);
    }

    /**
     * Assignee and participants leave the details card and become their own blocks.
     */
    function ensureRequestPeopleBlocks(layout, portal) {
        if (!layout || !layout.pages || !layout.pages.request) {
            return layout;
        }
        if (layout.requestPeopleSplit) {
            return layout;
        }
        var page = layout.pages.request;
        var els = page.elements || [];
        var body = visiblePageEl(els, 'requestBody');
        var changed = false;
        var hasAssignee = visiblePageEl(els, 'reqAssignee');
        var hasPeople = visiblePageEl(els, 'reqParticipants');

        function hits(x, y, w, h, ignore) {
            var i;
            for (i = 0; i < els.length; i++) {
                var other = els[i];
                if (!other || other.hidden || other === ignore || other === body) {
                    continue;
                }
                if (other.type === 'brand' || other.type === 'navButton') {
                    continue;
                }
                var ox = Math.min(x + w, Number(other.x || 0) + Number(other.w || 0)) - Math.max(x, Number(other.x || 0));
                var oy = Math.min(y + h, Number(other.y || 0) + Number(other.h || 0)) - Math.max(y, Number(other.y || 0));
                if (ox > 8 && oy > 8) {
                    return true;
                }
            }
            return false;
        }

        if (!hasAssignee && !hasPeople && body && Number(body.w || 0) >= 520
                && body.props && body.props.detailsLayout === 'columns'
                && body.props.showAssignee !== false && body.props.showPeople !== false) {
            var gap = 12;
            var total = Number(body.w);
            var bx = Number(body.x || 40);
            var by = Number(body.y || 0);
            var bh = Math.max(180, Number(body.h || 220));
            var descW = Math.round(total * 0.42);
            var rest = total - descW - gap * 2;
            var assigneeW = Math.max(150, Math.round(rest * 0.46));
            var peopleW = Math.max(160, rest - assigneeW);
            var ax = bx + descW + gap;
            var px = ax + assigneeW + gap;
            if (!hits(ax, by, assigneeW, bh, null) && !hits(px, by, peopleW, bh, null)) {
                body.w = descW;
                body.props.showAssignee = false;
                body.props.showPeople = false;
                body.props.detailsLayout = 'stack';
                els.push({
                    id: 'rq-assignee',
                    type: 'reqAssignee',
                    x: ax,
                    y: by,
                    w: assigneeW,
                    h: bh,
                    z: 52,
                    locked: false,
                    hidden: false,
                    name: 'Исполнитель',
                    props: requestPeopleCard({
                        text: body.props.assigneeTitle || 'Исполнитель',
                        assigneeRole: body.props.assigneeRole || '',
                        padding: 12
                    })
                });
                els.push({
                    id: 'rq-participants',
                    type: 'reqParticipants',
                    x: px,
                    y: by,
                    w: peopleW,
                    h: bh,
                    z: 53,
                    locked: false,
                    hidden: false,
                    name: 'Участники',
                    props: requestPeopleCard({
                        text: body.props.peopleTitle || 'Участники',
                        placeholder: 'Добавить участника',
                        padding: 12
                    })
                });
                changed = true;
                hasAssignee = true;
                hasPeople = true;
            }
        }
        var x = body ? Number(body.x || 40) : 40;
        var w = body ? Number(body.w || 640) : 640;
        var half = Math.max(200, Math.floor((w - 12) / 2));
        function clearY(px, pw, ph) {
            var y = body ? Number(body.y || 0) + Number(body.h || 220) + 16 : 400;
            var guard = 0;
            while (hits(px, y, pw, ph, null) && guard < 20) {
                var bottom = y + 16;
                var i;
                for (i = 0; i < els.length; i++) {
                    var other = els[i];
                    if (!other || other.hidden || other === body) {
                        continue;
                    }
                    var ox = Math.min(px + pw, Number(other.x || 0) + Number(other.w || 0))
                        - Math.max(px, Number(other.x || 0));
                    var oy = Math.min(y + ph, Number(other.y || 0) + Number(other.h || 0))
                        - Math.max(y, Number(other.y || 0));
                    if (ox > 8 && oy > 8) {
                        bottom = Math.max(bottom, Number(other.y || 0) + Number(other.h || 0) + 16);
                    }
                }
                y = bottom;
                guard++;
            }
            return y;
        }
        if (!hasAssignee) {
            els.push({
                id: 'rq-assignee',
                type: 'reqAssignee',
                x: x,
                y: clearY(x, half, 180),
                w: half,
                h: 180,
                z: 52,
                locked: false,
                hidden: false,
                name: 'Исполнитель',
                props: requestPeopleCard({ text: 'Исполнитель', padding: 12 })
            });
            changed = true;
        }
        if (!hasPeople) {
            els.push({
                id: 'rq-participants',
                type: 'reqParticipants',
                x: x + half + 12,
                y: clearY(x + half + 12, Math.max(200, w - half - 12), 200),
                w: Math.max(200, w - half - 12),
                h: 200,
                z: 53,
                locked: false,
                hidden: false,
                name: 'Участники',
                props: requestPeopleCard({
                    text: 'Участники',
                    placeholder: 'Добавить участника',
                    padding: 12
                })
            });
            changed = true;
        }
        if (body && body.props && (visiblePageEl(els, 'reqAssignee') || visiblePageEl(els, 'reqParticipants'))) {
            if (visiblePageEl(els, 'reqAssignee')) {
                body.props.showAssignee = false;
            }
            if (visiblePageEl(els, 'reqParticipants')) {
                body.props.showPeople = false;
            }
        }
        page.elements = els;
        layout.requestPeopleSplit = true;
        if (changed) {
            layout._requestRegionsDirty = true;
            layout._layoutNote = 'Исполнитель и участники вынесены в отдельные блоки. Сохраните макет.';
        }
        return layout;
    }

    /**
     * Assignee is either a field inside the details card or its own block.
     */
    function applyAssigneePlace(layout) {
        if (!layout || !layout.pages || !layout.pages.request) {
            return layout;
        }
        var page = layout.pages.request;
        var els = page.elements || [];
        var body = null;
        var assignee = null;
        var i;
        for (i = 0; i < els.length; i++) {
            if (!els[i]) {
                continue;
            }
            if (els[i].type === 'requestBody' && !els[i].hidden && !body) {
                body = els[i];
            }
            if (els[i].type === 'reqAssignee' && !assignee) {
                assignee = els[i];
            }
        }
        var place = layout.assigneePlace;
        if (place !== 'details' && place !== 'block') {
            place = (assignee && !assignee.hidden) ? 'block' : 'details';
            layout.assigneePlace = place;
        }
        if (body) {
            body.props = body.props || {};
            body.props.showAssignee = false;
            body.props.assigneeInDetails = place === 'details';
        }
        if (place === 'details') {
            if (assignee) {
                assignee.hidden = true;
            }
            page.elements = els;
            return layout;
        }
        if (!assignee) {
            var bx = body ? Number(body.x || 40) : 40;
            var by = body ? Number(body.y || 356) : 356;
            var bw = body ? Number(body.w || 270) : 270;
            var bh = body ? Math.max(160, Number(body.h || 200)) : 200;
            var board = Number(layout.artboardWidth || 960) || 960;
            var gap = 12;
            var w = 220;
            var x = bx + bw + gap;
            var y = by;
            if (x + w > board) {
                x = bx;
                y = by + bh + gap;
                w = Math.min(bw, Math.max(160, board - x));
            }
            assignee = {
                id: 'rq-assignee',
                type: 'reqAssignee',
                x: x,
                y: y,
                w: w,
                h: bh,
                z: 52,
                locked: false,
                hidden: false,
                name: 'Исполнитель',
                props: requestPeopleCard({ text: 'Исполнитель', showEmail: true, padding: 12 })
            };
            els.push(assignee);
        } else {
            assignee.hidden = false;
        }
        page.elements = els;
        return layout;
    }

    function tightenAssetChrome(layout) {
        if (!layout || layout.assetChromeTight) {
            return layout;
        }
        layout.assetChromeTight = true;
        if (!layout.pages || !layout.pages.request) {
            return layout;
        }
        var asset = visiblePageEl(layout.pages.request.elements || [], 'reqAssets');
        if (!asset) {
            return layout;
        }
        asset.props = asset.props || {};
        var pad = asset.props.padding == null ? 16 : Number(asset.props.padding);
        var tall = Number(asset.h || 0) >= 120;
        if (pad >= 16 || tall) {
            if (pad >= 16) {
                asset.props.padding = 6;
            }
            if (tall) {
                asset.h = 72;
            }
            layout._requestRegionsDirty = true;
            if (!layout._layoutNote) {
                layout._layoutNote = 'У блока активов уменьшены отступы. Сохраните макет.';
            }
        }
        return layout;
    }

    /**
     * Keep every block inside the artboard so it cannot paint past the card.
     */
    function clampLayoutToArtboard(layout) {
        if (!layout) {
            return layout;
        }
        var board = Number(layout.artboardWidth || 0);
        if (!board) {
            return layout;
        }
        var scale = layout.uiScale != null ? Number(layout.uiScale) : 1;
        if (isNaN(scale) || scale <= 0 || scale > 1) {
            scale = 1;
        }
        if (scale < 0.5) {
            scale = 0.5;
        }
        if (scale < 0.999) {
            board = Math.round(board / scale);
        }
        var changed = false;
        function clampList(els) {
            var i;
            for (i = 0; i < (els || []).length; i++) {
                var el = els[i];
                if (!el) {
                    continue;
                }
                var w = Number(el.w || 0);
                var x = Number(el.x || 0);
                var boxScale = 1;
                if (el.props && el.props.contentScale != null && el.props.contentScale !== '') {
                    boxScale = Number(el.props.contentScale);
                }
                if (isNaN(boxScale) || boxScale <= 0 || boxScale > 1) {
                    boxScale = 1;
                }
                if (boxScale < 0.4) {
                    boxScale = 0.4;
                }
                var visualW = w * boxScale;
                if (x < 0) {
                    el.x = 0;
                    x = 0;
                    changed = true;
                }
                // Scale shrinks the block toward its own corner. Do not rewrite
                // the width the user set, and do not pin a full-width block at x=0.
                if (visualW >= board - 8) {
                    var keepWide = Math.min(80, Math.max(40, visualW || 40));
                    if (x > board - keepWide) {
                        el.x = Math.max(0, board - keepWide);
                        changed = true;
                    }
                } else if (x + visualW > board) {
                    el.x = Math.max(0, board - visualW);
                    changed = true;
                }
            }
        }
        var pages = layout.pages || {};
        var name;
        for (name in pages) {
            if (pages.hasOwnProperty(name) && pages[name] && pages[name].elements) {
                clampList(pages[name].elements);
            }
        }
        if (layout.chrome && layout.chrome.elements) {
            clampList(layout.chrome.elements);
        }
        if (changed && !layout.canvasClamped) {
            layout._requestRegionsDirty = true;
            if (!layout._layoutNote) {
                layout._layoutNote = 'Блоки сдвинуты внутрь холста. Сохраните макет.';
            }
        }
        layout.canvasClamped = true;
        return layout;
    }

    function ensureCreateFormElement(layout, portal) {
        if (!layout || !layout.pages || !layout.pages.create) {
            return layout;
        }
        if (pageHasVisibleHost(layout, 'create', 'createForm')) {
            return layout;
        }
        var page = layout.pages.create;
        if (unhideOrDropHiddenHost(page, 'createForm')
                && pageHasVisibleHost(layout, 'create', 'createForm')) {
            return layout;
        }
        var cleaned = [];
        var els = page.elements || [];
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'createForm') {
                continue;
            }
            cleaned.push(els[i]);
        }
        page.elements = cleaned;
        els = cleaned;
        var anchor = null;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'heading') {
                anchor = els[i];
            }
        }
        var p = mergePortal(portal || (layout && layout.portal));
        var W = Number((layout && layout.artboardWidth) || p.cardMaxWidth || 720) || 720;
        var x = 40;
        var y = 280;
        var w = Math.max(280, W - 80);
        if (anchor) {
            x = Number(anchor.x || x);
            w = Number(anchor.w || w);
            y = Number(anchor.y || 0) + Number(anchor.h || 40) + 48;
        }
        page.elements = els.concat([{
            id: 'create-form',
            type: 'createForm',
            x: x,
            y: y,
            w: w,
            h: 480,
            z: 50,
            locked: false,
            hidden: false,
            name: 'Форма',
            props: {
                background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true,
                fieldGap: 16, labelColor: '#475569', labelSize: 13,
                inputRadius: 14, inputBg: '#f8fafc', inputBorder: '#e2e8f0',
                buttonRadius: 14, buttonBg: '', buttonColor: '#ffffff'
            }
        }]);
        return layout;
    }

    var REQ_COLUMN_DEFS = [
        { id: 'type', label: 'Тип' },
        { id: 'key', label: 'Ссылка' },
        { id: 'summary', label: 'Сводка' },
        { id: 'desk', label: 'Проект службы поддержки' },
        { id: 'status', label: 'Статус' },
        { id: 'reporter', label: 'Инициатор запроса' }
    ];

    function defaultReqColumns() {
        var out = [];
        var i;
        for (i = 0; i < REQ_COLUMN_DEFS.length; i++) {
            out.push(REQ_COLUMN_DEFS[i].id);
        }
        return out;
    }

    function resolveReqColumns(props) {
        props = props || {};
        var allowed = {};
        var i;
        for (i = 0; i < REQ_COLUMN_DEFS.length; i++) {
            allowed[REQ_COLUMN_DEFS[i].id] = REQ_COLUMN_DEFS[i];
        }
        var raw = props.columns;
        // Legacy requestList used numeric "columns" for tile grid — ignore that.
        if (typeof raw === 'number' || (raw && typeof raw === 'string')) {
            raw = null;
        }
        var out = [];
        var seen = {};
        if (raw && raw.length) {
            for (i = 0; i < raw.length; i++) {
                var id = String(raw[i] || '');
                if (allowed[id] && !seen[id]) {
                    out.push(id);
                    seen[id] = true;
                }
            }
        }
        if (!out.length) {
            out = defaultReqColumns();
        }
        return out;
    }

    function reqColumnLabel(props, colId) {
        props = props || {};
        var labels = props.columnLabels || {};
        if (labels[colId]) {
            return String(labels[colId]);
        }
        var i;
        for (i = 0; i < REQ_COLUMN_DEFS.length; i++) {
            if (REQ_COLUMN_DEFS[i].id === colId) {
                return REQ_COLUMN_DEFS[i].label;
            }
        }
        return colId;
    }

    function reqTableCssVars(props) {
        props = props || {};
        var parts = [];
        if (props.headerBg) parts.push('--pf-req-th-bg:' + props.headerBg);
        if (props.headerColor) parts.push('--pf-req-th-color:' + props.headerColor);
        if (props.rowHoverBg) parts.push('--pf-req-hover:' + props.rowHoverBg);
        if (props.rowColor) parts.push('--pf-req-td-color:' + props.rowColor);
        if (props.borderColor) parts.push('--pf-req-border:' + props.borderColor);
        if (props.linkColor) parts.push('--pf-req-link:' + props.linkColor);
        if (props.statusBg) parts.push('--pf-req-status-bg:' + props.statusBg);
        if (props.statusColor) parts.push('--pf-req-status-color:' + props.statusColor);
        return parts.join(';');
    }

    function buildReqCellHtml(colId, ctx) {
        if (colId === 'type') {
            return ctx.icon;
        }
        if (colId === 'key') {
            return '<a class="pf-req-key" href="#/request/'
                + esc(encodeURIComponent(ctx.key)) + '">' + esc(ctx.key) + '</a>';
        }
        if (colId === 'summary') {
            return esc(ctx.summary);
        }
        if (colId === 'desk') {
            return esc(ctx.desk);
        }
        if (colId === 'status') {
            if (ctx.statusStyle === 'text') {
                return esc(ctx.status);
            }
            return '<span class="pf-req-status" title="' + esc(ctx.status) + '">'
                + esc(ctx.status) + '</span>';
        }
        if (colId === 'reporter') {
            return esc(ctx.reporter);
        }
        return '';
    }

    function buildRequestsTableHtml(items, opts) {
        opts = opts || {};
        var deskNames = opts.deskNames || {};
        var emptyLabel = opts.emptyLabel || 'Заявок пока нет';
        var omitToolbar = !!opts.omitToolbar;
        var tableProps = opts.tableProps || {};
        var toolbar = omitToolbar ? '' : buildReqToolbarHtml(items);
        var columns = resolveReqColumns(tableProps);
        var density = tableProps.density === 'compact' ? 'compact' : 'normal';
        var showFooter = tableProps.showFooter !== false;
        var statusStyle = tableProps.statusStyle === 'text' ? 'text' : 'pill';
        var cssVars = reqTableCssVars(tableProps);
        var wrapStyle = cssVars ? (' style="' + esc(cssVars) + '"') : '';

        var head = '<thead><tr>';
        var c;
        for (c = 0; c < columns.length; c++) {
            var colId = columns[c];
            var label = reqColumnLabel(tableProps, colId);
            head += '<th class="pf-req-col-' + esc(colId) + '">' + esc(label) + '</th>';
        }
        head += '</tr></thead>';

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
            var reporter = requestReporterOf(it) || '';
            var reporterKey = '';
            if (it.reporter) {
                reporterKey = String(it.reporter.name || it.reporter.accountId
                    || it.reporter.key || it.reporter.displayName || '').toLowerCase();
            } else if (it.reporterAccount) {
                reporterKey = String(it.reporterAccount.name || it.reporterAccount.accountId
                    || it.reporterAccount.key || it.reporterAccount.displayName || '').toLowerCase();
            }
            var meKey = String(opts.userName || opts.userKey || '').toLowerCase();
            var isMine = meKey && (reporterKey === meKey
                || String(reporter).toLowerCase() === meKey) ? '1' : '0';
            // Portal API already returns requests related to the current user.
            var open = requestIsOpen(it) ? '1' : '0';
            var hay = [key, summary, status, typeName, desk, reporter].join(' ').toLowerCase();
            var cellCtx = {
                key: key, summary: summary, status: status, desk: desk, reporter: reporter,
                icon: icon, statusStyle: statusStyle
            };
            body += '<tr class="pf-req-row" data-href="#/request/' + esc(encodeURIComponent(key))
                + '" data-open="' + open + '" data-type="' + esc(typeId)
                + '" data-mine="' + isMine + '" data-hay="' + esc(hay) + '">';
            for (c = 0; c < columns.length; c++) {
                var cid = columns[c];
                var clabel = reqColumnLabel(tableProps, cid);
                body += '<td class="pf-req-col-' + esc(cid) + '" data-label="' + esc(clabel) + '">'
                    + buildReqCellHtml(cid, cellCtx) + '</td>';
            }
            body += '</tr>';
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
            +   '<div class="pf-req-table-wrap' + (density === 'compact' ? ' is-compact' : '') + '"'
            +     wrapStyle + '>'
            +     '<table class="pf-req-table">' + head + body + '</table>'
            +   '</div>'
            +   '<p class="pf-empty pf-req-empty-filter" hidden>Ничего не найдено</p>'
            +   (showFooter
                ? '<div class="pf-req-footer">1–' + total + ' из ' + total + '</div>'
                : '<div class="pf-req-footer" hidden></div>')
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
                w: Math.min(180, w), h: 36, z: 46, locked: false, hidden: false, name: 'Фильтр связи', props: ctrl() },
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
        var tableProps = findPageElementProps(layout, 'requests', 'requestList');
        var table = buildRequestsTableHtml(items, {
            deskNames: opts.deskNames || {},
            userName: opts.userName,
            userKey: opts.userKey || opts.userName,
            emptyLabel: p.emptyRequests,
            omitToolbar: omitToolbar,
            tableProps: tableProps
        });
        if (hasFreeform(layout)) {
            return freeformShell({
                portal: p,
                layout: layout,
                pageName: 'requests',
                active: 'requests',
                userName: opts.userName,
                userKey: opts.userKey || opts.userName,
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
                profileHtml: profileHtml,
                partsHtml: {
                    profileAvatar: avatar,
                    profileName: '<div class="pf-profile-name">' + esc(name) + '</div>',
                    profileEmail: '<div class="pf-meta">' + esc(email || 'Почта не указана') + '</div>',
                    profileLogin: '<div class="pf-meta">' + esc(String(key || 'логин')) + '</div>'
                }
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
        var layout = opts.layout ? ensureCreateFormElement(opts.layout, p) : opts.layout;
        if (hasFreeform(layout)) {
            return freeformShell({
                portal: p,
                layout: layout,
                pageName: 'create',
                active: 'home',
                userName: opts.userName,
                userAvatarUrl: opts.userAvatarUrl,
                heading: typeTitle,
                fieldsHtml: fieldsHtml,
                previewCreate: !!opts.previewCreate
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
        var layout = opts.layout ? ensureRequestBodyElement(opts.layout, p) : opts.layout;
        if (layout) {
            layout = ensureRequestCommentsElement(layout, p);
            layout = ensureRequestRegionBlocks(layout, p);
            layout = ensureRequestPeopleBlocks(layout, p);
            layout = applyAssigneePlace(layout);
            layout = tightenAssetChrome(layout);
            layout = clampLayoutToArtboard(layout);
        }
        var hasComments = !!(layout && pageHasVisibleHost(layout, 'request', 'requestComments'));
        var detailsHtml = opts.detailsHtml;
        var commentsHtml = opts.commentsHtml;
        if (hasComments) {
            if (commentsHtml == null) {
                commentsHtml = '';
            }
            if (detailsHtml == null || detailsHtml === '') {
                // Dedicated detailsHtml preferred. If only legacy bodyHtml was passed
                // and commentsHtml is also empty, keep body in the details host.
                detailsHtml = (commentsHtml === '' && body) ? body : '';
            }
        } else if ((detailsHtml == null || detailsHtml === '') && body) {
            detailsHtml = body;
        }
        if (hasFreeform(layout)) {
            return freeformShell({
                portal: p,
                layout: layout,
                pageName: 'request',
                active: 'requests',
                userName: opts.userName,
                userAvatarUrl: opts.userAvatarUrl,
                heading: key,
                bodyHtml: body,
                detailsHtml: detailsHtml,
                commentsHtml: commentsHtml,
                partsHtml: opts.partsHtml || null,
                hasRequestComments: hasComments,
                previewSla: !!opts.previewSla,
                previewComments: !!opts.previewComments,
                previewDetails: !!opts.previewDetails,
                issueKey: key,
                summary: opts.summary || '',
                slaBlock: opts.slaBlock || null,
                slaTheme: opts.slaTheme || null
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



    function clampAlpha(value, fallback) {
        var n = Number(value);
        if (isNaN(n)) {
            n = fallback == null ? 100 : Number(fallback);
        }
        if (n < 0) {
            return 0;
        }
        if (n > 100) {
            return 100;
        }
        return n;
    }

    /** Hex/#rgb/#rrggbb/rgb() → rgba(..., a). Leaves gradients and unknowns untouched. */
    function colorWithAlpha(color, alpha01) {
        var raw = String(color == null ? '' : color).trim();
        if (!raw || alpha01 == null || alpha01 >= 0.999) {
            return raw;
        }
        if (alpha01 <= 0) {
            return 'rgba(0,0,0,0)';
        }
        var a = Math.round(alpha01 * 1000) / 1000;
        var hex = raw.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
        if (hex) {
            var h = hex[1];
            if (h.length === 3) {
                h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
            }
            return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16)
                + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')';
        }
        var rgb = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (rgb) {
            return 'rgba(' + rgb[1] + ',' + rgb[2] + ',' + rgb[3] + ',' + a + ')';
        }
        return raw;
    }

    function resolveBackground(props) {
        props = props || {};
        var alpha = clampAlpha(props.bgAlpha, 100) / 100;
        if (props.useGradient) {
            var angle = props.gradientAngle != null ? props.gradientAngle : 135;
            var from = colorWithAlpha(props.gradientFrom || props.background || '#0047BB', alpha);
            var to = colorWithAlpha(props.gradientTo || '#0097D2', alpha);
            return 'linear-gradient(' + angle + 'deg, ' + from + ', ' + to + ')';
        }
        var bg = props.background || '';
        if (!bg) {
            return '';
        }
        return colorWithAlpha(bg, alpha);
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

    function contentInsetProps(props) {
        props = props || {};
        var copy = {};
        var key;
        for (key in props) {
            if (Object.prototype.hasOwnProperty.call(props, key)) {
                copy[key] = props[key];
            }
        }
        var pad = copy.padding != null && copy.padding !== '' ? Number(copy.padding) : 0;
        var radius = copy.borderRadius != null && copy.borderRadius !== '' ? Number(copy.borderRadius) : 0;
        if (isNaN(pad)) {
            pad = 0;
        }
        if (!isNaN(radius) && radius > 8) {
            // The corner arc eats about 0.3 of the radius. Less padding
            // puts the first letters on the curve and overflow clips them.
            var need = Math.min(32, Math.ceil(radius * 0.45));
            if (pad < need) {
                copy.padding = need;
            }
        }
        return copy;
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
        // Opacity is applied on the layer wrapper (see renderElement) so text and
        // children stay controllable via bgAlpha separately.
        if (props.lineHeight) parts.push('line-height:' + props.lineHeight);
        var border = resolveBorder(props);
        if (border) parts.push('border:' + border);
        if (props.boxShadow) parts.push('box-shadow:' + props.boxShadow);
        var blur = props.blur != null && props.blur !== '' ? Number(props.blur) : 0;
        if (!isNaN(blur) && blur > 0) {
            parts.push('backdrop-filter:blur(' + blur + 'px)');
            parts.push('-webkit-backdrop-filter:blur(' + blur + 'px)');
        }
        if (extra) parts.push(extra);
        return parts.join(';');
    }

    function cssUrl(value) {
        var raw = String(value == null ? '' : value).trim();
        if (!raw) {
            return '';
        }
        return 'url("' + raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '")';
    }

    function createHostStyle(props) {
        props = props || {};
        var extra = 'width:100%;box-sizing:border-box;overflow:visible;border-radius:inherit;';
        if (props.autoHeight !== false) {
            extra += 'height:auto;min-height:0;';
        } else {
            extra += 'height:100%;overflow:auto;';
        }
        if (props.fieldGap != null && props.fieldGap !== '') {
            extra += '--pf-field-gap:' + Number(props.fieldGap) + 'px;';
        }
        if (props.labelColor) {
            extra += '--pf-label-color:' + props.labelColor + ';';
        }
        if (props.labelSize != null && props.labelSize !== '') {
            extra += '--pf-label-size:' + Number(props.labelSize) + 'px;';
        }
        if (props.inputRadius != null && props.inputRadius !== '') {
            extra += '--pf-input-radius:' + Number(props.inputRadius) + 'px;';
        }
        if (props.inputBg) {
            extra += '--pf-input-bg:' + props.inputBg + ';';
        }
        if (props.inputBorder) {
            extra += '--pf-input-border:' + props.inputBorder + ';';
        }
        var btnRadius = props.buttonRadius != null && props.buttonRadius !== ''
            ? Number(props.buttonRadius) : null;
        if (btnRadius != null && !isNaN(btnRadius)) {
            extra += '--pf-btn-radius:' + btnRadius + 'px;';
            extra += '--cp-btn-radius:' + btnRadius + 'px;';
        }
        var btnBg = props.buttonBg || '';
        if (btnBg) {
            extra += '--pf-btn-bg:' + btnBg + ';';
            extra += '--cp-btn-bg:' + btnBg + ';';
            extra += '--cp-accent:' + btnBg + ';';
        }
        var btnColor = props.buttonColor || '';
        if (btnColor) {
            extra += '--pf-btn-color:' + btnColor + ';';
            extra += '--cp-btn-color:' + btnColor + ';';
        }
        var commentRadius = props.commentRadius != null && props.commentRadius !== ''
            ? Number(props.commentRadius)
            : (props.bubbleRadius != null && props.bubbleRadius !== ''
                ? Number(props.bubbleRadius) : null);
        if (commentRadius != null && !isNaN(commentRadius)) {
            extra += '--pf-comment-radius:' + commentRadius + 'px;';
        }
        if (props.commentBg) {
            extra += '--pf-comment-bg:' + props.commentBg + ';';
        }
        if (props.commentPadX != null && props.commentPadX !== '') {
            extra += '--pf-comment-pad-x:' + Number(props.commentPadX) + 'px;';
        }
        if (props.commentPadY != null && props.commentPadY !== '') {
            extra += '--pf-comment-pad-y:' + Number(props.commentPadY) + 'px;';
        }
        return styleFromProps(contentInsetProps(props), extra);
    }

    function tileGridCssVars(props) {
        props = props || {};
        var layoutMode = props.layout || 'list';
        var gap = props.tileGap != null ? props.tileGap : 10;
        var cols = Number(props.columns || 2) || 2;
        if (layoutMode === 'list') {
            cols = 1;
        }
        return '--pf-tile-cols:' + cols + ';--pf-tile-gap:' + Number(gap) + 'px;';
    }

    function slaHostStyle(props) {
        props = props || {};
        var extra = 'width:100%;box-sizing:border-box;overflow:visible;border-radius:inherit;';
        if (props.autoHeight !== false) {
            extra += 'height:auto;min-height:0;';
        } else {
            extra += 'height:100%;overflow:auto;';
        }
        var radius = props.borderRadius != null && props.borderRadius !== ''
            ? Number(props.borderRadius)
            : (props.cardRadius != null && props.cardRadius !== ''
                ? Number(props.cardRadius) : null);
        if (radius != null && !isNaN(radius)) {
            extra += '--psla-card-radius:' + radius + 'px;';
        }
        if (props.cardBg) {
            extra += '--psla-card-bg:' + props.cardBg + ';';
        }
        if (props.cardBorder) {
            extra += '--psla-card-border:' + props.cardBorder + ';';
        }
        if (props.okBorder) {
            extra += '--psla-ok-border:' + props.okBorder + ';';
        }
        if (props.okBg) {
            extra += '--psla-ok-bg:' + props.okBg + ';';
        }
        if (props.badBorder) {
            extra += '--psla-bad-border:' + props.badBorder + ';';
        }
        if (props.badBg) {
            extra += '--psla-bad-bg:' + props.badBg + ';';
        }
        // The banner is the block. Host padding would sit outside the card
        // and make the selection taller than the SLA itself.
        return styleFromProps(props, extra);
    }

    function paperclipIconHtml() {
        return '<svg class="cp-tool-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none"'
            + ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            + '<path d="M21.44 11.05l-8.49 8.49a5.5 5.5 0 01-7.78-7.78l9.19-9.19a3.5 3.5 0 014.95 4.95l-9.2 9.19a1.5 1.5 0 01-2.12-2.12l8.49-8.48"/></svg>';
    }

    function emojiIconHtml() {
        return '<svg class="cp-tool-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none"'
            + ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            + '<circle cx="12" cy="12" r="9"></circle>'
            + '<path d="M8 14s1.5 2 4 2 4-2 4-2"></path>'
            + '<line x1="9" y1="9" x2="9.01" y2="9"></line>'
            + '<line x1="15" y1="9" x2="15.01" y2="9"></line></svg>';
    }

    function sendPlaneIconHtml() {
        return '<svg class="pf-btn-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
            + '<path fill="currentColor" d="M3.4 20.6 21 12 3.4 3.4l.1 6.8L15 12 3.5 13.8z"/></svg>';
    }

    function sendButtonHtml(props, fallbackLabel) {
        props = props || {};
        var mode = props.buttonMode || 'text';
        var label = props.buttonText || props.submitLabel || fallbackLabel || 'Отправить';
        var icon = sendPlaneIconHtml();
        var split = !!props.buttonSplit;
        var main;
        if (mode === 'icon') {
            main = '<button type="button" class="cp-btn cp-btn-primary cp-btn-icon" disabled'
                + ' aria-label="' + esc(label) + '" title="' + esc(label) + '">'
                + icon + '</button>';
        } else if (mode === 'icon-text' || mode === 'both') {
            main = '<button type="button" class="cp-btn cp-btn-primary" disabled>'
                + icon + '<span data-pd-edit="buttonText">' + esc(label) + '</span></button>';
        } else {
            main = '<button type="button" class="cp-btn cp-btn-primary" disabled>'
                + '<span data-pd-edit="buttonText">' + esc(label) + '</span></button>';
        }
        if (!split) {
            return main;
        }
        return '<div class="cp-btn-split" aria-disabled="true">'
            + main
            + '<button type="button" class="cp-btn cp-btn-primary cp-btn-split-caret" disabled'
            + ' aria-label="Ещё" tabindex="-1">'
            + '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor"'
            + ' d="M4.2 6.2L8 10l3.8-3.8"/></svg></button></div>';
    }

    function liveSendButtonHtml(props, fallbackLabel) {
        props = props || {};
        var mode = props.buttonMode || 'text';
        var label = props.buttonText || props.submitLabel || fallbackLabel || 'Отправить';
        var icon = sendPlaneIconHtml();
        var split = !!props.buttonSplit;
        var main;
        if (mode === 'icon') {
            main = '<button type="submit" class="cp-btn cp-btn-primary cp-btn-icon"'
                + ' aria-label="' + esc(label) + '" title="' + esc(label) + '">'
                + icon + '</button>';
        } else if (mode === 'icon-text' || mode === 'both') {
            main = '<button type="submit" class="cp-btn cp-btn-primary">'
                + icon + '<span>' + esc(label) + '</span></button>';
        } else {
            main = '<button type="submit" class="cp-btn cp-btn-primary">'
                + esc(label) + '</button>';
        }
        if (!split) {
            return main;
        }
        return '<div class="cp-btn-split">'
            + main
            + '<button type="submit" class="cp-btn cp-btn-primary cp-btn-split-caret"'
            + ' aria-label="' + esc(label) + '" title="' + esc(label) + '" tabindex="-1">'
            + '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor"'
            + ' d="M4.2 6.2L8 10l3.8-3.8"/></svg></button></div>';
    }

    var COMMENT_EMOJI = ['\uD83D\uDE42', '\uD83D\uDE0A', '\uD83D\uDE09', '\uD83D\uDC4D', '\uD83D\uDE4F',
        '\uD83C\uDF89', '\u2705', '\u2757', '\uD83D\uDE15', '\uD83D\uDD25'];

    function emojiChoicesHtml() {
        var html = '';
        var i;
        for (i = 0; i < COMMENT_EMOJI.length; i++) {
            html += '<button type="button" class="cp-emoji-choice" data-emoji="' + esc(COMMENT_EMOJI[i]) + '">'
                + COMMENT_EMOJI[i] + '</button>';
        }
        return html;
    }

    function commentAttachToolbarHtml(props, opts) {
        props = props || {};
        opts = opts || {};
        var live = !!opts.live;
        var inputId = opts.inputId || 'cp-comment-files';
        var disabled = live ? '' : ' disabled';
        var showEmoji = props.showEmoji !== false;
        return ''
            + '<div class="cp-comment-toolbar">'
            +   '<div class="cp-comment-tools">'
            +     '<label class="cp-tool-btn" title="Прикрепить файл" for="' + esc(inputId) + '">'
            +       '<input id="' + esc(inputId) + '" name="attachment" type="file" class="cp-file cp-file-hidden"'
            +         ' multiple' + disabled + '/>'
            +       paperclipIconHtml()
            +       '<span class="cp-sr-only">Вложение</span>'
            +     '</label>'
            +     (showEmoji
                ? ('<span class="cp-emoji-wrap">'
                    + '<button type="button" class="cp-tool-btn" title="Эмодзи" aria-label="Эмодзи"'
                    + ' data-emoji-toggle="1"' + disabled + '>' + emojiIconHtml() + '</button>'
                    + '<span class="cp-emoji-pop" data-emoji-pop hidden>' + emojiChoicesHtml() + '</span>'
                    + '</span>')
                : '')
            +   '</div>'
            +   '<div class="cp-comment-toolbar-right">'
            +     '<div class="cp-attach-names" data-attach-names hidden></div>'
            +     (live ? liveSendButtonHtml(props, 'Отправить') : sendButtonHtml(props, 'Отправить'))
            +   '</div>'
            + '</div>';
    }

    function sampleCreateFieldsHtml(submitLabel, props) {
        props = props || {};
        var label = props.buttonText || submitLabel || 'Отправить заявку';
        return ''
            + '<form class="cp-form pf-preview-form">'
            +   '<div class="cp-field"><label>Тема</label><div class="pf-input-wrap">'
            +     '<input value="Не печатает принтер" disabled/></div></div>'
            +   '<div class="cp-field"><label>Описание</label><div class="pf-input-wrap">'
            +     '<textarea rows="3" disabled>В кабинете 214 перестал печатать сетевой принтер.</textarea></div></div>'
            +   '<div class="cp-field"><label>Срочность</label><div class="pf-input-wrap">'
            +     '<select disabled><option>Обычная</option><option>Высокая</option></select></div></div>'
            +   '<div class="cp-actions">' + sendButtonHtml(props, label) + '</div>'
            + '</form>';
    }

    function sampleSlaMetrics() {
        return [
            {
                id: 'time-to-first-response',
                name: 'Время до первого отклика',
                remainingMs: 2 * 60 * 60 * 1000 - 60 * 1000,
                elapsedMs: 60 * 1000,
                goalMs: 2 * 60 * 60 * 1000,
                breached: false,
                paused: false,
                completed: false,
                ongoing: true,
                customerVisible: true,
                breachTimeMs: Date.now() + 2 * 60 * 60 * 1000
            },
            {
                id: 'time-to-resolution',
                name: 'Time to resolution',
                remainingMs: ((2 * 24) + 14) * 60 * 60 * 1000 + 33 * 60 * 1000,
                elapsedMs: 10 * 60 * 60 * 1000,
                goalMs: 3 * 24 * 60 * 60 * 1000,
                breached: false,
                paused: false,
                completed: false,
                ongoing: true,
                customerVisible: true,
                breachTimeMs: Date.now() + ((2 * 24) + 14) * 60 * 60 * 1000 + 33 * 60 * 1000
            }
        ];
    }

    function cloneSlaPreviewBlock(block) {
        var src = block || {};
        var out = {
            id: src.id || 'sla-preview',
            variant: src.variant || 'banner',
            zone: src.zone || 'in-details',
            title: src.title || 'SLA',
            showName: src.showName !== false,
            showStatus: !!src.showStatus,
            showPauseIcon: src.showPauseIcon !== false,
            showBreachTime: src.showBreachTime !== false,
            timeMode: src.timeMode || 'remaining',
            timeStyle: src.timeStyle || 'precise',
            textSource: src.textSource || 'portal',
            metricMode: 'all',
            metricIds: [],
            riskPercent: src.riskPercent != null ? src.riskPercent : 20,
            hideWhenEmpty: src.hideWhenEmpty !== false,
            collapsed: !!src.collapsed,
            theme: src.theme || 'brand',
            subtitle: src.subtitle || '',
            bannerOrder: src.bannerOrder || '',
            bannerSplit: !!src.bannerSplit,
            showBannerBrand: src.showBannerBrand !== false,
            showBannerTime: src.showBannerTime !== false,
            showBannerBadge: src.showBannerBadge !== false
        };
        if (src.bannerCopy) {
            out.bannerCopy = {};
            var copyKey;
            for (copyKey in src.bannerCopy) {
                if (Object.prototype.hasOwnProperty.call(src.bannerCopy, copyKey)) {
                    out.bannerCopy[copyKey] = src.bannerCopy[copyKey];
                }
            }
        }
        return out;
    }

    function sampleSlaFallbackHtml(variant, themeClass) {
        var v = variant || 'portal';
        // Lightweight static samples when PortalSlaRender is unavailable —
        // each variant has its own markup (not only portal cards).
        if (v === 'badges' || v === 'status-strip') {
            return ''
                + '<div class="psla-block psla-variant-' + esc(v) + ' psla-embed '
                + themeClass + ' pf-preview-sla"><div class="psla-body">'
                +   '<div class="psla-badges">'
                +     '<span class="psla-badge psla-state-running"><span>Отклик</span>'
                +       '<span class="psla-time">1 ч. 59 мин.</span></span>'
                +     '<span class="psla-badge psla-state-breached"><span>Решение</span>'
                +       '<span class="psla-time">−1 н. 1 д.</span></span>'
                +   '</div></div></div>';
        }
        if (v === 'compact') {
            return ''
                + '<div class="psla-block psla-variant-compact psla-embed '
                + themeClass + ' pf-preview-sla"><div class="psla-body">'
                +   '<div class="psla-compact psla-state-running"><span class="psla-name">Время до первого отклика</span>'
                +     '<span class="psla-time">1 ч. 59 мин.</span></div>'
                +   '<div class="psla-compact psla-state-breached"><span class="psla-name">Время до решения</span>'
                +     '<span class="psla-time">−1 н. 1 д.</span></div>'
                + '</div></div>';
        }
        if (v === 'progress') {
            return ''
                + '<div class="psla-block psla-variant-progress psla-embed '
                + themeClass + ' pf-preview-sla"><div class="psla-body">'
                +   '<div class="psla-progress"><div class="psla-progress-top">'
                +     '<span class="psla-name">Время до первого отклика</span>'
                +     '<span class="psla-time">1 ч. 59 мин.</span></div>'
                +     '<div class="psla-track"><div class="psla-fill psla-state-running" style="width:8%"></div></div></div>'
                +   '<div class="psla-progress"><div class="psla-progress-top">'
                +     '<span class="psla-name">Время до решения</span>'
                +     '<span class="psla-time">−1 н. 1 д.</span></div>'
                +     '<div class="psla-track"><div class="psla-fill psla-state-breached" style="width:100%"></div></div></div>'
                + '</div></div>';
        }
        if (v === 'cards') {
            return ''
                + '<div class="psla-block psla-variant-cards psla-embed '
                + themeClass + ' pf-preview-sla"><div class="psla-body"><div class="psla-cards">'
                +   '<article class="psla-card psla-state-running"><h3>Время до первого отклика</h3>'
                +     '<p class="psla-card-state">В срок</p><dl><div><dt>Осталось</dt><dd>1 ч. 59 мин.</dd></div>'
                +     '<div><dt>Цель</dt><dd>2 ч.</dd></div></dl></article>'
                +   '<article class="psla-card psla-state-breached"><h3>Время до решения</h3>'
                +     '<p class="psla-card-state">Срок прошёл</p><dl><div><dt>Опоздание</dt><dd>1 н. 1 д.</dd></div>'
                +     '<div><dt>Цель</dt><dd>1 н.</dd></div></dl></article>'
                + '</div></div></div>';
        }
        if (v === 'facts' || v === 'when' || v === 'plain') {
            return ''
                + '<div class="psla-block psla-variant-' + esc(v) + ' psla-embed '
                + themeClass + ' pf-preview-sla"><div class="psla-body">'
                +   '<div class="psla-facts psla-state-running"><div class="psla-name">Время до первого отклика</div>'
                +     '<div class="psla-facts-state">В срок</div>'
                +     '<div class="psla-fact"><span class="psla-fact-label">Осталось</span>'
                +       '<span class="psla-time">1 ч. 59 мин.</span></div></div>'
                +   '<div class="psla-facts psla-state-breached"><div class="psla-name">Время до решения</div>'
                +     '<div class="psla-facts-state">Срок прошёл</div>'
                +     '<div class="psla-fact"><span class="psla-fact-label">Опоздание</span>'
                +       '<span class="psla-time">1 н. 1 д.</span></div></div>'
                + '</div></div>';
        }
        if (v === 'traffic') {
            return ''
                + '<div class="psla-block psla-variant-traffic psla-embed '
                + themeClass + ' pf-preview-sla"><div class="psla-body">'
                +   '<div class="psla-traffic-item psla-state-running">'
                +     '<div class="psla-signal" aria-hidden="true">'
                +       '<span class="psla-lamp is-red"></span><span class="psla-lamp is-yellow"></span>'
                +       '<span class="psla-lamp is-green is-on"></span></div>'
                +     '<div class="psla-traffic-copy"><div class="psla-portal-name">Время до первого отклика</div>'
                +       '<div class="psla-traffic-meta"><span class="psla-time">1 ч. 59 мин.</span></div></div></div>'
                +   '<div class="psla-traffic-item psla-state-breached">'
                +     '<div class="psla-signal" aria-hidden="true">'
                +       '<span class="psla-lamp is-red is-on"></span><span class="psla-lamp is-yellow"></span>'
                +       '<span class="psla-lamp is-green"></span></div>'
                +     '<div class="psla-traffic-copy"><div class="psla-portal-name">Время до решения</div>'
                +       '<div class="psla-traffic-meta"><span class="psla-time">−1 н. 1 д.</span></div></div></div>'
                + '</div></div>';
        }
        if (v === 'timeline') {
            return ''
                + '<div class="psla-block psla-variant-timeline psla-embed '
                + themeClass + ' pf-preview-sla"><div class="psla-body"><div class="psla-timeline">'
                +   '<ol><li class="is-running"><div class="psla-timeline-line"><strong>Отклик</strong>'
                +     '<span class="psla-timeline-state">В срок</span></div>'
                +     '<p class="psla-sub">осталось 1 ч. 59 мин.</p></li>'
                +   '<li class="is-breached"><div class="psla-timeline-line"><strong>Решение</strong>'
                +     '<span class="psla-timeline-state">Срок прошёл</span></div>'
                +     '<p class="psla-sub">опоздание 1 н. 1 д.</p></li></ol>'
                + '</div></div></div>';
        }
        if (v === 'banner') {
            return ''
                + '<div class="psla-block psla-variant-banner psla-embed '
                + themeClass + ' pf-preview-sla"><div class="psla-body"><div class="psla-banner-list">'
                +   '<div class="psla-banner psla-state-running">'
                +     '<div class="psla-banner-brand"><div class="psla-banner-ico" aria-hidden="true">'
                +       '<span class="psla-icon psla-icon-clock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span></div>'
                +       '<div class="psla-banner-brand-copy"><div class="psla-banner-title">SLA</div>'
                +         '<div class="psla-banner-lead">Соглашение об уровне услуг</div></div></div>'
                +     '<div class="psla-banner-mid"><div class="psla-banner-metric">TIME TO RESOLUTION</div>'
                +       '<span class="psla-time psla-banner-time">2 дн. 14 ч. 33 мин.</span>'
                +       '<div class="psla-banner-hint">Оставшееся время</div></div>'
                +     '<div class="psla-banner-side"><span class="psla-banner-badge psla-state-running">'
                +       '<span class="psla-icon psla-icon-check" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-6.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg></span>'
                +       'В пределах SLA</span></div>'
                +   '</div></div></div></div>';
        }
        // portal + clock default to portal cards (clock needs SVG from renderer)
        return ''
            + '<div class="psla-block psla-variant-' + esc(v) + ' psla-embed '
            + themeClass + ' pf-preview-sla">'
            +   '<div class="psla-body"><div class="psla-portal-list">'
            +     '<div class="psla-portal-item psla-state-running">'
            +       '<div class="psla-portal-top"><div class="psla-portal-name">Время до первого отклика</div>'
            +         '<div class="psla-portal-timewrap"><span class="psla-time">1 ч. 59 мин.</span></div></div>'
            +       '<div class="psla-portal-foot"><span class="psla-lozenge psla-badge psla-state-running">В срок</span></div>'
            +     '</div>'
            +     '<div class="psla-portal-item psla-state-breached">'
            +       '<div class="psla-portal-top"><div class="psla-portal-name">Время до решения</div>'
            +         '<div class="psla-portal-timewrap"><span class="psla-time">−1 н. 1 д.</span></div></div>'
            +       '<div class="psla-portal-foot">'
            +         '<span class="psla-lozenge psla-badge psla-state-breached">Срок прошёл</span>'
            +         '<span class="psla-portal-due">1 декабря, 09:00</span></div>'
            +     '</div>'
            +   '</div></div>'
            + '</div>';
    }

    function sampleSlaPreviewHtml(block, theme) {
        var previewBlock = cloneSlaPreviewBlock(block);
        var themeClass = 'psla-theme-'
            + ((theme || previewBlock.theme) === 'jira' ? 'jira' : 'brand');
        if (window.PortalSlaRender && typeof window.PortalSlaRender.render === 'function') {
            var mount = document.createElement('div');
            var metrics = sampleSlaMetrics();
            var model = {
                enabled: true,
                locale: 'ru',
                hoursPerDay: previewBlock.variant === 'banner' ? 24 : 8,
                daysPerWeek: previewBlock.variant === 'banner' ? 7 : 5,
                metrics: metrics
            };
            // Canvas already has its own chrome — embed without a second "SLA" title.
            var ok = window.PortalSlaRender.render(mount, previewBlock, model, {
                editor: true,
                embed: true,
                hideEmbedLabel: true
            });
            if (ok && mount.firstChild) {
                var root = mount.firstChild;
                if (root.nodeType === 1) {
                    root.className = (root.className || '')
                        + ' ' + themeClass + ' pf-preview-sla psla-canvas-preview';
                }
                return mount.innerHTML;
            }
        }
        return sampleSlaFallbackHtml(previewBlock.variant, themeClass);
    }

    function requestDetailsLayoutOf(props) {
        props = props || {};
        return props.detailsLayout === 'columns' ? 'columns' : 'stack';
    }

    function requestBodyHostStyle(props) {
        props = props || {};
        var extra = 'width:100%;box-sizing:border-box;overflow:visible;border-radius:inherit;';
        if (props.autoHeight !== false) {
            extra += 'height:auto;min-height:0;';
        } else {
            extra += 'height:100%;overflow:auto;';
        }
        if (props.columnGap != null && props.columnGap !== '') {
            extra += '--pf-detail-gap:' + Number(props.columnGap) + 'px;';
        }
        if (props.dividerColor) {
            extra += '--pf-detail-divider:' + props.dividerColor + ';';
        }
        if (props.columnTitleColor) {
            extra += '--pf-detail-title:' + props.columnTitleColor + ';';
        }
        return styleFromProps(contentInsetProps(props), extra);
    }

    function sampleRequestDetailsHtml(issueKey, summary, props) {
        props = props || {};
        var layout = requestDetailsLayoutOf(props);
        var descTitle = props.descTitle || 'Описание';
        var assigneeTitle = props.assigneeTitle || 'Исполнитель';
        var peopleTitle = props.peopleTitle || 'Участники';
        var assigneeRole = props.assigneeRole || 'Специалист IT-поддержки';
        var showAssignee = props.showAssignee !== false;
        var showPeople = props.showPeople !== false;
        var showAttachments = props.showAttachments !== false;
        var showMeta = props.showMeta !== false;
        var bodyText = summary
            || 'Не открывается корпоративный портал. При входе появляется ошибка 500. '
            + 'Нужна диагностика на стороне сервера приложений.';
        var attachHtml = showAttachments ? sampleFileCardsHtml() : '';
        function metaRows(includeAssignee) {
            return '<div class="cp-attr-row"><div class="cp-attr-label">Статус</div>'
                +   '<div class="cp-attr-value"><span class="pf-preview-pill">Открыто</span></div></div>'
                + (includeAssignee
                    ? ('<div class="cp-attr-row"><div class="cp-attr-label">Исполнитель</div>'
                        + '<div class="cp-attr-value">Алексей Смирнов</div></div>')
                    : '')
                + '<div class="cp-attr-row"><div class="cp-attr-label">Тип</div>'
                +   '<div class="cp-attr-value">Инцидент</div></div>';
        }
        if (layout === 'columns') {
            var colCount = 1 + (showAssignee ? 1 : 0) + (showPeople ? 1 : 0);
            return ''
                + '<div class="cp-detail pf-preview-detail cp-detail-columns">'
                +   '<p class="pd-hint" style="margin:0 0 0.65rem;font-size:11px;color:#64748b">'
                +     'Пример карточки «Детали заявки» в колонки — на портале подставятся живые данные.</p>'
                +   '<div class="cp-detail-grid cp-detail-cols-' + colCount + '">'
                +     '<section class="cp-detail-col cp-detail-col-desc">'
                +       '<h3 class="cp-detail-col-title" data-pd-edit="descTitle">' + esc(descTitle) + '</h3>'
                +       '<div class="cp-request-body">' + esc(bodyText) + '</div>'
                +       attachHtml
                +       (showMeta
                    ? '<div class="cp-attrs cp-attrs-compact">' + metaRows(!showAssignee) + '</div>'
                    : '')
                +     '</section>'
                +     (showAssignee
                    ? ('<section class="cp-detail-col cp-detail-col-assignee">'
                        + '<h3 class="cp-detail-col-title" data-pd-edit="assigneeTitle">' + esc(assigneeTitle) + '</h3>'
                        + '<div class="cp-person-card">'
                        +   '<div class="cp-person-card-head">'
                        +     '<span class="cp-avatar cp-avatar-fallback cp-avatar-lg" aria-hidden="true">А</span>'
                        +     '<div class="cp-person-card-copy">'
                        +       '<strong>Алексей Смирнов</strong>'
                        +       '<span class="cp-person-role" data-pd-edit="assigneeRole">' + esc(assigneeRole) + '</span>'
                        +     '</div>'
                        +   '</div>'
                        +   '<a class="cp-person-email" href="mailto:a.smirnov@example.com">'
                        +     '<span aria-hidden="true">✉</span> a.smirnov@example.com</a>'
                        + '</div></section>')
                    : '')
                +     (showPeople
                    ? ('<section class="cp-detail-col cp-detail-col-people cp-participants cp-participants-compact">'
                        + '<h3 class="cp-detail-col-title" data-pd-edit="peopleTitle">' + esc(peopleTitle) + '</h3>'
                        + '<div class="cp-participant-list cp-participant-list-compact">'
                        +   '<div class="cp-participant-row">'
                        +     '<span class="cp-avatar cp-avatar-fallback cp-avatar-sm" aria-hidden="true">И</span>'
                        +     '<div class="cp-participant-copy"><strong>Иван Петров</strong>'
                        +       '<span class="cp-person-role">Инициатор</span></div></div>'
                        +   '<div class="cp-participant-row">'
                        +     '<span class="cp-avatar cp-avatar-fallback cp-avatar-sm" aria-hidden="true">М</span>'
                        +     '<div class="cp-participant-copy"><strong>Мария Кузнецова</strong>'
                        +       '<span class="cp-person-role">Наблюдатель</span></div></div>'
                        + '</div>'
                        + '</section>'
                        + '<div class="cp-participant-add cp-participant-add-span">'
                        +   '<input class="cp-picker-input" disabled'
                        +     ' placeholder="Добавить участника" aria-label="Добавить участника"/>'
                        + '</div>')
                    : '')
                +   '</div>'
                + '</div>';
        }
        return ''
            + '<div class="cp-detail pf-preview-detail">'
            +   '<p class="pd-hint" style="margin:0 0 0.65rem;font-size:11px;color:#64748b">'
            +     'Пример оформления карточки — на портале будут данные выбранной заявки.</p>'
            +   (showMeta ? '<div class="cp-attrs">' + metaRows(props.assigneeInDetails !== false) + '</div>' : '')
            +   '<div class="cp-request-body">' + esc(bodyText) + '</div>'
            +   attachHtml
            +   (showPeople
                ? ('<div class="cp-participants">'
                    + '<h2 class="pf-section-title">Участники запроса</h2>'
                    + '<p class="pd-hint" style="font-size:12px;color:#64748b;margin:0 0 0.5rem">'
                    +   'Участники видят заявку и получают уведомления.</p>'
                    + '<div class="cp-field"><label>Добавить участника</label>'
                    +   '<input disabled placeholder="Начните вводить имя…"/></div>'
                    + '</div>')
                : '')
            + '</div>';
    }

    function sampleRequestCommentsHtml(props) {
        props = props || {};
        var attachStyle = props.attachStyle === 'dropzone' ? 'dropzone' : 'toolbar';
        var previewProps = {};
        var pk;
        for (pk in props) {
            if (Object.prototype.hasOwnProperty.call(props, pk)) {
                previewProps[pk] = props[pk];
            }
        }
        if (previewProps.buttonMode == null) {
            previewProps.buttonMode = 'text';
        }
        if (previewProps.buttonSplit == null) {
            previewProps.buttonSplit = false;
        }
        var composer = '';
        if (attachStyle === 'toolbar') {
            composer = ''
                + '<div class="cp-comment-composer">'
                +   '<h3 class="cp-comment-composer-title" data-pd-edit="text">Добавить комментарий</h3>'
                +   '<textarea rows="3" disabled placeholder="Напишите комментарий… (поддерживается Markdown)"></textarea>'
                +   commentAttachToolbarHtml(previewProps, { live: false, inputId: 'pd-comment-files' })
                + '</div>';
        } else {
            composer = ''
                + '<div class="cp-field"><label>Новый комментарий</label>'
                +   '<textarea rows="2" disabled placeholder="Напишите комментарий…"></textarea></div>'
                + '<div class="cp-actions">' + sendButtonHtml(previewProps, 'Отправить') + '</div>';
        }
        return ''
            + '<div class="pf-comments pf-preview-comments">'
            +   '<h2 class="pf-section-title">Комментарии</h2>'
            +   '<div class="cp-comment"><div class="cp-comment-head"><div class="cp-comment-meta">agent · только что</div></div>'
            +     '<div class="cp-comment-body">Приняли в работу, уточним модель принтера.</div></div>'
            +   '<form class="cp-form" style="margin-top:1rem">'
            +     composer
            +   '</form>'
            + '</div>';
    }

    function sampleFileCardsHtml() {
        return '<div class="cp-detail-attachments"><span class="cp-detail-attach-label">Вложения: 2 файла</span>'
            + '<div class="cp-file-list">'
            + '<a class="cp-file-card" href="#"><span class="cp-file-mark" data-kind="image">PNG</span>'
            + '<span class="cp-file-copy"><strong>Ошибка_500.png</strong><em>PNG · 240 КБ</em></span></a>'
            + '<a class="cp-file-card" href="#"><span class="cp-file-mark" data-kind="pdf">PDF</span>'
            + '<span class="cp-file-copy"><strong>Инструкция.pdf</strong><em>PDF · 1.2 МБ</em></span></a>'
            + '</div></div>';
    }

    function sampleAssetPreviewHtml(layout) {
        var mode = String(layout || 'fold');
        if (mode === 'auto' || mode === '') {
            mode = 'fold';
        }
        var icon = '<div class="asset-tree-portal-mine-icon" aria-hidden="true">Н</div>';
        var status = '<span class="asset-tree-lozenge in_use">В работе</span>';
        var lines = '<div class="asset-tree-picker-preview-lines">'
            + '<p class="asset-tree-picker-preview-line"><span class="asset-tree-picker-preview-label">Тип</span>'
            + '<span class="asset-tree-picker-preview-value">Ноутбук</span></p>'
            + '<p class="asset-tree-picker-preview-line"><span class="asset-tree-picker-preview-label">Площадка</span>'
            + '<span class="asset-tree-picker-preview-value">Офис</span></p>'
            + '<p class="asset-tree-picker-preview-line"><span class="asset-tree-picker-preview-label">Инв. номер</span>'
            + '<span class="asset-tree-picker-preview-value">IT-1042</span></p>'
            + '</div>';
        var name = '<div class="asset-tree-picker-preview-title"><strong>Ноутбук ThinkPad</strong>'
            + '<span class="asset-tree-picker-preview-key">IT-1042</span></div>';
        var card;
        if (mode === 'row') {
            card = '<div class="asset-tree-picker-preview is-row"><div class="asset-tree-picker-preview-card">'
                + icon + '<div class="asset-tree-picker-preview-copy">'
                + '<div class="asset-tree-picker-preview-title"><strong>Ноутбук ThinkPad</strong>'
                + '<span class="asset-tree-picker-preview-key">IT-1042</span>' + status + '</div>'
                + '<p class="asset-tree-picker-preview-sub">Ноутбук · Офис</p></div></div></div>';
        } else if (mode === 'fold') {
            card = '<div class="asset-tree-picker-preview is-fold is-collapsed">'
                + '<div class="asset-tree-picker-preview-card">'
                + '<div class="asset-tree-picker-preview-fold-head">' + icon
                + '<div class="asset-tree-picker-preview-fold-copy">' + name
                + '<div class="asset-tree-picker-preview-sub">Офис · ' + status + '</div></div>'
                + '<span class="asset-tree-picker-preview-fold-toggle">Подробнее</span></div>'
                + '<div class="asset-tree-picker-preview-fold-body" style="display:none">' + lines
                + '<p class="asset-tree-picker-preview-hint">Карточка актива</p></div>'
                + '</div></div>';
        } else {
            card = '<div class="asset-tree-picker-preview is-' + mode + '">'
                + '<div class="asset-tree-picker-preview-card">' + icon
                + '<div class="asset-tree-picker-preview-copy">' + name + status + lines
                + '<p class="asset-tree-picker-preview-hint">Карточка актива</p></div></div></div>';
        }
        return '<div class="cp-ah-request">'
            + '<div class="cp-ah-request-grid">' + card + '</div></div>';
    }

    function sampleRequestPartHtml(type, props, ctx) {
        props = props || {};
        ctx = ctx || {};
        var title = props.text || REQUEST_PART_TYPES[type] || '';
        if (type === 'reqDescription') {
            return '<h3 class="cp-detail-col-title" data-pd-edit="text">' + esc(title) + '</h3>'
                + '<div class="cp-request-body">' + esc(ctx.summary
                    || 'Не открывается корпоративный портал. При входе появляется ошибка 500.')
                + '</div>';
        }
        if (type === 'reqAssignee') {
            return '<h3 class="cp-detail-col-title" data-pd-edit="text">' + esc(title) + '</h3>'
                + '<div class="cp-person-card"><div class="cp-person-card-head">'
                + '<span class="cp-avatar cp-avatar-fallback cp-avatar-lg" aria-hidden="true">А</span>'
                + '<div class="cp-person-card-copy"><strong>Алексей Смирнов</strong>'
                + '<span class="cp-person-role" data-pd-edit="assigneeRole">Специалист IT-поддержки</span></div></div>'
                + (props.showEmail === false ? ''
                    : '<a class="cp-person-email" href="#"><span aria-hidden="true">✉</span> a.smirnov@example.com</a>')
                + '</div>';
        }
        if (type === 'reqParticipants') {
            return '<h3 class="cp-detail-col-title" data-pd-edit="text">' + esc(title) + '</h3>'
                + '<div class="cp-participant-list cp-participant-list-compact">'
                + '<div class="cp-participant-row"><span class="cp-avatar cp-avatar-fallback cp-avatar-sm">И</span>'
                + '<div class="cp-participant-copy"><strong>Иван Петров</strong>'
                + '<span class="cp-person-role">Инициатор</span></div></div></div>'
                + '<div class="cp-participant-add"><input class="cp-picker-input" data-pd-edit="placeholder" disabled'
                + ' placeholder="' + esc(props.placeholder || 'Добавить участника') + '"/></div>';
        }
        if (type === 'reqAttachments') {
            return '<h3 class="cp-detail-col-title" data-pd-edit="text">' + esc(title) + '</h3>'
                + sampleFileCardsHtml();
        }
        if (type === 'reqFields') {
            return '<h3 class="cp-detail-col-title" data-pd-edit="text">' + esc(title) + '</h3>'
                + '<div class="cp-attrs cp-attrs-compact">'
                + '<div class="cp-attr-row"><div class="cp-attr-label">Статус</div>'
                + '<div class="cp-attr-value"><span class="pf-preview-pill">Открыто</span></div></div>'
                + '<div class="cp-attr-row"><div class="cp-attr-label">Тип</div>'
                + '<div class="cp-attr-value">Инцидент</div></div></div>';
        }
        if (type === 'reqCommentList') {
            return '<h3 class="cp-detail-col-title" data-pd-edit="text">' + esc(title || 'Комментарий') + '</h3>'
                + '<div class="cp-comment"><div class="cp-comment-meta">agent · только что</div>'
                + '<div class="cp-comment-body">Приняли в работу, уточним модель принтера.</div></div>';
        }
        if (type === 'reqCommentCompose') {
            var composeProps = {};
            var ck;
            for (ck in props) {
                if (Object.prototype.hasOwnProperty.call(props, ck)) {
                    composeProps[ck] = props[ck];
                }
            }
            if (composeProps.buttonMode == null) {
                composeProps.buttonMode = 'text';
            }
            if (composeProps.buttonSplit == null) {
                composeProps.buttonSplit = false;
            }
            return '<div class="cp-comment-composer">'
                + '<h3 class="cp-comment-composer-title" data-pd-edit="text">' + esc(title || 'Добавить комментарий') + '</h3>'
                + '<textarea rows="3" disabled placeholder="'
                + esc(props.placeholder || 'Напишите комментарий…') + '"></textarea>'
                + commentAttachToolbarHtml(composeProps, { live: false, inputId: 'pd-comment-compose-files' })
                + '</div>';
        }
        if (type === 'reqAssets') {
            if (ctx.assetsHtml) {
                return ctx.assetsHtml;
            }
            if (ctx.assetState === 'absent') {
                return '<div class="pf-empty-host"><strong>' + esc(title || 'Активы') + '</strong>'
                    + '<span>В проекте этой заявки активов нет. На портале блок не показывается.</span></div>';
            }
            return sampleAssetPreviewHtml(props.assetLayout);
        }
        if (type === 'reqCommentInput') {
            return '<textarea rows="3" disabled placeholder="'
                + esc(props.placeholder || 'Напишите комментарий…') + '"></textarea>';
        }
        if (type === 'reqCommentSend') {
            return sendButtonHtml(props, props.buttonText || 'Отправить');
        }
        if (type === 'reqCommentAttach') {
            return '<div class="cp-comment-toolbar"><div class="cp-comment-tools">'
                + '<span class="cp-tool-btn" title="Прикрепить файл">' + paperclipIconHtml() + '</span>'
                + '</div></div>';
        }
        return '';
    }

    function sampleRequestBodyHtml(issueKey, summary, props) {
        return sampleRequestDetailsHtml(issueKey, summary, props) + sampleRequestCommentsHtml();
    }

    function emptyHostHint(label) {
        return '<div class="pf-empty-host"><strong>' + esc(label) + '</strong>'
            + '<span>На живом портале здесь будет содержимое. В конструкторе включите «Превью», '
            + 'чтобы увидеть пример.</span></div>';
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
                    props: {
                        background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true,
                        fieldGap: 16, labelColor: '#475569', labelSize: 13,
                        inputRadius: 14, inputBg: '#f8fafc', inputBorder: '#e2e8f0',
                        buttonRadius: 14, buttonBg: '', buttonColor: '#ffffff'
                    } }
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
                    name: 'Фильтр связи', props: reqCtrlProps() },
                { id: 'req-filter-type', type: 'reqFilterType', x: x + 404, y: 268, w: 236, h: 36, z: 47, locked: false, hidden: false,
                    name: 'Фильтр типа', props: reqCtrlProps() },
                { id: 'req-search', type: 'reqSearch', x: x, y: 316, w: W, h: 36, z: 48, locked: false, hidden: false,
                    name: 'Поиск заявок', props: reqCtrlProps({ text: 'Поиск запросов' }) },
                { id: 'req-list', type: 'requestList', x: x, y: 368, w: W, h: 200, z: 50, locked: false, hidden: false, name: 'Список заявок',
                    props: {
                        autoHeight: true, background: 'transparent', borderRadius: 0, padding: 0,
                        columns: ['type', 'key', 'summary', 'desk', 'status', 'reporter'],
                        density: 'normal', showFooter: true, statusStyle: 'pill',
                        headerBg: '', headerColor: '#6b778c', rowHoverBg: '#f4f5f7',
                        borderColor: '#ebecf0', linkColor: '#0052cc'
                    } }
            ]);
        }
        if (pageName === 'request') {
            return base.concat([
                { id: 'rq-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: '', fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left', borderRadius: 0 } },
                { id: 'rq-sla', type: 'slaBlock', x: x, y: 220, w: W, h: 120, z: 45, locked: false, hidden: false, name: 'SLA',
                    props: { title: 'SLA', background: 'transparent', borderRadius: 12, padding: 0, autoHeight: true } },
                { id: 'rq-body', type: 'requestBody', x: x, y: 356, w: 270, h: 220, z: 50, locked: false, hidden: false, name: 'Детали заявки',
                    props: {
                        background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true,
                        detailsLayout: 'stack', showAssignee: false, showPeople: false,
                        showAttachments: true, showMeta: true
                    } },
                { id: 'rq-assignee', type: 'reqAssignee', x: x + 282, y: 356, w: 170, h: 220, z: 52, locked: false, hidden: false, name: 'Исполнитель',
                    props: { text: 'Исполнитель', background: '#ffffff', borderRadius: 18, padding: 12, autoHeight: true, showEmail: true } },
                { id: 'rq-participants', type: 'reqParticipants', x: x + 464, y: 356, w: 176, h: 220, z: 53, locked: false, hidden: false, name: 'Участники',
                    props: { text: 'Участники', placeholder: 'Добавить участника', background: '#ffffff', borderRadius: 18, padding: 12, autoHeight: true } },
                { id: 'rq-assets', type: 'reqAssets', x: x, y: 592, w: W, h: 88, z: 56, locked: false, hidden: false, name: 'Активы',
                    props: { text: 'Активы', assetLayout: 'fold', background: '#ffffff', borderRadius: 18, padding: 6, autoHeight: true } },
                { id: 'rq-comment-list', type: 'reqCommentList', x: x, y: 808, w: W, h: 220, z: 60, locked: false, hidden: false, name: 'Комментарий',
                    props: { text: 'Комментарий', background: '#ffffff', borderRadius: 18, padding: 16, autoHeight: true } },
                { id: 'rq-comment-compose', type: 'reqCommentCompose', x: x, y: 1044, w: W, h: 180, z: 61, locked: false, hidden: false,
                    name: 'Добавление комментария',
                    props: {
                        text: 'Добавление комментария', background: '#ffffff', borderRadius: 18, padding: 16,
                        autoHeight: true, attachStyle: 'toolbar', buttonMode: 'text', buttonSplit: false,
                        buttonText: 'Отправить', buttonRadius: 8, buttonColor: '#ffffff'
                    } }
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

    /** Strip wiki markup / bare URLs so tile leads cannot blow out the layout. */
    function summarizeTileLead(raw, maxLen) {
        var text = String(raw == null ? '' : raw);
        text = text.replace(/\[([^\]|\r\n]+)\|https?:\/\/[^\]]+\]/gi, '$1');
        text = text.replace(/\[https?:\/\/[^\]]+\]/gi, '');
        text = text.replace(/https?:\/\/\S+/gi, '');
        text = text.replace(/^[hH][1-6]\.\s*/gm, '');
        text = text.replace(/[*_]+/g, '');
        text = text.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
        if (!text) {
            return '';
        }
        maxLen = maxLen == null ? 180 : Number(maxLen);
        if (maxLen > 0 && text.length > maxLen) {
            return text.slice(0, Math.max(1, maxLen - 1)) + '…';
        }
        return text;
    }

    function styledTile(href, title, lead, iconUrl, letter, tileProps, fallbackUrl) {
        tileProps = tileProps || {};
        var radius = tileProps.tileRadius != null ? tileProps.tileRadius : 16;
        var bg = colorWithAlpha(tileProps.tileBg || '#ffffff',
            clampAlpha(tileProps.tileBgAlpha, 100) / 100);
        var border = tileProps.tileBorder || '1px solid #e2e8f0';
        var leadText = summarizeTileLead(lead, 180);
        return ''
            + '<a class="' + tileClass(tileProps.layout) + '" href="' + esc(href) + '" style="'
            + 'border-radius:' + Number(radius) + 'px;background:' + bg + ';border:' + border + '">'
            +   iconImgHtml(iconUrl, fallbackUrl, letter || title)
            +   '<div class="pf-tile-copy">'
            +     '<strong>' + esc(title || '') + '</strong>'
            +     (leadText ? '<span>' + esc(leadText) + '</span>' : '')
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
        var extra = 'width:100%;box-sizing:border-box;overflow:visible;border-radius:inherit;';
        if (props.autoHeight !== false) {
            extra += 'height:auto;min-height:0;';
        } else {
            extra += 'height:100%;overflow:auto;';
        }
        if (layoutMode === 'grid' || layoutMode === 'cards') {
            extra += 'display:grid;grid-template-columns:repeat(' + cols + ',minmax(0,1fr));gap:' + gap + 'px;';
        } else {
            extra += 'display:flex;flex-direction:column;gap:' + gap + 'px;';
        }
        return styleFromProps(contentInsetProps(props), extra);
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
            || type === 'requestComments' || isRequestPart(type)
            || type === 'profileCard' || type === 'heading' || type === 'text'
            || type === 'reqFilterStatus' || type === 'reqFilterScope'
            || type === 'reqFilterType' || type === 'reqSearch'
            || type === 'homeSearch' || type === 'slaBlock');
        if (type === 'createForm' || type === 'requestBody' || type === 'requestComments'
                || type === 'reqAssets' || type === 'reqCommentCompose'
                || (isRequestPart(type) && type !== 'reqCommentSend' && type !== 'reqCommentAttach')
                || (isPagePart(type) && type !== 'createSubmit' && type !== 'createCancel'
                    && type !== 'profileAvatar')
                || type === 'profileCard'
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
                innerHtml = '<span data-pd-edit="text">' + esc(label) + '</span>';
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
                '<h1 class="pf-title pf-free-heading" data-pd-edit="text" style="' + styleFromProps(props) + '">' + esc(title) + '</h1>',
                props
            );
        } else if (type === 'text') {
            var t = props.text != null ? props.text : '';
            var bar = props.accentBar ? ' pf-free-accent' : '';
            inner = wrapObjectLink(
                '<p class="pf-subtitle pf-free-text' + bar + '" data-pd-edit="text" style="' + styleFromProps(props) + '">' + esc(t) + '</p>',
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
                + '"><span data-pd-edit="text">' + esc(props.text || 'Кнопка') + '</span></a>';
        } else if (type === 'panel') {
            inner = wrapObjectLink(
                '<div class="pf-free-panel" style="' + styleFromProps(props,
                    'width:100%;height:100%;box-sizing:border-box;') + '"><span data-pd-edit="text">' + esc(props.text || '') + '</span></div>',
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
            var slaBlock = ctx.slaBlock || null;
            var slaTheme = (slaBlock && slaBlock.theme) || ctx.slaTheme || 'brand';
            var slaPreview = ctx.slaHtml
                ? ctx.slaHtml
                : (ctx.previewSla ? sampleSlaPreviewHtml(slaBlock, slaTheme) : '');
            inner = '<div class="cp-sla-host cp-sla-canvas pf-free-host" data-cp-sla-slot="canvas"'
                + ' style="' + slaHostStyle(props) + '" aria-live="polite">'
                + slaPreview + '</div>';
        } else if (type === 'typeList') {
            var typeHtml = ctx.tilesHtml;
            if (!typeHtml && ctx.types) {
                typeHtml = buildDeskGroupsHtml(ctx.types, ctx.groups || [], ctx.deskId || '', props);
            }
            // Grid columns must land on inner .pf-tile-grid (via CSS vars), not the host.
            var typeExtra = 'width:100%;box-sizing:border-box;overflow:visible;border-radius:inherit;'
                + tileGridCssVars(props);
            if (props.autoHeight !== false) {
                typeExtra += 'height:auto;min-height:0;';
            } else {
                typeExtra += 'height:100%;overflow:auto;';
            }
            inner = '<div class="pf-free-host pf-desk-host" style="' + styleFromProps(contentInsetProps(props), typeExtra) + '">'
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
                listHtml = buildRequestsTableHtml(ctx.items || [], {
                    emptyLabel: p.emptyRequests,
                    omitToolbar: !!ctx.omitReqToolbar,
                    tableProps: props,
                    userName: ctx.userName,
                    userKey: ctx.userKey || ctx.userName
                });
            }
            inner = '<div class="pf-req-host pf-free-host" style="' + listHostStyle(props) + '">'
                + listHtml + '</div>';
        } else if (type === 'createForm') {
            var createFields = ctx.fieldsHtml;
            if (ctx.previewCreate) {
                createFields = sampleCreateFieldsHtml(p.submitLabel, props);
                if (pageHasElement(ctx.layout, 'create', 'createSubmit')) {
                    createFields = createFields.replace(/<div class="cp-actions">[\s\S]*?<\/div>/, '');
                }
            }
            inner = '<div class="pf-create-host pf-free-host" style="' + createHostStyle(props) + '">'
                + (createFields || emptyHostHint('Форма создания заявки')) + '</div>';
        } else if (type === 'profileCard') {
            inner = '<div class="pf-profile pf-free-host" style="' + styleFromProps(props,
                'width:100%;box-sizing:border-box;' + (autoH ? 'height:auto;min-height:100%;' : 'height:100%;')) + '">'
                + (ctx.profileHtml || '') + '</div>';
        } else if (type === 'requestBody') {
            var details = ctx.detailsHtml;
            if (ctx.previewDetails) {
                details = sampleRequestDetailsHtml(ctx.issueKey, ctx.summary, props);
            } else if (details == null || details === '') {
                // Old layouts without a comments host still get the full bodyHtml.
                details = ctx.hasRequestComments ? '' : (ctx.bodyHtml || '');
            }
            inner = '<div class="pf-request-host pf-free-host" style="' + requestBodyHostStyle(props) + '">'
                + (details || emptyHostHint('Описание заявки')) + '</div>';
        } else if (type === 'requestComments') {
            var commentsInner = ctx.commentsHtml;
            if (ctx.previewComments) {
                commentsInner = sampleRequestCommentsHtml(props);
            }
            inner = '<div class="pf-comments-host pf-free-host" style="' + createHostStyle(props) + '">'
                + (commentsInner || emptyHostHint('Комментарии')) + '</div>';
        } else if (isRequestPart(type)) {
            var partInner = '';
            if (ctx.previewDetails || ctx.previewComments) {
                partInner = sampleRequestPartHtml(type, props, ctx);
            } else if (ctx.partsHtml && ctx.partsHtml[type]) {
                partInner = ctx.partsHtml[type];
            }
            var partHostClass = 'pf-part-host pf-free-host'
                + ((type === 'reqCommentSend' || type === 'reqCommentCompose'
                    || type === 'reqCommentList') ? ' pf-comments-host' : '')
                + (type === 'reqAssets' ? ' pf-assets-host' : '');
            inner = '<div class="' + partHostClass + '" data-part="' + esc(type) + '" style="'
                + createHostStyle(props) + '">'
                + (partInner || emptyHostHint(REQUEST_PART_TYPES[type] || type)) + '</div>';
        } else if (isPagePart(type)) {
            var pageInner = (ctx.partsHtml && ctx.partsHtml[type]) || '';
            if (type === 'createSubmit') {
                var submitLabel = props.buttonText || props.text || p.submitLabel || 'Отправить заявку';
                var submitHtml = ctx.previewCreate
                    ? sendButtonHtml(props, submitLabel)
                    : liveSendButtonHtml(props, submitLabel);
                pageInner = submitHtml.replace('<button', '<button form="cp-create-form"');
            } else if (type === 'createCancel') {
                var cancelHref = '#/desk/' + encodeURIComponent(ctx.deskId || '');
                pageInner = '<a class="cp-btn" href="' + esc(cancelHref) + '" style="'
                    + 'display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;'
                    + 'box-sizing:border-box;text-decoration:none;">'
                    + '<span data-pd-edit="text">' + esc(props.text || 'Отмена') + '</span></a>';
            }
            var pageHostClass = 'pf-part-host pf-free-host'
                + (type === 'createSubmit' ? ' pf-comments-host' : '');
            inner = '<div class="' + pageHostClass + '" data-part="' + esc(type) + '" style="'
                + createHostStyle(props) + '">'
                + (pageInner || emptyHostHint(PAGE_PART_TYPES[type] || type)) + '</div>';
        } else {
            inner = '<div data-pd-edit="text" style="' + styleFromProps(props) + '">' + esc(props.text || el.name || type) + '</div>';
        }

        var contentScale = props.contentScale != null && props.contentScale !== ''
            ? Number(props.contentScale) : 1;
        if (isNaN(contentScale) || contentScale <= 0 || contentScale > 1) {
            contentScale = 1;
        }
        if (contentScale < 0.4) {
            contentScale = 0.4;
        }
        var flow = !!(ctx && ctx.flow);
        var box;
        if (flow) {
            // Section layout: the column owns the position. Saved x/y stay
            // only as the source for a later migration back to coordinates.
            box = 'position:relative;left:auto;top:auto;width:100%;z-index:auto;box-sizing:border-box;';
            if (type === 'navButton' || type === 'button') {
                box += 'width:' + Number(el.w || 120) + 'px;flex:0 0 auto;';
            }
        } else {
            box = 'position:absolute;left:' + Number(el.x || 0) + 'px;top:' + Number(el.y || 0) + 'px;width:'
                + Number(el.w || 100) + 'px;z-index:' + Number(el.z || 1) + ';box-sizing:border-box;';
        }
        if (contentScale < 0.999) {
            // zoom would also scale left/top toward the canvas origin and
            // stack this block on whatever sits above it. scale() keeps the
            // corner where the user placed it.
            box += 'transform:scale(' + contentScale + ');transform-origin:0 0;';
        }
        var layerBg = resolveBackground(props);
        if (layerBg) {
            box += 'background:' + layerBg + ';';
        }
        if (props.borderRadius != null && props.borderRadius !== '') {
            var layerRadius = Number(props.borderRadius);
            if (isNaN(layerRadius) || layerRadius < 0) {
                layerRadius = 0;
            }
            var userPad = props.padding != null && props.padding !== '' ? Number(props.padding) : 0;
            if (isNaN(userPad) || userPad < 0) {
                userPad = 0;
            }
            // SLA's visible card already has its own padding. An inset here
            // is empty space between the selection and the banner.
            var cornerPad = (type !== 'slaBlock' && layerRadius > 8)
                ? Math.min(32, Math.ceil(layerRadius * 0.45)) : 0;
            if (type === 'slaBlock') {
                userPad = 0;
            }
            box += 'border-radius:' + layerRadius + 'px;';
            box += '--pf-user-pad:' + userPad + 'px;--pf-corner-pad:' + cornerPad + 'px;';
        }
        if (autoH) {
            // Height is the painted content. A stored min-height kept an empty
            // box and made the next block (assets, comments) sit on top of it.
            box += 'height:auto;min-height:0;';
        } else {
            box += 'height:' + Number(el.h || 40) + 'px;';
        }
        var layerOpacity = props.opacity != null && props.opacity !== ''
            ? Number(props.opacity)
            : 1;
        if (!isNaN(layerOpacity) && layerOpacity < 0.999) {
            if (layerOpacity < 0) {
                layerOpacity = 0;
            }
            box += 'opacity:' + layerOpacity + ';';
        }
        return '<div class="pf-layer" data-el-id="' + esc(el.id) + '" data-el-type="' + esc(type)
            + '" data-auto-height="' + (autoH ? '1' : '0')
            + '" data-design-h="' + Number(el.h || 0)
            + '" data-content-scale="' + contentScale + '" style="' + box + '">' + inner + '</div>';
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

    /**
     * Error / notice page in the designed chrome. Works on a shallow copy so the
     * synthetic page never lands in the saved layout.
     */
    function renderMessage(opts) {
        opts = opts || {};
        var src = opts.layout || null;
        if (!hasFreeform(src)) {
            return '';
        }
        var p = mergePortal(opts.portal);
        var layout = {};
        var k;
        for (k in src) {
            if (Object.prototype.hasOwnProperty.call(src, k)) {
                layout[k] = src[k];
            }
        }
        layout.pages = {};
        for (k in (src.pages || {})) {
            if (Object.prototype.hasOwnProperty.call(src.pages, k)) {
                layout.pages[k] = src.pages[k];
            }
        }
        var chrome = ensureSharedChrome(layout, p);
        var top = 0;
        var i;
        for (i = 0; i < chrome.length; i++) {
            if (chrome[i] && !chrome[i].hidden) {
                top = Math.max(top, Number(chrome[i].y || 0) + Number(chrome[i].h || 0));
            }
        }
        var left = 40;
        var boardW = Number(layout.artboardWidth || p.cardMaxWidth || 720) || 720;
        var W = Math.max(240, boardW - left * 2);
        layout.pages.__message = { elements: [
            { id: 'msg-title', type: 'heading', x: left, y: top + 32, w: W, h: 44, z: 30, locked: false, hidden: false,
                props: { text: opts.title || 'Не получилось открыть страницу', fontSize: 26, fontWeight: 700,
                    color: '#0f172a', align: 'left', borderRadius: 0 } },
            { id: 'msg-text', type: 'text', x: left, y: top + 88, w: W, h: 40, z: 31, locked: false, hidden: false,
                props: { text: opts.message || '', fontSize: 15, fontWeight: 500, color: '#b42318',
                    align: 'left', background: 'transparent', borderRadius: 0 } },
            { id: 'msg-back', type: 'button', x: left, y: top + 148, w: 200, h: 44, z: 32, locked: false, hidden: false,
                props: { text: opts.backLabel || 'На главную', href: opts.backHref || '#/', borderRadius: 999,
                    fontSize: 14, fontWeight: 600 } }
        ] };
        if (usesSections(src)) {
            layout.layoutKind = 'sections';
            ensurePageSections(layout, '__message', p);
        }
        return freeformShell({
            portal: p,
            layout: layout,
            pageName: '__message',
            active: opts.active || '',
            userName: opts.userName,
            userAvatarUrl: opts.userAvatarUrl,
            heading: opts.title || ''
        });
    }

    function usesSections(layout) {
        return !layout || layout.layoutKind !== 'freeform';
    }

    function sectionId(prefix) {
        return prefix + '-' + String(Date.now()) + '-' + String(Math.floor(Math.random() * 10000));
    }

    function bodyIds(els) {
        var ids = [];
        var i;
        for (i = 0; i < (els || []).length; i++) {
            if (els[i] && els[i].id && !isChromeType(els[i].type)) {
                ids.push(String(els[i].id));
            }
        }
        return ids;
    }

    function sectionsFromElements(els) {
        var items = [];
        var i;
        for (i = 0; i < (els || []).length; i++) {
            if (els[i] && els[i].id && !els[i].hidden && !isChromeType(els[i].type)) {
                items.push(els[i]);
            }
        }
        items.sort(function (a, b) {
            var dy = Number(a.y || 0) - Number(b.y || 0);
            if (Math.abs(dy) > 1) {
                return dy;
            }
            return Number(a.x || 0) - Number(b.x || 0);
        });
        var rows = [];
        for (i = 0; i < items.length; i++) {
            var el = items[i];
            var top = Number(el.y || 0);
            var bottom = top + Math.max(24, Number(el.h || 40));
            var row = rows.length ? rows[rows.length - 1] : null;
            // Blocks that start inside the previous row stay in that row.
            // A new row starts only when the block begins below the row.
            if (!row || top >= row.bottom - 12) {
                row = { bottom: bottom, items: [] };
                rows.push(row);
            } else if (bottom > row.bottom) {
                row.bottom = bottom;
            }
            row.items.push(el);
        }
        var sections = [];
        for (i = 0; i < rows.length; i++) {
            var rowItems = rows[i].items.slice().sort(function (a, b) {
                return Number(a.x || 0) - Number(b.x || 0);
            });
            var columns = [];
            var totalW = 0;
            var c;
            for (c = 0; c < rowItems.length; c++) {
                totalW += Math.max(40, Number(rowItems[c].w || 100));
            }
            if (totalW <= 0) {
                totalW = 1;
            }
            for (c = 0; c < rowItems.length; c++) {
                columns.push({
                    id: sectionId('col'),
                    width: Math.max(8, Math.round(Math.max(40, Number(rowItems[c].w || 100)) * 100 / totalW)),
                    blocks: [String(rowItems[c].id)]
                });
            }
            if (!columns.length) {
                columns.push({ id: sectionId('col'), width: 100, blocks: [] });
            }
            sections.push({
                id: sectionId('sec'),
                pad: 4,
                gap: 16,
                columns: columns
            });
        }
        if (!sections.length) {
            sections.push({
                id: sectionId('sec'),
                pad: 4,
                gap: 16,
                columns: [{ id: sectionId('col'), width: 100, blocks: [] }]
            });
        }
        return sections;
    }

    function listedBlockIds(sections) {
        var seen = {};
        var s;
        var c;
        var b;
        for (s = 0; s < (sections || []).length; s++) {
            var cols = sections[s] && sections[s].columns ? sections[s].columns : [];
            for (c = 0; c < cols.length; c++) {
                var blocks = cols[c] && cols[c].blocks ? cols[c].blocks : [];
                for (b = 0; b < blocks.length; b++) {
                    seen[String(blocks[b])] = true;
                }
            }
        }
        return seen;
    }

    function ensurePageSections(layout, pageName, p) {
        if (!layout) {
            return [];
        }
        if (!layout.pages) {
            layout.pages = {};
        }
        if (!layout.pages[pageName]) {
            layout.pages[pageName] = { elements: [] };
        }
        var page = layout.pages[pageName];
        var els = page.elements || [];
        var known = {};
        var ids = bodyIds(els);
        var i;
        for (i = 0; i < ids.length; i++) {
            known[ids[i]] = true;
        }
        if (!page.sections || !page.sections.length) {
            page.sections = sectionsFromElements(els);
            return page.sections;
        }
        var sections = page.sections;
        var s;
        var c;
        var b;
        for (s = 0; s < sections.length; s++) {
            if (!sections[s].columns || !sections[s].columns.length) {
                sections[s].columns = [{ id: sectionId('col'), width: 100, blocks: [] }];
            }
            for (c = 0; c < sections[s].columns.length; c++) {
                var col = sections[s].columns[c];
                var next = [];
                var blocks = col.blocks || [];
                for (b = 0; b < blocks.length; b++) {
                    if (known[String(blocks[b])]) {
                        next.push(String(blocks[b]));
                    }
                }
                col.blocks = next;
                if (col.width == null) {
                    col.width = Math.round(100 / sections[s].columns.length);
                }
            }
        }
        var seen = listedBlockIds(sections);
        var missing = [];
        for (i = 0; i < ids.length; i++) {
            if (!seen[ids[i]]) {
                missing.push(ids[i]);
            }
        }
        if (missing.length) {
            var last = sections[sections.length - 1];
            var lastCol = last.columns[last.columns.length - 1];
            for (i = 0; i < missing.length; i++) {
                lastCol.blocks.push(missing[i]);
            }
        }
        return sections;
    }

    function ensureSections(layout, p) {
        if (!layout || !usesSections(layout)) {
            return layout;
        }
        layout.layoutKind = 'sections';
        ensureSharedChrome(layout, p);
        var names = ['home', 'desk', 'create', 'requests', 'profile', 'request'];
        var i;
        if (!layout.pages) {
            layout.pages = {};
        }
        for (i = 0; i < names.length; i++) {
            if (!layout.pages[names[i]] || !layout.pages[names[i]].elements
                    || !layout.pages[names[i]].elements.length) {
                layout.pages[names[i]] = {
                    elements: fitDefaultsToBoard(defaultPageElements(names[i], p), layout).filter(function (el) {
                        return el && !isChromeType(el.type);
                    })
                };
            }
            ensurePageSections(layout, names[i], p);
        }
        return layout;
    }

    function findBlockPlace(layout, pageName, blockId) {
        var page = layout && layout.pages && layout.pages[pageName];
        var sections = page && page.sections ? page.sections : [];
        var s;
        var c;
        var b;
        for (s = 0; s < sections.length; s++) {
            var cols = sections[s].columns || [];
            for (c = 0; c < cols.length; c++) {
                var blocks = cols[c].blocks || [];
                for (b = 0; b < blocks.length; b++) {
                    if (String(blocks[b]) === String(blockId)) {
                        return { section: sections[s], column: cols[c], index: b, sectionIndex: s, columnIndex: c };
                    }
                }
            }
        }
        return null;
    }

    function removeBlockFromSections(page, blockId) {
        if (!page || !page.sections) {
            return;
        }
        var s;
        var c;
        for (s = 0; s < page.sections.length; s++) {
            var cols = page.sections[s].columns || [];
            for (c = 0; c < cols.length; c++) {
                cols[c].blocks = (cols[c].blocks || []).filter(function (id) {
                    return String(id) !== String(blockId);
                });
            }
        }
    }

    function appendBlockToPage(layout, pageName, blockId) {
        ensurePageSections(layout, pageName);
        var page = layout.pages[pageName];
        removeBlockFromSections(page, blockId);
        var sections = page.sections;
        var last = sections[sections.length - 1];
        last.columns[0].blocks.push(String(blockId));
    }

    function moveSectionBlock(layout, pageName, blockId, sectionIdValue, columnId, index) {
        ensurePageSections(layout, pageName);
        var page = layout.pages[pageName];
        var target = null;
        var s;
        var c;
        for (s = 0; s < page.sections.length; s++) {
            if (String(page.sections[s].id) !== String(sectionIdValue)) {
                continue;
            }
            for (c = 0; c < page.sections[s].columns.length; c++) {
                if (String(page.sections[s].columns[c].id) === String(columnId)) {
                    target = page.sections[s].columns[c];
                }
            }
        }
        if (!target) {
            return false;
        }
        removeBlockFromSections(page, blockId);
        var at = index == null ? target.blocks.length : Number(index);
        if (isNaN(at) || at < 0) {
            at = 0;
        }
        if (at > target.blocks.length) {
            at = target.blocks.length;
        }
        target.blocks.splice(at, 0, String(blockId));
        return true;
    }

    function setSectionColumnCount(section, count) {
        if (!section) {
            return;
        }
        count = Number(count) || 1;
        if (count < 1) {
            count = 1;
        }
        if (count > 3) {
            count = 3;
        }
        var cols = section.columns || [];
        var merged = [];
        var i;
        for (i = 0; i < cols.length; i++) {
            merged = merged.concat(cols[i].blocks || []);
        }
        var next = [];
        for (i = 0; i < count; i++) {
            next.push({
                id: cols[i] && cols[i].id ? cols[i].id : sectionId('col'),
                width: Math.round(100 / count),
                blocks: []
            });
        }
        // Keep left-to-right order: earlier columns keep the first blocks.
        for (i = 0; i < merged.length; i++) {
            next[Math.min(count - 1, i % count)].blocks.push(merged[i]);
        }
        if (count === 1) {
            next[0].blocks = merged;
        }
        section.columns = next;
    }

    function findElementById(els, id) {
        var i;
        for (i = 0; i < (els || []).length; i++) {
            if (els[i] && String(els[i].id) === String(id)) {
                return els[i];
            }
        }
        return null;
    }

    function sectionShell(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var layout = opts.layout || {};
        var pageName = opts.pageName || 'home';
        ensureSections(layout, p);
        if (pageName === '__message') {
            ensurePageSections(layout, pageName, p);
        }
        var chrome = ensureSharedChrome(layout, p);
        var body = pageBodyElements(layout, pageName, p);
        if (layout.pages && layout.pages[pageName] && pageName !== '__message') {
            layout.pages[pageName].elements = body.slice();
            ensurePageSections(layout, pageName, p);
        }
        var sections = (layout.pages[pageName] && layout.pages[pageName].sections) || [];
        var boardW = (layout && layout.artboardWidth) || Number(p.cardMaxWidth || 720) || 720;
        var uiScale = layout && layout.uiScale != null ? Number(layout.uiScale) : 1;
        if (isNaN(uiScale) || uiScale <= 0) {
            uiScale = 1;
        }
        if (uiScale > 1) {
            uiScale = 1;
        }
        if (uiScale < 0.5) {
            uiScale = 0.5;
        }
        var boardAlpha = clampAlpha(layout && layout.boardBgAlpha, 100) / 100;
        var boardColor = (layout && layout.boardBackground) || p.cardBg || '#ffffff';
        if (layout && layout.boardUseGradient) {
            boardColor = 'linear-gradient(' + (layout.boardGradientAngle || 160) + 'deg, '
                + colorWithAlpha(layout.boardGradientFrom || '#ffffff', boardAlpha) + ', '
                + colorWithAlpha(layout.boardGradientTo || '#f0f5fc', boardAlpha) + ')';
        } else {
            boardColor = colorWithAlpha(boardColor, boardAlpha);
        }
        var boardImage = layout && layout.boardBgImage ? cssUrl(layout.boardBgImage) : '';
        var boardBgLayers = [];
        if (boardImage) {
            boardBgLayers.push(boardImage);
        }
        if (boardColor) {
            boardBgLayers.push(boardColor);
        }
        var boardBg = boardBgLayers.length ? boardBgLayers.join(',') : 'transparent';
        var boardRadius = (layout && layout.boardRadius != null) ? layout.boardRadius : (p.cardRadius || 28);
        var boardShadow = boardAlpha < 0.15
            ? 'none'
            : '0 18px 50px rgba(15,23,42,' + (0.08 * boardAlpha) + ')';
        var boardBlur = layout && layout.boardBlur != null ? Number(layout.boardBlur) : 0;
        var boardFilter = (!isNaN(boardBlur) && boardBlur > 0)
            ? 'backdrop-filter:blur(' + boardBlur + 'px);-webkit-backdrop-filter:blur(' + boardBlur + 'px);'
            : '';
        ensureCustomCss(p);
        var stageStyle = portalStyleVars(p);
        var pageLayers = [];
        if (p.pageBgImage) {
            pageLayers.push(cssUrl(p.pageBgImage));
        }
        if (p.pageBg) {
            pageLayers.push(p.pageBg);
        }
        if (pageLayers.length) {
            stageStyle += ';background-image:' + pageLayers.join(',')
                + ';background-size:' + (p.pageBgSize || 'cover')
                + ';background-position:' + (p.pageBgPosition || 'center')
                + ';background-repeat:no-repeat';
        }
        var boardBgSize = boardImage
            ? ((layout.boardBgSize || 'cover') + (boardColor ? ', auto' : ''))
            : '';
        var boardBgPos = boardImage
            ? ((layout.boardBgPosition || 'center') + (boardColor ? ', center' : ''))
            : '';
        var paintW = boardW;
        if (uiScale < 0.999) {
            paintW = Math.round(boardW / uiScale);
        }
        var flowCtx = {};
        var key;
        for (key in opts) {
            if (opts.hasOwnProperty(key)) {
                flowCtx[key] = opts[key];
            }
        }
        flowCtx.portal = p;
        flowCtx.layout = layout;
        flowCtx.flow = true;
        var html = '<div class="pf-stage pf-freeform pf-sections-stage" style="' + stageStyle + '">'
            + '<div class="pf-container pf-free-board pf-sections-board" data-pf-board="1" data-pf-sections="1"'
            + ' data-auto-fit="1" data-ui-scale="' + uiScale
            + '" style="position:relative;width:' + paintW
            + 'px;max-width:100%;min-height:0;zoom:' + uiScale
            + ';margin:0 auto;background:' + boardBg + ';'
            + (boardBgSize ? 'background-size:' + boardBgSize + ';' : '')
            + (boardBgPos ? 'background-position:' + boardBgPos + ';' : '')
            + (boardImage ? 'background-repeat:no-repeat;' : '')
            + 'border-radius:' + Number(boardRadius) + 'px;box-shadow:' + boardShadow + ';'
            + boardFilter
            + 'overflow:visible;">';
        var i;
        html += '<div class="pf-chrome" data-pf-chrome="1">';
        for (i = 0; i < chrome.length; i++) {
            if (chrome[i] && chrome[i].type === 'brand') {
                html += renderElement(chrome[i], flowCtx);
            }
        }
        html += '<div class="pf-chrome-nav">';
        for (i = 0; i < chrome.length; i++) {
            if (chrome[i] && chrome[i].type !== 'brand') {
                html += renderElement(chrome[i], flowCtx);
            }
        }
        html += '</div></div>';
        html += '<div class="pf-sections">';
        var s;
        var c;
        var b;
        for (s = 0; s < sections.length; s++) {
            var section = sections[s];
            var cols = section.columns || [];
            var pad = section.pad != null ? Number(section.pad) : 4;
            var gap = section.gap != null ? Number(section.gap) : 16;
            if (isNaN(pad) || pad < 0) {
                pad = 4;
            }
            if (isNaN(gap) || gap < 0) {
                gap = 16;
            }
            html += '<div class="pf-section" data-section-id="' + esc(section.id) + '" style="gap:'
                + gap + 'px;padding:' + pad + 'px 0;">';
            for (c = 0; c < cols.length; c++) {
                var col = cols[c];
                var width = Number(col.width);
                if (isNaN(width) || width <= 0) {
                    width = Math.round(100 / Math.max(1, cols.length));
                }
                html += '<div class="pf-section-col" data-section-id="' + esc(section.id)
                    + '" data-col-id="' + esc(col.id) + '" style="flex:' + width + ' 1 0;">';
                var blocks = col.blocks || [];
                for (b = 0; b < blocks.length; b++) {
                    var block = findElementById(body, blocks[b]);
                    if (block) {
                        html += renderElement(block, flowCtx);
                    }
                }
                html += '</div>';
            }
            html += '</div>';
        }
        html += '</div></div></div>';
        return html;
    }

    function freeformShell(opts) {
        opts = opts || {};
        if (usesSections(opts.layout)) {
            return sectionShell(opts);
        }
        var p = mergePortal(opts.portal);
        var layout = opts.layout || null;
        var pageName = opts.pageName || 'home';
        var els = pageElements(layout, pageName, p);
        // Page body only — shared chrome lives in layout.chrome
        if (layout && layout.pages && layout.pages[pageName]) {
            layout.pages[pageName].elements = pageBodyElements(layout, pageName, p);
        }
        if (layout) {
            clampLayoutToArtboard(layout);
        }
        var boardW = (layout && layout.artboardWidth) || Number(p.cardMaxWidth || 720) || 720;
        var boardH = (layout && layout.artboardHeight) || 900;
        var uiScale = layout && layout.uiScale != null ? Number(layout.uiScale) : 1;
        if (isNaN(uiScale) || uiScale <= 0) {
            uiScale = 1;
        }
        if (uiScale > 1) {
            uiScale = 1;
        }
        if (uiScale < 0.5) {
            uiScale = 0.5;
        }
        var autoBoard = !layout || layout.autoBoardHeight !== false;
        var bottom = contentBottom(els) + 40;
        if (autoBoard) {
            boardH = Math.max(boardH, bottom);
        }
        var paintW = boardW;
        var paintH = boardH;
        if (uiScale < 0.999) {
            paintW = Math.round(boardW / uiScale);
            paintH = Math.round(boardH / uiScale);
        }
        var boardAlpha = clampAlpha(layout && layout.boardBgAlpha, 100) / 100;
        var boardColor = (layout && layout.boardBackground) || p.cardBg || '#ffffff';
        if (layout && layout.boardUseGradient) {
            boardColor = 'linear-gradient(' + (layout.boardGradientAngle || 160) + 'deg, '
                + colorWithAlpha(layout.boardGradientFrom || '#ffffff', boardAlpha) + ', '
                + colorWithAlpha(layout.boardGradientTo || '#f0f5fc', boardAlpha) + ')';
        } else {
            boardColor = colorWithAlpha(boardColor, boardAlpha);
        }
        var boardImage = layout && layout.boardBgImage ? cssUrl(layout.boardBgImage) : '';
        var boardBgLayers = [];
        if (boardImage) {
            boardBgLayers.push(boardImage);
        }
        if (boardColor) {
            boardBgLayers.push(boardColor);
        }
        var boardBg = boardBgLayers.length ? boardBgLayers.join(',') : 'transparent';
        var boardRadius = (layout && layout.boardRadius != null) ? layout.boardRadius : (p.cardRadius || 28);
        var boardShadow = boardAlpha < 0.15
            ? 'none'
            : '0 18px 50px rgba(15,23,42,' + (0.08 * boardAlpha) + ')';
        var boardBlur = layout && layout.boardBlur != null ? Number(layout.boardBlur) : 0;
        var boardFilter = (!isNaN(boardBlur) && boardBlur > 0)
            ? 'backdrop-filter:blur(' + boardBlur + 'px);-webkit-backdrop-filter:blur(' + boardBlur + 'px);'
            : '';
        ensureCustomCss(p);
        var stageStyle = portalStyleVars(p);
        var pageLayers = [];
        if (p.pageBgImage) {
            pageLayers.push(cssUrl(p.pageBgImage));
        }
        if (p.pageBg) {
            pageLayers.push(p.pageBg);
        }
        if (pageLayers.length) {
            stageStyle += ';background-image:' + pageLayers.join(',')
                + ';background-size:' + (p.pageBgSize || 'cover')
                + ';background-position:' + (p.pageBgPosition || 'center')
                + ';background-repeat:no-repeat';
        }
        var boardBgSize = boardImage
            ? ((layout.boardBgSize || 'cover') + (boardColor ? ', auto' : ''))
            : '';
        var boardBgPos = boardImage
            ? ((layout.boardBgPosition || 'center') + (boardColor ? ', center' : ''))
            : '';
        var html = '<div class="pf-stage pf-freeform" style="' + stageStyle + '">'
            + '<div class="pf-container pf-free-board" data-pf-board="1" data-pf-base-h="' + paintH
            + '" data-auto-fit="' + (autoBoard ? '1' : '0') + '" data-ui-scale="' + uiScale
            + '" style="position:relative;width:' + paintW
            + 'px;max-width:' + paintW + 'px;min-height:' + paintH + 'px;zoom:' + uiScale
            + ';margin:0 auto;background:' + boardBg + ';'
            + (boardBgSize ? 'background-size:' + boardBgSize + ';' : '')
            + (boardBgPos ? 'background-position:' + boardBgPos + ';' : '')
            + (boardImage ? 'background-repeat:no-repeat;' : '')
            + 'border-radius:' + Number(boardRadius) + 'px;box-shadow:' + boardShadow + ';'
            + boardFilter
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
    var fitMute = 0;

    function muteFitWrites() {
        fitMute++;
        setTimeout(function () {
            fitMute = fitMute > 0 ? fitMute - 1 : 0;
        }, 0);
    }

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
            // Visible box only. scrollHeight stays at the expanded asset size
            // after the card is collapsed, and the board never shrinks back.
            max = Math.max(max, (layer.offsetTop || 0) + (layer.offsetHeight || 0));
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

    /**
     * Live portal only. Auto-height blocks (details, assets, comments, lists)
     * grow past the height saved in the designer and cover whatever sits below.
     * Push a block down only when the block above it actually covers it.
     * Extra line-height inside a gap does not move the page. Side-by-side
     * controls stay put. Two auto-height cards in the same column are
     * separated when one actually covers the other — a saved box that
     * overlaps on purpose no longer hides the card below it.
     */
    function reflowFreeformLayers(board) {
        if (!board || !board.querySelectorAll) {
            return;
        }
        // Sections already stack blocks. Pixel reflow would fight the columns.
        if (board.getAttribute && board.getAttribute('data-pf-sections') === '1') {
            return;
        }
        var nodes = board.querySelectorAll('.pf-layer');
        var items = [];
        var i;
        for (i = 0; i < nodes.length; i++) {
            var node = nodes[i];
            var type = node.getAttribute('data-el-type') || '';
            if (isChromeType(type)) {
                continue;
            }
            if (node.getAttribute('data-sla-empty') === '1') {
                continue;
            }
            var style = window.getComputedStyle ? window.getComputedStyle(node) : null;
            if (style && (style.display === 'none' || style.visibility === 'hidden')) {
                continue;
            }
            if (!node.getAttribute('data-pf-design-top')) {
                var designTop0 = parseFloat(node.style.top);
                var designLeft0 = parseFloat(node.style.left);
                // Saved designer height, not the live one. A second SLA row
                // makes the block taller than the canvas; using the live
                // height made the block below look intentionally overlapped.
                var designH0 = parseFloat(node.getAttribute('data-design-h'));
                if (!(designH0 > 0)) {
                    designH0 = parseFloat(node.style.minHeight);
                }
                if (!(designH0 > 0)) {
                    designH0 = parseFloat(node.style.height);
                }
                if (!(designH0 > 0)) {
                    designH0 = node.offsetHeight || 0;
                }
                node.setAttribute('data-pf-design-top', isNaN(designTop0) ? '0' : String(designTop0));
                node.setAttribute('data-pf-design-left', isNaN(designLeft0) ? '0' : String(designLeft0));
                node.setAttribute('data-pf-design-h', String(designH0));
            }
            var designTop = parseFloat(node.getAttribute('data-pf-design-top'));
            var designLeft = parseFloat(node.getAttribute('data-pf-design-left'));
            var designH = parseFloat(node.getAttribute('data-pf-design-h'));
            if (isNaN(designTop)) {
                designTop = 0;
            }
            if (isNaN(designLeft)) {
                designLeft = 0;
            }
            if (!(designH > 0)) {
                designH = node.offsetHeight || 0;
            }
            var boxScale = parseFloat(node.getAttribute('data-content-scale'));
            if (!(boxScale > 0) || boxScale > 1) {
                boxScale = 1;
            }
            var height = node.offsetHeight || 0;
            var width = node.offsetWidth || 0;
            var scrollH = node.scrollHeight || 0;
            if (scrollH > height) {
                height = scrollH;
            }
            // Occupied size is the painted size. A scaled block must not keep
            // the unscaled box, or the next block is pushed too far or covered.
            height *= boxScale;
            width *= boxScale;
            if (node.getBoundingClientRect) {
                var nodeRect = node.getBoundingClientRect();
                var boardZoom = 1;
                if (window.getComputedStyle) {
                    var parsedZoom = parseFloat(window.getComputedStyle(board).zoom);
                    if (!isNaN(parsedZoom) && parsedZoom > 0 && parsedZoom <= 1) {
                        boardZoom = parsedZoom;
                    }
                }
                var paintedW = nodeRect.width / boardZoom;
                var paintedH = nodeRect.height / boardZoom;
                if (paintedW > width) {
                    width = paintedW;
                }
                if (paintedH > height) {
                    height = paintedH;
                }
            }
            if (height <= 0 || width <= 0) {
                continue;
            }
            // A block the user just placed stays where it was dropped.
            if (node.getAttribute('data-pf-placed') === '1') {
                continue;
            }
            items.push({
                node: node,
                designTop: designTop,
                designLeft: designLeft,
                designH: designH * boxScale,
                height: height,
                width: width,
                shift: 0
            });
        }
        items.sort(function (a, b) {
            return a.designTop - b.designTop || a.designLeft - b.designLeft;
        });
        var j;
        for (i = 0; i < items.length; i++) {
            var cur = items[i];
            var shift = 0;
            for (j = 0; j < i; j++) {
                var prev = items[j];
                var overlapW = Math.min(cur.designLeft + cur.width, prev.designLeft + prev.width)
                    - Math.max(cur.designLeft, prev.designLeft);
                if (overlapW <= 8) {
                    continue;
                }
                // Same row: columns sitting next to each other, not a stack.
                if (Math.abs(cur.designTop - prev.designTop) < 20) {
                    continue;
                }
                var bothAuto = cur.node.getAttribute('data-auto-height') === '1'
                    && prev.node.getAttribute('data-auto-height') === '1';
                // A sliver of horizontal overlap is still a neighbour, not a cover.
                // Measured against the narrower block: a narrow column fully over
                // a wide card covers it even though it spans less than half of it.
                if (bothAuto && overlapW < Math.min(cur.width, prev.width) * 0.45) {
                    continue;
                }
                // Fixed blocks that start inside a saved box were placed there.
                // Auto-height cards (assignee, participants, comments) are not:
                // the card below has to clear the one that paints over it.
                if (!bothAuto && cur.designTop < prev.designTop + prev.designH - 2) {
                    continue;
                }
                // Move only when the block above actually covers this one.
                // A few extra pixels of line-height must not slide the whole page.
                var prevBottom = prev.designTop + prev.shift + prev.height;
                var overlapY = prevBottom - cur.designTop;
                if (overlapY <= 4) {
                    continue;
                }
                var needed = overlapY + 8;
                if (needed > shift) {
                    shift = needed;
                }
            }
            if (shift < 2) {
                shift = 0;
            }
            cur.shift = shift;
            var nextTop = cur.designTop + shift;
            var painted = parseFloat(cur.node.style.top);
            if (isNaN(painted) || Math.abs(painted - nextTop) > 0.5) {
                cur.node.style.top = nextTop + 'px';
            }
        }
    }

    /**
     * The board is a fixed artboard (usually 960px). A narrower window used to
     * clip the right edge — the requests table lost its last column. Scale the
     * live board down so the whole card stays visible. The designer canvas
     * keeps its own zoom.
     */
    function fitBoardToViewport(board) {
        if (!board || (board.closest && board.closest('#pd-canvas'))) {
            return;
        }
        var design = parseFloat(board.getAttribute('data-ui-scale'));
        if (!(design > 0) || design > 1) {
            design = 1;
        }
        var paintW = parseFloat(board.style.width) || 0;
        if (!(paintW > 0)) {
            return;
        }
        var parent = board.parentElement;
        var room = parent ? parent.clientWidth : 0;
        if (!(room > 40)) {
            room = window.innerWidth || paintW;
        }
        var zoom = design;
        if (paintW * design > room + 1) {
            zoom = room / paintW;
        }
        if (zoom < 0.45) {
            zoom = 0.45;
        }
        var current = parseFloat(board.style.zoom);
        if (isNaN(current) || Math.abs(current - zoom) > 0.004) {
            board.style.zoom = String(Math.round(zoom * 1000) / 1000);
        }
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
                fitBoardToViewport(board);
                // The designer preview shows the canvas draft. The opened portal
                // still separates cards that grew over the block below.
                var hold = board.getAttribute('data-pf-hold') === '1'
                    || (document.documentElement
                        && document.documentElement.getAttribute('data-pf-hold') === '1');
                if (!hold) {
                    reflowFreeformLayers(board);
                }
                var base = parseInt(board.getAttribute('data-pf-base-h'), 10) || 0;
                if (isNaN(base) || base < 0) {
                    base = 0;
                }
                // Measure the layers as they are. Dropping min-height to the
                // design size first clamps the document scroll to the top,
                // and restoring the height does not bring the scroll back.
                var max = boardContentBottom(board);
                if (max <= 0) {
                    continue;
                }
                var need = Math.ceil(max + 48);
                if (need < base) {
                    need = base;
                }
                var cur = parseInt(board.style.minHeight, 10) || 0;
                if (Math.abs(need - cur) <= 1) {
                    continue;
                }
                var scrollX = window.pageXOffset || document.documentElement.scrollLeft || 0;
                var scrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
                var scroller = board.parentElement;
                var scrollerX = 0;
                var scrollerY = 0;
                while (scroller && scroller !== document.body
                        && scroller !== document.documentElement) {
                    if (scroller.scrollHeight > scroller.clientHeight + 8) {
                        scrollerX = scroller.scrollLeft || 0;
                        scrollerY = scroller.scrollTop || 0;
                        break;
                    }
                    scroller = scroller.parentElement;
                }
                muteFitWrites();
                board.style.minHeight = need + 'px';
                var nowY = window.pageYOffset || document.documentElement.scrollTop || 0;
                if (scrollY > 80 && nowY + 40 < scrollY && window.scrollTo) {
                    window.scrollTo(scrollX, scrollY);
                }
                if (scroller && scrollerY > 40 && (scroller.scrollTop || 0) + 40 < scrollerY) {
                    scroller.scrollLeft = scrollerX;
                    scroller.scrollTop = scrollerY;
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
            if (board.closest && board.closest('#pd-canvas')) {
                continue;
            }
            if (board.getAttribute('data-pf-fit-watch') === '1') {
                continue;
            }
            board.setAttribute('data-pf-fit-watch', '1');
            if (typeof ResizeObserver !== 'undefined') {
                try {
                    var ro = new ResizeObserver(function () {
                        if (fitMute > 0 || fitBoardBusy) {
                            return;
                        }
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
                        if (fitMute > 0 || fitBoardBusy) {
                            return;
                        }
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

    window.PortalForm = {
        defaultPortal: defaultPortal,
        mergePortal: mergePortal,
        defaultForm: defaultForm,
        mergeForm: function (raw) {
            return mergePortal(raw);
        },
        defaultPageElements: defaultPageElements,
        fitDefaultsToBoard: fitDefaultsToBoard,
        pageElements: pageElements,
        pageBodyElements: pageBodyElements,
        chromeDefaults: chromeDefaults,
        ensureSharedChrome: ensureSharedChrome,
        isChromeType: isChromeType,
        migrateNavElements: migrateNavElements,
        hasFreeform: hasFreeform,
        usesSections: usesSections,
        ensureSections: ensureSections,
        ensurePageSections: ensurePageSections,
        findBlockPlace: findBlockPlace,
        appendBlockToPage: appendBlockToPage,
        removeBlockFromSections: removeBlockFromSections,
        moveSectionBlock: moveSectionBlock,
        setSectionColumnCount: setSectionColumnCount,
        freeformShell: freeformShell,
        renderMessage: renderMessage,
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
        ensureRequestBodyElement: ensureRequestBodyElement,
        ensureRequestCommentsElement: ensureRequestCommentsElement,
        ensureRequestRegionBlocks: ensureRequestRegionBlocks,
        ensureRequestPeopleBlocks: ensureRequestPeopleBlocks,
        applyAssigneePlace: applyAssigneePlace,
        tightenAssetChrome: tightenAssetChrome,
        clampLayoutToArtboard: clampLayoutToArtboard,
        ensureCreateFormElement: ensureCreateFormElement,
        pageHasReqControls: pageHasReqControls,
        pageHasHomeSearch: pageHasHomeSearch,
        REQ_COLUMN_DEFS: REQ_COLUMN_DEFS,
        defaultReqColumns: defaultReqColumns,
        resolveReqColumns: resolveReqColumns,
        requestItemIcon: requestItemIcon,
        shell: shell,
        renderHome: renderHome,
        renderDesk: renderDesk,
        renderRequests: renderRequests,
        renderProfile: renderProfile,
        renderCreate: renderCreate,
        renderRequest: renderRequest,
        sampleCreateFieldsHtml: sampleCreateFieldsHtml,
        sampleRequestBodyHtml: sampleRequestBodyHtml,
        sampleRequestDetailsHtml: sampleRequestDetailsHtml,
        sampleRequestCommentsHtml: sampleRequestCommentsHtml,
        sampleRequestPartHtml: sampleRequestPartHtml,
        isRequestPart: isRequestPart,
        REQUEST_PART_TYPES: REQUEST_PART_TYPES,
        isPagePart: isPagePart,
        PAGE_PART_TYPES: PAGE_PART_TYPES,
        pageHasElement: pageHasElement,
        sampleSlaPreviewHtml: sampleSlaPreviewHtml,
        sampleSlaMetrics: sampleSlaMetrics,
        requestDetailsLayoutOf: requestDetailsLayoutOf,
        liveSendButtonHtml: liveSendButtonHtml,
        commentAttachToolbarHtml: commentAttachToolbarHtml,
        findPageElementProps: findPageElementProps,
        createHostStyle: createHostStyle,
        reflowFreeformLayers: reflowFreeformLayers,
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
