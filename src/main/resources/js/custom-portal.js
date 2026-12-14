/**
 * Parallel JSM customer portal. ES5, no libraries.
 * Same service desks / request types via servicedeskapi; dynamic fields via /rest/dynamic-fields.
 */
(function () {
    'use strict';

    var root = document.getElementById('cp-app');
    if (!root) {
        return;
    }

    var contextPath = root.getAttribute('data-context-path') || '';
    var brandName = root.getAttribute('data-brand-name') || 'Help';
    var tagline = root.getAttribute('data-tagline') || '';
    var logoUrl = root.getAttribute('data-logo-url') || '';
    var userName = root.getAttribute('data-user-name') || '';
    var profileUrl = root.getAttribute('data-profile-url')
        || (contextPath + '/plugins/servlet/custom-portal#/profile');
    var dynamicType = root.getAttribute('data-dynamic-type') || '';
    var formConfig = null;
    var layoutDoc = null;
    var branding = {};
    var userAvatarUrl = '';
    var routeSeq = 0;
    var state = { route: parseRoute(), cache: {} };
    var slaState = { model: null, issueKey: null, pollTimer: null, tickTimer: null };

    try {
        branding = JSON.parse(root.getAttribute('data-branding') || '{}') || {};
        applyBrandingState(branding);
    } catch (brandingErr) {
        branding = {};
    }

    function applyBrandingState(b) {
        branding = b || {};
        if (branding.brandName) {
            brandName = String(branding.brandName);
        }
        if (branding.tagline != null) {
            tagline = String(branding.tagline);
        }
        if (branding.logoUrl != null) {
            logoUrl = String(branding.logoUrl);
        }
        var oldCss = document.getElementById('cp-custom-css');
        if (oldCss && oldCss.parentNode) {
            oldCss.parentNode.removeChild(oldCss);
        }
        if (branding.customCss) {
            var style = document.createElement('style');
            style.id = 'cp-custom-css';
            style.appendChild(document.createTextNode(String(branding.customCss)));
            document.head.appendChild(style);
        }
        applySiteChrome(branding);
    }

    var FONT_STACKS = {
        montserrat: { css: '"Montserrat", "Segoe UI", sans-serif', google: 'Montserrat:wght@400;500;600;700' },
        manrope: { css: '"Manrope", "Segoe UI", sans-serif', google: 'Manrope:wght@400;500;600;700' },
        'dm-sans': { css: '"DM Sans", "Segoe UI", sans-serif', google: 'DM+Sans:wght@400;500;600;700' },
        'ibm-plex': { css: '"IBM Plex Sans", "Segoe UI", sans-serif', google: 'IBM+Plex+Sans:wght@400;500;600;700' },
        'source-sans': { css: '"Source Sans 3", "Segoe UI", sans-serif', google: 'Source+Sans+3:wght@400;500;600;700' },
        system: { css: 'system-ui, -apple-system, "Segoe UI", sans-serif', google: null },
        fraunces: { css: '"Fraunces", Georgia, serif', google: 'Fraunces:opsz,wght@9..144,500;9..144,700' },
        'source-serif': { css: '"Source Serif 4", Georgia, serif', google: 'Source+Serif+4:opsz,wght@8..60,500;8..60,700' },
        literata: { css: '"Literata", Georgia, serif', google: 'Literata:opsz,wght@7..72,500;7..72,700' },
        georgia: { css: 'Georgia, "Times New Roman", serif', google: null }
    };

    function isHtmlFormPortal() {
        return !!(layoutDoc && layoutDoc.mode === 'html-form' && layoutDoc.form);
    }

    /**
     * Artboard only when layout is legacy pages mode and branding asks for it.
     * html-form (new constructor) never uses artboard coords.
     */
    function isArtboardPortal() {
        if (isHtmlFormPortal()) {
            return false;
        }
        return !(branding && branding.portalLayout === 'simple');
    }

    function ensurePortalFonts(bodyKey, displayKey) {
        var body = FONT_STACKS[bodyKey] || FONT_STACKS.manrope;
        var display = FONT_STACKS[displayKey] || FONT_STACKS.fraunces;
        var families = [];
        if (body.google) {
            families.push(body.google);
        }
        if (display.google && display.google !== body.google) {
            families.push(display.google);
        }
        var old = document.getElementById('cp-theme-fonts');
        if (old && old.parentNode) {
            old.parentNode.removeChild(old);
        }
        if (!families.length) {
            return;
        }
        var link = document.createElement('link');
        link.id = 'cp-theme-fonts';
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family='
            + families.join('&family=')
            + '&display=swap';
        document.head.appendChild(link);
    }

    function applySiteChrome(b) {
        if (!b) {
            return;
        }
        var rootStyle = document.documentElement.style;
        var simple = isHtmlFormPortal() || b.portalLayout === 'simple' || b.portalLayout !== 'artboard';
        document.body.classList.toggle('cp-simple', simple);
        document.body.classList.toggle('cp-artboard', !simple && !isHtmlFormPortal());
        document.body.classList.toggle('pf-body', !!window.PortalForm);
        if (b.pageBackground) {
            document.body.style.background = String(b.pageBackground);
        } else if (simple) {
            document.body.style.background = 'linear-gradient(145deg, #f0f5fc 0%, #ffffff 100%)';
        }
        if (b.accentColor) {
            rootStyle.setProperty('--cp-accent', String(b.accentColor));
        } else if (simple) {
            rootStyle.setProperty('--cp-accent', '#0047BB');
        }
        if (b.inkColor) {
            rootStyle.setProperty('--cp-ink', String(b.inkColor));
        } else if (simple) {
            rootStyle.setProperty('--cp-ink', '#0f172a');
        }
        var btnRadius = b.buttonRadius != null ? b.buttonRadius : (simple ? 14 : 999);
        rootStyle.setProperty('--cp-btn-radius', btnRadius + 'px');
        if (b.buttonBackground) {
            rootStyle.setProperty('--cp-btn-bg', String(b.buttonBackground));
        } else if (simple) {
            rootStyle.setProperty('--cp-btn-bg', 'linear-gradient(135deg, #0047BB, #0097D2)');
        }
        if (b.buttonColor) {
            rootStyle.setProperty('--cp-btn-color', String(b.buttonColor));
        }
        var bodyKey = b.fontBody || (simple ? 'montserrat' : 'manrope');
        var displayKey = b.fontDisplay || (simple ? 'montserrat' : 'fraunces');
        var bodyFont = FONT_STACKS[bodyKey] || FONT_STACKS.montserrat || FONT_STACKS.manrope;
        var displayFont = FONT_STACKS[displayKey] || bodyFont;
        rootStyle.setProperty('--cp-font-body', bodyFont.css);
        rootStyle.setProperty('--cp-font-display', displayFont.css);
        ensurePortalFonts(bodyKey, displayKey);
        if (b.surfaceColor) {
            rootStyle.setProperty('--cp-surface', String(b.surfaceColor));
        } else if (simple) {
            rootStyle.setProperty('--cp-surface', '#ffffff');
        }
        if (b.surfaceBorder) {
            rootStyle.setProperty('--cp-surface-border', String(b.surfaceBorder));
        } else if (simple) {
            rootStyle.setProperty('--cp-surface-border', '1px solid rgba(0,71,187,0.06)');
        }
        var surfaceRadius = b.surfaceRadius != null ? b.surfaceRadius : (simple ? 28 : 22);
        rootStyle.setProperty('--cp-radius', surfaceRadius + 'px');
        if (b.mutedColor) {
            rootStyle.setProperty('--cp-muted', String(b.mutedColor));
        } else if (simple) {
            rootStyle.setProperty('--cp-muted', '#64748b');
        }
        document.body.classList.remove('cp-density-comfortable', 'cp-density-compact');
        document.body.classList.add(
            b.density === 'compact' ? 'cp-density-compact' : 'cp-density-comfortable'
        );
    }

    function loadBranding(cb) {
        getJson(api('/rest/dynamic-fields/1.0/portal-branding'), function (status, text) {
            if (status >= 200 && status < 300) {
                try {
                    applyBrandingState(JSON.parse(text) || {});
                } catch (e) {
                    // keep servlet-injected branding
                }
            }
            cb();
        });
    }

    function ensureProfileLayout(doc) {
        if (!doc || !doc.pages) {
            return doc;
        }
        var page = doc.pages.profile;
        if (!page || !page.elements || !page.elements.length) {
            doc.pages.profile = {
                elements: [
                    {
                        id: 'profileCard-20-40',
                        type: 'profileCard',
                        name: 'Карточка профиля',
                        x: 40,
                        y: 108,
                        w: 1120,
                        h: 320,
                        z: 20,
                        locked: false,
                        hidden: false,
                        props: {
                            borderRadius: 16,
                            background: 'rgba(255,255,255,0.92)',
                            title: 'Профиль',
                            lead: 'Данные вашей учётной записи в Jira.'
                        }
                    }
                ]
            };
        }
        return doc;
    }

    function ensureRequestSlaLayout(doc) {
        if (!doc || !doc.pages || !doc.pages.request) {
            return doc;
        }
        var page = doc.pages.request;
        if (!page.elements) {
            page.elements = [];
        }
        var i;
        for (i = 0; i < page.elements.length; i++) {
            if (page.elements[i] && page.elements[i].type === 'slaBlock') {
                return doc;
            }
        }
        page.elements.push({
            id: 'slaBlock-25-820',
            type: 'slaBlock',
            name: 'SLA',
            x: 820,
            y: 108,
            w: 340,
            h: 280,
            z: 25,
            locked: false,
            hidden: false,
            props: {
                title: 'SLA',
                borderRadius: 16,
                background: 'rgba(255,255,255,0.92)'
            }
        });
        return doc;
    }

    function repairRequestRegionStack(page) {
        if (!page || !page.elements) {
            return;
        }
        var header = null;
        var fields = null;
        var comments = null;
        var i;
        for (i = 0; i < page.elements.length; i++) {
            var el = page.elements[i];
            if (!el || el.hidden) {
                continue;
            }
            if (el.type === 'requestHeader') {
                header = el;
            } else if (el.type === 'requestFields') {
                fields = el;
            } else if (el.type === 'requestComments') {
                comments = el;
            }
        }
        if (!header || !fields) {
            return;
        }
        if ((header.y || 0) <= (fields.y || 0)) {
            return;
        }
        var x = Math.min(header.x || 40, fields.x || 40);
        var w = Math.max(header.w || 760, fields.w || 760);
        var top = Math.min(header.y || 108, fields.y || 108);
        if (comments) {
            top = Math.min(top, comments.y || top);
        }
        var gap = 16;
        var headerH = header.h || 110;
        var fieldsH = fields.h || 280;
        header.x = x;
        header.y = top;
        header.w = w;
        fields.x = x;
        fields.y = top + headerH + gap;
        fields.w = w;
        if (comments) {
            comments.x = x;
            comments.y = fields.y + fieldsH + gap;
            comments.w = w;
        }
    }

    function ensureRequestRegionsLayout(doc) {
        if (!doc || !doc.pages || !doc.pages.request) {
            return doc;
        }
        var page = doc.pages.request;
        if (!page.elements) {
            page.elements = [];
        }
        var i;
        var hasRegion = false;
        var detail = null;
        var next = [];
        for (i = 0; i < page.elements.length; i++) {
            var el = page.elements[i];
            if (!el) {
                continue;
            }
            if (isRequestRegionType(el.type)) {
                hasRegion = true;
            }
            if (el.type === 'requestDetail') {
                detail = el;
            } else {
                next.push(el);
            }
        }
        if (hasRegion) {
            // Drop leftover monolithic card when regions already exist.
            if (detail) {
                page.elements = next;
            }
            repairRequestRegionStack(page);
            return doc;
        }
        var x = detail ? (detail.x || 40) : 40;
        var y = detail ? (detail.y || 108) : 108;
        var w = detail ? (detail.w || 760) : 760;
        var h = detail ? (detail.h || 760) : 760;
        var z = detail ? (detail.z || 20) : 20;
        var props = (detail && detail.props) || {};
        var bg = props.background || 'rgba(255,255,255,0.92)';
        var radius = props.borderRadius != null ? props.borderRadius : 16;
        var title = props.title || 'Заявка';
        var headerH = Math.max(96, Math.min(140, Math.round(h * 0.14)));
        var fieldsH = Math.max(200, Math.min(320, Math.round(h * 0.34)));
        var gap = 16;
        var commentsY = y + headerH + gap + fieldsH + gap;
        var commentsH = Math.max(220, h - headerH - fieldsH - gap * 2);
        function region(type, rx, ry, rw, rh, rz, extra) {
            return {
                id: type + '-' + rz + '-' + rx,
                type: type,
                name: type,
                x: rx,
                y: ry,
                w: rw,
                h: rh,
                z: rz,
                locked: false,
                hidden: false,
                props: {
                    title: extra.title,
                    borderRadius: radius,
                    background: bg
                }
            };
        }
        next.push(region('requestHeader', x, y, w, headerH, z, { title: title }));
        next.push(region('requestFields', x, y + headerH + gap, w, fieldsH, z + 1, { title: 'Детали' }));
        next.push(region('requestComments', x, commentsY, w, commentsH, z + 2, { title: 'Комментарии' }));
        page.elements = next;
        return doc;
    }

    function repairHeroInkColors(layout) {
        if (!layout || !layout.pages) {
            return layout;
        }
        var pageName;
        for (pageName in layout.pages) {
            if (!layout.pages.hasOwnProperty(pageName)) {
                continue;
            }
            var els = (layout.pages[pageName] && layout.pages[pageName].elements) || [];
            var i;
            for (i = 0; i < els.length; i++) {
                if (!els[i] || els[i].type !== 'hero') {
                    continue;
                }
                var hp = els[i].props || (els[i].props = {});
                var c = String(hp.color || '').trim().toLowerCase();
                if (!c || c === '#172b4d' || c === '#102a33' || c === '#000' || c === '#000000') {
                    hp.color = '#FFFFFF';
                }
            }
        }
        return layout;
    }

    function loadLayout(cb) {
        if (layoutDoc) {
            cb(layoutDoc);
            return;
        }
        getJson(api('/rest/dynamic-fields/1.0/portal-layout'), function (status, text) {
            if (status >= 200 && status < 300) {
                try {
                    var parsed = JSON.parse(text);
                    // Older REST writers may return a quoted JSON string.
                    if (typeof parsed === 'string') {
                        parsed = JSON.parse(parsed);
                    }
                    if (!parsed || typeof parsed !== 'object' || !parsed.pages) {
                        layoutDoc = null;
                    } else {
                        layoutDoc = repairHeroInkColors(ensureRequestSlaLayout(
                            ensureRequestRegionsLayout(ensureProfileLayout(parsed))));
                    }
                } catch (e) {
                    layoutDoc = null;
                }
            }
            cb(layoutDoc);
        });
    }

    function sortByItemOrder(items, orderKeys, idOf) {
        if (!items || !items.length) {
            return items || [];
        }
        var order = orderKeys || [];
        var rank = {};
        var i;
        for (i = 0; i < order.length; i++) {
            rank[String(order[i])] = i;
        }
        return items.slice().sort(function (a, b) {
            var ka = String(idOf(a));
            var kb = String(idOf(b));
            var ra = rank.hasOwnProperty(ka) ? rank[ka] : 10000;
            var rb = rank.hasOwnProperty(kb) ? rank[kb] : 10000;
            if (ra !== rb) {
                return ra - rb;
            }
            return 0;
        });
    }

    function parseNavOrder() {
        var raw = String((branding && branding.navOrder) || 'portals,requests,profile');
        var parts = raw.split(',');
        var out = [];
        var seen = {};
        var i;
        for (i = 0; i < parts.length; i++) {
            var key = trim(parts[i]).toLowerCase();
            if ((key === 'portals' || key === 'requests' || key === 'profile') && !seen[key]) {
                seen[key] = true;
                out.push(key);
            }
        }
        ['portals', 'requests', 'profile'].forEach(function (key) {
            if (!seen[key]) {
                out.push(key);
            }
        });
        return out;
    }

    function pageElements(pageName) {
        if (!layoutDoc || !layoutDoc.pages || !layoutDoc.pages[pageName]) {
            return [];
        }
        return (layoutDoc.pages[pageName].elements || []).slice().sort(function (a, b) {
            return (a.z || 0) - (b.z || 0);
        });
    }

    function findElementProps(pageName, type) {
        var els = pageElements(pageName);
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i].type === type) {
                return els[i].props || {};
            }
        }
        return {};
    }

    function tileStyleAttr(p, mode) {
        var styles = [];
        if (!p) {
            return '';
        }
        if (p.tileBackground) {
            styles.push('background:' + safeCss(p.tileBackground));
        }
        if (p.tileColor) {
            styles.push('color:' + safeCss(p.tileColor));
        }
        if (p.tileBorderRadius != null && p.tileBorderRadius !== '') {
            var radius = parseInt(p.tileBorderRadius, 10);
            if (isNaN(radius)) {
                radius = mode === 'list' ? 12 : 18;
            }
            // List/card pills look broken when radius is huge — clamp.
            if (mode === 'list') {
                radius = Math.min(radius, 14);
            } else if (mode === 'compact') {
                radius = Math.min(radius, 16);
            } else {
                radius = Math.min(radius, 22);
            }
            styles.push('border-radius:' + radius + 'px');
        }
        if (p.tileBorder) {
            styles.push('border:' + safeCss(p.tileBorder));
        }
        if (p.tileShadow) {
            styles.push('box-shadow:' + safeCss(p.tileShadow));
        }
        if (p.tilePadding != null && p.tilePadding !== '') {
            styles.push('padding:' + p.tilePadding + 'px');
        }
        return styles.length ? ' style="' + escapeHtml(styles.join(';')) + '"' : '';
    }

    function tileTitleStyle(p) {
        if (p && p.tileTitleColor) {
            return ' style="color:' + escapeHtml(p.tileTitleColor) + '"';
        }
        return '';
    }

    function resolveMappedIcon(tileProps, kind, id, deskId) {
        var map = (tileProps && tileProps.iconMap) || {};
        if (!map) {
            return '';
        }
        if (kind === 'desk') {
            return safeUrl(map['desk:' + id] || map[String(id)] || '');
        }
        return safeUrl(map['type:' + deskId + ':' + id] || map['type:' + id] || map[String(id)] || '');
    }

    function requestTypeIconUrl(type) {
        if (!type || !type.icon) {
            return '';
        }
        var icon = type.icon;
        var links = icon._links || icon.links || {};
        var urls = links.iconUrls || icon.iconUrls || icon.urls || {};
        // Prefer larger bitmaps; CSS uses object-fit:contain so edges are not cropped.
        return safeUrl(urls['96x96'] || urls['48x48'] || urls['32x32'] || urls['24x24'] || urls['16x16'] || '');
    }

    function pickAvatarUrl(urls) {
        if (!urls || typeof urls !== 'object') {
            return '';
        }
        return safeUrl(urls['48x48'] || urls['32x32'] || urls['24x24'] || urls['16x16'] || '');
    }

    function authorAvatarUrl(author) {
        if (!author) {
            return '';
        }
        var direct = pickAvatarUrl(author.avatarUrls);
        if (direct) {
            return direct;
        }
        var links = author._links || author.links || {};
        return pickAvatarUrl(links.avatarUrls) || safeUrl(links.avatarUrl || author.avatarUrl || '');
    }

    function avatarHtml(url, name, extraClass) {
        var cls = 'cp-avatar' + (extraClass ? ' ' + extraClass : '');
        var label = name || '';
        if (url) {
            return '<img class="' + cls + '" src="' + escapeHtml(url) + '" alt=""'
                + (label ? ' title="' + escapeHtml(label) + '"' : '') + '/>';
        }
        var letter = (label || '?').charAt(0).toUpperCase();
        return '<span class="' + cls + ' cp-avatar-fallback" aria-hidden="true">'
            + escapeHtml(letter) + '</span>';
    }

    function displayModeOf(tileProps) {
        var mode = tileProps && tileProps.displayMode;
        if (mode === 'list' || mode === 'compact' || mode === 'cards') {
            return mode;
        }
        return 'cards';
    }

    function gridClassFor(tileProps) {
        var mode = displayModeOf(tileProps);
        if (mode === 'list') {
            return 'cp-grid cp-grid-list';
        }
        if (mode === 'compact') {
            return 'cp-grid cp-grid-compact';
        }
        return 'cp-grid';
    }

    function renderPortalTile(href, title, lead, tileProps, iconUrl) {
        var src = safeUrl(iconUrl || '');
        var mode = displayModeOf(tileProps);
        var icon = src
            ? '<img class="cp-tile-icon" src="' + escapeHtml(src) + '" alt=""/>'
            : '<div class="cp-tile-icon cp-tile-icon-fallback" aria-hidden="true">'
                + escapeHtml(String(title || '?').charAt(0)) + '</div>';
        var cls = 'cp-tile'
            + (mode === 'list' ? ' cp-tile-list' : '')
            + (mode === 'compact' ? ' cp-tile-compact' : '');
        return '<a class="' + cls + '" href="' + href + '"' + tileStyleAttr(tileProps, mode) + '>'
            + icon
            + '<div class="cp-tile-copy">'
            +   '<h3' + tileTitleStyle(tileProps) + '>' + escapeHtml(title) + '</h3>'
            +   (mode === 'compact' ? '' : '<p>' + escapeHtml(lead) + '</p>')
            + '</div>'
            + '</a>';
    }

    function fileDropzoneHtml(inputId, nameAttr, helpText) {
        return ''
            + '<div class="cp-dropzone" data-dropzone>'
            +   '<input id="' + escapeHtml(inputId) + '" name="' + escapeHtml(nameAttr || 'attachment')
            +     '" type="file" class="cp-file" multiple/>'
            +   '<div class="cp-dropzone-body" aria-hidden="true">'
            +     '<div class="cp-dropzone-icon" aria-hidden="true">⇪</div>'
            +     '<div class="cp-dropzone-title">Перетащите файлы сюда или нажмите, чтобы выбрать</div>'
            +     '<div class="cp-dropzone-names">Файл не выбран</div>'
            +   '</div>'
            + '</div>'
            + (helpText ? '<p class="cp-help">' + escapeHtml(helpText) + '</p>' : '');
    }

    function wireDropzones(rootEl) {
        var zones = (rootEl || document).querySelectorAll('[data-dropzone]');
        var i;
        for (i = 0; i < zones.length; i++) {
            (function (zone) {
                var input = zone.querySelector('input.cp-file');
                var names = zone.querySelector('.cp-dropzone-names');
                if (!input || input.getAttribute('data-wired') === '1') {
                    return;
                }
                input.setAttribute('data-wired', '1');
                function refresh() {
                    if (!names) {
                        return;
                    }
                    if (!input.files || !input.files.length) {
                        names.textContent = 'Файл не выбран';
                        zone.className = zone.className.replace(/\s*cp-dropzone-has\b/g, '');
                        return;
                    }
                    var list = [];
                    var f;
                    for (f = 0; f < input.files.length; f++) {
                        list.push(input.files[f].name);
                    }
                    names.textContent = list.join(', ');
                    if (zone.className.indexOf('cp-dropzone-has') < 0) {
                        zone.className += ' cp-dropzone-has';
                    }
                }
                input.addEventListener('change', refresh);
                zone.addEventListener('dragover', function (evt) {
                    evt.preventDefault();
                    if (zone.className.indexOf('cp-dropzone-over') < 0) {
                        zone.className += ' cp-dropzone-over';
                    }
                });
                zone.addEventListener('dragleave', function () {
                    zone.className = zone.className.replace(/\s*cp-dropzone-over\b/g, '');
                });
                zone.addEventListener('drop', function (evt) {
                    evt.preventDefault();
                    zone.className = zone.className.replace(/\s*cp-dropzone-over\b/g, '');
                    if (evt.dataTransfer && evt.dataTransfer.files && evt.dataTransfer.files.length) {
                        try {
                            if (typeof DataTransfer !== 'undefined') {
                                var dt = new DataTransfer();
                                var d;
                                for (d = 0; d < evt.dataTransfer.files.length; d++) {
                                    dt.items.add(evt.dataTransfer.files[d]);
                                }
                                input.files = dt.files;
                            } else {
                                input.files = evt.dataTransfer.files;
                            }
                        } catch (err) {
                            input.click();
                            return;
                        }
                        refresh();
                    }
                });
            })(zones[i]);
        }
    }

    function loadProjectAvatars(desks, done) {
        var map = {};
        var pending = 0;
        var i;
        function finishOne() {
            pending -= 1;
            if (pending <= 0) {
                done(map);
            }
        }
        for (i = 0; i < desks.length; i++) {
            (function (desk) {
                var projectRef = desk.projectId || desk.projectKey;
                if (!projectRef) {
                    return;
                }
                pending += 1;
                getJson(api('/rest/api/2/project/' + encodeURIComponent(projectRef)), function (status, text) {
                    if (status >= 200 && status < 300) {
                        try {
                            var project = JSON.parse(text);
                            map[desk.id] = (project.avatarUrls
                                && (project.avatarUrls['48x48'] || project.avatarUrls['32x32'] || project.avatarUrls['24x24'])) || '';
                        } catch (e) {
                            // ignore
                        }
                    }
                    finishOne();
                });
            })(desks[i]);
        }
        if (pending === 0) {
            done(map);
        }
    }

    function loadIssueAttachments(issueKey, done) {
        var index = {};
        function indexAttachment(att) {
            if (!att) {
                return;
            }
            var filename = att.filename || att.fileName || '';
            var content = (att.content && (att.content || ''))
                || (att._links && (att._links.content || att._links.self))
                || att.url
                || '';
            var thumb = (att.thumbnail)
                || (att._links && att._links.thumbnail)
                || '';
            if (content && content.charAt(0) === '/') {
                content = contextPath + content;
            }
            if (thumb && thumb.charAt(0) === '/') {
                thumb = contextPath + thumb;
            }
            if (!content && !thumb) {
                return;
            }
            var src = content || thumb;
            if (filename) {
                index[String(filename).toLowerCase()] = src;
                index[String(filename).toLowerCase().replace(/\s+/g, '')] = src;
            }
            if (att.id != null) {
                index['id:' + att.id] = src;
            }
            var mime = String(att.mimeType || att.mediaType || '');
            if (mime.indexOf('image/') === 0 && filename) {
                index['image:' + String(filename).toLowerCase()] = src;
            }
        }
        getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey) + '/attachment'), function (status, text) {
            if (status >= 200 && status < 300) {
                try {
                    var values = pageValues(JSON.parse(text));
                    var i;
                    for (i = 0; i < values.length; i++) {
                        indexAttachment(values[i]);
                    }
                } catch (e) {
                    // fall through to issue API
                }
                var hasAny = false;
                var idxKey;
                for (idxKey in index) {
                    if (index.hasOwnProperty(idxKey)) {
                        hasAny = true;
                        break;
                    }
                }
                if (hasAny) {
                    done(index);
                    return;
                }
            }
            getJson(api('/rest/api/2/issue/' + encodeURIComponent(issueKey) + '?fields=attachment'), function (status2, text2) {
                if (status2 >= 200 && status2 < 300) {
                    try {
                        var issue = JSON.parse(text2);
                        var list = (issue.fields && issue.fields.attachment) || [];
                        var j;
                        for (j = 0; j < list.length; j++) {
                            indexAttachment(list[j]);
                        }
                    } catch (e2) {
                        // ignore
                    }
                }
                done(index);
            });
        });
    }

    function resolveCommentImage(ref, attachmentIndex) {
        var raw = String(ref || '').trim();
        if (!raw) {
            return '';
        }
        if (/^https?:\/\//i.test(raw) || raw.indexOf('data:image/') === 0) {
            return raw;
        }
        if (raw.charAt(0) === '/') {
            return raw.indexOf('..') >= 0 ? '' : (contextPath + raw);
        }
        var key = raw.toLowerCase();
        if (attachmentIndex[key]) {
            return attachmentIndex[key];
        }
        if (attachmentIndex[key.replace(/\s+/g, '')]) {
            return attachmentIndex[key.replace(/\s+/g, '')];
        }
        // basename if path-like
        var base = key.split('/').pop();
        if (base && attachmentIndex[base]) {
            return attachmentIndex[base];
        }
        return '';
    }

    function formatCommentBody(raw, attachmentIndex) {
        var text = String(raw == null ? '' : raw);
        var html = '';
        // Wiki images: !file.png! or !file.png|thumbnail! or !https://...!
        var re = /!([^!\r\n|]+)(?:\|([^!]*))?!/g;
        var last = 0;
        var match;
        while ((match = re.exec(text)) !== null) {
            html += escapeHtml(text.slice(last, match.index)).replace(/\r?\n/g, '<br/>');
            var src = resolveCommentImage(match[1], attachmentIndex || {});
            if (src) {
                html += '<a class="cp-comment-img-link" href="' + escapeHtml(src) + '" target="_blank" rel="noopener">'
                    + '<img class="cp-comment-img" src="' + escapeHtml(src) + '" alt=""/></a>';
            } else {
                html += escapeHtml(match[0]);
            }
            last = match.index + match[0].length;
        }
        html += escapeHtml(text.slice(last)).replace(/\r?\n/g, '<br/>');
        // Also surface leftover image attachments not mentioned in body.
        return html;
    }

    function renderCommentAttachments(comment, attachmentIndex) {
        var html = '';
        var list = comment.attachments || comment.attachment || [];
        var i;
        for (i = 0; i < list.length; i++) {
            var att = list[i];
            var name = att.filename || att.fileName || ('file-' + i);
            var src = resolveCommentImage(name, attachmentIndex)
                || safeUrl(att.content || att.url || (att._links && att._links.content) || '');
            var mime = String(att.mimeType || att.mediaType || '');
            if (src && (mime.indexOf('image/') === 0 || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name))) {
                html += '<a class="cp-comment-img-link" href="' + escapeHtml(src) + '" target="_blank" rel="noopener">'
                    + '<img class="cp-comment-img" src="' + escapeHtml(src) + '" alt="' + escapeHtml(name) + '"/></a>';
            }
        }
        return html;
    }

    function safeCss(value) {
        var raw = String(value == null ? '' : value);
        if (/@import|expression\s*\(|javascript:|vbscript:|<\/style|<\/script|<script/i.test(raw)) {
            return '';
        }
        if (raw.indexOf('{') >= 0 || raw.indexOf('}') >= 0 || raw.indexOf('<') >= 0 || raw.indexOf('"') >= 0) {
            return '';
        }
        return raw.length > 500 ? raw.substring(0, 500) : raw;
    }

    function safeUrl(value) {
        var raw = String(value == null ? '' : value).trim();
        if (!raw) {
            return '';
        }
        if (raw.charAt(0) === '/') {
            return raw.indexOf('..') >= 0 ? '' : raw;
        }
        var lower = raw.toLowerCase();
        if (lower.indexOf('https://') === 0 || lower.indexOf('http://') === 0) {
            return raw;
        }
        if (lower.indexOf('data:image/') === 0 && lower.indexOf('base64,') > 0) {
            return raw;
        }
        return '';
    }

    /**
     * Site-wide chrome from branding. Layout nav blocks are mirrors only —
     * brand / background / header styles are universal for every page.
     */
    function chromeNavProps() {
        var legacy = findElementProps('home', 'nav') || {};
        return {
            borderRadius: branding.headerBorderRadius != null ? branding.headerBorderRadius
                : (legacy.borderRadius != null ? legacy.borderRadius : 16),
            background: branding.headerBackground || legacy.background || 'rgba(255,255,255,0.92)',
            color: branding.headerColor || legacy.color || '#172B4D',
            border: branding.headerBorder || legacy.border || '1px solid rgba(16,42,51,0.08)',
            buttonRadius: branding.buttonRadius != null ? branding.buttonRadius
                : (legacy.buttonRadius != null ? legacy.buttonRadius : 999),
            buttonBackground: branding.buttonBackground || legacy.buttonBackground || branding.accentColor || '',
            buttonColor: branding.buttonColor || legacy.buttonColor || '#FFFFFF'
        };
    }

    /**
     * Single app chrome. Layout "nav" blocks are not duplicated as a second header;
     * site branding drives this sticky header on every page.
     */
    function appHeader(opts) {
        opts = opts || {};
        var p = chromeNavProps();
        var radius = p.borderRadius != null ? p.borderRadius : 16;
        var btnRadius = p.buttonRadius != null ? p.buttonRadius : 999;
        var btnBg = safeCss(p.buttonBackground || '') || '';
        var btnColor = safeCss(p.buttonColor || '') || '';
        var headerClass = 'cp-top cp-app-header'
            + (branding.headerFitContent ? ' cp-header-fit' : '')
            + (branding.brandCompact ? ' cp-header-compact' : '');
        var headerStyle = 'border-radius:' + radius + 'px';
        if (p.background) {
            headerStyle += ';background:' + safeCss(p.background);
        }
        if (p.color) {
            headerStyle += ';color:' + safeCss(p.color);
        }
        if (p.border) {
            headerStyle += ';border:' + safeCss(p.border);
        }
        // Same radius for active, idle and profile — force via !important against base CSS.
        var radiusCss = 'border-radius:' + btnRadius + 'px !important';
        var activeStyle = radiusCss;
        if (btnBg) {
            activeStyle += ';background:' + btnBg;
        }
        if (btnColor) {
            activeStyle += ';color:' + btnColor;
        }
        var idleStyle = radiusCss + ';background:rgba(16,42,51,0.06);color:inherit';
        var logo = logoUrl && safeUrl(logoUrl)
            ? '<img class="cp-logo" src="' + escapeHtml(safeUrl(logoUrl)) + '" alt=""/>'
            : '<div class="cp-logo-mark" aria-hidden="true">' + escapeHtml((brandName || 'N').charAt(0)) + '</div>';
        var brandText = branding.showBrandName === false
            ? ''
            : '<span class="cp-brand-name">' + escapeHtml(brandName) + '</span>';
        var links = {
            portals: '<a href="#/" class="' + (opts.nav === 'home' ? 'cp-active' : '') + '" style="'
                + escapeHtml(opts.nav === 'home' ? activeStyle : idleStyle) + '">Порталы</a>',
            requests: '<a href="#/requests" class="' + (opts.nav === 'requests' ? 'cp-active' : '') + '" style="'
                + escapeHtml(opts.nav === 'requests' ? activeStyle : idleStyle) + '">Мои заявки</a>',
            profile: userName
                ? '<a class="cp-user' + (opts.nav === 'profile' ? ' cp-active' : '')
                    + '" href="#/profile" title="Профиль" style="'
                    + escapeHtml(opts.nav === 'profile' ? activeStyle : idleStyle) + '">'
                    + avatarHtml(userAvatarUrl, userName, 'cp-avatar-nav')
                    + '<span>' + escapeHtml(userName) + '</span></a>'
                : ''
        };
        var navHtml = '';
        var order = parseNavOrder();
        var i;
        for (i = 0; i < order.length; i++) {
            navHtml += links[order[i]] || '';
        }
        return ''
            + '<header class="' + headerClass + '" style="' + escapeHtml(headerStyle) + '">'
            +   '<a class="cp-brand-lockup" href="#/" title="' + escapeHtml(brandName) + '">'
            +     logo
            +     brandText
            +   '</a>'
            +   '<nav class="cp-nav" aria-label="Основная навигация">' + navHtml + '</nav>'
            + '</header>';
    }

    function isFlowWidget(type) {
        // Kept for callers; runtime placement is artboard-absolute (Figma contract).
        return type === 'requestDetail' || type === 'requestHeader' || type === 'requestFields'
            || type === 'requestComments' || type === 'requestList' || type === 'createForm'
            || type === 'portalGrid' || type === 'requestTypeGrid' || type === 'hero'
            || type === 'profileCard';
    }

    function isArtboardWidget(type) {
        return isFlowWidget(type) || type === 'slaBlock';
    }

    function isRequestRegionType(type) {
        return type === 'requestHeader' || type === 'requestFields' || type === 'requestComments';
    }

    function pageHasRequestRegions(pageName) {
        var els = pageElements(pageName);
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && !els[i].hidden && isRequestRegionType(els[i].type)) {
                return true;
            }
        }
        return false;
    }

    function pageHasArtboardNav(pageName) {
        var els = pageElements(pageName);
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'nav' && !els[i].hidden) {
                return true;
            }
        }
        return false;
    }

    function pageHasSlaCanvas(pageName) {
        var els = pageElements(pageName);
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'slaBlock' && !els[i].hidden) {
                return true;
            }
        }
        return false;
    }

    function pageHasPortalTiles(pageName) {
        var els = pageElements(pageName);
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'portalTile' && !els[i].hidden) {
                return true;
            }
        }
        return false;
    }

    function pageHasVisibleType(pageName, type) {
        var els = pageElements(pageName);
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === type && !els[i].hidden) {
                return true;
            }
        }
        return false;
    }

    function navKeyForRoute(name) {
        if (name === 'requests' || name === 'request') {
            return 'requests';
        }
        if (name === 'profile') {
            return 'profile';
        }
        return 'home';
    }

    function isCurrentRoute(seq, expectedName) {
        return seq === routeSeq && state.route && state.route.name === expectedName;
    }

    function clearSlaTimers() {
        if (slaState.pollTimer) {
            window.clearInterval(slaState.pollTimer);
            slaState.pollTimer = null;
        }
        if (slaState.tickTimer) {
            window.clearInterval(slaState.tickTimer);
            slaState.tickTimer = null;
        }
    }

    function slaApi(path) {
        // Built into this plugin (merged SLA); no separate portal-sla jar required.
        return api('/rest/dynamic-fields/1.0/portal-sla' + path);
    }

    function slaRenderAvailable() {
        return !!(window.PortalSlaRender && typeof window.PortalSlaRender.render === 'function');
    }

    function slaBlockTheme(block) {
        return (block && block.theme === 'jira') ? 'jira' : 'brand';
    }

    function cloneSlaBlock(block, overrides) {
        var copy = {};
        var key;
        for (key in block) {
            if (block.hasOwnProperty(key)) {
                copy[key] = block[key];
            }
        }
        if (overrides) {
            for (key in overrides) {
                if (overrides.hasOwnProperty(key)) {
                    copy[key] = overrides[key];
                }
            }
        }
        return copy;
    }

    function paintSlaHost(host, model, dense) {
        if (!host) {
            return;
        }
        if (!model || !model.enabled || !slaRenderAvailable()) {
            clear(host);
            host.style.display = 'none';
            return;
        }
        var blocks = model.blocks || [];
        var i;
        clear(host);
        for (i = 0; i < blocks.length; i++) {
            var block = blocks[i];
            // Detail card skips list-only; list respects showInList.
            if (!dense && block.zone === 'my-requests') {
                continue;
            }
            if (dense && block.showInList === false && block.zone !== 'my-requests') {
                continue;
            }
            var renderBlock = block;
            if (dense) {
                // List: compact chips, no collapsible chrome.
                renderBlock = cloneSlaBlock(block, {
                    variant: 'badges',
                    showName: true,
                    collapsed: false,
                    hideWhenEmpty: true
                });
            } else if (block.zone === 'in-details' || host.getAttribute('data-cp-sla-slot') === 'canvas') {
                renderBlock = cloneSlaBlock(block, { collapsed: false });
            }
            var onCanvas = host.getAttribute('data-cp-sla-slot') === 'canvas';
            var mount = document.createElement('div');
            if (window.PortalSlaRender.render(mount, renderBlock, model, {
                editor: false,
                dense: !!dense,
                embed: !dense && (block.zone === 'in-details' || onCanvas),
                // Canvas layer already has chrome; metric cards don't need a second "SLA" title.
                hideEmbedLabel: onCanvas
            })) {
                while (mount.firstChild) {
                    var node = mount.firstChild;
                    if (node.nodeType === 1) {
                        node.className = (node.className || '')
                            + ' psla-theme-' + slaBlockTheme(block)
                            + ((!dense && (block.zone === 'in-details' || onCanvas)) ? ' psla-embed' : '');
                    }
                    host.appendChild(node);
                }
            }
        }
        host.style.display = host.firstChild ? '' : 'none';
    }

    function slaSlot(zone) {
        return '<div class="cp-sla-host" data-cp-sla-slot="' + escapeHtml(zone)
            + '" aria-live="polite"></div>';
    }

    function resolveRequestSlaHost(model) {
        // Canvas slaBlock on the artboard wins over legacy zone slots.
        var canvas = document.querySelector('.cp-sla-canvas[data-cp-sla-slot="canvas"]')
            || document.querySelector('.cp-layout-el[data-type="slaBlock"] .cp-sla-canvas');
        var hosts = document.querySelectorAll('.cp-sla-host[data-cp-sla-slot], .cp-sla-canvas[data-cp-sla-slot]');
        var i;
        if (canvas) {
            for (i = 0; i < hosts.length; i++) {
                if (hosts[i] !== canvas) {
                    clear(hosts[i]);
                    hosts[i].style.display = 'none';
                }
            }
            return canvas;
        }
        var zone = 'in-details';
        if (model && model.blocks && model.blocks[0] && model.blocks[0].zone
                && model.blocks[0].zone !== 'my-requests' && model.blocks[0].zone !== 'canvas') {
            zone = model.blocks[0].zone;
        }
        var chosen = null;
        for (i = 0; i < hosts.length; i++) {
            if (hosts[i].getAttribute('data-cp-sla-slot') === zone) {
                chosen = hosts[i];
            } else {
                clear(hosts[i]);
                hosts[i].style.display = 'none';
            }
        }
        if (!chosen) {
            chosen = document.querySelector('.cp-sla-host[data-cp-sla-slot="in-details"]')
                || document.querySelector('.cp-sla-host[data-cp-sla-slot="after-details"]')
                || document.getElementById('cp-sla-host');
        }
        return chosen;
    }

    function findSlaMetric(id) {
        var metrics = slaState.model && slaState.model.metrics ? slaState.model.metrics : [];
        var i;
        for (i = 0; i < metrics.length; i++) {
            if (String(metrics[i].id) === String(id)) {
                return metrics[i];
            }
        }
        return null;
    }

    function tickSlaClocks() {
        if (!slaState.model || !slaState.model.metrics || !slaRenderAvailable()) {
            return;
        }
        var running = false;
        var i;
        for (i = 0; i < slaState.model.metrics.length; i++) {
            var metric = slaState.model.metrics[i];
            if (metric.ongoing && !metric.paused && metric.withinCalendarHours !== false) {
                metric.remainingMs -= 1000;
                metric.elapsedMs += 1000;
                running = true;
            }
        }
        if (!running) {
            return;
        }
        var times = document.querySelectorAll('.cp-sla-host .psla-time[data-psla-tick]');
        for (i = 0; i < times.length; i++) {
            if (times[i].getAttribute('data-psla-source') === 'jira') {
                continue;
            }
            var m = findSlaMetric(times[i].getAttribute('data-psla-tick'));
            if (!m) {
                continue;
            }
            var mode = times[i].getAttribute('data-psla-mode') || 'remaining';
            var ms = mode === 'elapsed' ? m.elapsedMs : mode === 'goal' ? m.goalMs : m.remainingMs;
            var blockId = times[i].closest && times[i].closest('[data-block-id]');
            var block = null;
            var b;
            if (blockId && slaState.model.blocks) {
                for (b = 0; b < slaState.model.blocks.length; b++) {
                    if (slaState.model.blocks[b].id === blockId.getAttribute('data-block-id')) {
                        block = slaState.model.blocks[b];
                        break;
                    }
                }
            }
            var text = window.PortalSlaRender.formatDuration(
                ms,
                (block && block.timeStyle) || 'precise',
                slaState.model.hoursPerDay,
                slaState.model.daysPerWeek,
                slaState.model.locale
            );
            if (times[i].getAttribute('data-psla-abs') === '1'
                    && (text.charAt(0) === '\u2212' || text.charAt(0) === '-')) {
                text = text.substring(1);
            }
            times[i].textContent = text;
        }
    }

    function armSlaTimers(issueKey, model) {
        clearSlaTimers();
        var seconds = model && model.refreshSeconds ? model.refreshSeconds : 60;
        if (seconds < 15) {
            seconds = 15;
        }
        slaState.pollTimer = window.setInterval(function () {
            loadRequestSla(issueKey, true);
        }, seconds * 1000);
        slaState.tickTimer = window.setInterval(tickSlaClocks, 1000);
    }

    function loadRequestSla(issueKey, silent) {
        if (!issueKey || !slaRenderAvailable()) {
            return;
        }
        getJson(slaApi('/portal/request/' + encodeURIComponent(issueKey)), function (status, text) {
            if (!state.route || state.route.name !== 'request'
                    || String(state.route.issueKey || '').toUpperCase() !== String(issueKey).toUpperCase()) {
                return;
            }
            if (status < 200 || status >= 300) {
                if (!silent) {
                    resolveRequestSlaHost(null);
                }
                return;
            }
            var model;
            try {
                model = JSON.parse(text);
            } catch (e) {
                resolveRequestSlaHost(null);
                return;
            }
            slaState.model = model;
            slaState.issueKey = issueKey;
            var host = resolveRequestSlaHost(model);
            paintSlaHost(host, model, false);
            reflowArtboardOverlaps();
            armSlaTimers(issueKey, model);
        });
    }

    function loadRequestsSla(issueKeys) {
        if (!slaRenderAvailable() || !issueKeys || !issueKeys.length) {
            return;
        }
        sendJson('POST', slaApi('/portal/requests'), { keys: issueKeys.slice(0, 30) }, function (status, text) {
            if (!state.route || state.route.name !== 'requests') {
                return;
            }
            if (status < 200 || status >= 300) {
                return;
            }
            var body;
            try {
                body = JSON.parse(text);
            } catch (e) {
                return;
            }
            var items = body.items || [];
            var i;
            for (i = 0; i < items.length; i++) {
                var item = items[i];
                var host = document.querySelector('.cp-sla-inline[data-issue-key="'
                    + String(item.issueKey || '').replace(/"/g, '') + '"]');
                if (!host) {
                    continue;
                }
                paintSlaHost(host, item, true);
            }
        });
    }

    function pageHasDataGrid(els) {
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i].hidden) {
                continue;
            }
            if (els[i].type === 'portalGrid' || els[i].type === 'requestTypeGrid') {
                return true;
            }
        }
        return false;
    }

    function skipAbsoluteAtRuntime(el) {
        if (!el || el.hidden) {
            return true;
        }
        // Regions replace the monolithic card.
        if (el.type === 'requestDetail' && pageHasRequestRegions('request')) {
            return true;
        }
        return false;
    }

    /**
     * Artboard → portal contract: every visible layer keeps designer x/y/w/h/z.
     * No more "flow stack" that ignored free placement (that made the portal feel bolted-on).
     */
    function renderLayoutShell(pageName, widgetHtml) {
        var els = pageElements(pageName);
        if (!els.length) {
            return null;
        }
        var i;
        var minY = null;
        var absoluteHtml = '';
        var absBottom = 0;
        var absoluteCount = 0;

        for (i = 0; i < els.length; i++) {
            if (skipAbsoluteAtRuntime(els[i])) {
                continue;
            }
            absoluteCount += 1;
            if (minY == null || (els[i].y || 0) < minY) {
                minY = els[i].y || 0;
            }
        }
        if (!absoluteCount) {
            return null;
        }
        if (minY == null) {
            minY = 0;
        }
        // Exact designer coords when nav is on the artboard; otherwise pull up after the old sticky band.
        var shift = pageHasArtboardNav(pageName) ? 0 : Math.max(0, minY - 24);

        for (i = 0; i < els.length; i++) {
            var elItem = els[i];
            if (skipAbsoluteAtRuntime(elItem)) {
                continue;
            }
            var p = elItem.props || {};
            var top = Math.max(0, (elItem.y || 0) - shift);
            var height = elItem.h || 40;
            var width = elItem.w || 100;
            absBottom = Math.max(absBottom, top + height);
            // Content layers: min-height from designer, grow with content, never scroll inside.
            // Fixed layers (nav/hero/image/rect): exact height.
            var grow = isArtboardWidget(elItem.type) && elItem.type !== 'hero';
            var style = 'left:' + (elItem.x || 0) + 'px;top:' + top + 'px;width:' + width
                + 'px;' + (grow ? 'min-height:' : 'height:') + height + 'px;z-index:' + (elItem.z || 1)
                + ';opacity:' + (p.opacity != null ? p.opacity : 1);
            if (p.borderRadius != null) {
                style += ';border-radius:' + p.borderRadius + 'px';
            }
            if (p.background && !isArtboardWidget(elItem.type) && elItem.type !== 'hero'
                    && elItem.type !== 'image' && elItem.type !== 'rect' && elItem.type !== 'button'
                    && elItem.type !== 'text' && elItem.type !== 'nav') {
                style += ';background:' + safeCss(p.background);
            }
            if (grow) {
                style += ';overflow:visible;height:auto';
                if (p.background) {
                    style += ';background:' + safeCss(p.background);
                }
            }
            if (elItem.type === 'nav' || elItem.type === 'hero') {
                style += ';overflow:hidden';
                if (p.background && elItem.type === 'nav') {
                    style += ';background:' + safeCss(p.background);
                }
            }
            var innerAbs = layoutElementHtml(elItem, widgetHtml);
            absoluteHtml += '<div class="cp-layout-el cp-layout-' + escapeHtml(elItem.type)
                + (isArtboardWidget(elItem.type) ? ' cp-layout-widget' : '')
                + '" data-type="' + escapeHtml(elItem.type) + '"'
                + ' style="' + escapeHtml(style) + '">'
                + innerAbs
                + '</div>';
        }

        var boardW = layoutDoc.artboardWidth || 1200;
        var boardH = Math.max(absBottom + 24, layoutDoc.artboardHeight || 900);
        return '<div class="cp-layout cp-layout-artboard" data-page="' + escapeHtml(pageName)
            + '" style="width:min(100%, ' + boardW + 'px);min-height:' + boardH + 'px">'
            + absoluteHtml + '</div>';
    }

    /**
     * After content paints, push overlapping artboard layers down so we never need inner scrollbars.
     * Keeps designer x/width; only adjusts top when boxes collide.
     */
    function reflowArtboardOverlaps() {
        var board = document.querySelector('.cp-layout-artboard');
        if (!board) {
            return;
        }
        var nodes = [];
        var child = board.firstChild;
        while (child) {
            if (child.nodeType === 1 && child.className
                    && String(child.className).indexOf('cp-layout-el') !== -1) {
                nodes.push(child);
            }
            child = child.nextSibling;
        }
        nodes.sort(function (a, b) {
            return (parseFloat(a.style.top) || 0) - (parseFloat(b.style.top) || 0);
        });
        var placed = [];
        var gap = 16;
        var i;
        for (i = 0; i < nodes.length; i++) {
            var node = nodes[i];
            var top = parseFloat(node.style.top) || 0;
            var left = parseFloat(node.style.left) || 0;
            var width = node.offsetWidth || (parseFloat(node.style.width) || 0);
            var height = node.offsetHeight || 0;
            var moved = true;
            var guard = 0;
            while (moved && guard < 40) {
                moved = false;
                guard += 1;
                var p;
                for (p = 0; p < placed.length; p++) {
                    var prev = placed[p];
                    var overlapX = left < prev.left + prev.width && left + width > prev.left;
                    if (!overlapX) {
                        continue;
                    }
                    if (top < prev.top + prev.height + gap && top + height > prev.top) {
                        var nextTop = prev.top + prev.height + gap;
                        if (nextTop > top) {
                            top = nextTop;
                            node.style.top = top + 'px';
                            height = node.offsetHeight || height;
                            moved = true;
                        }
                    }
                }
            }
            placed.push({
                top: top,
                left: left,
                width: width,
                height: node.offsetHeight || height
            });
        }
        var maxBottom = 0;
        for (i = 0; i < placed.length; i++) {
            maxBottom = Math.max(maxBottom, placed[i].top + placed[i].height);
        }
        if (maxBottom > 0) {
            board.style.minHeight = Math.max(maxBottom + 24, layoutDoc && layoutDoc.artboardHeight
                ? layoutDoc.artboardHeight : 0) + 'px';
        }
    }

    function present(pageName, bodyOrWidgets, opts) {
        // Default portal is a clean fixed layout (JSM API). Artboard coords are opt-in.
        if (!isArtboardPortal()) {
            return false;
        }
        opts = opts || {};
        opts.page = pageName;
        var widgetHtml = typeof bodyOrWidgets === 'string' ? null : bodyOrWidgets;
        var bodyHtml = typeof bodyOrWidgets === 'string' ? bodyOrWidgets : null;
        var layout = widgetHtml ? renderLayoutShell(pageName, widgetHtml) : renderLayoutShell(pageName, {});
        // If the page designs a nav layer, that is the header (Figma contract). Else sticky branding chrome.
        var header = pageHasArtboardNav(pageName) ? '' : appHeader(opts);
        var boardW = (layoutDoc && layoutDoc.artboardWidth) || 1200;
        var shellStyle = header ? '' : (' style="--cp-artboard-width:' + boardW + 'px"');
        if (layout && widgetHtml) {
            render('<div class="cp-shell cp-shell-single' + (header ? '' : ' cp-shell-artboard-nav') + '"'
                + shellStyle + '>' + header + layout + '</div>');
            reflowArtboardOverlaps();
            return true;
        }
        if (layout && bodyHtml) {
            render('<div class="cp-shell cp-shell-single' + (header ? '' : ' cp-shell-artboard-nav') + '"'
                + shellStyle + '>' + header + layout + '</div>');
            reflowArtboardOverlaps();
            return true;
        }
        return false;
    }

    function simpleHeroHtml(title, subtitle) {
        var logo = logoUrl && safeUrl(logoUrl)
            ? '<img class="cp-simple-logo-img" src="' + escapeHtml(safeUrl(logoUrl)) + '" alt=""/>'
            : '<div class="cp-simple-logo-mark" aria-hidden="true">'
                + escapeHtml((brandName || '?').charAt(0)) + '</div>';
        return ''
            + '<div class="cp-simple-card">'
            +   '<div class="cp-simple-brand">'
            +     logo
            +     '<div class="cp-simple-brand-text">' + escapeHtml(brandName) + '</div>'
            +   '</div>'
            +   '<h1 class="cp-simple-title">' + escapeHtml(title || brandName) + '</h1>'
            +   (subtitle ? '<p class="cp-simple-subtitle">' + escapeHtml(subtitle) + '</p>' : '')
            + '</div>';
    }

    function layoutElementHtml(el, widgetHtml) {
        var p = el.props || {};
        if (el.type === 'nav') {
            if (window.PortalWidgets && window.PortalWidgets.renderNav) {
                return window.PortalWidgets.renderNav({
                    brandName: brandName,
                    logoUrl: logoUrl && safeUrl(logoUrl),
                    showBrandName: branding.showBrandName !== false,
                    navOrder: branding.navOrder,
                    userName: userName,
                    active: navKeyForRoute(state.route && state.route.name),
                    borderRadius: p.borderRadius,
                    background: p.background || branding.headerBackground,
                    color: p.color || branding.headerColor,
                    border: p.border || branding.headerBorder,
                    buttonRadius: p.buttonRadius != null ? p.buttonRadius : branding.buttonRadius,
                    buttonBackground: p.buttonBackground || branding.buttonBackground || branding.accentColor,
                    buttonColor: p.buttonColor || branding.buttonColor || '#FFFFFF',
                    accent: branding.accentColor
                });
            }
            return appHeader({ nav: navKeyForRoute(state.route && state.route.name) });
        }
        if (el.type === 'slaBlock') {
            if (window.PortalWidgets && window.PortalWidgets.renderSlaBlock) {
                return window.PortalWidgets.renderSlaBlock({
                    title: p.title || 'SLA',
                    hostOnly: true,
                    hideLabel: true
                });
            }
            return '<div class="cp-sla-canvas" data-cp-sla-slot="canvas" aria-live="polite"></div>';
        }
        if (el.type === 'hero') {
            if (window.PortalWidgets && window.PortalWidgets.renderHero) {
                return window.PortalWidgets.renderHero({
                    title: p.useBrand !== false ? brandName : (p.title || brandName),
                    subtitle: p.useBrand !== false ? tagline : (p.subtitle || ''),
                    background: p.background || '',
                    color: p.color || '#fff',
                    borderRadius: p.borderRadius != null ? p.borderRadius : 28,
                    padding: p.padding != null ? p.padding : 36
                });
            }
            var title = p.useBrand !== false ? brandName : (p.title || brandName);
            var sub = p.useBrand !== false ? tagline : (p.subtitle || '');
            return '<section class="cp-hero" style="border-radius:' + (p.borderRadius || 28) + 'px;background:'
                + escapeHtml(safeCss(p.background || '')) + ';color:' + escapeHtml(safeCss(p.color || '#fff'))
                + ';padding:' + (p.padding || 36) + 'px">'
                + '<h1 class="cp-hero-brand">' + escapeHtml(title) + '</h1>'
                + '<p class="cp-hero-copy">' + escapeHtml(sub) + '</p></section>';
        }
        if (el.type === 'text') {
            return '<div class="cp-el-text" style="font-size:' + (p.fontSize || 16) + 'px;color:' + escapeHtml(safeCss(p.color || 'inherit'))
                + ';font-weight:' + (p.fontWeight || 400) + ';text-align:' + escapeHtml(safeCss(p.align || 'left'))
                + ';background:' + escapeHtml(safeCss(p.background || 'transparent')) + ';border-radius:' + (p.borderRadius || 0)
                + 'px;padding:' + (p.padding || 0) + 'px;height:100%;box-sizing:border-box">' + escapeHtml(p.text || '') + '</div>';
        }
        if (el.type === 'image') {
            var src = safeUrl(p.src || '');
            return '<div style="width:100%;height:100%;border-radius:' + (p.borderRadius || 12)
                + 'px;background:#d9e2e6 center/cover no-repeat;' + (src ? 'background-image:url(\'' + escapeHtml(src) + '\')' : '') + '"></div>';
        }
        if (el.type === 'rect') {
            return '<div style="width:100%;height:100%;background:' + escapeHtml(safeCss(p.background || 'rgba(255,255,255,0.7)'))
                + ';border-radius:' + (p.borderRadius || 12) + 'px"></div>';
        }
        if (el.type === 'button') {
            return '<a class="cp-btn cp-btn-primary" href="' + escapeHtml(safeUrl(p.href || '#/') || '#/') + '" style="display:grid;place-items:center;height:100%;border-radius:'
                + (p.borderRadius || 999) + 'px;background:' + escapeHtml(safeCss(p.background || '')) + ';color:' + escapeHtml(safeCss(p.color || '#fff')) + '">'
                + escapeHtml(p.text || 'Кнопка') + '</a>';
        }
        if (el.type === 'portalTile') {
            var deskId = p.deskId != null ? String(p.deskId) : '';
            var desk = deskId && state.cache.desks ? findDesk(state.cache.desks, deskId) : null;
            var tileTitle = (p.title != null && String(p.title) !== '')
                ? p.title
                : (desk ? (desk.projectName || desk.name) : 'Портал');
            var tileLead = (p.lead != null && String(p.lead) !== '')
                ? p.lead
                : (desk ? (desk.description || desk.projectKey || '') : 'Выберите портал в конструкторе');
            var tileIcon = safeUrl(p.iconUrl || '')
                || resolveMappedIcon(p, 'desk', deskId)
                || (state.cache.avatarMap && state.cache.avatarMap[deskId])
                || '';
            var tileHref = deskId ? ('#/desk/' + encodeURIComponent(deskId)) : '#/';
            return renderPortalTile(tileHref, tileTitle, tileLead, p, tileIcon);
        }
        // Prefer per-element override (multiple widgets of same type, e.g. portalTile).
        if (widgetHtml && el.id && widgetHtml[el.id]) {
            return widgetHtml[el.id];
        }
        if (widgetHtml && widgetHtml[el.type]) {
            return widgetHtml[el.type];
        }
        return '<div class="cp-panel" style="height:100%;box-sizing:border-box">' + escapeHtml(p.title || el.type) + '</div>';
    }

    function trim(value) {
        return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
    }

    function parseRoute() {
        var hash = (location.hash || '#/').replace(/^#/, '');
        if (!hash || hash === '/') {
            return { name: 'home' };
        }
        var create = hash.match(/^\/desk\/(\d+)\/create\/(\d+)/);
        if (create) {
            return { name: 'create', deskId: create[1], requestTypeId: create[2] };
        }
        var desk = hash.match(/^\/desk\/(\d+)/);
        if (desk) {
            return { name: 'desk', deskId: desk[1] };
        }
        var request = hash.match(/^\/request\/([A-Z][A-Z0-9]+-\d+)/i);
        if (request) {
            return { name: 'request', issueKey: request[1].toUpperCase() };
        }
        if (/^\/requests/.test(hash)) {
            return { name: 'requests' };
        }
        if (/^\/profile/.test(hash)) {
            return { name: 'profile' };
        }
        return { name: 'home' };
    }

    function go(path) {
        var next = path.charAt(0) === '#' ? path : ('#' + path);
        if (location.hash === next) {
            route();
            return;
        }
        location.hash = next;
    }

    function api(path) {
        return contextPath + path;
    }

    function getJson(url, cb) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4) {
                cb(xhr.status, xhr.responseText || '');
            }
        };
        xhr.send();
    }

    function sendJson(method, url, body, cb) {
        var xhr = new XMLHttpRequest();
        xhr.open(method, url, true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.setRequestHeader('X-ExperimentalApi', 'opt-in');
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4) {
                cb(xhr.status, xhr.responseText || '');
            }
        };
        xhr.send(body == null ? null : JSON.stringify(body));
    }

    function escapeHtml(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function el(html) {
        var wrap = document.createElement('div');
        wrap.innerHTML = html;
        return wrap.firstChild;
    }

    function clear(node) {
        while (node && node.firstChild) {
            node.removeChild(node.firstChild);
        }
    }

    function shell(contentHtml, opts) {
        opts = opts || {};
        if (!isArtboardPortal()) {
            document.body.classList.add('cp-simple');
            document.body.classList.remove('cp-artboard');
            return '<div class="cp-shell cp-shell-single cp-shell-simple">'
                + appHeader(opts)
                + '<div class="cp-simple-stage">' + contentHtml + '</div>'
                + '</div>';
        }
        return '<div class="cp-shell cp-shell-single">' + appHeader(opts) + contentHtml + '</div>';
    }

    function render(html) {
        root.innerHTML = html;
    }

    function loading(message) {
        render(shell('<div class="cp-loading">' + escapeHtml(message || 'Загрузка…') + '</div>', {
            nav: navKeyForRoute(state.route && state.route.name)
        }));
    }

    function fail(message) {
        render(shell('<div class="cp-panel"><p class="cp-status cp-error">' + escapeHtml(message || 'Ошибка') + '</p></div>', {}));
    }

    function pageValues(body) {
        if (!body) {
            return [];
        }
        if (body.values) {
            return body.values;
        }
        return Array.isArray(body) ? body : [];
    }

    function loadDesks(cb) {
        if (state.cache.desks) {
            cb(null, state.cache.desks);
            return;
        }
        getJson(api('/rest/servicedeskapi/servicedesk?limit=50'), function (status, text) {
            if (status < 200 || status >= 300) {
                cb('Не удалось загрузить порталы (' + status + ')');
                return;
            }
            try {
                state.cache.desks = pageValues(JSON.parse(text));
                cb(null, state.cache.desks);
            } catch (e) {
                cb('Некорректный ответ API порталов');
            }
        });
    }

    function loadRequestTypes(deskId, cb) {
        var key = 'types:' + deskId;
        if (state.cache[key]) {
            cb(null, state.cache[key]);
            return;
        }
        getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(deskId) + '/requesttype?limit=100'), function (status, text) {
            if (status < 200 || status >= 300) {
                cb('Не удалось загрузить типы запросов (' + status + ')');
                return;
            }
            try {
                state.cache[key] = pageValues(JSON.parse(text));
                cb(null, state.cache[key]);
            } catch (e) {
                cb('Некорректный ответ типов запросов');
            }
        });
    }

    function loadFields(deskId, requestTypeId, cb) {
        getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(deskId)
            + '/requesttype/' + encodeURIComponent(requestTypeId) + '/field'), function (status, text) {
            if (status < 200 || status >= 300) {
                cb('Не удалось загрузить поля (' + status + ')');
                return;
            }
            try {
                var body = JSON.parse(text);
                cb(null, body.requestTypeFields || []);
            } catch (e) {
                cb('Некорректный ответ полей');
            }
        });
    }

    function loadFormConfig(cb) {
        if (formConfig) {
            cb(null, formConfig);
            return;
        }
        getJson(api('/rest/dynamic-fields/1.0/form'), function (status, text) {
            if (status < 200 || status >= 300) {
                formConfig = { blocks: [] };
                cb(null, formConfig);
                return;
            }
            try {
                formConfig = JSON.parse(text) || { blocks: [] };
            } catch (e) {
                formConfig = { blocks: [] };
            }
            cb(null, formConfig);
        });
    }

    function blocksOf(cfg) {
        if (!cfg) {
            return [];
        }
        if (cfg.blocks && cfg.blocks.length) {
            return cfg.blocks;
        }
        if (cfg.fields && cfg.fields.length) {
            return [{ id: 'main', title: cfg.title || '', clearOnHide: cfg.clearOnHide !== false, fields: cfg.fields }];
        }
        return [];
    }

    function isDynamicField(field) {
        if (!field) {
            return false;
        }
        var custom = field.jiraSchema && field.jiraSchema.custom;
        if (custom && dynamicType && custom === dynamicType) {
            return true;
        }
        var id = field.fieldId || '';
        var blocks = blocksOf(formConfig);
        var i;
        for (i = 0; i < blocks.length; i++) {
            if (blocks[i].customFieldId && blocks[i].customFieldId === id) {
                return true;
            }
        }
        return false;
    }

    function blocksForField(fieldId) {
        var out = [];
        var blocks = blocksOf(formConfig);
        var i;
        for (i = 0; i < blocks.length; i++) {
            if (blocks[i].customFieldId === fieldId && blocks[i].fields && blocks[i].fields.length) {
                out.push(blocks[i]);
            }
        }
        return out;
    }

    function visibility(fields, values) {
        var visible = {};
        var list = fields || [];
        var i;
        for (i = 0; i < list.length; i++) {
            visible[list[i].id] = shown(list[i], visible, values || {});
        }
        return visible;
    }

    function shown(field, visible, values) {
        var when = field.when;
        if (!when || !when.fieldId) {
            return true;
        }
        if (!visible[when.fieldId]) {
            return false;
        }
        var current = values[when.fieldId] || [];
        var expected = when.values || [];
        var match = false;
        var a;
        var b;
        if (!expected.length) {
            for (a = 0; a < current.length; a++) {
                if (trim(current[a])) {
                    match = true;
                }
            }
        } else {
            for (a = 0; a < current.length; a++) {
                for (b = 0; b < expected.length; b++) {
                    if (String(current[a]) === String(expected[b])) {
                        match = true;
                    }
                }
            }
        }
        return when.negate ? !match : match;
    }

    function listHas(list, value) {
        var i;
        for (i = 0; i < (list || []).length; i++) {
            if (list[i] === value) {
                return true;
            }
        }
        return false;
    }

    function blankCaption(field) {
        if (field.blankLabel && trim(field.blankLabel)) {
            return trim(field.blankLabel);
        }
        return 'Не выбрано';
    }

    function portalInputKind(type) {
        if (type === 'number') {
            return 'number';
        }
        if (type === 'date') {
            return 'date';
        }
        if (type === 'time') {
            return 'time';
        }
        if (type === 'datetime') {
            return 'datetime-local';
        }
        if (type === 'url') {
            return 'url';
        }
        return 'text';
    }

    function buildDynField(field, blockId) {
        var wrap = document.createElement('div');
        wrap.className = 'cp-dyn-field';
        wrap.setAttribute('data-sdf-field', field.id);
        wrap.setAttribute('data-sdf-type', field.type || 'text');
        if (trim(field.label)) {
            var label = document.createElement('label');
            label.appendChild(document.createTextNode(trim(field.label)));
            wrap.appendChild(label);
        }
        var options = field.options || [];
        var i;
        if (field.type === 'checkbox' || field.type === 'radio' || field.type === 'multiselect') {
            var choices = document.createElement('div');
            choices.className = 'cp-choices';
            var choiceType = field.type === 'radio' ? 'radio' : 'checkbox';
            for (i = 0; i < options.length; i++) {
                var line = document.createElement('label');
                line.className = 'cp-choice';
                var input = document.createElement('input');
                input.type = choiceType;
                input.value = options[i];
                input.checked = listHas(field.defaults, options[i]);
                if (choiceType === 'radio') {
                    input.name = 'cp-dyn-' + blockId + '-' + field.id;
                }
                line.appendChild(input);
                line.appendChild(document.createTextNode(options[i]));
                choices.appendChild(line);
            }
            wrap.appendChild(choices);
        } else if (field.type === 'select') {
            var select = document.createElement('select');
            if (!(field.hideBlank && listHas(field.defaults, field.defaults && field.defaults[0]))) {
                var empty = document.createElement('option');
                empty.value = '';
                empty.appendChild(document.createTextNode(blankCaption(field)));
                select.appendChild(empty);
            }
            for (i = 0; i < options.length; i++) {
                var option = document.createElement('option');
                option.value = options[i];
                option.selected = listHas(field.defaults, options[i]);
                option.appendChild(document.createTextNode(options[i]));
                select.appendChild(option);
            }
            wrap.appendChild(select);
        } else if (field.type === 'textarea') {
            var area = document.createElement('textarea');
            area.value = (field.defaults && field.defaults.length) ? field.defaults[0] : '';
            wrap.appendChild(area);
        } else {
            var text = document.createElement('input');
            text.type = portalInputKind(field.type);
            text.value = (field.defaults && field.defaults.length) ? field.defaults[0] : '';
            wrap.appendChild(text);
        }
        return wrap;
    }

    function buildDynSection(block) {
        var section = document.createElement('div');
        section.className = 'cp-dyn-block';
        section.setAttribute('data-sdf-block', block.id || 'block');
        if (trim(block.title)) {
            var title = document.createElement('h3');
            title.appendChild(document.createTextNode(trim(block.title)));
            section.appendChild(title);
        }
        var visible = visibility(block.fields, {});
        var i;
        for (i = 0; i < block.fields.length; i++) {
            var node = buildDynField(block.fields[i], block.id || 'block');
            if (!visible[block.fields[i].id]) {
                node.className += ' cp-hidden';
                node.setAttribute('data-sdf-shown', '0');
            } else {
                node.setAttribute('data-sdf-shown', '1');
            }
            section.appendChild(node);
        }
        return section;
    }

    function readDynField(node) {
        var type = node.getAttribute('data-sdf-type');
        var values = [];
        var i;
        if (type === 'checkbox' || type === 'radio' || type === 'multiselect') {
            var inputs = node.getElementsByTagName('input');
            for (i = 0; i < inputs.length; i++) {
                if (inputs[i].checked) {
                    values.push(inputs[i].value);
                }
            }
        } else if (type === 'select') {
            var select = node.getElementsByTagName('select')[0];
            if (select && select.value) {
                values.push(select.value);
            }
        } else if (type === 'textarea') {
            var area = node.getElementsByTagName('textarea')[0];
            if (area && trim(area.value)) {
                values.push(trim(area.value));
            }
        } else {
            var text = node.getElementsByTagName('input')[0];
            if (text && trim(text.value)) {
                values.push(trim(text.value));
            }
        }
        return values;
    }

    function readDynValues(rootNode, onlyVisible) {
        var result = {};
        var nodes = rootNode.querySelectorAll('[data-sdf-field]');
        var i;
        for (i = 0; i < nodes.length; i++) {
            if (onlyVisible && (' ' + nodes[i].className + ' ').indexOf(' cp-hidden ') !== -1) {
                continue;
            }
            result[nodes[i].getAttribute('data-sdf-field')] = readDynField(nodes[i]);
        }
        return result;
    }

    function clearDynNode(node) {
        var inputs = node.getElementsByTagName('input');
        var i;
        for (i = 0; i < inputs.length; i++) {
            if (inputs[i].type === 'checkbox' || inputs[i].type === 'radio') {
                inputs[i].checked = false;
            } else {
                inputs[i].value = '';
            }
        }
        var areas = node.getElementsByTagName('textarea');
        for (i = 0; i < areas.length; i++) {
            areas[i].value = '';
        }
        var selects = node.getElementsByTagName('select');
        for (i = 0; i < selects.length; i++) {
            if (selects[i].multiple) {
                var n;
                for (n = 0; n < selects[i].options.length; n++) {
                    selects[i].options[n].selected = false;
                }
            } else {
                selects[i].selectedIndex = 0;
            }
        }
    }

    function applyDynVisibility(section, block) {
        var values = readDynValues(section, false);
        var visible = visibility(block.fields, values);
        var nodes = section.querySelectorAll('[data-sdf-field]');
        var i;
        for (i = 0; i < nodes.length; i++) {
            var node = nodes[i];
            var show = !!visible[node.getAttribute('data-sdf-field')];
            var was = node.getAttribute('data-sdf-shown') === '1';
            if (!show && was && block.clearOnHide !== false) {
                clearDynNode(node);
            }
            node.setAttribute('data-sdf-shown', show ? '1' : '0');
            if (show) {
                node.className = node.className.replace(/\bcp-hidden\b/g, '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
            } else if ((' ' + node.className + ' ').indexOf(' cp-hidden ') === -1) {
                node.className += (node.className ? ' ' : '') + 'cp-hidden';
            }
        }
    }

    function collectDynBlocks(formEl) {
        var blocks = {};
        var sections = formEl.querySelectorAll('[data-sdf-block]');
        var i;
        for (i = 0; i < sections.length; i++) {
            var id = sections[i].getAttribute('data-sdf-block');
            blocks[id] = readDynValues(sections[i], true);
        }
        return blocks;
    }

    function optionValue(opt) {
        if (opt == null) {
            return '';
        }
        if (typeof opt === 'string' || typeof opt === 'number') {
            return String(opt);
        }
        if (opt.value != null) {
            return String(opt.value);
        }
        if (opt.id != null) {
            return String(opt.id);
        }
        if (opt.name != null) {
            return String(opt.name);
        }
        return '';
    }

    function optionLabel(opt) {
        if (opt == null) {
            return '';
        }
        if (typeof opt === 'string' || typeof opt === 'number') {
            return String(opt);
        }
        return String(opt.label || opt.value || opt.name || opt.id || '');
    }

    function schemaType(field) {
        return (field.jiraSchema && field.jiraSchema.type) || 'string';
    }

    function schemaItems(field) {
        return field.jiraSchema && field.jiraSchema.items;
    }

    function renderJiraField(field) {
        if (!field || field.displayed !== true && field.displayed !== undefined && !field.required && field.displayed === false) {
            // still show when displayed is true or undefined with name
        }
        if (field.displayed === false) {
            return '';
        }
        var id = field.fieldId;
        var name = field.name || id;
        var required = field.required ? ' <span aria-hidden="true">*</span>' : '';
        var help = field.description ? '<p class="cp-help">' + escapeHtml(field.description) + '</p>' : '';
        var type = schemaType(field);
        var items = schemaItems(field);
        var valid = field.validValues || [];
        var multi = type === 'array' && (items === 'option' || valid.length);
        var html = '<div class="cp-field" data-field-id="' + escapeHtml(id) + '">';
        if (multi) {
            html += '<div class="cp-field-label">' + escapeHtml(name) + required + '</div>';
        } else {
            html += '<label for="cp-f-' + escapeHtml(id) + '">' + escapeHtml(name) + required + '</label>';
        }

        if (type === 'option' || (type === 'array' && items === 'option') || valid.length) {
            var i;
            if (multi) {
                html += '<div class="cp-choices" role="group" aria-label="' + escapeHtml(name) + '">';
                for (i = 0; i < valid.length; i++) {
                    var ov = optionValue(valid[i]);
                    var ol = optionLabel(valid[i]);
                    html += '<label class="cp-choice">';
                    html += '<input type="checkbox" name="' + escapeHtml(id) + '" value="' + escapeHtml(ov) + '" data-label="' + escapeHtml(ol) + '"/>';
                    html += '<span>' + escapeHtml(ol) + '</span></label>';
                }
                html += '</div>';
            } else {
                html += '<select id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id) + '">';
                if (!field.required) {
                    html += '<option value="">Не выбрано</option>';
                }
                for (i = 0; i < valid.length; i++) {
                    html += '<option value="' + escapeHtml(optionValue(valid[i])) + '">' + escapeHtml(optionLabel(valid[i])) + '</option>';
                }
                html += '</select>';
            }
        } else if (type === 'string' && field.jiraSchema && field.jiraSchema.system === 'description') {
            html += '<textarea id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id) + '" rows="5"></textarea>';
        } else if (type === 'string' || type === 'number' || type === 'date' || type === 'datetime') {
            var inputType = type === 'number' ? 'number' : (type === 'date' ? 'date' : (type === 'datetime' ? 'datetime-local' : 'text'));
            html += '<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id) + '" type="' + inputType + '"/>';
        } else if (type === 'array' && items === 'string') {
            html += '<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id) + '" type="text" placeholder="через запятую"/>';
        } else if (id === 'attachment') {
            html += fileDropzoneHtml('cp-f-' + id, id,
                'Можно прикрепить несколько файлов. Они загрузятся вместе с заявкой.');
        } else {
            html += '<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id) + '" type="text"/>';
            html += '<p class="cp-help">Поле типа «' + escapeHtml(type) + '» передаётся как текст.</p>';
        }
        html += help + '</div>';
        return html;
    }

    function readJiraValues(formEl) {
        var values = {};
        var fields = formEl.querySelectorAll('.cp-field[data-field-id]');
        var i;
        for (i = 0; i < fields.length; i++) {
            var id = fields[i].getAttribute('data-field-id');
            var select = fields[i].querySelector('select');
            var checks = fields[i].querySelectorAll('.cp-choices input[type="checkbox"]');
            var area = fields[i].querySelector('textarea');
            var input = fields[i].querySelector('input:not([type="checkbox"]):not([type="radio"])');
            if (checks && checks.length) {
                var list = [];
                var c;
                for (c = 0; c < checks.length; c++) {
                    if (checks[c].checked && checks[c].value) {
                        list.push({
                            id: checks[c].value,
                            value: checks[c].getAttribute('data-label') || checks[c].value
                        });
                    }
                }
                if (list.length) {
                    values[id] = list;
                }
            } else if (select) {
                if (select.value) {
                    values[id] = { id: select.value };
                }
            } else if (area && trim(area.value)) {
                values[id] = trim(area.value);
            } else if (input && input.type === 'file') {
                // Attachments are uploaded separately as temporary files.
            } else if (input && trim(input.value)) {
                if (input.type === 'number') {
                    values[id] = Number(input.value);
                } else if (id && input.getAttribute('placeholder') === 'через запятую') {
                    values[id] = trim(input.value).split(/\s*,\s*/);
                } else {
                    values[id] = trim(input.value);
                }
            }
        }
        return values;
    }

    function collectAttachmentFiles(formEl) {
        var input = formEl.querySelector('input.cp-file[type="file"], input[name="attachment"][type="file"]');
        if (!input || !input.files || !input.files.length) {
            return [];
        }
        var list = [];
        var i;
        for (i = 0; i < input.files.length; i++) {
            list.push(input.files[i]);
        }
        return list;
    }

    function uploadTemporaryAttachments(deskId, files, done) {
        if (!files || !files.length) {
            done(null, []);
            return;
        }
        var formData = new FormData();
        var i;
        for (i = 0; i < files.length; i++) {
            formData.append('file', files[i], files[i].name);
        }
        var xhr = new XMLHttpRequest();
        xhr.open('POST', api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(deskId) + '/attachTemporaryFile'), true);
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.setRequestHeader('X-ExperimentalApi', 'opt-in');
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) {
                return;
            }
            if (xhr.status < 200 || xhr.status >= 300) {
                done(extractError(xhr.responseText || '') || ('Не удалось загрузить вложения (' + xhr.status + ')'), []);
                return;
            }
            var ids = [];
            try {
                var body = JSON.parse(xhr.responseText || '{}');
                var temps = body.temporaryAttachments || body.values || [];
                var t;
                for (t = 0; t < temps.length; t++) {
                    if (temps[t] && temps[t].temporaryAttachmentId) {
                        ids.push(String(temps[t].temporaryAttachmentId));
                    }
                }
            } catch (err) {
                done('Не удалось разобрать ответ загрузки вложений', []);
                return;
            }
            done(null, ids);
        };
        xhr.send(formData);
    }

    function attachToRequest(issueKey, temporaryIds, done, commentBody) {
        if (!temporaryIds || !temporaryIds.length) {
            done(null);
            return;
        }
        var payload = {
            temporaryAttachmentIds: temporaryIds,
            public: true
        };
        if (commentBody) {
            payload.additionalComment = { body: commentBody };
        }
        sendJson('POST', api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey) + '/attachment'),
            payload, function (code, text) {
                if (code < 200 || code >= 300) {
                    done(extractError(text) || ('Не удалось прикрепить файлы (' + code + ')'));
                    return;
                }
                done(null);
            });
    }

    function currentFormConfig() {
        if (!window.PortalForm) {
            return null;
        }
        if (isHtmlFormPortal()) {
            return window.PortalForm.mergeForm(layoutDoc.form);
        }
        var f = window.PortalForm.defaultForm();
        if (branding.brandName) {
            f.logoText = branding.brandName;
            f.logoAccent = '';
        }
        if (branding.tagline) {
            f.subtitle = branding.tagline;
        }
        if (branding.logoUrl) {
            f.logoUrl = branding.logoUrl;
        }
        if (branding.accentColor) {
            f.accentFrom = branding.accentColor;
        }
        return f;
    }

    function renderHtmlFormHome(seq) {
        loadLayout(function () {
            if (!isCurrentRoute(seq, 'home')) {
                return;
            }
            var formCfg = currentFormConfig();
            if (!formCfg || !window.PortalForm) {
                fail('Шаблон формы не загружен');
                return;
            }
            document.body.classList.add('pf-body', 'cp-simple');
            document.body.classList.remove('cp-artboard');
            var html = window.PortalForm.render(formCfg, {
                linksHtml: '<a href="#/requests">Мои заявки</a>'
                    + (userName ? ' · <a href="#/profile">' + escapeHtml(userName) + '</a>' : '')
            });
            render(html);
            window.PortalForm.wire(root, formCfg, {
                onSubmit: function (payload) {
                    sendJson('POST', api('/rest/servicedeskapi/request'), {
                        serviceDeskId: String(payload.form.serviceDeskId),
                        requestTypeId: String(payload.form.requestTypeId),
                        requestFieldValues: {
                            summary: payload.summary,
                            description: payload.description
                        }
                    }, function (code, text) {
                        if (code < 200 || code >= 300) {
                            payload.done(extractError(text) || ('Не удалось создать заявку (' + code + ')'));
                            return;
                        }
                        var issueKey = null;
                        try {
                            var body = JSON.parse(text);
                            issueKey = body.issueKey || body.key || null;
                        } catch (err) {
                            issueKey = null;
                        }
                        payload.done(null, issueKey);
                    });
                },
                onCreated: function (issueKey) {
                    if (issueKey) {
                        setTimeout(function () {
                            go('/request/' + issueKey);
                        }, 700);
                    }
                }
            });
        });
    }

    function renderHome(seq) {
        if (window.PortalForm) {
            renderHtmlFormHome(seq);
            return;
        }
        loading('Загрузка порталов…');
        loadLayout(function () {
            if (!isCurrentRoute(seq, 'home')) {
                return;
            }
            loadDesks(function (err, desks) {
                if (!isCurrentRoute(seq, 'home')) {
                    return;
                }
                if (err) {
                    fail(err);
                    return;
                }
                var tileProps = findElementProps('home', 'portalGrid');
                var gridTitle = tileProps.title || 'Куда обратиться';
                var gridLead = tileProps.lead || 'Те же проекты и типы запросов Jira Service Management — в собственной оболочке.';
                loadProjectAvatars(desks, function (avatarMap) {
                    if (!isCurrentRoute(seq, 'home')) {
                        return;
                    }
                    state.cache.avatarMap = avatarMap || {};
                    var ordered = sortByItemOrder(desks, tileProps.itemOrder || [], function (d) {
                        return d.id;
                    });
                    var tiles = '';
                    var i;
                    for (i = 0; i < ordered.length; i++) {
                        var desk = ordered[i];
                        var icon = resolveMappedIcon(tileProps, 'desk', desk.id)
                            || avatarMap[desk.id]
                            || '';
                        tiles += renderPortalTile(
                            '#/desk/' + encodeURIComponent(desk.id),
                            desk.projectName || desk.name || ('Портал ' + desk.id),
                            desk.description || desk.projectKey || 'Открыть типы запросов',
                            tileProps,
                            icon
                        );
                    }
                    if (!tiles) {
                        tiles = '<p class="cp-empty">Нет доступных порталов.</p>';
                    }
                    var grid = window.PortalWidgets
                        ? window.PortalWidgets.renderGrid({
                            title: gridTitle,
                            lead: gridLead,
                            tilesHtml: tiles,
                            gridClass: gridClassFor(tileProps)
                        })
                        : ('<section class="cp-section" style="margin:0"><h2>' + escapeHtml(gridTitle) + '</h2>'
                            + '<p class="cp-lead">' + escapeHtml(gridLead) + '</p>'
                            + '<div class="' + gridClassFor(tileProps) + '">' + tiles + '</div></section>');
                    if (present('home', { portalGrid: grid }, { nav: 'home' })) {
                        return;
                    }
                    render(shell(grid, { nav: 'home' }));
                });
            });
        });
    }

    function findDesk(desks, id) {
        var i;
        for (i = 0; i < desks.length; i++) {
            if (String(desks[i].id) === String(id)) {
                return desks[i];
            }
        }
        return null;
    }

    function findType(types, id) {
        var i;
        for (i = 0; i < types.length; i++) {
            if (String(types[i].id) === String(id)) {
                return types[i];
            }
        }
        return null;
    }

    function renderDesk(deskId, seq) {
        loading('Загрузка типов запросов…');
        loadDesks(function (err, desks) {
            if (!isCurrentRoute(seq, 'desk')) {
                return;
            }
            if (err) {
                fail(err);
                return;
            }
            var desk = findDesk(desks, deskId);
            loadRequestTypes(deskId, function (err2, types) {
                if (!isCurrentRoute(seq, 'desk')) {
                    return;
                }
                if (err2) {
                    fail(err2);
                    return;
                }
                var title = desk ? (desk.projectName || desk.name) : ('Портал ' + deskId);
                loadLayout(function () {
                    if (!isCurrentRoute(seq, 'desk')) {
                        return;
                    }
                    var tileProps = findElementProps('desk', 'requestTypeGrid');
                    var orderedTypes = sortByItemOrder(types, tileProps.itemOrder || [], function (t) {
                        return t.id;
                    });
                    var tiles = '';
                    var i;
                    for (i = 0; i < orderedTypes.length; i++) {
                        var typeIcon = resolveMappedIcon(tileProps, 'type', orderedTypes[i].id, deskId)
                            || requestTypeIconUrl(orderedTypes[i]);
                        tiles += renderPortalTile(
                            '#/desk/' + encodeURIComponent(deskId) + '/create/'
                                + encodeURIComponent(orderedTypes[i].id),
                            orderedTypes[i].name || ('Тип ' + orderedTypes[i].id),
                            orderedTypes[i].description || 'Создать заявку',
                            tileProps,
                            typeIcon
                        );
                    }
                    if (!tiles) {
                        tiles = '<p class="cp-empty">Нет доступных типов запросов.</p>';
                    }
                    // Heading lives on the artboard (text layer). Avoid title/lead twins inside the grid.
                    var sectionTitle = trim(tileProps.title || '');
                    var sectionLead = trim(tileProps.lead || '');
                    if (sectionTitle && sectionLead
                            && sectionTitle.toLowerCase() === sectionLead.toLowerCase()) {
                        sectionLead = '';
                    }
                    var hasPageHeading = false;
                    var deskEls = pageElements('desk');
                    var di;
                    for (di = 0; di < deskEls.length; di++) {
                        if (deskEls[di] && !deskEls[di].hidden
                                && (deskEls[di].type === 'text' || deskEls[di].type === 'hero')) {
                            hasPageHeading = true;
                            break;
                        }
                    }
                    var grid = '<div class="cp-crumb"><a href="#/">Порталы</a><span>/</span><span>'
                        + escapeHtml(title) + '</span></div>';
                    if (!hasPageHeading && sectionTitle) {
                        grid += '<h2 class="cp-page-title">' + escapeHtml(sectionTitle) + '</h2>';
                    }
                    if (sectionLead) {
                        grid += '<p class="cp-lead">' + escapeHtml(sectionLead) + '</p>';
                    }
                    grid += '<div class="' + gridClassFor(tileProps) + '">' + tiles + '</div>';
                    if (present('desk', { requestTypeGrid: grid }, { nav: 'home' })) {
                        return;
                    }
                    render(shell(
                        '<div class="cp-simple-card cp-simple-card-tight">'
                            + '<div class="cp-crumb"><a href="#/">Порталы</a><span>/</span><span>'
                            + escapeHtml(title) + '</span></div>'
                            + '<h1 class="cp-simple-title">' + escapeHtml(sectionTitle || title) + '</h1>'
                            + (sectionLead
                                ? '<p class="cp-simple-subtitle">' + escapeHtml(sectionLead) + '</p>'
                                : '<p class="cp-simple-subtitle">Выберите тип запроса — заявка уйдёт в Jira</p>')
                            + '</div>'
                            + '<section class="cp-simple-section">'
                            + '<div class="cp-simple-grid">' + tiles + '</div>'
                            + '</section>',
                        { nav: 'home' }
                    ));
                });
            });
        });
    }

    function wireDyn(formEl) {
        function onEvent(e) {
            var node = e.target;
            while (node && node !== formEl) {
                if (node.getAttribute && node.getAttribute('data-sdf-block')) {
                    var blocks = blocksOf(formConfig);
                    var i;
                    for (i = 0; i < blocks.length; i++) {
                        if (blocks[i].id === node.getAttribute('data-sdf-block')) {
                            applyDynVisibility(node, blocks[i]);
                            break;
                        }
                    }
                    return;
                }
                node = node.parentNode;
            }
        }
        formEl.addEventListener('change', onEvent);
        formEl.addEventListener('input', onEvent);
    }

    function mountDynamic(formEl, fields) {
        var i;
        for (i = 0; i < fields.length; i++) {
            if (!isDynamicField(fields[i])) {
                continue;
            }
            var host = formEl.querySelector('.cp-field[data-field-id="' + fields[i].fieldId + '"]');
            if (!host) {
                continue;
            }
            clear(host);
            var label = document.createElement('label');
            label.appendChild(document.createTextNode(fields[i].name || 'Дополнительно'));
            host.appendChild(label);
            var blocks = blocksForField(fields[i].fieldId);
            var b;
            for (b = 0; b < blocks.length; b++) {
                host.appendChild(buildDynSection(blocks[b]));
            }
            if (!blocks.length) {
                var empty = document.createElement('p');
                empty.className = 'cp-help';
                empty.appendChild(document.createTextNode('Для этого поля пока нет вопросов в конструкторе.'));
                host.appendChild(empty);
            }
        }
        wireDyn(formEl);
    }

    function renderCreate(deskId, requestTypeId, seq) {
        loading('Загрузка формы…');
        loadDesks(function (err, desks) {
            if (!isCurrentRoute(seq, 'create')) {
                return;
            }
            if (err) {
                fail(err);
                return;
            }
            var desk = findDesk(desks, deskId);
            loadRequestTypes(deskId, function (err2, types) {
                if (!isCurrentRoute(seq, 'create')) {
                    return;
                }
                if (err2) {
                    fail(err2);
                    return;
                }
                var type = findType(types, requestTypeId);
                loadFormConfig(function () {
                    if (!isCurrentRoute(seq, 'create')) {
                        return;
                    }
                    loadFields(deskId, requestTypeId, function (err3, fields) {
                        if (!isCurrentRoute(seq, 'create')) {
                            return;
                        }
                        if (err3) {
                            fail(err3);
                            return;
                        }
                        var deskTitle = desk ? (desk.projectName || desk.name) : ('Портал ' + deskId);
                        var typeTitle = type ? type.name : ('Тип ' + requestTypeId);
                        var fieldsHtml = '';
                        var i;
                        var hasAttachmentField = false;
                        for (i = 0; i < fields.length; i++) {
                            if (fields[i].fieldId === 'attachment') {
                                hasAttachmentField = true;
                            }
                            fieldsHtml += renderJiraField(fields[i]);
                        }
                        if (!hasAttachmentField) {
                            fieldsHtml += renderJiraField({
                                fieldId: 'attachment',
                                name: 'Вложение',
                                displayed: true,
                                required: false,
                                jiraSchema: { type: 'array', items: 'attachment' }
                            });
                        }
                        loadLayout(function () {
                            if (!isCurrentRoute(seq, 'create')) {
                                return;
                            }
                            var tileProps = findElementProps('desk', 'requestTypeGrid');
                            var typeIcon = resolveMappedIcon(tileProps, 'type', requestTypeId, deskId)
                                || requestTypeIconUrl(type);
                            var iconHtml = typeIcon
                                ? '<img class="cp-create-icon" src="' + escapeHtml(safeUrl(typeIcon)) + '" alt=""/>'
                                : '<div class="cp-create-icon cp-tile-icon-fallback" aria-hidden="true">'
                                    + escapeHtml(String(typeTitle || '?').charAt(0)) + '</div>';
                            var formInner = ''
                                + '<div class="cp-crumb">'
                                +   '<a href="#/">Порталы</a><span>/</span>'
                                +   '<a href="#/desk/' + encodeURIComponent(deskId) + '">' + escapeHtml(deskTitle) + '</a><span>/</span>'
                                +   '<span>' + escapeHtml(typeTitle) + '</span>'
                                + '</div>'
                                + '<section class="cp-section cp-create-section">'
                                +   '<div class="cp-create-head">'
                                +     iconHtml
                                +     '<div>'
                                +       '<h2>' + escapeHtml(typeTitle) + '</h2>'
                                +       '<p class="cp-lead">' + escapeHtml((type && type.description)
                                    || 'Заполните поля и отправьте заявку.') + '</p>'
                                +     '</div>'
                                +   '</div>'
                                +   '<form id="cp-create-form" class="cp-form cp-create-form" data-desk="'
                                +     escapeHtml(deskId) + '" data-type="' + escapeHtml(requestTypeId) + '">'
                                +     fieldsHtml
                                +     '<div class="cp-actions">'
                                +       '<button type="submit" class="cp-btn cp-btn-primary">Отправить</button>'
                                +       '<a class="cp-btn" href="#/desk/' + encodeURIComponent(deskId) + '">Отмена</a>'
                                +     '</div>'
                                +     '<div id="cp-form-status"></div>'
                                +   '</form>'
                                + '</section>';
                            if (!present('create', { createForm: formInner }, { nav: 'home' })) {
                                render(shell(formInner, { nav: 'home' }));
                            }
                            var formEl = document.getElementById('cp-create-form');
                            if (formEl) {
                                mountDynamic(formEl, fields);
                                wireDropzones(formEl);
                                formEl.addEventListener('submit', onCreateSubmit);
                            }
                        });
                    });
                });
            });
        });
    }

    function onCreateSubmit(e) {
        e.preventDefault();
        var formEl = e.target;
        var deskId = formEl.getAttribute('data-desk');
        var requestTypeId = formEl.getAttribute('data-type');
        var status = document.getElementById('cp-form-status');
        var button = formEl.querySelector('button[type="submit"]');
        var values = readJiraValues(formEl);
        var files = collectAttachmentFiles(formEl);
        var dynBlocks = collectDynBlocks(formEl);
        var typeTitle = '';
        var typeHead = document.querySelector('.cp-create-head h2');
        if (typeHead) {
            typeTitle = trim(typeHead.textContent || '');
        }
        // Dynamic custom fields: put a short summary so JSM accepts required portal fields
        var dynHosts = formEl.querySelectorAll('.cp-field[data-field-id]');
        var i;
        for (i = 0; i < dynHosts.length; i++) {
            if (dynHosts[i].querySelector('[data-sdf-block]')) {
                var fieldId = dynHosts[i].getAttribute('data-field-id');
                values[fieldId] = summaryFromBlocks(dynBlocks);
            }
        }
        ensureCreateSummary(values, typeTitle, dynBlocks);
        if (button) {
            button.disabled = true;
        }
        if (status) {
            status.className = 'cp-status';
            status.textContent = files.length ? 'Загрузка вложений…' : 'Отправка…';
        }

        function finishError(message) {
            if (button) {
                button.disabled = false;
            }
            if (status) {
                status.className = 'cp-status cp-error';
                status.textContent = message || 'Не удалось создать заявку';
            }
        }

        function createRequest(attachmentIds) {
            if (attachmentIds && attachmentIds.length) {
                values.attachment = attachmentIds;
            } else {
                delete values.attachment;
            }
            if (status) {
                status.className = 'cp-status';
                status.textContent = 'Отправка…';
            }
            sendJson('POST', api('/rest/servicedeskapi/request'), {
                serviceDeskId: String(deskId),
                requestTypeId: String(requestTypeId),
                requestFieldValues: values
            }, function (code, text) {
                if (code < 200 || code >= 300) {
                    finishError(extractError(text) || ('Не удалось создать заявку (' + code + ')'));
                    return;
                }
                var issueKey = null;
                try {
                    var body = JSON.parse(text);
                    issueKey = body.issueKey || body.key || null;
                } catch (err) {
                    issueKey = null;
                }
                if (!issueKey) {
                    finishError('Заявка создана, но ключ не получен.');
                    return;
                }
                function afterAnswers() {
                    go('/request/' + issueKey);
                }
                // If create accepted the request but ignored attachment field, attach after create.
                if (attachmentIds && attachmentIds.length) {
                    attachToRequest(issueKey, attachmentIds, function (attachErr) {
                        if (attachErr && status) {
                            status.className = 'cp-status cp-error';
                            status.textContent = 'Заявка создана, но вложения не прикрепились: ' + attachErr;
                        }
                        saveAnswers(issueKey, dynBlocks, afterAnswers);
                    });
                } else {
                    saveAnswers(issueKey, dynBlocks, afterAnswers);
                }
            });
        }

        uploadTemporaryAttachments(deskId, files, function (err, ids) {
            if (err) {
                finishError(err);
                return;
            }
            createRequest(ids);
        });
    }

    function summaryFromBlocks(blocks) {
        var lines = [];
        var id;
        for (id in blocks) {
            if (!blocks.hasOwnProperty(id)) {
                continue;
            }
            var values = blocks[id] || {};
            var fieldId;
            for (fieldId in values) {
                if (!values.hasOwnProperty(fieldId)) {
                    continue;
                }
                var list = values[fieldId] || [];
                if (list.length) {
                    lines.push(list.join(', '));
                }
            }
        }
        return lines.join('\n');
    }

    function requestFieldEntries(item) {
        return (item && item.requestFieldValues) || [];
    }

    function findRequestField(item, fieldId) {
        var fields = requestFieldEntries(item);
        var i;
        for (i = 0; i < fields.length; i++) {
            if (fields[i] && String(fields[i].fieldId) === String(fieldId)) {
                return fields[i];
            }
        }
        return null;
    }

    function formatRequestFieldValue(value) {
        if (value == null || value === '') {
            return '';
        }
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
            return String(value);
        }
        if (Object.prototype.toString.call(value) === '[object Array]') {
            var parts = [];
            var i;
            for (i = 0; i < value.length; i++) {
                var part = formatRequestFieldValue(value[i]);
                if (part) {
                    parts.push(part);
                }
            }
            return parts.join(', ');
        }
        if (typeof value === 'object') {
            return String(value.value || value.name || value.displayName || value.label
                || value.key || value.emailAddress || '');
        }
        return String(value);
    }

    function requestSummaryText(item) {
        if (item && item.summary) {
            return trim(String(item.summary));
        }
        var field = findRequestField(item, 'summary');
        return field ? trim(formatRequestFieldValue(field.value)) : '';
    }

    function requestDescriptionText(item) {
        var field = findRequestField(item, 'description');
        return field ? trim(formatRequestFieldValue(field.value)) : '';
    }

    function requestTitle(item, issueKey) {
        return requestSummaryText(item)
            || (item && item.requestType && item.requestType.name)
            || (item && item.issueKey)
            || issueKey
            || 'Заявка';
    }

    function ensureCreateSummary(values, typeTitle, dynBlocks) {
        var current = values && values.summary != null ? trim(String(values.summary)) : '';
        if (current) {
            return;
        }
        var fromDesc = '';
        if (values && values.description != null) {
            fromDesc = trim(formatRequestFieldValue(values.description)).split(/\r?\n/)[0] || '';
        }
        if (!fromDesc && dynBlocks) {
            fromDesc = trim(summaryFromBlocks(dynBlocks)).split(/\r?\n/)[0] || '';
        }
        if (fromDesc.length > 120) {
            fromDesc = fromDesc.substring(0, 117) + '…';
        }
        values.summary = fromDesc || typeTitle || 'Заявка';
    }

    function renderMultilineHtml(text) {
        if (!text) {
            return '';
        }
        return escapeHtml(text).replace(/\r?\n/g, '<br/>');
    }

    function renderDescriptionHtml(text) {
        if (!text) {
            return '';
        }
        return '<div class="cp-request-body">' + renderMultilineHtml(text) + '</div>';
    }

    function saveAnswers(issueKey, blocks, done) {
        var empty = true;
        var id;
        for (id in blocks) {
            if (blocks.hasOwnProperty(id)) {
                var values = blocks[id] || {};
                var fieldId;
                for (fieldId in values) {
                    if (values.hasOwnProperty(fieldId) && values[fieldId] && values[fieldId].length) {
                        empty = false;
                    }
                }
            }
        }
        if (empty) {
            done();
            return;
        }
        sendJson('PUT', api('/rest/dynamic-fields/1.0/answers/' + encodeURIComponent(issueKey)), { blocks: blocks }, function () {
            done();
        });
    }

    function extractError(text) {
        try {
            var body = JSON.parse(text);
            if (body.errorMessage) {
                return body.errorMessage;
            }
            if (body.error) {
                return body.error;
            }
            if (body.message) {
                return body.message;
            }
            if (body.errorMessages && body.errorMessages.length) {
                return body.errorMessages.join(' ');
            }
        } catch (e) {
            // ignore
        }
        return '';
    }

    function renderRequests(seq) {
        loading('Загрузка заявок…');
        getJson(api('/rest/servicedeskapi/request?limit=50'), function (status, text) {
            if (!isCurrentRoute(seq, 'requests')) {
                return;
            }
            if (status < 200 || status >= 300) {
                fail('Не удалось загрузить заявки (' + status + ')');
                return;
            }
            var values = [];
            try {
                values = pageValues(JSON.parse(text));
            } catch (e) {
                fail('Некорректный ответ списка заявок');
                return;
            }
            var rows = '';
            var i;
            var slaKeys = [];
            clearSlaTimers();
            for (i = 0; i < values.length; i++) {
                var item = values[i];
                var issueKey = item.issueKey || item.key;
                if (issueKey) {
                    slaKeys.push(String(issueKey).toUpperCase());
                }
                var reporter = item.reporter || item.reporterAccount || null;
                var reporterName = (reporter && (reporter.displayName || reporter.name)) || userName || '';
                var reporterAvatar = authorAvatarUrl(reporter) || userAvatarUrl;
                rows += ''
                    + '<a class="cp-request-row" href="#/request/'
                    +   encodeURIComponent(issueKey) + '">'
                    +   avatarHtml(reporterAvatar, reporterName, 'cp-avatar-request')
                    +   '<span class="cp-request-row-body">'
                    +     '<strong>' + escapeHtml(issueKey) + '</strong> — '
                    +     escapeHtml(requestTitle(item, issueKey))
                    +     '<div class="cp-meta">'
                    +       escapeHtml((item.currentStatus && item.currentStatus.status) || '')
                    +       (reporterName ? ' · ' + escapeHtml(reporterName) : '')
                    +     '</div>'
                    +     '<div class="cp-sla-inline" data-issue-key="'
                    +       escapeHtml(String(issueKey || '').toUpperCase()) + '"></div>'
                    +   '</span>'
                    + '</a>';
            }
            if (!rows) {
                rows = '<p class="cp-empty">Заявок пока нет.</p>';
            }
            loadLayout(function () {
                if (!isCurrentRoute(seq, 'requests')) {
                    return;
                }
                var listProps = findElementProps('requests', 'requestList') || {};
                var html = window.PortalWidgets
                    ? window.PortalWidgets.renderRequestList({
                        title: listProps.title || 'Мои заявки',
                        lead: listProps.lead || 'Заявки, созданные через JSM — в том числе с этого портала.',
                        rowsHtml: rows
                    })
                    : (''
                        + '<section class="cp-section cp-widget-body" style="margin:0">'
                        +   '<h2>' + escapeHtml(listProps.title || 'Мои заявки') + '</h2>'
                        +   '<p class="cp-lead">' + escapeHtml(listProps.lead
                            || 'Заявки, созданные через JSM — в том числе с этого портала.') + '</p>'
                        +   '<div class="cp-list">' + rows + '</div>'
                        + '</section>');
                if (!present('requests', { requestList: html }, { nav: 'requests' })) {
                    render(shell(html, { nav: 'requests' }));
                }
                loadRequestsSla(slaKeys);
            });
        });
    }

    function renderRequest(issueKey, seq) {
        loading('Загрузка заявки…');
        getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey)), function (status, text) {
            if (!isCurrentRoute(seq, 'request')) {
                return;
            }
            if (status < 200 || status >= 300) {
                fail('Не удалось открыть заявку (' + status + ')');
                return;
            }
            var item;
            try {
                item = JSON.parse(text);
            } catch (e) {
                fail('Некорректный ответ заявки');
                return;
            }
            getJson(api('/rest/dynamic-fields/1.0/answers/' + encodeURIComponent(issueKey)), function (aStatus, aText) {
                if (!isCurrentRoute(seq, 'request')) {
                    return;
                }
                var rows = [];
                if (aStatus === 200) {
                    try {
                        rows = (JSON.parse(aText).rows) || [];
                    } catch (e2) {
                        rows = [];
                    }
                }
                var title = requestTitle(item, issueKey);
                var summaryText = requestSummaryText(item);
                var descriptionText = requestDescriptionText(item);
                var details = '';
                details += '<dt>Ключ</dt><dd>' + escapeHtml(item.issueKey || issueKey) + '</dd>';
                details += '<dt>Статус</dt><dd>' + escapeHtml((item.currentStatus && item.currentStatus.status) || '—') + '</dd>';
                if (summaryText && summaryText !== title) {
                    details += '<dt>Тема</dt><dd>' + escapeHtml(summaryText) + '</dd>';
                }
                if (item.requestType) {
                    details += '<dt>Тип</dt><dd>' + escapeHtml(item.requestType.name || '') + '</dd>';
                }
                var reporter = item.reporter || null;
                if (reporter) {
                    var reporterLabel = reporter.displayName || reporter.name || 'Автор';
                    details += '<dt>Автор</dt><dd class="cp-person">'
                        + avatarHtml(authorAvatarUrl(reporter), reporterLabel, 'cp-avatar-inline')
                        + '<span>' + escapeHtml(reporterLabel) + '</span></dd>';
                }
                if (item.createdDate && item.createdDate.friendly) {
                    details += '<dt>Создано</dt><dd>' + escapeHtml(item.createdDate.friendly) + '</dd>';
                }
                var shownFieldIds = {
                    summary: true,
                    description: true,
                    attachment: true
                };
                var fieldEntries = requestFieldEntries(item);
                var i;
                for (i = 0; i < fieldEntries.length; i++) {
                    var entry = fieldEntries[i];
                    if (!entry || !entry.fieldId || shownFieldIds[entry.fieldId]) {
                        continue;
                    }
                    var formatted = formatRequestFieldValue(entry.value);
                    if (!formatted) {
                        continue;
                    }
                    shownFieldIds[entry.fieldId] = true;
                    details += '<dt>' + escapeHtml(entry.label || entry.fieldId) + '</dt>';
                    details += '<dd>' + renderMultilineHtml(formatted) + '</dd>';
                }
                for (i = 0; i < rows.length; i++) {
                    details += '<dt>' + escapeHtml(rows[i].label || rows[i].fieldId || '') + '</dt>';
                    details += '<dd>' + escapeHtml(rows[i].value || '') + '</dd>';
                }
                loadIssueAttachments(issueKey, function (attachmentIndex) {
                    if (!isCurrentRoute(seq, 'request')) {
                        return;
                    }
                    loadComments(issueKey, function (comments) {
                        if (!isCurrentRoute(seq, 'request')) {
                            return;
                        }
                        var commentsHtml = '';
                        var c;
                        for (c = 0; c < comments.length; c++) {
                            var author = comments[c].author || {};
                            var authorName = author.displayName || author.name || 'Участник';
                            commentsHtml += ''
                                + '<div class="cp-comment">'
                                +   '<div class="cp-comment-head">'
                                +     avatarHtml(authorAvatarUrl(author), authorName, 'cp-avatar-comment')
                                +     '<div class="cp-comment-meta">' + escapeHtml(authorName)
                                +     (comments[c].created && comments[c].created.friendly
                                    ? ' · ' + escapeHtml(comments[c].created.friendly) : '')
                                +     '</div>'
                                +   '</div>'
                                +   '<div class="cp-comment-body">' + formatCommentBody(comments[c].body || '', attachmentIndex)
                                +     renderCommentAttachments(comments[c], attachmentIndex) + '</div>'
                                + '</div>';
                        }
                        if (!commentsHtml) {
                            commentsHtml = '<p class="cp-empty">Комментариев пока нет.</p>';
                        }
                        var formHtml = ''
                            + '<form id="cp-comment-form" class="cp-form" style="margin-top:1rem" data-key="'
                            +   escapeHtml(issueKey) + '" data-desk="'
                            +   escapeHtml(String(item.serviceDeskId || '')) + '">'
                            +   '<div class="cp-field"><label for="cp-comment">Новый комментарий</label>'
                            +   '<textarea id="cp-comment" name="body" rows="3"></textarea></div>'
                            +   '<div class="cp-field" data-field-id="attachment"><label>Вложения</label>'
                            +     fileDropzoneHtml('cp-comment-files', 'attachment',
                                'Файлы прикрепятся к комментарию.')
                            +   '</div>'
                            +   '<div class="cp-actions"><button type="submit" class="cp-btn cp-btn-primary">Отправить</button></div>'
                            +   '<div id="cp-comment-status"></div>'
                            + '</form>';
                        loadLayout(function () {
                            if (!isCurrentRoute(seq, 'request')) {
                                return;
                            }
                            var useCanvasSla = pageHasSlaCanvas('request');
                            var useRegions = pageHasRequestRegions('request');
                            var reqData = {
                                issueKey: item.issueKey || issueKey,
                                summary: title,
                                description: descriptionText || ''
                            };
                            var slotOpts = {
                                afterTitleHtml: useCanvasSla ? '' : slaSlot('after-title'),
                                inDetailsHtml: useCanvasSla ? '' : slaSlot('in-details'),
                                afterDetailsHtml: useCanvasSla ? '' : slaSlot('after-details'),
                                beforeCommentsHtml: useCanvasSla ? '' : slaSlot('before-comments'),
                                afterCommentsHtml: useCanvasSla ? '' : slaSlot('after-comments')
                            };
                            var widgets = {};
                            var fallbackHtml = '';
                            if (useRegions && window.PortalWidgets) {
                                var commentsProps = findElementProps('request', 'requestComments');
                                var fieldsProps = findElementProps('request', 'requestFields');
                                // Same region chrome as designer; only the issue title is live data.
                                widgets.requestHeader = window.PortalWidgets.renderRequestHeader({
                                    title: title,
                                    data: reqData,
                                    afterTitleHtml: slotOpts.afterTitleHtml
                                });
                                widgets.requestFields = window.PortalWidgets.renderRequestFields({
                                    title: fieldsProps.title || 'Детали',
                                    data: reqData,
                                    detailsHtml: details,
                                    inDetailsHtml: slotOpts.inDetailsHtml,
                                    afterDetailsHtml: slotOpts.afterDetailsHtml
                                });
                                widgets.requestComments = window.PortalWidgets.renderRequestComments({
                                    title: commentsProps.title || 'Комментарии',
                                    commentsHtml: commentsHtml,
                                    formHtml: formHtml,
                                    beforeCommentsHtml: slotOpts.beforeCommentsHtml,
                                    afterCommentsHtml: slotOpts.afterCommentsHtml
                                });
                                fallbackHtml = widgets.requestHeader + widgets.requestFields
                                    + widgets.requestComments;
                            } else {
                                fallbackHtml = window.PortalWidgets
                                    ? window.PortalWidgets.renderRequestDetail({
                                        title: title,
                                        data: reqData,
                                        detailsHtml: details,
                                        commentsHtml: commentsHtml,
                                        formHtml: formHtml,
                                        afterTitleHtml: slotOpts.afterTitleHtml,
                                        inDetailsHtml: slotOpts.inDetailsHtml,
                                        afterDetailsHtml: slotOpts.afterDetailsHtml,
                                        beforeCommentsHtml: slotOpts.beforeCommentsHtml,
                                        afterCommentsHtml: slotOpts.afterCommentsHtml
                                    })
                                    : (''
                                        + '<div class="cp-widget-body cp-request-widget">'
                                        +   '<h2>' + escapeHtml(title) + '</h2>'
                                        +   '<div class="cp-panel cp-detail"><dl>' + details + '</dl></div>'
                                        +   commentsHtml + formHtml
                                        + '</div>');
                                widgets.requestDetail = fallbackHtml;
                            }
                            if (!present('request', widgets, { nav: 'requests' })) {
                                render(shell(fallbackHtml, { nav: 'requests' }));
                            }
                            var form = document.getElementById('cp-comment-form');
                            if (form) {
                                wireDropzones(form);
                                form.addEventListener('submit', onCommentSubmit);
                            }
                            loadRequestSla(issueKey, false);
                        });
                    });
                });
            });
        });
    }

    function loadComments(issueKey, cb) {
        getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey) + '/comment?limit=50'), function (status, text) {
            if (status < 200 || status >= 300) {
                cb([]);
                return;
            }
            try {
                cb(pageValues(JSON.parse(text)));
            } catch (e) {
                cb([]);
            }
        });
    }

    function resolveServiceDeskId(form, issueKey, done) {
        var fromForm = form.getAttribute('data-desk');
        if (fromForm) {
            done(null, fromForm);
            return;
        }
        getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey)), function (status, text) {
            if (status < 200 || status >= 300) {
                done('Не удалось определить портал для вложений');
                return;
            }
            try {
                var item = JSON.parse(text);
                if (item.serviceDeskId != null) {
                    done(null, String(item.serviceDeskId));
                    return;
                }
            } catch (e) {
                // fall through
            }
            done('Не удалось определить портал для вложений');
        });
    }

    function onCommentSubmit(e) {
        e.preventDefault();
        var form = e.target;
        var key = form.getAttribute('data-key');
        var area = form.querySelector('textarea');
        var status = document.getElementById('cp-comment-status');
        var button = form.querySelector('button[type="submit"]');
        var body = area ? trim(area.value) : '';
        var files = collectAttachmentFiles(form);
        if (!body && !files.length) {
            return;
        }
        if (button) {
            button.disabled = true;
        }
        if (status) {
            status.className = 'cp-status';
            status.textContent = files.length ? 'Загрузка вложений…' : 'Отправка…';
        }

        function failComment(message) {
            if (button) {
                button.disabled = false;
            }
            if (status) {
                status.className = 'cp-status cp-error';
                status.textContent = message || 'Не удалось отправить комментарий';
            }
        }

        function postTextComment(done) {
            if (!body) {
                done(null);
                return;
            }
            sendJson('POST', api('/rest/servicedeskapi/request/' + encodeURIComponent(key) + '/comment'), {
                body: body,
                public: true
            }, function (code, text) {
                if (code < 200 || code >= 300) {
                    done(extractError(text) || ('Не удалось отправить комментарий (' + code + ')'));
                    return;
                }
                done(null);
            });
        }

        if (!files.length) {
            postTextComment(function (err) {
                if (err) {
                    failComment(err);
                    return;
                }
                renderRequest(key);
            });
            return;
        }

        resolveServiceDeskId(form, key, function (deskErr, deskId) {
            if (deskErr) {
                failComment(deskErr);
                return;
            }
            uploadTemporaryAttachments(deskId, files, function (upErr, ids) {
                if (upErr) {
                    failComment(upErr);
                    return;
                }
                // Attachment API can carry the comment body; avoids double-post when both present.
                attachToRequest(key, ids, function (attachErr) {
                    if (attachErr) {
                        failComment(attachErr);
                        return;
                    }
                    renderRequest(key);
                }, body || null);
            });
        });
    }

    function renderProfile(seq) {
        loading('Загрузка профиля…');
        getJson(api('/rest/api/2/myself'), function (status, text) {
            if (!isCurrentRoute(seq, 'profile')) {
                return;
            }
            var me = null;
            if (status >= 200 && status < 300) {
                try {
                    me = JSON.parse(text);
                } catch (e) {
                    me = null;
                }
            }
            if (me) {
                if (me.displayName) {
                    userName = String(me.displayName);
                }
                userAvatarUrl = pickAvatarUrl(me.avatarUrls) || userAvatarUrl;
            }
            var name = (me && me.displayName) || userName || 'Пользователь';
            var email = (me && (me.emailAddress || me.email)) || '';
            var key = (me && (me.name || me.key || me.accountId)) || '';
            var avatar = pickAvatarUrl(me && me.avatarUrls) || userAvatarUrl;
            var titleProps = findElementProps('profile', 'profileCard');
            var heading = (titleProps && titleProps.title) || 'Профиль';
            var lead = (titleProps && titleProps.lead) || 'Данные вашей учётной записи в Jira.';
            var html = ''
                + '<section class="cp-section" style="margin:0">'
                +   '<h2>' + escapeHtml(heading) + '</h2>'
                +   (lead ? '<p class="cp-lead">' + escapeHtml(lead) + '</p>' : '')
                +   '<div class="cp-panel cp-profile">'
                +     '<div class="cp-profile-head">'
                +       avatarHtml(avatar, name, 'cp-avatar-profile')
                +       '<div>'
                +         '<div class="cp-profile-name">' + escapeHtml(name) + '</div>'
                +         (email ? '<div class="cp-meta">' + escapeHtml(email) + '</div>' : '')
                +         (key ? '<div class="cp-meta">' + escapeHtml(String(key)) + '</div>' : '')
                +       '</div>'
                +     '</div>'
                +   '</div>'
                + '</section>';
            loadLayout(function () {
                if (!isCurrentRoute(seq, 'profile')) {
                    return;
                }
                if (!present('profile', { profileCard: html }, { nav: 'profile' })) {
                    render(shell(html, { nav: 'profile' }));
                }
            });
        });
    }

    function loadCurrentUser(done) {
        getJson(api('/rest/api/2/myself'), function (status, text) {
            if (status >= 200 && status < 300) {
                try {
                    var me = JSON.parse(text);
                    if (me && me.displayName) {
                        userName = String(me.displayName);
                    }
                    userAvatarUrl = pickAvatarUrl(me && me.avatarUrls) || '';
                } catch (e) {
                    // keep servlet-provided name
                }
            }
            if (done) {
                done();
            }
        });
    }

    function route() {
        var seq = ++routeSeq;
        state.route = parseRoute();
        if (state.route.name !== 'request') {
            clearSlaTimers();
            slaState.model = null;
            slaState.issueKey = null;
        }
        if (state.route.name === 'desk') {
            renderDesk(state.route.deskId, seq);
            return;
        }
        if (state.route.name === 'create') {
            renderCreate(state.route.deskId, state.route.requestTypeId, seq);
            return;
        }
        if (state.route.name === 'requests') {
            renderRequests(seq);
            return;
        }
        if (state.route.name === 'request') {
            renderRequest(state.route.issueKey, seq);
            return;
        }
        if (state.route.name === 'profile') {
            renderProfile(seq);
            return;
        }
        renderHome(seq);
    }

    function findAnchor(node) {
        while (node && node !== root) {
            if (node.tagName && String(node.tagName).toLowerCase() === 'a') {
                return node;
            }
            node = node.parentNode;
        }
        return null;
    }

    root.addEventListener('click', function (evt) {
        var anchor = findAnchor(evt.target);
        if (!anchor) {
            return;
        }
        var href = anchor.getAttribute('href') || '';
        if (!href || href.charAt(0) !== '#') {
            return;
        }
        evt.preventDefault();
        go(href);
    });

    window.addEventListener('hashchange', route);
    // Always refresh branding from REST so designer saves show up after reload.
    loadBranding(function () {
        loadCurrentUser(function () {
            route();
        });
    });
})();
