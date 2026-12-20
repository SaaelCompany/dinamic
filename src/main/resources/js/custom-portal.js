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
    var userKey = root.getAttribute('data-user-key') || '';
    var profileUrl = root.getAttribute('data-profile-url')
        || (contextPath + '/plugins/servlet/custom-portal#/profile');
    var dynamicType = root.getAttribute('data-dynamic-type') || '';
    var formConfig = null;
    var layoutDoc = null;
    var designerPreviewLayout = false;
    var branding = {};
    var userAvatarUrl = '';
    var routeSeq = 0;
    var state = { route: parseRoute(), cache: {} };
    var slaState = { model: null, issueKey: null, pollTimer: null, tickTimer: null };
    var assetHubFieldIds = null;
    var assetHubFieldIdsLoading = false;
    var assetHubFieldIdsWaiters = [];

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

    function isHtmlPortal() {
        if (!layoutDoc) {
            return !!(window.PortalForm && window.PortalForm.renderHome);
        }
        return layoutDoc.mode === 'html-portal' || layoutDoc.mode === 'html-form'
            || !!(layoutDoc.portal || layoutDoc.form);
    }

    function portalConfig() {
        if (!window.PortalForm) {
            return {};
        }
        var raw = (layoutDoc && (layoutDoc.portal || layoutDoc.form)) || {};
        return window.PortalForm.mergePortal(raw);
    }

    var paintKeepScroll = false;

    function paintHtml(html) {
        var keptScroll = paintKeepScroll
            ? (window.pageYOffset || (document.documentElement && document.documentElement.scrollTop) || 0)
            : 0;
        document.body.classList.add('pf-body', 'cp-simple');
        document.body.classList.remove('cp-artboard');
        var prevBoard = root.querySelector('.pf-free-board');
        var keepH = 0;
        if (prevBoard) {
            keepH = Math.max(prevBoard.offsetHeight || 0, parseInt(prevBoard.style.minHeight, 10) || 0);
        }
        clearSoftLoading();
        render(html);
        var stage = root.querySelector('.pf-stage');
        var board = root.querySelector('.pf-free-board');
        if (stage && keepH > 0) {
            stage.style.setProperty('--pf-route-hold-h', keepH + 'px');
            stage.classList.add('is-route-hold');
        }
        if (board && keepH > 0) {
            var nextMin = parseInt(board.style.minHeight, 10) || 0;
            var baseMin = parseInt(board.getAttribute('data-pf-base-h'), 10) || 0;
            // Hold the previous height only for the route flash. Do not pin a
            // taller expanded asset: the follow-up fit must be allowed to shrink.
            if (keepH > nextMin && keepH <= Math.max(baseMin, nextMin) + 80) {
                board.style.minHeight = keepH + 'px';
            }
        }
        if (window.scrollTo) {
            window.scrollTo(0, paintKeepScroll ? keptScroll : 0);
        }
        // Continuous auto-height for every freeform page (forms, lists, dropdowns).
        if (window.PortalForm && window.PortalForm.ensureFreeformAutoFit) {
            window.PortalForm.ensureFreeformAutoFit(document);
        } else if (window.PortalForm && window.PortalForm.fitFreeformBoard) {
            setTimeout(function () {
                window.PortalForm.fitFreeformBoard(document);
            }, 0);
            setTimeout(function () {
                window.PortalForm.fitFreeformBoard(document);
            }, 50);
        }
        setTimeout(function () {
            if (stage) {
                stage.classList.remove('is-route-hold');
                stage.style.removeProperty('--pf-route-hold-h');
            }
        }, 450);
    }

    function refitPortalBoard() {
        if (window.PortalForm && window.PortalForm.scheduleFitFreeformBoard) {
            window.PortalForm.scheduleFitFreeformBoard(document);
        } else if (window.PortalForm && window.PortalForm.fitFreeformBoard) {
            window.PortalForm.fitFreeformBoard(document);
        }
    }

    /**
     * Artboard only for legacy pages layouts. HTML portal never uses artboard coords.
     */
    function isArtboardPortal() {
        if (isHtmlPortal()) {
            return false;
        }
        return branding && branding.portalLayout === 'artboard';
    }

    function isHtmlFormPortal() {
        return isHtmlPortal();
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

    function layoutHasPageElements(layout) {
        if (!layout || !layout.pages || typeof layout.pages !== 'object') {
            return false;
        }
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
        return false;
    }

    function acceptLayout(parsed) {
        if (!parsed || typeof parsed !== 'object') {
            return null;
        }
        // HTML portal (+ optional freeform pages for visual constructor).
        if (parsed.mode === 'html-portal' || parsed.mode === 'html-form'
                || parsed.portal || parsed.form) {
            if (!parsed.mode) {
                parsed.mode = 'html-portal';
            }
            if (!parsed.portal && parsed.form) {
                parsed.portal = parsed.form;
            }
            // Survive upgrades that drop the freeform flag but keep page elements.
            if (!parsed.freeform && layoutHasPageElements(parsed)) {
                parsed.freeform = true;
            }
            if (window.PortalForm && window.PortalForm.ensureSections) {
                window.PortalForm.ensureSections(parsed, parsed.portal || parsed.form);
            }
            return parsed;
        }
        if (!parsed.pages) {
            return null;
        }
        return repairHeroInkColors(
            ensureRequestRegionsLayout(ensureProfileLayout(parsed)));
    }

    function loadLayout(cb) {
        if (layoutDoc) {
            cb(layoutDoc);
            return;
        }
        getJson(api('/rest/dynamic-fields/1.0/portal-layout'), function (status, text) {
            // The designer preview may already have applied the canvas draft.
            // A late REST reply must not replace it with the last saved layout.
            if (designerPreviewLayout && layoutDoc) {
                cb(layoutDoc);
                return;
            }
            if (status >= 200 && status < 300) {
                try {
                    var parsed = JSON.parse(text);
                    // Older REST writers may return a quoted JSON string.
                    if (typeof parsed === 'string') {
                        parsed = JSON.parse(parsed);
                    }
                    layoutDoc = acceptLayout(parsed);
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

    function withContextPath(url) {
        var raw = safeUrl(url);
        if (!raw || raw.charAt(0) !== '/' || !contextPath) {
            return raw;
        }
        if (raw === contextPath || raw.indexOf(contextPath + '/') === 0) {
            return raw;
        }
        return contextPath + raw;
    }

    function requestTypeIconUrl(type) {
        if (!type) {
            return '';
        }
        if (type.iconUrl) {
            return withContextPath(type.iconUrl);
        }
        if (!type.icon) {
            return '';
        }
        var icon = type.icon;
        var links = icon._links || icon.links || {};
        var urls = links.iconUrls || icon.iconUrls || icon.urls || {};
        // Prefer larger bitmaps; CSS uses object-fit:contain so edges are not cropped.
        return withContextPath(urls['96x96'] || urls['48x48'] || urls['32x32']
            || urls['24x24'] || urls['16x16'] || '');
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

    function wireAtomicCommentParts(issueKey, deskId) {
        var send = document.getElementById('cp-comment-send');
        var area = document.getElementById('cp-comment');
        var files = document.getElementById('cp-comment-files');
        if (!send && !area && !files) {
            return;
        }
        var form = document.getElementById('cp-comment-form');
        if (!form) {
            form = document.createElement('form');
            form.id = 'cp-comment-form';
            form.className = 'cp-form cp-comment-form';
            form.hidden = true;
            var board = document.querySelector('[data-pf-board]');
            (board || document.body).appendChild(form);
            form.addEventListener('submit', onCommentSubmit);
        }
        form.setAttribute('data-key', issueKey || '');
        if (deskId != null && deskId !== '') {
            form.setAttribute('data-desk', String(deskId));
        }
        wireCommentAttachToolbar(document);
        if (send && send.getAttribute('data-send-wired') !== '1') {
            send.setAttribute('data-send-wired', '1');
            send.addEventListener('click', function (evt) {
                evt.preventDefault();
                if (form.requestSubmit) {
                    form.requestSubmit();
                } else {
                    var ev = document.createEvent('Event');
                    ev.initEvent('submit', true, true);
                    form.dispatchEvent(ev);
                }
            });
        }
    }

    function wireCommentAttachToolbar(rootEl) {
        var root = rootEl || document;
        var input = root.querySelector('.cp-comment-toolbar input.cp-file');
        var names = root.querySelector('.cp-comment-toolbar [data-attach-names]');
        var toolBtn = root.querySelector('.cp-comment-toolbar .cp-tool-btn');
        if (!input || input.getAttribute('data-toolbar-wired') === '1') {
            return;
        }
        input.setAttribute('data-toolbar-wired', '1');
        function refreshNames() {
            if (!names) {
                return;
            }
            if (!input.files || !input.files.length) {
                names.hidden = true;
                names.textContent = '';
                if (toolBtn) {
                    toolBtn.className = toolBtn.className.replace(/\s*is-active\b/g, '');
                }
                return;
            }
            var list = [];
            var f;
            for (f = 0; f < input.files.length; f++) {
                list.push(input.files[f].name);
            }
            names.hidden = false;
            names.textContent = list.join(', ');
            if (toolBtn && toolBtn.className.indexOf('is-active') < 0) {
                toolBtn.className += ' is-active';
            }
        }
        input.addEventListener('change', refreshNames);
        refreshNames();
        var emojiToggle = root.querySelector('.cp-comment-toolbar [data-emoji-toggle]');
        var emojiPop = root.querySelector('.cp-comment-toolbar [data-emoji-pop]');
        var textarea = root.querySelector('textarea[name="body"]');
        if (emojiToggle && emojiPop) {
            emojiToggle.addEventListener('click', function (evt) {
                evt.preventDefault();
                emojiPop.hidden = !emojiPop.hidden;
                if (!emojiPop.hidden) {
                    var rect = emojiToggle.getBoundingClientRect();
                    emojiPop.style.position = 'fixed';
                    emojiPop.style.left = Math.max(8, rect.left) + 'px';
                    emojiPop.style.bottom = 'auto';
                    emojiPop.style.zIndex = '80';
                    var popH = emojiPop.offsetHeight || 80;
                    emojiPop.style.top = Math.max(8, rect.top - popH - 6) + 'px';
                }
            });
            emojiPop.addEventListener('click', function (evt) {
                var choice = evt.target && evt.target.closest
                    ? evt.target.closest('[data-emoji]') : null;
                if (!choice) {
                    return;
                }
                evt.preventDefault();
                var ch = choice.getAttribute('data-emoji') || '';
                if (textarea) {
                    var start = typeof textarea.selectionStart === 'number'
                        ? textarea.selectionStart : textarea.value.length;
                    var end = typeof textarea.selectionEnd === 'number'
                        ? textarea.selectionEnd : start;
                    textarea.value = textarea.value.substring(0, start) + ch + textarea.value.substring(end);
                    textarea.focus();
                    try {
                        textarea.setSelectionRange(start + ch.length, start + ch.length);
                    } catch (ignore) {
                        // Older browsers without selection API.
                    }
                }
                emojiPop.hidden = true;
            });
            document.addEventListener('click', function (evt) {
                if (!emojiPop.hidden && evt.target && !emojiPop.contains(evt.target)
                        && !emojiToggle.contains(evt.target)) {
                    emojiPop.hidden = true;
                }
            });
        }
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

    /** Portal settings logo (Help Center), not the Jira project avatar. */
    function portalLogoUrl(desk) {
        if (!desk || desk.id == null) {
            return '';
        }
        return api('/rest/servicedesk/1/servicedesk/' + encodeURIComponent(desk.id) + '/avatar');
    }

    function loadProjectAvatars(desks, done) {
        var map = {};
        var fallback = {};
        var pending = 0;
        var i;
        function finishOne() {
            pending -= 1;
            if (pending <= 0) {
                done(map, fallback);
            }
        }
        for (i = 0; i < desks.length; i++) {
            (function (desk) {
                if (!desk || desk.id == null) {
                    return;
                }
                map[desk.id] = portalLogoUrl(desk);
                var projectRef = desk.projectId || desk.projectKey;
                if (!projectRef) {
                    return;
                }
                pending += 1;
                getJson(api('/rest/api/2/project/' + encodeURIComponent(projectRef)), function (status, text) {
                    if (status >= 200 && status < 300) {
                        try {
                            var project = JSON.parse(text);
                            fallback[desk.id] = (project.avatarUrls
                                && (project.avatarUrls['48x48'] || project.avatarUrls['32x32']
                                    || project.avatarUrls['24x24'])) || '';
                        } catch (e) {
                            // ignore
                        }
                    }
                    finishOne();
                });
            })(desks[i]);
        }
        if (pending === 0) {
            done(map, fallback);
        }
    }

    function loadRequestTypeGroups(deskId, cb) {
        var key = 'groups:' + deskId;
        if (state.cache[key]) {
            cb(null, state.cache[key]);
            return;
        }
        getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(deskId)
            + '/requesttypegroup?limit=100'), function (status, text) {
            if (status < 200 || status >= 300) {
                cb(null, []);
                return;
            }
            try {
                state.cache[key] = pageValues(JSON.parse(text));
                cb(null, state.cache[key]);
            } catch (e) {
                cb(null, []);
            }
        });
    }

    function typeIconByIdMap(types) {
        var map = {};
        var i;
        for (i = 0; i < (types || []).length; i++) {
            var t = types[i];
            if (!t || t.id == null) {
                continue;
            }
            var url = requestTypeIconUrl(t);
            if (url) {
                map[String(t.id)] = url;
            }
        }
        return map;
    }

    function enrichRequestsWithTypeIcons(items, done) {
        var list = items || [];
        var deskIds = [];
        var seen = {};
        var i;
        for (i = 0; i < list.length; i++) {
            var it = list[i] || {};
            var deskId = it.serviceDeskId != null ? String(it.serviceDeskId)
                : (it.serviceDesk && it.serviceDesk.id != null ? String(it.serviceDesk.id) : '');
            if (!deskId || seen[deskId]) {
                continue;
            }
            seen[deskId] = true;
            deskIds.push(deskId);
        }
        if (!deskIds.length) {
            done(list);
            return;
        }
        var pending = deskIds.length;
        var iconMaps = {};
        function finish() {
            pending -= 1;
            if (pending > 0) {
                return;
            }
            var r;
            for (r = 0; r < list.length; r++) {
                var row = list[r];
                if (!row || !row.requestType) {
                    continue;
                }
                if (requestTypeIconUrl(row.requestType)) {
                    continue;
                }
                var sd = row.serviceDeskId != null ? String(row.serviceDeskId)
                    : (row.serviceDesk && row.serviceDesk.id != null ? String(row.serviceDesk.id) : '');
                var typeId = row.requestType.id != null ? String(row.requestType.id) : '';
                var url = (iconMaps[sd] && typeId && iconMaps[sd][typeId]) || '';
                if (!url) {
                    continue;
                }
                if (!row.requestType.icon) {
                    row.requestType.icon = { _links: { iconUrls: { '48x48': url } } };
                } else {
                    row.requestType.iconUrl = url;
                }
            }
            done(list);
        }
        for (i = 0; i < deskIds.length; i++) {
            (function (id) {
                loadRequestTypes(id, function (err, types) {
                    iconMaps[id] = err ? {} : typeIconByIdMap(types);
                    finish();
                });
            })(deskIds[i]);
        }
    }

    function loadIssueAttachments(issueKey, done) {
        var index = {};
        var list = [];
        var seenFiles = {};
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
                var fileKey = String(filename).toLowerCase();
                if (!seenFiles[fileKey]) {
                    seenFiles[fileKey] = true;
                    list.push({
                        filename: filename,
                        url: src,
                        size: att.size,
                        mimeType: att.mimeType || att.mediaType || ''
                    });
                }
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
                    done(index, list);
                    return;
                }
            }
            getJson(api('/rest/api/2/issue/' + encodeURIComponent(issueKey) + '?fields=attachment'), function (status2, text2) {
                if (status2 >= 200 && status2 < 300) {
                    try {
                        var issue = JSON.parse(text2);
                        var atts = (issue.fields && issue.fields.attachment) || [];
                        var j;
                        for (j = 0; j < atts.length; j++) {
                            indexAttachment(atts[j]);
                        }
                    } catch (e2) {
                        // ignore
                    }
                }
                done(index, list);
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
                ? '<a class="cp-user cp-user-avatar-only' + (opts.nav === 'profile' ? ' cp-active' : '')
                    + '" href="#/profile" title="' + escapeHtml(userName) + '" aria-label="'
                    + escapeHtml(userName) + '" style="'
                    + escapeHtml(opts.nav === 'profile' ? activeStyle : idleStyle) + '">'
                    + avatarHtml(userAvatarUrl, userName, 'cp-avatar-nav')
                    + '</a>'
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

    function slaLookProps() {
        if (!layoutDoc || !layoutDoc.pages) {
            return null;
        }
        var name;
        for (name in layoutDoc.pages) {
            if (!Object.prototype.hasOwnProperty.call(layoutDoc.pages, name)) {
                continue;
            }
            var page = layoutDoc.pages[name];
            var els = page && page.elements;
            if (!els) {
                continue;
            }
            var i;
            for (i = 0; i < els.length; i++) {
                if (els[i] && els[i].type === 'slaBlock' && !els[i].hidden && els[i].props) {
                    return els[i].props;
                }
            }
        }
        return null;
    }

    function withSlaLook(block) {
        var props = slaLookProps();
        if (!block || !props || !props.variant) {
            return block;
        }
        var copy = cloneSlaBlock(block);
        copy.variant = props.variant;
        if (props.slaTheme) {
            copy.theme = props.slaTheme;
        }
        if (props.bannerOrder) {
            copy.bannerOrder = props.bannerOrder;
        }
        if (props.bannerSplit != null) {
            copy.bannerSplit = !!props.bannerSplit;
        }
        if (props.showBannerBrand != null) {
            copy.showBannerBrand = props.showBannerBrand !== false;
        }
        if (props.showBannerTime != null) {
            copy.showBannerTime = props.showBannerTime !== false;
        }
        if (props.showBannerBadge != null) {
            copy.showBannerBadge = props.showBannerBadge !== false;
        }
        if (props.showName != null) {
            copy.showName = props.showName !== false;
        }
        if (props.showPauseIcon != null) {
            copy.showPauseIcon = props.showPauseIcon !== false;
        }
        if (props.showBreachTime != null) {
            copy.showBreachTime = props.showBreachTime !== false;
        }
        if (props.collapsed != null) {
            copy.collapsed = !!props.collapsed;
        }
        if (props.hideWhenEmpty != null) {
            copy.hideWhenEmpty = props.hideWhenEmpty !== false;
        }
        if (props.showInList != null) {
            copy.showInList = !!props.showInList;
        }
        if (props.timeMode) {
            copy.timeMode = props.timeMode;
        }
        if (props.timeStyle) {
            copy.timeStyle = props.timeStyle;
        }
        if (props.textSource) {
            copy.textSource = props.textSource;
        }
        if (props.metricMode) {
            copy.metricMode = props.metricMode;
        }
        if (props.riskPercent != null && props.riskPercent !== '') {
            copy.riskPercent = props.riskPercent;
        }
        if (props.slaTitle) {
            copy.title = props.slaTitle;
        }
        return copy;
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

    function syncSlaFreeformLayer(host, visible) {
        if (!host || !host.closest) {
            return;
        }
        var layer = host.closest('.pf-layer[data-el-type="slaBlock"]');
        if (!layer) {
            return;
        }
        if (visible) {
            layer.style.display = '';
            layer.removeAttribute('data-sla-empty');
        } else {
            layer.style.display = 'none';
            layer.setAttribute('data-sla-empty', '1');
        }
    }

    function paintSlaHost(host, model, dense) {
        if (!host) {
            return;
        }
        if (!model || !model.enabled || !slaRenderAvailable()) {
            clear(host);
            host.style.display = 'none';
            syncSlaFreeformLayer(host, false);
            return;
        }
        var blocks = model.blocks || [];
        var i;
        clear(host);
        for (i = 0; i < blocks.length; i++) {
            var block = withSlaLook(blocks[i]);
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
                // Hide empty metric slots so projects without "time to resolution"
                // do not show blank SLA cards. Collapsed follows the checkbox.
                renderBlock = cloneSlaBlock(block, {
                    collapsed: !!block.collapsed,
                    hideWhenEmpty: block.hideWhenEmpty !== false
                });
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
        var hasContent = !!host.firstChild;
        if (!hasContent && model.metrics && model.metrics.length && blocks.length) {
            var fallback = cloneSlaBlock(withSlaLook(blocks[0]), {
                collapsed: false,
                hideWhenEmpty: false,
                metricMode: 'all',
                metricIds: []
            });
            var retry = document.createElement('div');
            if (window.PortalSlaRender.render(retry, fallback, model, {
                editor: false,
                dense: !!dense,
                embed: !dense,
                hideEmbedLabel: host.getAttribute('data-cp-sla-slot') === 'canvas'
            })) {
                while (retry.firstChild) {
                    host.appendChild(retry.firstChild);
                }
            }
            hasContent = !!host.firstChild;
        }
        host.style.display = hasContent ? '' : 'none';
        syncSlaFreeformLayer(host, hasContent);
    }

    function slaSlot(zone) {
        return '<div class="cp-sla-host" data-cp-sla-slot="' + escapeHtml(zone)
            + '" aria-live="polite"></div>';
    }

    function resolveRequestSlaHost(model) {
        // Canvas slaBlock (artboard or freeform) wins over legacy zone slots.
        var canvas = document.querySelector('.cp-sla-canvas[data-cp-sla-slot="canvas"]')
            || document.querySelector('.cp-layout-el[data-type="slaBlock"] .cp-sla-canvas')
            || document.querySelector('.pf-layer[data-el-type="slaBlock"] .cp-sla-canvas')
            || document.querySelector('.pf-layer[data-el-type="slaBlock"] .cp-sla-host[data-cp-sla-slot="canvas"]');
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
        var times = document.querySelectorAll('.cp-sla-host .psla-time[data-psla-tick],'
            + ' .cp-sla-canvas .psla-time[data-psla-tick]');
        var crossedZero = false;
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
            if (times[i].getAttribute('data-psla-abs') === '1'
                    && typeof window.PortalSlaRender.overdueMs === 'function') {
                ms = window.PortalSlaRender.overdueMs(m);
            }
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
            var isBanner = times[i].getAttribute('data-psla-format') === 'banner';
            var style = isBanner ? 'banner' : ((block && block.timeStyle) || 'precise');
            var dayHours = isBanner ? 24 : slaState.model.hoursPerDay;
            var weekDays = isBanner ? 7 : slaState.model.daysPerWeek;
            if (isBanner && ms < 0) {
                if (times[i].getAttribute('data-psla-abs') !== '1') {
                    // Went overdue between polls: hint/badge still say "within SLA" — re-fetch.
                    crossedZero = true;
                }
                ms = -ms;
            }
            var text = window.PortalSlaRender.formatDuration(
                ms,
                style,
                dayHours,
                weekDays,
                slaState.model.locale
            );
            if (times[i].getAttribute('data-psla-abs') === '1'
                    && (text.charAt(0) === '\u2212' || text.charAt(0) === '-')) {
                text = text.substring(1);
            }
            times[i].textContent = text;
        }
        if (crossedZero && slaState.issueKey && !slaState.zeroRefresh) {
            slaState.zeroRefresh = true;
            loadRequestSla(slaState.issueKey, true);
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
            if (slaState.issueKey !== issueKey) {
                slaState.zeroRefresh = false;
            }
            slaState.model = model;
            slaState.issueKey = issueKey;
            var host = resolveRequestSlaHost(model);
            paintSlaHost(host, model, false);
            reflowArtboardOverlaps();
            // Freeform: SLA height changes — push description/comments down.
            if (window.PortalForm && window.PortalForm.reflowFreeformLayers
                    && document.documentElement.getAttribute('data-pf-hold') !== '1') {
                var boards = document.querySelectorAll('.pf-free-board[data-pf-board="1"]');
                var bi;
                for (bi = 0; bi < boards.length; bi++) {
                    window.PortalForm.reflowFreeformLayers(boards[bi]);
                }
            }
            armSlaTimers(issueKey, model);
            refitPortalBoard();
            setTimeout(refitPortalBoard, 50);
            setTimeout(refitPortalBoard, 200);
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
        xhr.setRequestHeader('X-ExperimentalApi', 'opt-in');
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4) {
                cb(xhr.status, xhr.responseText || '');
            }
        };
        xhr.send();
    }

    function sendJson(method, url, body, cb, headers) {
        var xhr = new XMLHttpRequest();
        xhr.open(method, url, true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.setRequestHeader('X-ExperimentalApi', 'opt-in');
        if (headers) {
            var hk;
            for (hk in headers) {
                if (headers.hasOwnProperty(hk) && headers[hk] != null && headers[hk] !== '') {
                    xhr.setRequestHeader(hk, String(headers[hk]));
                }
            }
        }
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
        // HTML portal: keep the current card visible to avoid nav flicker / layout jump.
        if (isHtmlPortal() && root.querySelector('.pf-stage')) {
            var soft = document.getElementById('cp-soft-load');
            if (!soft) {
                soft = document.createElement('div');
                soft.id = 'cp-soft-load';
                soft.className = 'pf-soft-load';
                soft.setAttribute('aria-live', 'polite');
                document.body.appendChild(soft);
            }
            soft.textContent = message || 'Загрузка…';
            soft.classList.add('is-on');
            return;
        }
        // Layout is not on screen yet. Do not paint the legacy header
        // («Порталы» / простая шапка) while the designed portal is still loading.
        if (!layoutDoc || isHtmlPortal()) {
            document.body.classList.add('pf-body', 'cp-simple');
            document.body.classList.remove('cp-artboard');
            render('<div class="pf-stage"><p class="pf-boot-note">'
                + escapeHtml(message || 'Загрузка…') + '</p></div>');
            return;
        }
        render(shell('<div class="cp-loading">' + escapeHtml(message || 'Загрузка…') + '</div>', {
            nav: navKeyForRoute(state.route && state.route.name)
        }));
    }

    function clearSoftLoading() {
        var soft = document.getElementById('cp-soft-load') || root.querySelector('.pf-soft-load');
        if (soft) {
            soft.classList.remove('is-on');
            if (soft.parentNode && soft.id === 'cp-soft-load') {
                soft.parentNode.removeChild(soft);
            } else if (soft.parentNode) {
                soft.parentNode.removeChild(soft);
            }
        }
    }

    function fail(message) {
        clearSoftLoading();
        if (isHtmlPortal() && layoutDoc && window.PortalForm && window.PortalForm.renderMessage) {
            var route = state.route && state.route.name;
            var html = window.PortalForm.renderMessage({
                portal: portalConfig(),
                layout: layoutDoc,
                userName: userName,
                userAvatarUrl: userAvatarUrl,
                active: route === 'request' || route === 'requests' ? 'requests' : 'home',
                title: route === 'request' ? 'Заявка недоступна' : 'Не получилось открыть страницу',
                message: message || 'Ошибка',
                backHref: route === 'request' ? '#/requests' : '#/',
                backLabel: route === 'request' ? 'К моим заявкам' : 'На главную'
            });
            if (html) {
                paintHtml(html);
                refitPortalBoard();
                return;
            }
        }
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

    function blocksForField(fieldId, requestTypeId) {
        var out = [];
        var blocks = blocksOf(formConfig);
        var i;
        for (i = 0; i < blocks.length; i++) {
            if (blocks[i].customFieldId === fieldId && blocks[i].fields && blocks[i].fields.length
                    && requestTypeMatches(blocks[i], requestTypeId)) {
                out.push(blocks[i]);
            }
        }
        return out;
    }

    function requestTypeMatches(block, requestTypeId) {
        var ids = (block && block.requestTypeIds) || [];
        if (!ids.length) {
            return false;
        }
        var wanted = Number(requestTypeId);
        if (!wanted) {
            return false;
        }
        var i;
        for (i = 0; i < ids.length; i++) {
            if (Number(ids[i]) === wanted) {
                return true;
            }
        }
        return false;
    }

    /** Jira CFs created for individual questions — rendered only inside the dynamic block. */
    function ownedQuestionFieldIds() {
        var ids = {};
        var blocks = blocksOf(formConfig);
        var b;
        var f;
        for (b = 0; b < blocks.length; b++) {
            var fields = (blocks[b] && blocks[b].fields) || [];
            for (f = 0; f < fields.length; f++) {
                var id = fields[f] && fields[f].jiraFieldId;
                if (id && /^customfield_\d+$/.test(id)) {
                    ids[id] = true;
                }
            }
        }
        return ids;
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

    function flatText(value) {
        return String(value == null ? '' : value).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    }

    function afterShown(field, visible, values) {
        if (!field || !field.after || !field.after.fieldId || !trim(field.after.option)) {
            return true;
        }
        if (!visible[field.after.fieldId]) {
            return false;
        }
        var current = values[field.after.fieldId] || [];
        var option = trim(field.after.option);
        var i;
        for (i = 0; i < current.length; i++) {
            if (String(current[i]) === option) {
                return true;
            }
        }
        return false;
    }

    function conditionMatches(when, visible, values) {
        if (!when || !when.fieldId) {
            return true;
        }
        var portal = when.source === 'portal';
        if (!portal && !visible[when.fieldId]) {
            return false;
        }
        var current = values[when.fieldId] || [];
        var expected = when.values || [];
        var match = false;
        var i;
        var a;
        var b;
        if (!expected.length) {
            for (i = 0; i < current.length; i++) {
                if (portal ? flatText(current[i]) : trim(current[i])) {
                    match = true;
                }
            }
        } else {
            for (a = 0; a < current.length; a++) {
                for (b = 0; b < expected.length; b++) {
                    if (portal) {
                        if (flatText(current[a]) && flatText(current[a]) === flatText(expected[b])) {
                            match = true;
                        }
                    } else if (String(current[a]) === String(expected[b])) {
                        match = true;
                    }
                }
            }
        }
        return when.negate ? !match : match;
    }

    function conditionsHold(when, visible, values) {
        var also = when.also || [];
        var i;
        if (when.join === 'or') {
            if (conditionMatches(when, visible, values)) {
                return true;
            }
            for (i = 0; i < also.length; i++) {
                if (also[i] && also[i].fieldId && conditionMatches(also[i], visible, values)) {
                    return true;
                }
            }
            return false;
        }
        if (!conditionMatches(when, visible, values)) {
            return false;
        }
        for (i = 0; i < also.length; i++) {
            if (also[i] && also[i].fieldId && !conditionMatches(also[i], visible, values)) {
                return false;
            }
        }
        return true;
    }

    function shown(field, visible, values) {
        if (!afterShown(field, visible, values)) {
            return false;
        }
        var when = field.when;
        if (!when || !when.fieldId) {
            return true;
        }
        return conditionsHold(when, visible, values);
    }

    function portalConditions(when) {
        var out = [];
        if (!when) {
            return out;
        }
        if (when.source === 'portal' && when.fieldId) {
            out.push(when);
        }
        var also = when.also || [];
        var i;
        for (i = 0; i < also.length; i++) {
            if (also[i] && also[i].source === 'portal' && also[i].fieldId) {
                out.push(also[i]);
            }
        }
        return out;
    }

    function pushUniqueText(list, value) {
        var text = flatText(value);
        var i;
        if (!text) {
            return;
        }
        for (i = 0; i < list.length; i++) {
            if (flatText(list[i]) === text) {
                return;
            }
        }
        list.push(value);
    }

    function readPortalFieldValues(formEl, fieldId) {
        var out = [];
        if (!formEl || !fieldId) {
            return out;
        }
        var host = formEl.querySelector('.cp-field[data-field-id="' + fieldId + '"]');
        if (!host) {
            return out;
        }
        var kind = host.getAttribute('data-field-kind') || '';
        var i;
        if (kind === 'radio' || kind === 'checkboxes') {
            var inputs = host.querySelectorAll('input[type="radio"], input[type="checkbox"]');
            for (i = 0; i < inputs.length; i++) {
                if (!inputs[i].checked) {
                    continue;
                }
                if (inputs[i].value) {
                    pushUniqueText(out, inputs[i].value);
                }
                var label = inputs[i].getAttribute('data-label');
                if (label) {
                    pushUniqueText(out, label);
                }
            }
            return out;
        }
        if (kind === 'select' || kind === 'multi') {
            var select = host.querySelector('select');
            if (select) {
                if (select.multiple) {
                    for (i = 0; i < select.options.length; i++) {
                        if (select.options[i].selected && select.options[i].value) {
                            pushUniqueText(out, select.options[i].value);
                            pushUniqueText(out, select.options[i].text);
                        }
                    }
                } else if (select.value) {
                    pushUniqueText(out, select.value);
                    if (select.options[select.selectedIndex]) {
                        pushUniqueText(out, select.options[select.selectedIndex].text);
                    }
                }
            }
            var hidden = host.querySelector('input[data-dd-value="1"]');
            if (hidden && hidden.value) {
                pushUniqueText(out, hidden.value);
                var ddLabel = host.querySelector('.cp-dd-label');
                if (ddLabel) {
                    pushUniqueText(out, ddLabel.textContent);
                }
            }
            return out;
        }
        var text = host.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea');
        if (text && trim(text.value)) {
            pushUniqueText(out, trim(text.value));
        }
        return out;
    }

    function mergePortalAnswers(formEl, block, values) {
        var fields = (block && block.fields) || [];
        var i;
        var n;
        for (i = 0; i < fields.length; i++) {
            var pending = portalConditions(fields[i].when);
            for (n = 0; n < pending.length; n++) {
                var when = pending[n];
                if (values[when.fieldId] && values[when.fieldId].length) {
                    continue;
                }
                var read = readPortalFieldValues(formEl, when.fieldId);
                if (read.length) {
                    values[when.fieldId] = read;
                }
            }
        }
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
            if (block.fields[i].portalFieldId) {
                continue;
            }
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

    function choiceRowForOption(hostField, option) {
        if (!hostField || !option) {
            return null;
        }
        var choices = hostField.querySelector('.cp-choices');
        if (!choices) {
            return null;
        }
        var lines = choices.querySelectorAll('.cp-choice');
        var i;
        for (i = 0; i < lines.length; i++) {
            var input = lines[i].querySelector('input');
            if (input && String(input.value) === String(option)) {
                return lines[i];
            }
        }
        return null;
    }

    function placeDynAfter(section, fields) {
        var i;
        for (i = 0; i < (fields || []).length; i++) {
            var field = fields[i];
            if (!field || !field.after || !field.after.fieldId || !trim(field.after.option)) {
                continue;
            }
            var node = section.querySelector('[data-sdf-field="' + field.id + '"]');
            var host = section.querySelector('[data-sdf-field="' + field.after.fieldId + '"]');
            var row = choiceRowForOption(host, trim(field.after.option));
            if (!node || !row) {
                continue;
            }
            var slot = row.querySelector('.cp-dyn-under');
            if (!slot) {
                slot = document.createElement('div');
                slot.className = 'cp-dyn-under';
                row.appendChild(slot);
            }
            if (node.parentNode !== slot) {
                slot.appendChild(node);
            }
        }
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
        var formEl = section;
        while (formEl && formEl.tagName !== 'FORM') {
            formEl = formEl.parentNode;
        }
        var values = readDynValues(section, false);
        mergePortalAnswers(formEl || section, block, values);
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
        placeDynAfter(section, block.fields);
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
        if (opt.key != null) {
            return String(opt.key);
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
        return String(opt.label || opt.displayName || opt.value || opt.name || opt.id || opt.key || '');
    }

    function schemaType(field) {
        return (field.jiraSchema && field.jiraSchema.type) || 'string';
    }

    function schemaItems(field) {
        return field.jiraSchema && field.jiraSchema.items;
    }

    function schemaCustom(field) {
        return (field.jiraSchema && field.jiraSchema.custom) || '';
    }

    function schemaSystem(field) {
        return (field.jiraSchema && field.jiraSchema.system) || '';
    }

    function customEndsWith(field, suffix) {
        var custom = schemaCustom(field);
        return custom && custom.indexOf(suffix) === custom.length - suffix.length;
    }

    function isTextAreaField(field) {
        var system = schemaSystem(field);
        if (system === 'description' || system === 'environment' || field.fieldId === 'description') {
            return true;
        }
        return customEndsWith(field, ':textarea')
            || customEndsWith(field, ':readonlyfield');
    }

    function isUrlField(field) {
        return schemaType(field) === 'url' || customEndsWith(field, ':url');
    }

    function isBooleanField(field) {
        return schemaType(field) === 'boolean'
            || (customEndsWith(field, ':checkbox') && !(field.validValues && field.validValues.length));
    }

    function isCascadingField(field) {
        return schemaType(field) === 'option-with-child'
            || customEndsWith(field, ':cascadingselect');
    }

    function isRadioField(field) {
        return customEndsWith(field, ':radiobuttons');
    }

    /** Jira "Список выбора" / Select List (single) — often type=string|option */
    function isSelectListField(field) {
        return customEndsWith(field, ':select')
            || schemaType(field) === 'option'
            || schemaType(field) === 'priority'
            || schemaType(field) === 'resolution'
            || schemaType(field) === 'securitylevel'
            || schemaSystem(field) === 'priority';
    }

    function isUserField(field) {
        var type = schemaType(field);
        var items = schemaItems(field);
        return type === 'user' || type === 'userpicker'
            || customEndsWith(field, ':userpicker')
            || customEndsWith(field, ':multiuserpicker')
            || (type === 'array' && (items === 'user' || items === 'userpicker'));
    }

    function isMultiUserField(field) {
        var type = schemaType(field);
        var items = schemaItems(field);
        return customEndsWith(field, ':multiuserpicker')
            || (type === 'array' && (items === 'user' || items === 'userpicker'));
    }

    function isGroupField(field) {
        var type = schemaType(field);
        var items = schemaItems(field);
        return type === 'group' || type === 'grouppicker'
            || customEndsWith(field, ':grouppicker')
            || customEndsWith(field, ':multigrouppicker')
            || (type === 'array' && (items === 'group' || items === 'grouppicker'));
    }

    function isMultiGroupField(field) {
        var type = schemaType(field);
        var items = schemaItems(field);
        return customEndsWith(field, ':multigrouppicker')
            || (type === 'array' && (items === 'group' || items === 'grouppicker'));
    }

    function isLabelsField(field) {
        var type = schemaType(field);
        var items = schemaItems(field);
        return field.fieldId === 'labels'
            || schemaSystem(field) === 'labels'
            || customEndsWith(field, ':labels')
            || (type === 'array' && items === 'string' && !schemaCustom(field)
                && schemaSystem(field) !== 'components');
    }

    function isComponentsField(field) {
        return field.fieldId === 'components'
            || schemaSystem(field) === 'components'
            || (schemaType(field) === 'array' && schemaItems(field) === 'component');
    }

    function isVersionsField(field) {
        var system = schemaSystem(field);
        var items = schemaItems(field);
        return field.fieldId === 'versions'
            || field.fieldId === 'fixVersions'
            || field.fieldId === 'affectedVersions'
            || system === 'versions' || system === 'fixVersions' || system === 'affectedVersions'
            || (schemaType(field) === 'array' && items === 'version')
            || customEndsWith(field, ':multiversion')
            || customEndsWith(field, ':version');
    }

    function isMultiCheckboxesField(field) {
        return customEndsWith(field, ':multicheckboxes');
    }

    function isMultiSelectField(field) {
        return customEndsWith(field, ':multiselect')
            || (schemaType(field) === 'array' && schemaItems(field) === 'option'
                && !isMultiCheckboxesField(field));
    }

    function isAssetHubFieldId(fieldId) {
        if (!fieldId || !assetHubFieldIds || !assetHubFieldIds.length) {
            return false;
        }
        var i;
        for (i = 0; i < assetHubFieldIds.length; i++) {
            if (String(assetHubFieldIds[i]) === String(fieldId)) {
                return true;
            }
        }
        return false;
    }

    function isAssetHubField(field) {
        if (!field) {
            return false;
        }
        if (isAssetHubFieldId(field.fieldId)) {
            return true;
        }
        var custom = schemaCustom(field);
        if (custom.indexOf('asset-cf') >= 0
                || custom.indexOf('asset-tree') >= 0
                || custom.indexOf('assetstree') >= 0) {
            return true;
        }
        // AssetsHub is GenericTextCFType — only name-match plain string fields.
        if (hasValidValues(field) || (custom && custom.indexOf('textfield') < 0
                && custom.indexOf('textarea') < 0 && custom.indexOf('asset') < 0)) {
            return false;
        }
        var name = String(field.name || field.label || '').toLowerCase();
        return name === 'актив' || name === 'активы' || name === 'asset' || name === 'assets'
            || name.indexOf('assethub') >= 0 || name.indexOf('asset hub') >= 0;
    }

    function loadAssetHubFieldIds(done) {
        if (assetHubFieldIds) {
            if (done) {
                done(assetHubFieldIds);
            }
            return;
        }
        if (done) {
            assetHubFieldIdsWaiters.push(done);
        }
        if (assetHubFieldIdsLoading) {
            return;
        }
        assetHubFieldIdsLoading = true;
        getJson(assetHubApi('/asset-fields'), function (st, tx) {
            assetHubFieldIdsLoading = false;
            var ids = [];
            if (st >= 200 && st < 300) {
                try {
                    var body = JSON.parse(tx) || {};
                    ids = body.fields || body.values || (Array.isArray(body) ? body : []);
                } catch (e) {
                    ids = [];
                }
            }
            assetHubFieldIds = ids;
            var waiters = assetHubFieldIdsWaiters.splice(0, assetHubFieldIdsWaiters.length);
            var i;
            for (i = 0; i < waiters.length; i++) {
                waiters[i](ids);
            }
        });
    }

    function isInsightField(field) {
        var custom = schemaCustom(field);
        if (isAssetHubField(field)) {
            return false;
        }
        return custom.indexOf('insight') >= 0
            || custom.indexOf(':assets') >= 0
            || custom.indexOf('rlabs-customfield') >= 0;
    }

    function hasValidValues(field) {
        return !!(field && field.validValues && field.validValues.length);
    }

    /**
     * JSM often reports select/radio as jiraSchema.type="string".
     * Prefer custom/system/validValues over the raw type string.
     */
    function fieldKind(field) {
        if (!field) {
            return 'text';
        }
        if (field.fieldId === 'attachment' || (schemaType(field) === 'array' && schemaItems(field) === 'attachment')) {
            return 'attachment';
        }
        if (isDynamicField(field)) {
            return 'dynamic';
        }
        if (isCascadingField(field)) {
            return 'cascade';
        }
        if (isUserField(field)) {
            return isMultiUserField(field) ? 'users' : 'user';
        }
        if (isGroupField(field)) {
            return isMultiGroupField(field) ? 'groups' : 'group';
        }
        if (isAssetHubField(field)) {
            return 'assethub';
        }
        if (isInsightField(field)) {
            return 'insight';
        }
        if (isLabelsField(field)) {
            return 'labels';
        }
        if (isBooleanField(field) && !hasValidValues(field)) {
            return 'boolean';
        }
        // Choice fields — even when type is "string"
        if (isRadioField(field) && hasValidValues(field)) {
            return 'radio';
        }
        if (isMultiCheckboxesField(field) && hasValidValues(field)) {
            return 'checkboxes';
        }
        if (isComponentsField(field) || isVersionsField(field) || isMultiSelectField(field)) {
            return hasValidValues(field) ? 'multi' : 'labels';
        }
        if (isSelectListField(field) && hasValidValues(field)) {
            return 'select';
        }
        if (hasValidValues(field)) {
            // string+options without custom → select; array+options → multi
            if (schemaType(field) === 'array') {
                return 'multi';
            }
            return 'select';
        }
        if (isSelectListField(field)
                || schemaType(field) === 'status'
                || schemaType(field) === 'issuetype'
                || schemaType(field) === 'project'
                || schemaType(field) === 'version'
                || schemaType(field) === 'component'
                || customEndsWith(field, ':project')) {
            return 'select';
        }
        // Sprint / organizations without picker UI → multi text chips via labels-like input
        if (schemaItems(field) === 'json'
                || (schemaType(field) === 'array' && schemaItems(field) === 'sd-customerorganization')) {
            return hasValidValues(field) ? 'multi' : 'labels';
        }
        if (isTextAreaField(field)) {
            return 'textarea';
        }
        if (isUrlField(field)) {
            return 'url';
        }
        if (schemaType(field) === 'number' || customEndsWith(field, ':float')) {
            return 'number';
        }
        if (schemaType(field) === 'date' || customEndsWith(field, ':datepicker')) {
            return 'date';
        }
        if (schemaType(field) === 'datetime' || customEndsWith(field, ':datetime')) {
            return 'datetime';
        }
        // True free-text string / textfield / summary
        if (schemaType(field) === 'string' || schemaType(field) === 'any'
                || customEndsWith(field, ':textfield') || !schemaType(field)) {
            return 'text';
        }
        return 'text';
    }


    function renderDesignSelect(id, name, valid, required, def, multiSubmit) {
        var selectedLabel = 'Не выбрано';
        var selectedValue = '';
        var i;
        var opts = '';
        if (!required) {
            opts += '<button type="button" class="cp-dd-option' + (!def ? ' is-selected' : '')
                + '" data-value="" data-label="Не выбрано">Не выбрано</button>';
        }
        for (i = 0; i < (valid || []).length; i++) {
            var ov = optionValue(valid[i]);
            var ol = optionLabel(valid[i]);
            var sel = def && String(def) === String(ov);
            if (sel) {
                selectedValue = ov;
                selectedLabel = ol;
            }
            opts += '<button type="button" class="cp-dd-option' + (sel ? ' is-selected' : '')
                + '" data-value="' + escapeHtml(ov) + '" data-label="' + escapeHtml(ol) + '">'
                + escapeHtml(ol) + '</button>';
        }
        if (required && !selectedValue && valid && valid.length) {
            // keep placeholder until user picks
        }
        return '<div class="cp-dd" data-dd="1" data-multi-submit="' + (multiSubmit ? '1' : '0') + '">'
            + '<button type="button" class="cp-dd-toggle" id="cp-f-' + escapeHtml(id)
            + '" aria-expanded="false" aria-haspopup="listbox">'
            + '<span class="cp-dd-label' + (selectedValue ? '' : ' is-placeholder') + '">'
            + escapeHtml(selectedLabel) + '</span>'
            + '<span class="cp-dd-caret" aria-hidden="true">▾</span></button>'
            + '<div class="cp-dd-panel" role="listbox" hidden aria-label="' + escapeHtml(name) + '">'
            + opts + '</div>'
            + '<input type="hidden" name="' + escapeHtml(id) + '" value="' + escapeHtml(selectedValue)
            + '" data-dd-value="1"/></div>';
    }

    function wrapInput(innerHtml) {
        return '<div class="pf-input-wrap">' + innerHtml + '</div>';
    }

    function renderSelectOptions(valid, required, selected) {
        var html = '';
        var i;
        if (!required) {
            html += '<option value="">Не выбрано</option>';
        }
        for (i = 0; i < (valid || []).length; i++) {
            var ov = optionValue(valid[i]);
            var ol = optionLabel(valid[i]);
            html += '<option value="' + escapeHtml(ov) + '"'
                + (selected && String(selected) === String(ov) ? ' selected' : '')
                + '>' + escapeHtml(ol) + '</option>';
        }
        return html;
    }

    function defaultFieldValue(field) {
        var defaults = field.defaultValues || field.defaults || [];
        if (!defaults.length) {
            return '';
        }
        return optionValue(defaults[0]);
    }

    function renderJiraField(field) {
        if (!field || field.displayed === false) {
            return '';
        }
        var id = field.fieldId;
        var name = field.name || id;
        var required = field.required ? ' <span class="pf-required" aria-hidden="true">*</span>' : '';
        var help = field.description ? '<p class="cp-help">' + escapeHtml(field.description) + '</p>' : '';
        var kind = fieldKind(field);
        var valid = field.validValues || [];
        var def = defaultFieldValue(field);
        var html = '<div class="cp-field" data-field-id="' + escapeHtml(id)
            + '" data-field-kind="' + escapeHtml(kind) + '"'
            + (field.required ? ' data-required="1"' : '') + '>';

        if (kind === 'multi' || kind === 'checkboxes' || kind === 'radio' || kind === 'boolean' || kind === 'users'
                || kind === 'groups' || kind === 'cascade' || kind === 'dynamic') {
            html += '<div class="cp-field-label">' + escapeHtml(name) + required + '</div>';
        } else {
            html += '<label for="cp-f-' + escapeHtml(id) + '">' + escapeHtml(name) + required + '</label>';
        }

        if (kind === 'attachment') {
            html += fileDropzoneHtml('cp-f-' + id, id,
                'Можно прикрепить несколько файлов. Они загрузятся вместе с заявкой.');
        } else if (kind === 'dynamic') {
            html += '<div class="cp-dyn-host" data-dyn-mount="1"></div>';
        } else if (kind === 'cascade') {
            html += '<div class="cp-cascade" data-cascade="1">'
                + wrapInput('<select class="cp-cascade-parent" id="cp-f-' + escapeHtml(id) + '" name="'
                + escapeHtml(id) + '-parent">'
                + renderSelectOptions(valid, field.required, def)
                + '</select>')
                + wrapInput('<select class="cp-cascade-child" name="' + escapeHtml(id)
                + '-child" disabled><option value="">Сначала выберите значение</option></select>')
                + '</div>';
            html += '<script type="application/json" class="cp-cascade-data">'
                + String(JSON.stringify(valid)).replace(/</g, '\\u003c') + '</script>';
        } else if (kind === 'radio') {
            html += '<div class="cp-choices" role="radiogroup" aria-label="' + escapeHtml(name) + '">';
            var ri;
            for (ri = 0; ri < valid.length; ri++) {
                var rv = optionValue(valid[ri]);
                var rl = optionLabel(valid[ri]);
                html += '<label class="cp-choice"><input type="radio" name="' + escapeHtml(id)
                    + '" value="' + escapeHtml(rv) + '" data-label="' + escapeHtml(rl) + '"'
                    + (def && String(def) === String(rv) ? ' checked' : '') + '/>'
                    + '<span>' + escapeHtml(rl) + '</span></label>';
            }
            html += '</div>';
        } else if (kind === 'checkboxes') {
            html += '<div class="cp-choices" role="group" aria-label="' + escapeHtml(name) + '">';
            var ci;
            for (ci = 0; ci < valid.length; ci++) {
                var cv = optionValue(valid[ci]);
                var cl = optionLabel(valid[ci]);
                html += '<label class="cp-choice"><input type="checkbox" name="'
                    + escapeHtml(id) + '" value="' + escapeHtml(cv) + '" data-label="'
                    + escapeHtml(cl) + '"/><span>' + escapeHtml(cl) + '</span></label>';
            }
            html += '</div>';
        } else if (kind === 'multi') {
            if (valid.length) {
                html += renderDesignSelect(id, name, valid, field.required, def, true);
            } else {
                html += '<div class="cp-picker" data-picker="labels-multi">'
                    + wrapInput('<input id="cp-f-' + escapeHtml(id)
                    + '" class="cp-picker-input" type="text" autocomplete="off"'
                    + ' placeholder="Введите значение и Enter…"/>')
                    + '<div class="cp-picker-results" hidden></div>'
                    + '<div class="cp-picker-chips"></div></div>';
            }
        } else if (kind === 'select') {
            html += renderDesignSelect(id, name, valid, field.required, def, false);
        } else if (kind === 'assethub') {
            html += '<div class="cp-ah-picker" data-ah="1" data-field-id="' + escapeHtml(id) + '">'
                + wrapInput('<input id="cp-f-' + escapeHtml(id)
                + '" class="cp-ah-find" type="text" autocomplete="off"'
                + ' placeholder="Начните вводить название актива…"/>')
                + '<input type="hidden" name="' + escapeHtml(id) + '" value="" data-ah-value="1"/>'
                + '<div class="cp-ah-list" hidden></div>'
                + '<div class="cp-ah-card" hidden></div>'
                + '</div>'
                + '<p class="cp-help">Выберите актив из AssetsHub — появится карточка оборудования.</p>';
        } else if (kind === 'boolean') {
            html += '<label class="cp-choice"><input type="checkbox" id="cp-f-' + escapeHtml(id)
                + '" name="' + escapeHtml(id) + '" value="true"'
                + (def === 'true' || def === true ? ' checked' : '') + '/>'
                + '<span>Да</span></label>';
        } else if (kind === 'user' || kind === 'users') {
            html += '<div class="cp-picker" data-picker="' + (kind === 'users' ? 'users' : 'user') + '">'
                + wrapInput('<input id="cp-f-' + escapeHtml(id) + '" class="cp-picker-input" type="text" autocomplete="off"'
                + ' placeholder="Начните вводить имя пользователя…"/>')
                + '<div class="cp-picker-results" hidden></div>'
                + '<div class="cp-picker-chips"></div>'
                + '</div>';
        } else if (kind === 'group' || kind === 'groups') {
            html += '<div class="cp-picker" data-picker="' + (kind === 'groups' ? 'groups' : 'group') + '">'
                + wrapInput('<input id="cp-f-' + escapeHtml(id) + '" class="cp-picker-input" type="text" autocomplete="off"'
                + ' placeholder="Начните вводить название группы…"/>')
                + '<div class="cp-picker-results" hidden></div>'
                + '<div class="cp-picker-chips"></div>'
                + '</div>';
        } else if (kind === 'labels') {
            html += wrapInput('<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id)
                + '" type="text" data-labels="1" placeholder="метки через запятую"'
                + (def ? ' value="' + escapeHtml(def) + '"' : '') + '/>');
        } else if (kind === 'textarea') {
            html += wrapInput('<textarea id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id)
                + '" rows="5">' + escapeHtml(def) + '</textarea>');
        } else if (kind === 'number') {
            html += wrapInput('<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id)
                + '" type="number" step="any"'
                + (def !== '' ? ' value="' + escapeHtml(def) + '"' : '') + '/>');
        } else if (kind === 'date') {
            html += wrapInput('<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id)
                + '" type="date"'
                + (def ? ' value="' + escapeHtml(String(def).slice(0, 10)) + '"' : '') + '/>');
        } else if (kind === 'datetime') {
            var dt = def ? String(def).replace(' ', 'T').slice(0, 16) : '';
            html += wrapInput('<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id)
                + '" type="datetime-local"'
                + (dt ? ' value="' + escapeHtml(dt) + '"' : '') + '/>');
        } else if (kind === 'url') {
            html += wrapInput('<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id)
                + '" type="url" placeholder="https://…"'
                + (def ? ' value="' + escapeHtml(def) + '"' : '') + '/>');
        } else if (kind === 'insight') {
            var insightMulti = schemaType(field) === 'array'
                || (schemaCustom(field) && schemaCustom(field).indexOf('multi') >= 0);
            html += '<div class="cp-picker cp-insight-picker" data-picker="'
                + (insightMulti ? 'insight-multi' : 'insight') + '" data-field-id="'
                + escapeHtml(id) + '">'
                + wrapInput('<input id="cp-f-' + escapeHtml(id)
                + '" class="cp-picker-input" type="text" autocomplete="off"'
                + ' placeholder="Начните вводить имя или ключ объекта…"/>')
                + '<div class="cp-picker-results" hidden></div>'
                + '<div class="cp-picker-chips"></div>'
                + '</div>'
                + '<p class="cp-help">Введите имя или ключ объекта Assets и выберите из списка.</p>';
        } else {
            // string / textfield / summary — однострочная строка
            html += wrapInput('<input id="cp-f-' + escapeHtml(id) + '" name="' + escapeHtml(id)
                + '" type="text"'
                + (def ? ' value="' + escapeHtml(def) + '"' : '') + '/>');
        }

        html += help + '</div>';
        return html;
    }

    function parseCascadeData(host) {
        var node = host.querySelector('.cp-cascade-data');
        if (!node) {
            return [];
        }
        try {
            return JSON.parse(node.textContent || '[]') || [];
        } catch (e) {
            return [];
        }
    }

    function fillCascadeChild(parentSelect, childSelect, tree) {
        var parentVal = parentSelect.value;
        var i;
        var children = [];
        childSelect.innerHTML = '';
        if (!parentVal) {
            childSelect.disabled = true;
            childSelect.appendChild(new Option('Сначала выберите значение', ''));
            return;
        }
        for (i = 0; i < tree.length; i++) {
            if (String(optionValue(tree[i])) === String(parentVal)) {
                children = tree[i].children || tree[i].childOptions || [];
                break;
            }
        }
        childSelect.disabled = false;
        childSelect.appendChild(new Option('Не выбрано', ''));
        for (i = 0; i < children.length; i++) {
            childSelect.appendChild(new Option(optionLabel(children[i]), optionValue(children[i])));
        }
    }

    function wireCascade(host) {
        var parent = host.querySelector('.cp-cascade-parent');
        var child = host.querySelector('.cp-cascade-child');
        var tree = parseCascadeData(host);
        if (!parent || !child) {
            return;
        }
        fillCascadeChild(parent, child, tree);
        parent.addEventListener('change', function () {
            fillCascadeChild(parent, child, tree);
        });
    }

    function addPickerChip(chips, value, label, multi, meta) {
        if (!multi) {
            chips.innerHTML = '';
        } else {
            var existing = chips.querySelectorAll('[data-value]');
            var i;
            for (i = 0; i < existing.length; i++) {
                if (existing[i].getAttribute('data-value') === value) {
                    return;
                }
            }
        }
        var chip = document.createElement('span');
        chip.className = 'cp-picker-chip';
        chip.setAttribute('data-value', value);
        chip.setAttribute('data-label', label || value);
        if (meta && meta.key) {
            chip.setAttribute('data-key', meta.key);
        }
        if (meta && meta.id != null && meta.id !== '') {
            chip.setAttribute('data-obj-id', String(meta.id));
        }
        chip.appendChild(document.createTextNode(label || value));
        var remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'cp-picker-remove';
        remove.setAttribute('aria-label', 'Удалить');
        remove.appendChild(document.createTextNode('×'));
        remove.addEventListener('click', function () {
            if (chip.parentNode) {
                chip.parentNode.removeChild(chip);
            }
        });
        chip.appendChild(remove);
        chips.appendChild(chip);
    }

    function wireMultiSelect(host) {
        var root = host.querySelector('.cp-msel') || (host.classList && host.classList.contains('cp-msel') ? host : null);
        if (!root) {
            return;
        }
        var toggle = root.querySelector('.cp-msel-toggle');
        var panel = root.querySelector('.cp-msel-panel');
        var label = root.querySelector('.cp-msel-label');
        if (!toggle || !panel || !label) {
            return;
        }

        function syncLabel() {
            var checked = panel.querySelectorAll('input[type="checkbox"]:checked');
            if (!checked.length) {
                label.textContent = 'Выберите…';
                label.classList.add('cp-msel-placeholder');
                return;
            }
            label.classList.remove('cp-msel-placeholder');
            if (checked.length === 1) {
                label.textContent = checked[0].getAttribute('data-label') || checked[0].value;
                return;
            }
            var names = [];
            var i;
            for (i = 0; i < checked.length && i < 2; i++) {
                names.push(checked[i].getAttribute('data-label') || checked[i].value);
            }
            if (checked.length > 2) {
                label.textContent = names.join(', ') + ' +' + (checked.length - 2);
            } else {
                label.textContent = names.join(', ');
            }
        }

        function setOpen(open) {
            panel.hidden = !open;
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            root.classList.toggle('is-open', !!open);
            refitPortalBoard();
        }

        toggle.addEventListener('click', function (evt) {
            evt.preventDefault();
            setOpen(panel.hidden);
        });
        panel.addEventListener('change', syncLabel);
        document.addEventListener('click', function (evt) {
            if (!root.contains(evt.target)) {
                setOpen(false);
            }
        });
        syncLabel();
    }


    function wireDesignSelect(host) {
        var root = host.querySelector('.cp-dd') || (host.classList && host.classList.contains('cp-dd') ? host : null);
        if (!root || root.getAttribute('data-wired') === '1') {
            return;
        }
        root.setAttribute('data-wired', '1');
        var toggle = root.querySelector('.cp-dd-toggle');
        var panel = root.querySelector('.cp-dd-panel');
        var label = root.querySelector('.cp-dd-label');
        var hidden = root.querySelector('input[data-dd-value="1"]');
        if (!toggle || !panel || !label || !hidden) {
            return;
        }
        function setOpen(open) {
            panel.hidden = !open;
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            root.classList.toggle('is-open', !!open);
            refitPortalBoard();
        }
        function pick(btn) {
            var value = btn.getAttribute('data-value') || '';
            var text = btn.getAttribute('data-label') || btn.textContent || '';
            hidden.value = value;
            label.textContent = text || 'Не выбрано';
            label.classList.toggle('is-placeholder', !value);
            var opts = panel.querySelectorAll('.cp-dd-option');
            var i;
            for (i = 0; i < opts.length; i++) {
                opts[i].classList.toggle('is-selected', opts[i] === btn);
            }
            setOpen(false);
        }
        toggle.addEventListener('click', function (evt) {
            evt.preventDefault();
            setOpen(panel.hidden);
        });
        panel.addEventListener('click', function (evt) {
            var btn = evt.target.closest ? evt.target.closest('.cp-dd-option') : null;
            if (!btn) return;
            evt.preventDefault();
            pick(btn);
        });
        document.addEventListener('click', function (evt) {
            if (!root.contains(evt.target)) {
                setOpen(false);
            }
        });
    }

    function assetHubApi(path) {
        return api('/rest/asset-tree/1.0' + path);
    }

    function rememberAssetHubId(id) {
        if (!/^\d+$/.test(String(id || ''))) {
            return;
        }
        document.cookie = 'assethub-portal-asset=' + encodeURIComponent(id)
            + '; path=/; max-age=7200; SameSite=Lax';
        try {
            sessionStorage.setItem('asset-tree-portal-asset', JSON.stringify({ id: String(id) }));
        } catch (e) {}
    }

    function ensureAssetHubCss() {
        if (document.getElementById('cp-assethub-css')) {
            return;
        }
        var link = document.createElement('link');
        link.id = 'cp-assethub-css';
        link.rel = 'stylesheet';
        link.href = api('/download/resources/com.assetstree.jira.asset-tree:asset-tree-field/asset-field.css');
        document.head.appendChild(link);
    }

    var assetHubPickLayoutCache = {};

    function knownPickLayout(value) {
        var raw = String(value || '').toLowerCase();
        if (raw === 'tiles' || raw === 'tile' || raw === 'd') return 'tile';
        if (raw === 'cards' || raw === 'side' || raw === 'c') return 'side';
        if (raw === 'list' || raw === 'row' || raw === 'b') return 'row';
        if (raw === 'horizontal' || raw === 'a') return 'horizontal';
        if (raw === 'fold' || raw === 'e') return 'fold';
        return 'fold';
    }

    function knownMineLayout(value) {
        var raw = String(value || '').toLowerCase();
        if (raw === 'tiles' || raw === 'tile') return 'tiles';
        if (raw === 'cards' || raw === 'card') return 'cards';
        if (raw === 'list' || raw === 'row') return 'list';
        return 'tiles';
    }

    function loadPickLayout(projectKey, done) {
        var pk = projectKey || '';
        if (!pk) {
            done('fold');
            return;
        }
        if (assetHubPickLayoutCache[pk]) {
            done(assetHubPickLayoutCache[pk]);
            return;
        }
        getJson(assetHubApi('/projects/' + encodeURIComponent(pk) + '/portal-pick-layout'),
            function (st, tx) {
                var layout = 'fold';
                if (st >= 200 && st < 300) {
                    try {
                        var body = JSON.parse(tx) || {};
                        layout = knownPickLayout(body.layout);
                    } catch (e) {}
                }
                assetHubPickLayoutCache[pk] = layout;
                done(layout);
            });
    }

    function assetHubPhotoUrl(asset) {
        if (!asset || !asset.id) {
            return '';
        }
        if (asset.photo === false || asset.photo === 'false') {
            return '';
        }
        var stamp = asset.photoStamp || asset.updated || '';
        return assetHubApi('/portal/assets/' + encodeURIComponent(asset.id) + '/photo'
            + (stamp ? ('?v=' + encodeURIComponent(stamp)) : ''));
    }

    function assetHubMediaHtml(asset, layout) {
        var photo = assetHubPhotoUrl(asset);
        if (photo && asset.photo !== false) {
            return '<img class="asset-tree-picker-preview-photo" alt="" src="' + escapeHtml(photo) + '"/>';
        }
        var letter = String((asset && asset.name) || 'А').charAt(0).toUpperCase();
        return '<div class="asset-tree-portal-mine-icon" aria-hidden="true">' + escapeHtml(letter) + '</div>';
    }

    function assetHubLinesHtml(asset) {
        var lines = (asset && asset.lines) || [];
        if (!lines.length) {
            var bits = [];
            if (asset.typeName) bits.push({ label: 'Тип', value: asset.typeName });
            if (asset.place || asset.location) {
                bits.push({ label: 'Площадка', value: asset.place || asset.location });
            }
            lines = bits;
        }
        if (!lines.length) {
            return '';
        }
        var html = '<div class="asset-tree-picker-preview-lines">';
        var i;
        for (i = 0; i < lines.length; i++) {
            if (!lines[i] || !lines[i].value) continue;
            html += '<p class="asset-tree-picker-preview-line">'
                + '<span class="asset-tree-picker-preview-label">' + escapeHtml(lines[i].label || '') + '</span>'
                + '<span class="asset-tree-picker-preview-value">' + escapeHtml(lines[i].value || '') + '</span>'
                + '</p>';
        }
        html += '</div>';
        return html;
    }

    function assetHubStatusHtml(asset) {
        if (!asset || !asset.statusLabel) {
            return '';
        }
        var tone = asset.statusCategory ? ('cat-' + asset.statusCategory) : (asset.status || '');
        return '<span class="asset-tree-lozenge ' + escapeHtml(tone) + '">'
            + escapeHtml(asset.statusLabel) + '</span>';
    }

    function assetHubTitleHtml(asset, withStatus) {
        return '<div class="asset-tree-picker-preview-title"><strong>'
            + escapeHtml((asset && asset.name) || 'Актив') + '</strong>'
            + (asset && asset.objectKey
                ? '<span class="asset-tree-picker-preview-key">' + escapeHtml(asset.objectKey) + '</span>'
                : '')
            + (withStatus ? assetHubStatusHtml(asset) : '')
            + '</div>';
    }

    /** Match AssetsHub portal pick layouts (fold / tile / side / row / horizontal). */
    function renderAssetHubPickCardHtml(asset, layout, foldOpen) {
        if (!asset) {
            return '';
        }
        layout = knownPickLayout(layout);
        var open = !!foldOpen;
        var media = assetHubMediaHtml(asset, layout);
        var status = assetHubStatusHtml(asset);
        var lines = assetHubLinesHtml(asset);
        var place = asset.location || asset.place || '';
        var cardInner = '';

        if (layout === 'row') {
            var bits = [];
            if (asset.typeName) bits.push(asset.typeName);
            if (place) bits.push(place);
            cardInner = media + '<div class="asset-tree-picker-preview-copy">'
                + assetHubTitleHtml(asset, true)
                + (bits.length ? '<p class="asset-tree-picker-preview-sub">' + escapeHtml(bits.join(' · ')) + '</p>' : '')
                + '</div>';
        } else if (layout === 'fold') {
            cardInner = ''
                + '<div class="asset-tree-picker-preview-fold-head">'
                +   media
                +   '<div class="asset-tree-picker-preview-fold-copy">'
                +     assetHubTitleHtml(asset, false)
                +     '<div class="asset-tree-picker-preview-sub">'
                +       (place ? escapeHtml(place) : '')
                +       (place && status ? ' · ' : '')
                +       status
                +     '</div>'
                +   '</div>'
                +   '<span class="asset-tree-picker-preview-fold-toggle" data-ah-fold="1">'
                +     (open ? 'Свернуть' : 'Подробнее') + '</span>'
                + '</div>'
                + '<div class="asset-tree-picker-preview-fold-body"'
                + (open ? '' : ' style="display:none"') + '>'
                +   lines
                +   '<p class="asset-tree-picker-preview-hint">Карточка актива</p>'
                + '</div>';
        } else if (layout === 'horizontal' || layout === 'side' || layout === 'tile') {
            cardInner = media + '<div class="asset-tree-picker-preview-copy">'
                + assetHubTitleHtml(asset, false)
                + status
                + lines
                + '<p class="asset-tree-picker-preview-hint">Карточка актива</p>'
                + '</div>';
        } else {
            cardInner = media + '<div class="asset-tree-picker-preview-copy">'
                + assetHubTitleHtml(asset, false) + status + lines + '</div>';
        }

        return '<div class="asset-tree-picker-preview is-' + escapeHtml(layout)
            + (layout === 'fold' && !open ? ' is-collapsed' : '')
            + '" data-asset-id="' + escapeHtml(String(asset.id || '')) + '">'
            + '<div class="asset-tree-picker-preview-card'
            + (asset.photo ? ' has-photo' : '') + '">' + cardInner + '</div></div>';
    }

    function assetHubMineHay(card, groupKey) {
        var parts = [
            groupKey || '',
            card && card.name,
            card && card.objectKey,
            card && card.role,
            card && card.status,
            card && card.statusLabel,
            card && card.typeName,
            card && card.place
        ];
        var lines = (card && card.lines) || [];
        var i;
        for (i = 0; i < lines.length; i++) {
            if (!lines[i]) continue;
            parts.push(lines[i].label, lines[i].value);
        }
        return String(parts.join(' ')).toLowerCase();
    }

    function renderAssetHubMineCardHtml(card, groupKey) {
        if (!card) {
            return '';
        }
        var photo = assetHubPhotoUrl(card);
        var hay = assetHubMineHay(card, groupKey);
        var html = '<article class="asset-tree-portal-mine-card'
            + (photo && card.photo !== false ? ' has-photo' : '') + '" data-asset-id="'
            + escapeHtml(String(card.id || '')) + '" data-hay="' + escapeHtml(hay)
            + '" data-name="' + escapeHtml(String(card.name || '').toLowerCase())
            + '" data-place="' + escapeHtml(String(card.place || '').toLowerCase())
            + '" data-type="' + escapeHtml(String(card.typeName || '').toLowerCase())
            + '" data-status="' + escapeHtml(String(card.statusLabel || card.status || '').toLowerCase())
            + '" tabindex="0" role="button">';
        html += '<div class="asset-tree-portal-mine-icon" aria-hidden="true">'
            + escapeHtml(String(card.name || 'А').charAt(0).toUpperCase()) + '</div>';
        html += '<div class="asset-tree-portal-mine-copy"><div class="asset-tree-portal-mine-title">'
            + '<strong>' + escapeHtml(card.name || 'Актив') + '</strong>';
        if (card.showKey !== false && card.objectKey) {
            html += '<span class="asset-tree-portal-mine-key">' + escapeHtml(card.objectKey) + '</span>';
        }
        if (card.showStatus !== false && card.statusLabel) {
            var tone = card.statusCategory ? ('cat-' + card.statusCategory) : (card.status || '');
            html += '<span class="asset-tree-lozenge ' + escapeHtml(tone) + '">'
                + escapeHtml(card.statusLabel) + '</span>';
        }
        html += '</div>';
        if (card.role) {
            html += '<p class="asset-tree-portal-mine-role">' + escapeHtml(card.role) + '</p>';
        }
        var lines = card.lines || [];
        if (lines.length) {
            html += '<div class="asset-tree-portal-mine-lines">';
            var i;
            for (i = 0; i < lines.length; i++) {
                if (!lines[i] || !lines[i].value) continue;
                html += '<p class="asset-tree-portal-mine-line"><span>'
                    + escapeHtml(lines[i].label || '') + '</span>'
                    + escapeHtml(lines[i].value || '') + '</p>';
            }
            html += '</div>';
        } else {
            var meta = [];
            if (card.typeName) meta.push(card.typeName);
            if (card.place) meta.push(card.place);
            if (meta.length) {
                html += '<p class="asset-tree-portal-mine-role">' + escapeHtml(meta.join(' · ')) + '</p>';
            }
        }
        html += '</div>';
        if (photo && card.photo !== false) {
            html += '<img class="asset-tree-portal-mine-photo" alt="" src="' + escapeHtml(photo) + '"/>';
        }
        html += '</article>';
        return html;
    }

    var mineUiState = {
        query: '',
        layout: 'tiles',
        group: 'place',
        sort: 'name',
        data: null
    };

    function flattenMineAssets(data) {
        var out = [];
        var projects = (data && data.projects) || [];
        var p;
        var a;
        for (p = 0; p < projects.length; p++) {
            var group = projects[p] || {};
            var assets = group.assets || [];
            for (a = 0; a < assets.length; a++) {
                var card = assets[a] || {};
                out.push({
                    card: card,
                    projectKey: group.key || '',
                    place: card.place || group.place || group.key || 'Без площадки',
                    typeName: card.typeName || 'Без типа'
                });
            }
        }
        return out;
    }

    function sortMineItems(items, mode) {
        var key = mode || 'name';
        items.sort(function (a, b) {
            var av;
            var bv;
            if (key === 'place') {
                av = a.place || '';
                bv = b.place || '';
            } else if (key === 'type') {
                av = a.typeName || '';
                bv = b.typeName || '';
            } else if (key === 'status') {
                av = (a.card && (a.card.statusLabel || a.card.status)) || '';
                bv = (b.card && (b.card.statusLabel || b.card.status)) || '';
            } else {
                av = (a.card && a.card.name) || '';
                bv = (b.card && b.card.name) || '';
            }
            return String(av).localeCompare(String(bv), 'ru', { sensitivity: 'base' });
        });
        return items;
    }

    function groupMineItems(items, mode) {
        var map = {};
        var order = [];
        var i;
        for (i = 0; i < items.length; i++) {
            var item = items[i];
            var key;
            if (mode === 'type') {
                key = item.typeName || 'Без типа';
            } else if (mode === 'none') {
                key = '';
            } else {
                key = item.place || item.projectKey || 'Без площадки';
            }
            if (!map[key]) {
                map[key] = [];
                order.push(key);
            }
            map[key].push(item);
        }
        return { map: map, order: order };
    }

    function applyMineUiFilter(root) {
        if (!root) {
            return;
        }
        var needle = String(mineUiState.query || '').toLowerCase().trim();
        if (needle) {
            root.classList.add('is-searching');
        } else {
            root.classList.remove('is-searching');
        }
        var cards = root.querySelectorAll('.asset-tree-portal-mine-card');
        var shown = 0;
        var i;
        for (i = 0; i < cards.length; i++) {
            var hay = cards[i].getAttribute('data-hay') || '';
            var hit = !needle || hay.indexOf(needle) !== -1;
            cards[i].classList.toggle('is-hidden', !hit);
            cards[i].style.display = hit ? '' : 'none';
            if (hit) {
                shown += 1;
            }
        }
        var groups = root.querySelectorAll('.asset-tree-portal-mine-group');
        for (i = 0; i < groups.length; i++) {
            var visible = groups[i].querySelector('.asset-tree-portal-mine-card:not(.is-hidden)');
            groups[i].style.display = visible ? '' : 'none';
        }
        var empty = root.querySelector('.asset-tree-portal-mine-empty-filter');
        if (empty) {
            empty.hidden = shown > 0 || !cards.length;
        }
        var count = root.querySelector('.asset-tree-portal-mine-count');
        if (count) {
            var total = count.getAttribute('data-total') || '0';
            var label = count.getAttribute('data-label') || '';
            count.textContent = needle ? (shown + ' / ' + total) : label;
        }
    }

    function quietSelectHtml(label, value, options) {
        var html = '<label class="asset-tree-portal-mine-quiet-label"><span class="visually-hidden">'
            + escapeHtml(label) + '</span><select class="asset-tree-portal-mine-quiet" data-mine-opt="'
            + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">';
        var i;
        for (i = 0; i < options.length; i++) {
            html += '<option value="' + escapeHtml(options[i][0]) + '"'
                + (String(options[i][0]) === String(value) ? ' selected' : '') + '>'
                + escapeHtml(options[i][1]) + '</option>';
        }
        return html + '</select></label>';
    }

    function buildMineBodyHtml(data) {
        var total = data.total || 0;
        var layout = knownMineLayout(mineUiState.layout || data.layout) || 'tiles';
        mineUiState.layout = layout;
        var html = '<div class="asset-tree-portal-mine-head"><div class="asset-tree-portal-mine-titles">'
            + '<h2>' + escapeHtml(data.title || 'Мои активы') + '</h2>'
            + '<span class="asset-tree-portal-mine-count" data-total="' + escapeHtml(String(total))
            + '" data-label="' + escapeHtml(String(data.totalLabel || (total + ' позиции'))) + '">'
            + escapeHtml(String(data.totalLabel || (total + ' позиции'))) + '</span>'
            + '</div></div>';
        if (!total) {
            html += '<p class="asset-tree-portal-mine-empty">Нет оборудования, закреплённого за вами. '
                + 'Если в AssetsHub включён показ активов — назначьте оборудование пользователю.</p>';
            return html;
        }
        html += '<div class="asset-tree-portal-mine-bar">'
            + '<input type="search" class="asset-tree-portal-mine-search" placeholder="Поиск по имени, ключу или полю"'
            + ' aria-label="Поиск по своим активам" value="' + escapeHtml(mineUiState.query || '') + '"/>'
            + '<div class="asset-tree-portal-mine-quiet-row">'
            + quietSelectHtml('Вид', layout, [
                ['tiles', 'Плитка'],
                ['cards', 'Карточки'],
                ['list', 'Список']
            ])
            + quietSelectHtml('Группировка', mineUiState.group || 'place', [
                ['place', 'Площадка'],
                ['type', 'Тип'],
                ['none', 'Списком']
            ])
            + quietSelectHtml('Сортировка', mineUiState.sort || 'name', [
                ['name', 'Имя'],
                ['place', 'Площадка'],
                ['type', 'Тип'],
                ['status', 'Статус']
            ])
            + '</div></div>';
        html += '<p class="asset-tree-portal-mine-empty asset-tree-portal-mine-empty-filter" hidden>Ничего не найдено</p>';
        var items = sortMineItems(flattenMineAssets(data), mineUiState.sort || 'name');
        var grouped = groupMineItems(items, mineUiState.group || 'place');
        var g;
        for (g = 0; g < grouped.order.length; g++) {
            var key = grouped.order[g];
            var bucket = grouped.map[key] || [];
            if (!bucket.length) {
                continue;
            }
            html += '<section class="asset-tree-portal-mine-group is-' + escapeHtml(layout) + '">';
            if (key) {
                html += '<h3><strong>' + escapeHtml(key) + '</strong> '
                    + escapeHtml(String(bucket.length) + ' позиции') + '</h3>';
            }
            html += '<div class="asset-tree-portal-mine-bucket"><div class="asset-tree-portal-mine-grid">';
            var a;
            for (a = 0; a < bucket.length; a++) {
                html += renderAssetHubMineCardHtml(bucket[a].card, key);
            }
            html += '</div></div></section>';
        }
        return html;
    }

    function positionMineBelowProfile(mineEl, profileLayer) {
        if (!mineEl || !profileLayer) {
            return;
        }
        var top = profileLayer.offsetTop + profileLayer.offsetHeight + 24;
        var left = profileLayer.offsetLeft;
        var width = profileLayer.offsetWidth || 640;
        mineEl.style.position = 'absolute';
        mineEl.style.left = left + 'px';
        mineEl.style.top = top + 'px';
        mineEl.style.width = width + 'px';
        mineEl.style.zIndex = '45';
        mineEl.style.boxSizing = 'border-box';
    }

    function wireAssetHubPicker(host, projectKey) {
        if (!host) {
            return;
        }
        // wireJiraFields passes the .cp-ah-picker itself — do not look only in descendants.
        var root = host;
        if (!(host.className && (' ' + host.className + ' ').indexOf(' cp-ah-picker ') >= 0)) {
            root = host.querySelector('.cp-ah-picker');
        }
        if (!root || root.getAttribute('data-wired') === '1') {
            return;
        }
        root.setAttribute('data-wired', '1');
        var find = root.querySelector('.cp-ah-find');
        var list = root.querySelector('.cp-ah-list');
        var card = root.querySelector('.cp-ah-card');
        var hidden = root.querySelector('input[data-ah-value="1"]');
        if (!find || !list || !card || !hidden) {
            return;
        }
        ensureAssetHubCss();
        var nodes = [];
        var timer = null;
        var pickLayout = 'fold';
        var foldOpen = false;
        var lastAsset = null;
        var pk = projectKey || root.getAttribute('data-project')
            || (root.closest && root.closest('[data-project]')
                && root.closest('[data-project]').getAttribute('data-project'))
            || '';
        loadPickLayout(pk, function (layout) {
            pickLayout = layout || 'fold';
            if (lastAsset) {
                showCard(lastAsset);
            }
        });

        function showCard(asset) {
            lastAsset = asset || null;
            if (!asset) {
                card.hidden = true;
                card.innerHTML = '';
                card.className = 'cp-ah-card';
                refitPortalBoard();
                return;
            }
            card.className = 'cp-ah-card cp-ah-card-host';
            card.innerHTML = renderAssetHubPickCardHtml(asset, pickLayout, foldOpen)
                + '<button type="button" class="cp-ah-clear">Сбросить</button>';
            card.hidden = false;
            refitPortalBoard();
            var clearBtn = card.querySelector('.cp-ah-clear');
            if (clearBtn) {
                clearBtn.addEventListener('click', function () {
                    hidden.value = '';
                    find.value = '';
                    foldOpen = false;
                    showCard(null);
                    list.hidden = true;
                    refitPortalBoard();
                });
            }
            var foldBtn = card.querySelector('[data-ah-fold]');
            if (foldBtn) {
                foldBtn.addEventListener('click', function (evt) {
                    evt.preventDefault();
                    evt.stopPropagation();
                    foldOpen = !foldOpen;
                    showCard(asset);
                });
            }
        }

        function selectAsset(node) {
            if (!node || node.group) {
                return;
            }
            hidden.value = String(node.id);
            find.value = node.name || '';
            rememberAssetHubId(node.id);
            list.hidden = true;
            // enrich card
            getJson(assetHubApi('/portal/assets/' + encodeURIComponent(node.id) + '?view=pick'),
                function (st, tx) {
                    if (st >= 200 && st < 300) {
                        try {
                            showCard(JSON.parse(tx) || node);
                            return;
                        } catch (e) {}
                    }
                    showCard(node);
                });
        }

        function renderList(query) {
            var q = String(query || '').toLowerCase();
            list.innerHTML = '';
            var shown = 0;
            var i;
            for (i = 0; i < nodes.length; i++) {
                var n = nodes[i];
                if (n.group) continue;
                var blob = ((n.search || '') + ' ' + (n.name || '') + ' ' + (n.objectKey || '')
                    + ' ' + (n.typeLabel || '')).toLowerCase();
                if (q && blob.indexOf(q) < 0) continue;
                shown++;
                if (shown > 40) break;
                (function (node) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'cp-ah-item' + (String(hidden.value) === String(node.id) ? ' is-selected' : '');
                    btn.innerHTML = '<span class="cp-ah-item-name">' + escapeHtml(node.name || '') + '</span>'
                        + '<span class="cp-ah-item-meta">' + escapeHtml(
                            [node.objectKey, node.typeLabel, node.status].filter(Boolean).join(' · ')
                        ) + '</span>';
                    btn.addEventListener('click', function () {
                        selectAsset(node);
                    });
                    list.appendChild(btn);
                })(n);
            }
            if (!shown) {
                list.innerHTML = '<div class="cp-picker-empty">Ничего не найдено</div>';
            }
            list.hidden = false;
            refitPortalBoard();
        }

        function loadPicker() {
            if (!pk) {
                list.innerHTML = '<div class="cp-picker-empty">Не удалось определить проект AssetsHub</div>';
                list.hidden = false;
                refitPortalBoard();
                return;
            }
            getJson(assetHubApi('/projects/' + encodeURIComponent(pk) + '/picker'), function (st, tx) {
                if (st < 200 || st >= 300) {
                    list.innerHTML = '<div class="cp-picker-empty">AssetsHub недоступен (' + st + ')</div>';
                    list.hidden = false;
                    refitPortalBoard();
                    return;
                }
                try {
                    var body = JSON.parse(tx);
                    nodes = Array.isArray(body) ? body : (body.values || body.nodes || []);
                } catch (e) {
                    nodes = [];
                }
                renderList(find.value);
            });
        }

        find.addEventListener('focus', function () {
            if (!nodes.length) {
                loadPicker();
            } else {
                renderList(find.value);
            }
        });
        find.addEventListener('input', function () {
            if (timer) clearTimeout(timer);
            timer = setTimeout(function () {
                if (!nodes.length) loadPicker();
                else renderList(find.value);
            }, 160);
        });
        document.addEventListener('click', function (evt) {
            if (!root.contains(evt.target)) {
                if (!list.hidden) {
                    list.hidden = true;
                    refitPortalBoard();
                }
            }
        });

        // Deep-link / cookie preset
        var preset = '';
        try {
            var raw = sessionStorage.getItem('asset-tree-portal-asset');
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && parsed.id) preset = String(parsed.id);
            }
        } catch (e2) {}
        if (!preset) {
            var parts = (document.cookie || '').split(';');
            var i;
            for (i = 0; i < parts.length; i++) {
                var piece = parts[i].replace(/^\s+/, '');
                if (piece.indexOf('assethub-portal-asset=') === 0) {
                    preset = decodeURIComponent(piece.substring('assethub-portal-asset='.length));
                    break;
                }
            }
        }
        var match = /(?:\?|&)asset=(\d+)/.exec(window.location.search || '');
        if (match) preset = match[1];
        if (/^\d+$/.test(preset)) {
            hidden.value = preset;
            getJson(assetHubApi('/portal/assets/' + encodeURIComponent(preset) + '?view=pick'),
                function (st, tx) {
                    if (st >= 200 && st < 300) {
                        try {
                            var a = JSON.parse(tx);
                            find.value = a.name || preset;
                            showCard(a);
                            return;
                        } catch (e3) {}
                    }
                    find.value = preset;
                    showCard({ id: preset, name: 'Актив #' + preset });
                });
        }
    }

    function assetHubFileUrl(fileId, extra) {
        return api('/plugins/servlet/asset-tree-file?id=' + encodeURIComponent(fileId) + (extra || ''));
    }

    function assetHubPersonHtml(label, profile) {
        var who = profile && profile.displayName ? profile.displayName : '';
        var html = '<div class="asset-tree-portal-person">'
            + (label ? '<div class="asset-tree-portal-person-label">' + escapeHtml(label) + '</div>' : '');
        if (!who) {
            html += '<div class="asset-tree-portal-person-empty">Не назначен</div></div>';
            return html;
        }
        var avatar = profile.avatarUrl
            ? '<img class="asset-tree-portal-avatar" src="' + escapeHtml(profile.avatarUrl) + '" alt=""/>'
            : '<span class="asset-tree-portal-avatar">'
                + escapeHtml(String(who).charAt(0).toUpperCase()) + '</span>';
        html += '<div class="asset-tree-portal-face">' + avatar
            + '<div class="asset-tree-portal-person-text"><strong>' + escapeHtml(who) + '</strong>'
            + (profile.email ? '<span>' + escapeHtml(profile.email) + '</span>' : '')
            + '</div></div></div>';
        return html;
    }

    function assetHubSheetSize(bytes) {
        var n = Number(bytes) || 0;
        if (n < 1024) return n + ' Б';
        if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' КБ';
        return (n / (1024 * 1024)).toFixed(1) + ' МБ';
    }

    function assetHubSheetWhen(iso) {
        if (!iso) return '';
        var d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        var day = d.getDate();
        var month = d.getMonth() + 1;
        var year = d.getFullYear();
        return (day < 10 ? '0' : '') + day + '.' + (month < 10 ? '0' : '') + month + '.' + year;
    }

    function closeAssetHubPortalCard() {
        var open = document.getElementById('asset-tree-portal-dialog');
        if (!open) {
            return;
        }
        if (open._onKey) {
            document.removeEventListener('keydown', open._onKey);
        }
        if (open.parentNode) {
            open.parentNode.removeChild(open);
        }
    }

    function paintAssetHubPortalSheet(dialog, card) {
        var tone = card.statusCategory ? ('cat-' + card.statusCategory) : (card.status || '');
        var meta = '';
        if (card.objectKey) {
            meta += '<span>' + escapeHtml(card.objectKey) + '</span>';
        }
        if (card.role) {
            meta += '<span>' + escapeHtml(card.role) + '</span>';
        }
        if (card.statusLabel) {
            meta += '<span class="asset-tree-lozenge ' + escapeHtml(tone) + '">'
                + escapeHtml(card.statusLabel) + '</span>';
        }
        var iconColor = /^#[0-9a-fA-F]{3,8}$/.test(String(card.color || ''))
            ? card.color : '#5D6B82';
        var letter = String(card.name || '?').charAt(0).toUpperCase();
        var facts = '';
        var described = false;
        var lines = card.lines || [];
        var i;
        for (i = 0; i < lines.length; i++) {
            if (!lines[i] || !lines[i].value) continue;
            facts += '<div class="asset-tree-portal-fact"><span>'
                + escapeHtml(lines[i].label || '') + '</span><strong>'
                + escapeHtml(lines[i].value || '') + '</strong></div>';
            if (card.description && lines[i].value === card.description) {
                described = true;
            }
        }
        if (!facts && card.location) {
            facts = '<div class="asset-tree-portal-fact"><span>Расположение</span><strong>'
                + escapeHtml(card.location) + '</strong></div>';
        }
        var detailsInner = '';
        if (facts) {
            detailsInner += '<div class="asset-tree-portal-fields">' + facts + '</div>';
        }
        if (card.description && !described) {
            detailsInner += '<p class="asset-tree-portal-prose">' + escapeHtml(card.description) + '</p>';
        }
        var photo = assetHubPhotoUrl(card);
        var detailsHtml = '';
        if (photo && card.photo !== false) {
            detailsHtml = '<section class="asset-tree-portal-section"><h3>Детали</h3>'
                + '<div class="asset-tree-portal-detail-row">'
                + (detailsInner ? '<div class="asset-tree-portal-detail-main">' + detailsInner + '</div>' : '')
                + '<div class="asset-tree-portal-photo-frame">'
                + '<img class="asset-tree-portal-photo" alt="" src="' + escapeHtml(photo) + '"/>'
                + '</div></div></section>';
        } else if (detailsInner) {
            detailsHtml = '<section class="asset-tree-portal-section"><h3>Детали</h3>'
                + detailsInner + '</section>';
        }

        var shares = card.shares || [];
        var shareHtml = '';
        for (i = 0; i < shares.length; i++) {
            if (!shares[i]) continue;
            shareHtml += assetHubPersonHtml('', shares[i]);
        }
        if (!shareHtml) {
            shareHtml = '<div class="asset-tree-portal-person-empty">Никого нет</div>';
        }

        var files = (card.files || []).filter(function (f) { return f && !f.slot; });
        var filesHtml = '';
        if (files.length) {
            filesHtml += '<div class="asset-tree-portal-file-list">';
            for (i = 0; i < files.length; i++) {
                var file = files[i];
                var kind = String(file.fileName || '').split('.').pop().toLowerCase();
                var href = assetHubFileUrl(file.id);
                filesHtml += '<div class="asset-tree-portal-file">'
                    + '<button type="button" class="asset-tree-portal-file-icon is-'
                    + escapeHtml(kind) + '" data-ah-file="' + escapeHtml(href) + '">'
                    + escapeHtml((kind || 'file').slice(0, 4).toUpperCase()) + '</button>'
                    + '<button type="button" class="asset-tree-portal-file-name" data-ah-file="'
                    + escapeHtml(href) + '">'
                    + escapeHtml(file.fileName || 'Файл') + '</button>'
                    + (file.size ? '<span class="asset-tree-portal-file-meta">'
                        + escapeHtml(assetHubSheetSize(file.size)) + '</span>' : '')
                    + '</div>';
            }
            filesHtml += '</div>';
        } else {
            filesHtml = '<p class="asset-tree-portal-comment-empty">Вложений нет</p>';
        }

        var comments = card.comments || [];
        var commentsHtml = '<div class="asset-tree-portal-comment-feed">';
        if (!comments.length) {
            commentsHtml += '<p class="asset-tree-portal-comment-empty">Пока нет комментариев</p>';
        }
        for (i = 0; i < comments.length; i++) {
            var comment = comments[i] || {};
            var author = comment.author && comment.author.displayName
                ? comment.author.displayName : 'Участник';
            var avatar = comment.author && comment.author.avatarUrl
                ? '<img class="asset-tree-portal-avatar" src="'
                    + escapeHtml(comment.author.avatarUrl) + '" alt=""/>'
                : '<span class="asset-tree-portal-avatar">'
                    + escapeHtml(author.charAt(0).toUpperCase()) + '</span>';
            var when = assetHubSheetWhen(comment.created);
            commentsHtml += '<article class="asset-tree-portal-comment">' + avatar
                + '<div class="asset-tree-portal-comment-main">'
                + '<header class="asset-tree-portal-comment-head">'
                + '<span class="asset-tree-portal-comment-author">' + escapeHtml(author) + '</span>'
                + (when ? '<time class="asset-tree-portal-comment-time">' + escapeHtml(when) + '</time>' : '')
                + '</header>'
                + '<div class="asset-tree-portal-comment-body">'
                + escapeHtml(String(comment.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || '—')
                + '</div></div></article>';
        }
        commentsHtml += '</div>';

        dialog.className = 'asset-tree-portal-sheet';
        dialog.innerHTML = ''
            + '<div class="asset-tree-portal-sheet-head">'
            +   '<span class="asset-tree-portal-mine-icon" aria-hidden="true" style="background:'
            +     escapeHtml(iconColor) + '">' + escapeHtml(letter) + '</span>'
            +   '<div class="asset-tree-portal-sheet-titles">'
            +     '<h2>' + escapeHtml(card.name || 'Оборудование') + '</h2>'
            +     (meta ? '<div class="asset-tree-portal-sheet-meta">' + meta + '</div>' : '')
            +   '</div>'
            +   '<div class="asset-tree-portal-head-actions">'
            +     '<button type="button" class="asset-tree-portal-send" data-ah-create="1">Создать заявку</button>'
            +     '<p class="asset-tree-portal-request-help" hidden></p>'
            +   '</div>'
            +   '<button type="button" class="asset-tree-portal-close" aria-label="Закрыть" data-ah-close="1">'
            +     '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
            +   '</button>'
            + '</div>'
            + '<div class="asset-tree-portal-sheet-body">'
            +   detailsHtml
            +   '<section class="asset-tree-portal-section"><h3>Люди</h3>'
            +     '<div class="asset-tree-portal-people-grid">'
            +       assetHubPersonHtml('МОЛ', card.custodian)
            +       assetHubPersonHtml('Кому выдано', card.issued)
            +     '</div>'
            +     '<div class="asset-tree-portal-person">'
            +       '<div class="asset-tree-portal-person-label">Общий доступ</div>'
            +       shareHtml
            +     '</div>'
            +   '</section>'
            +   '<section class="asset-tree-portal-section is-files"><h3>Вложения</h3>'
            +     filesHtml
            +   '</section>'
            +   '<section class="asset-tree-portal-section is-comments"><h3>Комментарии</h3>'
            +     commentsHtml
            +   '</section>'
            + '</div>';

        var createBtn = dialog.querySelector('[data-ah-create]');
        if (createBtn) {
            createBtn.onclick = function () {
                var id = String(card.id || '');
                if (!id) return;
                rememberAssetHubId(id);
                sendJson('POST', assetHubApi('/portal/assets/' + encodeURIComponent(id) + '/intent'),
                    {}, function () {
                        closeAssetHubPortalCard();
                        window.location.hash = '#/';
                    });
            };
        }
        var closeBtn = dialog.querySelector('[data-ah-close]');
        if (closeBtn) {
            closeBtn.onclick = function () {
                closeAssetHubPortalCard();
            };
        }
        var fileBtns = dialog.querySelectorAll('[data-ah-file]');
        var fi;
        for (fi = 0; fi < fileBtns.length; fi++) {
            (function (btn) {
                btn.onclick = function () {
                    var href = btn.getAttribute('data-ah-file');
                    if (href) {
                        window.open(href, '_blank', 'noopener');
                    }
                };
            })(fileBtns[fi]);
        }
    }

    function openAssetHubPortalCard(id) {
        if (!id) {
            return;
        }
        ensureAssetHubCss();
        closeAssetHubPortalCard();
        var overlay = document.createElement('div');
        overlay.className = 'asset-tree-portal-dialog';
        overlay.id = 'asset-tree-portal-dialog';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        var dialog = document.createElement('div');
        dialog.className = 'asset-tree-portal-sheet';
        dialog.innerHTML = '<p class="asset-tree-portal-loading">Загрузка карточки…</p>';
        overlay.appendChild(dialog);
        overlay.addEventListener('click', function (evt) {
            if (evt.target === overlay) {
                closeAssetHubPortalCard();
            }
        });
        function onKey(evt) {
            if (evt.key === 'Escape' || evt.keyCode === 27) {
                closeAssetHubPortalCard();
            }
        }
        overlay._onKey = onKey;
        document.addEventListener('keydown', onKey);
        document.body.appendChild(overlay);
        getJson(assetHubApi('/portal/assets/' + encodeURIComponent(id)), function (st, tx) {
            if (st < 200 || st >= 300) {
                dialog.innerHTML = '<p class="asset-tree-portal-loading">Карточка недоступна</p>';
                return;
            }
            var card = {};
            try {
                card = JSON.parse(tx) || {};
            } catch (e) {
                card = {};
            }
            if (!card.id) {
                dialog.innerHTML = '<p class="asset-tree-portal-loading">Карточка недоступна</p>';
                return;
            }
            paintAssetHubPortalSheet(dialog, card);
        });
    }

    function paintAssetHubMine() {
        // Place assets BELOW the profile identity card — not inside the FIO/login row.
        var board = document.querySelector('.pf-free-board');
        var profileLayer = document.querySelector('.pf-layer[data-el-type="profileCard"]');
        var profileBox = document.querySelector('.pf-layer[data-el-type="profileCard"] .pf-profile')
            || document.querySelector('.pf-profile')
            || document.querySelector('.cp-profile');
        var host = board || profileBox || document.getElementById('cp-app');
        if (!host) {
            return;
        }
        var existing = document.getElementById('asset-tree-portal-mine')
            || document.getElementById('cp-ah-mine');
        ensureAssetHubCss();

        function mountMine(el) {
            if (profileLayer && profileLayer.parentNode) {
                if (el.parentNode !== profileLayer.parentNode) {
                    profileLayer.parentNode.insertBefore(el, profileLayer.nextSibling);
                }
                positionMineBelowProfile(el, profileLayer);
            } else if (profileBox && profileBox.parentNode === host) {
                // Legacy non-freeform: append after profile, outside identity row.
                if (el.parentNode !== host) {
                    host.appendChild(el);
                }
            } else if (el.parentNode !== host) {
                host.appendChild(el);
            }
        }

        function openMineCard(id) {
            if (!id) return;
            rememberAssetHubId(id);
            openAssetHubPortalCard(id);
        }

        function wireMineUi(root) {
            var search = root.querySelector('.asset-tree-portal-mine-search');
            if (search) {
                search.addEventListener('input', function () {
                    mineUiState.query = search.value || '';
                    applyMineUiFilter(root);
                });
                search.addEventListener('keydown', function (evt) {
                    if (evt.key === 'Enter' || evt.keyCode === 13) {
                        evt.preventDefault();
                        evt.stopPropagation();
                    }
                });
            }
            var selects = root.querySelectorAll('select.asset-tree-portal-mine-quiet');
            var s;
            for (s = 0; s < selects.length; s++) {
                selects[s].addEventListener('change', function (evt) {
                    var sel = evt.target;
                    var label = sel.getAttribute('data-mine-opt') || '';
                    var value = sel.value;
                    if (label === 'Вид') {
                        mineUiState.layout = knownMineLayout(value) || 'tiles';
                    } else if (label === 'Группировка') {
                        mineUiState.group = value || 'place';
                    } else if (label === 'Сортировка') {
                        mineUiState.sort = value || 'name';
                    }
                    if (mineUiState.data) {
                        root.className = 'asset-tree-portal-mine cp-ah-mine-block is-'
                            + escapeHtml(mineUiState.layout);
                        root.innerHTML = buildMineBodyHtml(mineUiState.data);
                        wireMineUi(root);
                        applyMineUiFilter(root);
                        if (profileLayer) {
                            positionMineBelowProfile(root, profileLayer);
                        }
                        refitPortalBoard();
                    }
                });
            }
            root.onclick = function (evt) {
                var btn = evt.target.closest
                    ? evt.target.closest('.asset-tree-portal-mine-card')
                    : null;
                if (!btn) return;
                openMineCard(btn.getAttribute('data-asset-id'));
            };
            root.onkeydown = function (evt) {
                if (evt.key !== 'Enter' && evt.keyCode !== 13) return;
                var btn = evt.target.closest
                    ? evt.target.closest('.asset-tree-portal-mine-card')
                    : null;
                if (!btn) return;
                evt.preventDefault();
                openMineCard(btn.getAttribute('data-asset-id'));
            };
            applyMineUiFilter(root);
        }

        getJson(assetHubApi('/portal/mine'), function (st, tx) {
            if (st < 200 || st >= 300) {
                if (existing && existing.parentNode && (st === 404 || st === 401 || st === 403)) {
                    existing.parentNode.removeChild(existing);
                    refitPortalBoard();
                    return;
                }
                if (st === 404 || st === 401 || st === 403) {
                    return;
                }
                if (!existing) {
                    existing = document.createElement('section');
                    existing.id = 'asset-tree-portal-mine';
                }
                mountMine(existing);
                existing.className = 'asset-tree-portal-mine cp-ah-mine-block';
                existing.innerHTML = '<div class="asset-tree-portal-mine-head"><div class="asset-tree-portal-mine-titles">'
                    + '<h2>Мои активы</h2></div></div>'
                    + '<p class="asset-tree-portal-mine-empty">Не удалось загрузить активы ('
                    + escapeHtml(String(st)) + ')</p>';
                refitPortalBoard();
                return;
            }
            var data = {};
            try {
                data = JSON.parse(tx) || {};
            } catch (e) {
                data = {};
            }
            mineUiState.data = data;
            if (!mineUiState.layout) {
                mineUiState.layout = knownMineLayout(data.layout) || 'tiles';
            } else {
                mineUiState.layout = knownMineLayout(mineUiState.layout) || 'tiles';
            }
            if (!existing) {
                existing = document.createElement('section');
                existing.id = 'asset-tree-portal-mine';
            }
            mountMine(existing);
            existing.className = 'asset-tree-portal-mine cp-ah-mine-block is-'
                + escapeHtml(mineUiState.layout);
            existing.innerHTML = buildMineBodyHtml(data);
            wireMineUi(existing);
            if (profileLayer) {
                positionMineBelowProfile(existing, profileLayer);
                setTimeout(function () {
                    positionMineBelowProfile(existing, profileLayer);
                    refitPortalBoard();
                }, 50);
            }
            refitPortalBoard();
        });
    }

    function wirePicker(host) {
        var mode = host.getAttribute('data-picker') || 'user';
        var input = host.querySelector('.cp-picker-input');
        var results = host.querySelector('.cp-picker-results');
        var chips = host.querySelector('.cp-picker-chips');
        if (!input || !results || !chips) {
            return;
        }
        var multi = mode === 'users' || mode === 'groups'
            || mode === 'insight-multi' || mode === 'labels-multi';
        var insightMode = mode === 'insight' || mode === 'insight-multi';
        var labelsMode = mode === 'labels-multi';
        var fieldId = host.getAttribute('data-field-id') || '';
        var timer = null;
        var seq = 0;

        function hideResults() {
            results.hidden = true;
            results.innerHTML = '';
        }

        function mapUsers(list) {
            return (list || []).map(function (u) {
                return {
                    value: u.name || u.key || '',
                    label: (u.displayName || u.name || '')
                        + (u.emailAddress ? ' (' + u.emailAddress + ')' : '')
                };
            }).filter(function (x) { return x.value; });
        }

        function mapInsightObjects(list) {
            return (list || []).map(function (o) {
                var key = o.objectKey || o.key || '';
                var id = o.id != null ? o.id : (o.objectId != null ? o.objectId : '');
                var name = o.label || o.name || o.objectAttributeValues
                    || key || String(id);
                if (typeof name !== 'string') {
                    name = key || String(id);
                }
                var value = key || String(id);
                return {
                    value: value,
                    label: name + (key && name !== key ? ' (' + key + ')' : ''),
                    key: key,
                    id: id
                };
            }).filter(function (x) { return x.value; });
        }

        function showUsers(query, done) {
            getJson(api('/rest/api/2/user/picker?query=' + encodeURIComponent(query) + '&maxResults=8'),
                function (status, text) {
                    if (status >= 200 && status < 300) {
                        var body = {};
                        try {
                            body = JSON.parse(text) || {};
                        } catch (e) {
                            body = {};
                        }
                        if (body.users && body.users.length) {
                            done(mapUsers(body.users));
                            return;
                        }
                    }
                    getJson(api('/rest/api/2/user/search?username=' + encodeURIComponent(query) + '&maxResults=8'),
                        function (st2, tx2) {
                            var list = [];
                            if (st2 >= 200 && st2 < 300) {
                                try {
                                    list = JSON.parse(tx2) || [];
                                } catch (e2) {
                                    list = [];
                                }
                            }
                            done(mapUsers(list));
                        });
                });
        }

        function showGroups(query, done) {
            getJson(api('/rest/api/2/groups/picker?query=' + encodeURIComponent(query) + '&maxResults=8'),
                function (status, text) {
                    var groups = [];
                    if (status >= 200 && status < 300) {
                        try {
                            var body = JSON.parse(text) || {};
                            groups = body.groups || [];
                        } catch (e) {
                            groups = [];
                        }
                    }
                    done(groups.map(function (g) {
                        return { value: g.name || g, label: g.name || String(g) };
                    }).filter(function (x) { return x.value; }));
                });
        }

        function parseInsightResponse(text) {
            var body = {};
            try {
                body = JSON.parse(text) || {};
            } catch (e) {
                return [];
            }
            if (Array.isArray(body)) {
                return mapInsightObjects(body);
            }
            if (body.objects) {
                return mapInsightObjects(body.objects);
            }
            if (body.objectEntries) {
                return mapInsightObjects(body.objectEntries);
            }
            if (body.values) {
                return mapInsightObjects(body.values);
            }
            return [];
        }

        function showInsight(query, done) {
            var cfMatch = String(fieldId || '').match(/(\d+)/);
            var cfId = cfMatch ? cfMatch[1] : '';
            var safe = String(query).replace(/"/g, '');
            var urls = [];
            urls.push('/rest/dynamic-fields/1.0/insight/search?query='
                + encodeURIComponent(query)
                + (cfId ? '&fieldId=' + encodeURIComponent(cfId) : '')
                + '&max=12');
            if (cfId) {
                urls.push('/rest/insight/1.0/customfield/' + cfId + '/objects?query='
                    + encodeURIComponent(query) + '&maxResults=12');
                urls.push('/rest/assets/1.0/customfield/' + cfId + '/objects?query='
                    + encodeURIComponent(query) + '&maxResults=12');
                urls.push('/rest/insight/1.0/customfield/' + cfId + '/object?query='
                    + encodeURIComponent(query));
            }
            urls.push('/rest/insight/1.0/object/picker?query=' + encodeURIComponent(query)
                + '&maxObjects=12');
            urls.push('/rest/assets/1.0/object/picker?query=' + encodeURIComponent(query)
                + '&maxObjects=12');
            urls.push('/rest/insight/1.0/aql/objects?aql='
                + encodeURIComponent('Name LIKE "*' + safe + '*" OR Label LIKE "*' + safe + '*" OR Name LIKE "' + safe + '" OR Label LIKE "' + safe
                    + '" OR Key = "' + safe + '"')
                + '&resultPerPage=12&includeAttributes=false');
            urls.push('/rest/insight/1.0/iql/objects?iql='
                + encodeURIComponent('Name LIKE "*' + safe + '*" OR Label LIKE "*' + safe + '*" OR Name LIKE "' + safe + '" OR Label LIKE "' + safe
                    + '" OR Key = "' + safe + '" OR objectKey = "' + safe + '"')
                + '&resultPerPage=12&includeAttributes=false');
            urls.push('/rest/assets/1.0/aql/objects?aql='
                + encodeURIComponent('Name LIKE "*' + safe + '*" OR Label LIKE "*' + safe + '*" OR Name LIKE "' + safe + '" OR Label LIKE "' + safe
                    + '" OR Key = "' + safe + '"')
                + '&resultPerPage=12&includeAttributes=false');
            urls.push('/rest/assets/1.0/iql/objects?iql='
                + encodeURIComponent('Name LIKE "*' + safe + '*" OR Label LIKE "*' + safe + '*" OR Name LIKE "' + safe + '" OR Label LIKE "' + safe
                    + '" OR Key = "' + safe + '" OR objectKey = "' + safe + '"')
                + '&resultPerPage=12&includeAttributes=false');

            function tryNext(idx) {
                if (idx >= urls.length) {
                    done([]);
                    return;
                }
                getJson(api(urls[idx]), function (status, text) {
                    if (status >= 200 && status < 300) {
                        var items = parseInsightResponse(text);
                        if (items.length) {
                            done(items);
                            return;
                        }
                    }
                    tryNext(idx + 1);
                });
            }
            tryNext(0);
        }

        function renderItems(items) {
            results.innerHTML = '';
            var list = items || [];
            if (!list.length && insightMode) {
                var typed = trim(input.value);
                if (typed) {
                    list = [{
                        value: typed,
                        label: 'Выбрать «' + typed + '»',
                        key: typed,
                        id: ''
                    }];
                }
            }
            if (!list.length) {
                var empty = document.createElement('div');
                empty.className = 'cp-picker-empty';
                empty.textContent = 'Ничего не найдено';
                results.appendChild(empty);
                results.hidden = false;
                return;
            }
            var i;
            for (i = 0; i < list.length; i++) {
                (function (item) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'cp-picker-option';
                    btn.appendChild(document.createTextNode(item.label));
                    btn.addEventListener('click', function () {
                        addPickerChip(chips, item.value, item.label.replace(/^Выбрать «|»$/g, ''), multi, {
                            key: item.key || item.value,
                            id: item.id
                        });
                        input.value = '';
                        hideResults();
                        input.focus();
                    });
                    results.appendChild(btn);
                })(list[i]);
            }
            results.hidden = false;
        }

        function search(query) {
            var my = ++seq;
            var runner;
            if (insightMode) {
                runner = showInsight;
            } else if (mode === 'group' || mode === 'groups') {
                runner = showGroups;
            } else {
                runner = showUsers;
            }
            runner(query, function (items) {
                if (my !== seq) {
                    return;
                }
                renderItems(items);
            });
        }

        input.addEventListener('input', function () {
            var q = trim(input.value);
            if (timer) {
                clearTimeout(timer);
            }
            if (labelsMode) {
                hideResults();
                return;
            }
            if (q.length < 1 && insightMode) {
                hideResults();
                return;
            }
            if (q.length < 2 && !insightMode) {
                hideResults();
                return;
            }
            timer = setTimeout(function () {
                search(q);
            }, 220);
        });
        input.addEventListener('keydown', function (evt) {
            if (evt.key === 'Escape') {
                hideResults();
                return;
            }
            if (labelsMode && (evt.key === 'Enter' || evt.key === ',')) {
                evt.preventDefault();
                var raw = trim(input.value).replace(/,$/, '');
                if (raw) {
                    addPickerChip(chips, raw, raw, true);
                    input.value = '';
                }
                hideResults();
                return;
            }
            if (insightMode && evt.key === 'Enter') {
                evt.preventDefault();
                var typed = trim(input.value);
                if (typed) {
                    addPickerChip(chips, typed, typed, multi, { key: typed });
                    input.value = '';
                }
                hideResults();
            }
        });
        document.addEventListener('click', function (evt) {
            if (!host.contains(evt.target)) {
                hideResults();
            }
        });
    }

    function wireJiraFields(formEl, opts) {
        if (!formEl) {
            return;
        }
        opts = opts || {};
        var cascadeFields = formEl.querySelectorAll('.cp-field[data-field-kind="cascade"]');
        var i;
        for (i = 0; i < cascadeFields.length; i++) {
            wireCascade(cascadeFields[i]);
        }
        var dds = formEl.querySelectorAll('.cp-dd');
        for (i = 0; i < dds.length; i++) {
            wireDesignSelect(dds[i]);
        }
        var msels = formEl.querySelectorAll('.cp-msel');
        for (i = 0; i < msels.length; i++) {
            wireMultiSelect(msels[i]);
        }
        var pickers = formEl.querySelectorAll('.cp-picker');
        for (i = 0; i < pickers.length; i++) {
            wirePicker(pickers[i]);
        }
        var ahs = formEl.querySelectorAll('.cp-ah-picker');
        for (i = 0; i < ahs.length; i++) {
            if (opts.projectKey) {
                ahs[i].setAttribute('data-project', opts.projectKey);
            }
            wireAssetHubPicker(ahs[i], opts.projectKey || ahs[i].getAttribute('data-project') || '');
        }
        refitPortalBoard();
    }

    function readPickerValues(host, multi) {
        var chips = host.querySelectorAll('.cp-picker-chip[data-value]');
        var out = [];
        var i;
        for (i = 0; i < chips.length; i++) {
            out.push({ name: chips[i].getAttribute('data-value') });
        }
        if (!out.length) {
            return null;
        }
        return multi ? out : out[0];
    }

    function readInsightValues(host, multi) {
        var chips = host.querySelectorAll('.cp-picker-chip[data-value]');
        var out = [];
        var i;
        for (i = 0; i < chips.length; i++) {
            var chip = chips[i];
            var key = chip.getAttribute('data-key') || chip.getAttribute('data-value');
            var objId = chip.getAttribute('data-obj-id');
            var item = {};
            if (key) {
                item.key = key;
            }
            if (objId) {
                item.id = objId;
            }
            if (!item.key && !item.id) {
                continue;
            }
            out.push(item);
        }
        if (!out.length) {
            return null;
        }
        // Insight CF accepts array for both single and multi object fields.
        return multi ? out : out;
    }

    function readChipOptionValues(host) {
        var chips = host.querySelectorAll('.cp-picker-chip[data-value]');
        var out = [];
        var i;
        for (i = 0; i < chips.length; i++) {
            out.push({
                id: chips[i].getAttribute('data-value'),
                value: chips[i].getAttribute('data-label') || chips[i].getAttribute('data-value')
            });
        }
        return out;
    }

    function readJiraValues(formEl) {
        var values = {};
        var fields = formEl.querySelectorAll('.cp-field[data-field-id]');
        var i;
        for (i = 0; i < fields.length; i++) {
            var host = fields[i];
            var id = host.getAttribute('data-field-id');
            var kind = host.getAttribute('data-field-kind') || '';
            if (!id || kind === 'attachment' || kind === 'dynamic') {
                continue;
            }

            if (kind === 'cascade') {
                var parent = host.querySelector('.cp-cascade-parent');
                var child = host.querySelector('.cp-cascade-child');
                if (parent && parent.value) {
                    var cascade = { id: parent.value };
                    if (child && child.value) {
                        cascade.child = { id: child.value };
                    }
                    values[id] = cascade;
                }
                continue;
            }

            if (kind === 'user' || kind === 'users' || kind === 'group' || kind === 'groups') {
                var picker = host.querySelector('.cp-picker');
                if (picker) {
                    var picked = readPickerValues(picker, kind === 'users' || kind === 'groups');
                    if (picked) {
                        values[id] = picked;
                    }
                }
                continue;
            }

            if (kind === 'boolean') {
                var bool = host.querySelector('input[type="checkbox"]');
                values[id] = !!(bool && bool.checked);
                continue;
            }

            if (kind === 'radio') {
                var radio = host.querySelector('input[type="radio"]:checked');
                if (radio && radio.value) {
                    values[id] = {
                        id: radio.value,
                        value: radio.getAttribute('data-label') || radio.value
                    };
                }
                continue;
            }

            if (kind === 'insight') {
                var insightPicker = host.querySelector('.cp-picker');
                if (insightPicker) {
                    var insightMulti = (insightPicker.getAttribute('data-picker') || '') === 'insight-multi';
                    var insightVal = readInsightValues(insightPicker, insightMulti);
                    if (!insightVal) {
                        var typedInsight = insightPicker.querySelector('.cp-picker-input');
                        var typedVal = typedInsight ? trim(typedInsight.value) : '';
                        if (typedVal) {
                            insightVal = [{ key: typedVal }];
                        }
                    }
                    if (insightVal) {
                        values[id] = insightVal;
                    }
                }
                continue;
            }

            if (kind === 'checkboxes') {
                var checks = host.querySelectorAll('.cp-choices input[type="checkbox"]');
                var listCb = [];
                var c;
                for (c = 0; c < checks.length; c++) {
                    if (checks[c].checked && checks[c].value) {
                        listCb.push({
                            id: checks[c].value,
                            value: checks[c].getAttribute('data-label') || checks[c].value
                        });
                    }
                }
                if (listCb.length) {
                    values[id] = listCb;
                }
                continue;
            }

            if (kind === 'assethub') {
                var ahHidden = host.querySelector('input[data-ah-value="1"]');
                if (ahHidden && /^\d+$/.test(ahHidden.value || '')) {
                    values[id] = ahHidden.value;
                    rememberAssetHubId(ahHidden.value);
                }
                continue;
            }

            if (kind === 'multi') {
                var ddMulti = host.querySelector('.cp-dd input[data-dd-value="1"]');
                if (ddMulti && ddMulti.value) {
                    var ddLabel = host.querySelector('.cp-dd-label');
                    values[id] = [{
                        id: ddMulti.value,
                        value: ddLabel ? trim(ddLabel.textContent || '') : ddMulti.value
                    }];
                } else {
                    var chipPicker = host.querySelector('.cp-picker');
                    if (chipPicker) {
                        var chipList = readChipOptionValues(chipPicker);
                        if (chipList.length) {
                            values[id] = chipList;
                        }
                    }
                }
                continue;
            }

            if (kind === 'select') {
                var dd = host.querySelector('.cp-dd input[data-dd-value="1"]');
                if (dd && dd.value) {
                    var ddl = host.querySelector('.cp-dd-label');
                    values[id] = {
                        id: dd.value,
                        value: ddl ? trim(ddl.textContent || '') : dd.value
                    };
                } else {
                    var select = host.querySelector('select');
                    if (select && select.value) {
                        values[id] = {
                            id: select.value,
                            value: select.options[select.selectedIndex]
                                ? select.options[select.selectedIndex].text
                                : select.value
                        };
                    }
                }
                continue;
            }

            if (kind === 'labels') {
                var labelsInput = host.querySelector('input[data-labels="1"]');
                if (labelsInput && trim(labelsInput.value)) {
                    values[id] = trim(labelsInput.value).split(/\s*,\s*/).filter(Boolean);
                }
                continue;
            }

            var area = host.querySelector('textarea');
            if (area && trim(area.value)) {
                values[id] = trim(area.value);
                continue;
            }
            var input = host.querySelector('input:not([type="checkbox"]):not([type="radio"]):not([type="file"])');
            if (input && trim(input.value)) {
                if (kind === 'number' || input.type === 'number') {
                    values[id] = Number(input.value);
                } else if (kind === 'datetime' || input.type === 'datetime-local') {
                    // Jira datetime often wants "yyyy-MM-dd'T'HH:mm:ss.SSSZ" — send local ISO-ish.
                    values[id] = trim(input.value).length === 16
                        ? trim(input.value) + ':00.000+0000'
                        : trim(input.value);
                } else {
                    values[id] = trim(input.value);
                }
            }
        }
        return values;
    }

    function collectAttachmentFiles(formEl) {
        var input = (formEl && formEl.querySelector)
            ? formEl.querySelector('input.cp-file[type="file"], input[name="attachment"][type="file"]')
            : null;
        if (!input) {
            input = document.getElementById('cp-comment-files');
        }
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

    function normSearch(value) {
        return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
    }

    function wireHomeSearch(projects) {
        var input = document.querySelector('.pf-home-search');
        var hits = document.querySelector('.pf-home-search-hits');
        var grid = document.querySelector('.pf-layer[data-el-type="projectList"] .pf-free-host')
            || document.querySelector('.pf-tile-grid');
        if (!input || !grid || input.getAttribute('data-wired') === '1') {
            return;
        }
        input.setAttribute('data-wired', '1');
        var tiles = grid.querySelectorAll('.pf-tile');
        var i;
        for (i = 0; i < tiles.length; i++) {
            var title = tiles[i].querySelector('strong');
            var lead = tiles[i].querySelector('span');
            var hay = normSearch(
                (title ? title.textContent : '') + ' '
                + (lead ? lead.textContent : '') + ' '
                + ((projects && projects[i] && (projects[i].projectKey || projects[i].name)) || '')
            );
            tiles[i].setAttribute('data-hay', hay);
        }
        var requestCache = null;
        var requestLoading = false;

        function renderRequestHits(query, values) {
            if (!hits) {
                return;
            }
            if (!query) {
                hits.hidden = true;
                hits.innerHTML = '';
                return;
            }
            var rows = '';
            var n = 0;
            var r;
            for (r = 0; r < (values || []).length && n < 8; r++) {
                var it = values[r] || {};
                var key = it.issueKey || it.key || '';
                var summary = requestTitle(it, key);
                var status = (it.currentStatus && it.currentStatus.status) || '';
                var typeName = (it.requestType && it.requestType.name) || '';
                var hay = normSearch(key + ' ' + summary + ' ' + status + ' ' + typeName);
                if (hay.indexOf(query) < 0) {
                    continue;
                }
                var iconUrl = '';
                if (window.PortalForm && window.PortalForm.requestItemIcon) {
                    iconUrl = window.PortalForm.requestItemIcon(it);
                } else {
                    iconUrl = requestTypeIconUrl(it.requestType);
                }
                var icon = iconUrl
                    ? '<img class="pf-list-icon" src="' + escapeHtml(iconUrl) + '" alt=""/>'
                    : '<div class="pf-list-icon pf-tile-fallback" aria-hidden="true">'
                        + escapeHtml((typeName || summary || '?').charAt(0)) + '</div>';
                rows += '<a class="pf-list-row" href="#/request/' + encodeURIComponent(key) + '">'
                    + icon
                    + '<span class="pf-list-row-body"><strong>'
                    + escapeHtml(key + ' — ' + summary) + '</strong>'
                    + (status ? '<span class="pf-meta">' + escapeHtml(status) + '</span>' : '')
                    + '</span></a>';
                n += 1;
            }
            if (!rows) {
                hits.hidden = true;
                hits.innerHTML = '';
                return;
            }
            hits.hidden = false;
            hits.innerHTML = '<div class="pf-home-search-hits-title">Заявки</div>'
                + '<div class="pf-list">' + rows + '</div>';
            refitPortalBoard();
        }

        function runFilter() {
            var query = normSearch(input.value);
            var shown = 0;
            for (i = 0; i < tiles.length; i++) {
                var hit = !query || (tiles[i].getAttribute('data-hay') || '').indexOf(query) >= 0;
                tiles[i].style.display = hit ? '' : 'none';
                if (hit) {
                    shown += 1;
                }
            }
            var empty = grid.querySelector('.pf-home-search-empty');
            if (!empty) {
                empty = document.createElement('p');
                empty.className = 'pf-empty pf-home-search-empty';
                empty.textContent = 'Ничего не найдено';
                grid.appendChild(empty);
            }
            empty.hidden = shown > 0 || !query;
            if (!query) {
                renderRequestHits('', []);
                refitPortalBoard();
                return;
            }
            if (requestCache) {
                renderRequestHits(query, requestCache);
                refitPortalBoard();
                return;
            }
            if (requestLoading) {
                return;
            }
            requestLoading = true;
            getJson(api('/rest/servicedeskapi/request?limit=50'), function (status, text) {
                requestLoading = false;
                if (status < 200 || status >= 300) {
                    requestCache = [];
                    renderRequestHits(query, []);
                    return;
                }
                try {
                    requestCache = pageValues(JSON.parse(text));
                } catch (e) {
                    requestCache = [];
                }
                renderRequestHits(normSearch(input.value), requestCache);
                refitPortalBoard();
            });
        }

        input.addEventListener('input', runFilter);
        input.addEventListener('keydown', function (evt) {
            if (evt.key === 'Enter' || evt.keyCode === 13) {
                evt.preventDefault();
            }
        });
    }

    function renderHome(seq) {
        loading('Загрузка проектов…');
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
                if (window.PortalForm && window.PortalForm.renderHome) {
                    loadProjectAvatars(desks, function (avatarMap, fallbackMap) {
                        if (!isCurrentRoute(seq, 'home')) {
                            return;
                        }
                        state.cache.avatarMap = avatarMap || {};
                        state.cache.projectAvatarMap = fallbackMap || {};
                        var projects = [];
                        var i;
                        for (i = 0; i < desks.length; i++) {
                            var d = desks[i];
                            projects.push({
                                id: d.id,
                                name: d.name,
                                projectName: d.projectName,
                                projectKey: d.projectKey,
                                description: d.description,
                                iconUrl: (avatarMap && avatarMap[d.id]) || '',
                                fallbackIconUrl: (fallbackMap && fallbackMap[d.id]) || ''
                            });
                        }
                        projects = sortByItemOrder(projects,
                            (layoutDoc && layoutDoc.portalOrder) || [],
                            function (item) { return item.id; });
                        paintHtml(window.PortalForm.renderHome({
                            portal: portalConfig(),
                            layout: layoutDoc,
                            userName: userName,
                            userAvatarUrl: userAvatarUrl,
                            projects: projects
                        }));
                        wireHomeSearch(projects);
                    });
                    return;
                }
                fail('UI портала не загружен');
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

    function wireDeskGroups() {
        var layout = document.querySelector('.pf-desk-layout');
        if (!layout) {
            return;
        }
        var tabs = layout.querySelectorAll('[data-desk-group]');
        var panels = layout.querySelectorAll('[data-desk-group-panel]');
        var typesHost = layout.querySelector('.pf-desk-types');
        if (!tabs.length) {
            return;
        }

        function lockTypesHeight() {
            if (!typesHost || !panels.length) {
                return;
            }
            var max = 0;
            var i;
            var states = [];
            for (i = 0; i < panels.length; i++) {
                states.push(!!panels[i].hidden);
                panels[i].hidden = false;
            }
            for (i = 0; i < panels.length; i++) {
                max = Math.max(max, panels[i].offsetHeight || 0);
            }
            for (i = 0; i < panels.length; i++) {
                panels[i].hidden = states[i];
            }
            if (max > 0) {
                typesHost.style.minHeight = Math.ceil(max) + 'px';
            }
        }

        function activate(groupId) {
            var i;
            for (i = 0; i < tabs.length; i++) {
                var id = tabs[i].getAttribute('data-desk-group') || '';
                if (id === groupId) {
                    tabs[i].classList.add('is-active');
                    tabs[i].setAttribute('aria-selected', 'true');
                } else {
                    tabs[i].classList.remove('is-active');
                    tabs[i].setAttribute('aria-selected', 'false');
                }
            }
            for (i = 0; i < panels.length; i++) {
                var panelId = panels[i].getAttribute('data-desk-group-panel') || '';
                panels[i].hidden = panelId !== groupId;
            }
            // Height is pre-locked to the tallest panel — no page jump, no empty CSS stack.
        }
        var t;
        for (t = 0; t < tabs.length; t++) {
            (function (tab) {
                tab.addEventListener('click', function () {
                    activate(tab.getAttribute('data-desk-group') || '');
                });
            })(tabs[t]);
        }
        lockTypesHeight();
        setTimeout(lockTypesHeight, 80);
        setTimeout(lockTypesHeight, 400);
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
                var i;
                for (i = 0; i < (types || []).length; i++) {
                    var icon = requestTypeIconUrl(types[i]);
                    if (icon) {
                        types[i].iconUrl = icon;
                    }
                }
                loadRequestTypeGroups(deskId, function (err3, groups) {
                    if (!isCurrentRoute(seq, 'desk')) {
                        return;
                    }
                    var title = desk ? (desk.projectName || desk.name) : ('Портал ' + deskId);
                    loadLayout(function () {
                        if (!isCurrentRoute(seq, 'desk')) {
                            return;
                        }
                        if (window.PortalForm && window.PortalForm.renderDesk) {
                            paintHtml(window.PortalForm.renderDesk({
                                portal: portalConfig(),
                                layout: layoutDoc,
                                userName: userName,
                                userAvatarUrl: userAvatarUrl,
                                deskId: deskId,
                                deskTitle: title,
                                types: types,
                                groups: groups || []
                            }));
                            wireDeskGroups();
                            return;
                        }
                        fail('UI портала не загружен');
                    });
                });
            });
        });
    }

    function refreshDynVisibility(formEl) {
        if (!formEl) {
            return;
        }
        var sections = formEl.querySelectorAll('[data-sdf-block]');
        var blocks = blocksOf(formConfig);
        var s;
        var i;
        for (s = 0; s < sections.length; s++) {
            var id = sections[s].getAttribute('data-sdf-block');
            for (i = 0; i < blocks.length; i++) {
                if (blocks[i].id === id) {
                    applyDynVisibility(sections[s], blocks[i]);
                    break;
                }
            }
        }
    }

    function wireDyn(formEl) {
        if (formEl.getAttribute('data-sdf-wired') === '1') {
            return;
        }
        formEl.setAttribute('data-sdf-wired', '1');
        function onEvent() {
            refreshDynVisibility(formEl);
        }
        formEl.addEventListener('change', onEvent);
        formEl.addEventListener('input', onEvent);
    }

    function mountDynamic(formEl, fields) {
        var requestTypeId = formEl.getAttribute('data-type') || '';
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
            var blocks = blocksForField(fields[i].fieldId, requestTypeId);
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
        refreshDynVisibility(formEl);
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
                        loadAssetHubFieldIds(function () {
                            if (!isCurrentRoute(seq, 'create')) {
                                return;
                            }
                            resolveDeskProjectKey(deskId, desk, function (projectKey) {
                                if (!isCurrentRoute(seq, 'create')) {
                                    return;
                                }
                                var deskTitle = desk ? (desk.projectName || desk.name) : ('Портал ' + deskId);
                                var typeTitle = type ? type.name : ('Тип ' + requestTypeId);
                                var fieldsHtml = '';
                                var i;
                                var hasAttachmentField = false;
                                var ownedIds = ownedQuestionFieldIds();
                                for (i = 0; i < fields.length; i++) {
                                    if (fields[i].fieldId === 'attachment') {
                                        hasAttachmentField = true;
                                    }
                                    // Question CFs owned by Dynamic fields are drawn inside the block
                                    // with show/hide rules — skip their always-visible Jira copies.
                                    if (ownedIds[fields[i].fieldId] && !isDynamicField(fields[i])) {
                                        continue;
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
                                    if (!(window.PortalForm && window.PortalForm.renderCreate)) {
                                        fail('UI портала не загружен');
                                        return;
                                    }
                                    var externalSend = window.PortalForm && window.PortalForm.pageHasElement
                                        && window.PortalForm.pageHasElement(layoutDoc, 'create', 'createSubmit');
                                    var externalCancel = window.PortalForm && window.PortalForm.pageHasElement
                                        && window.PortalForm.pageHasElement(layoutDoc, 'create', 'createCancel');
                                    var createActions = '';
                                    if (!externalSend) {
                                        createActions += '<button type="submit" class="cp-btn cp-btn-primary">'
                                            + escapeHtml((portalConfig() || {}).submitLabel || 'Отправить заявку')
                                            + '</button>';
                                    }
                                    if (!externalCancel) {
                                        createActions += '<a class="cp-btn" href="#/desk/'
                                            + encodeURIComponent(deskId) + '">Отмена</a>';
                                    }
                                    var formInner = ''
                                        + '<form id="cp-create-form" class="cp-form cp-create-form pf-form" data-desk="'
                                        +   escapeHtml(deskId) + '" data-type="' + escapeHtml(requestTypeId)
                                        + '" data-project="' + escapeHtml(projectKey || '') + '">'
                                        +   fieldsHtml
                                        +   (createActions
                                            ? ('<div class="cp-actions pf-actions">' + createActions + '</div>')
                                            : '')
                                        +   '<div id="cp-form-status"></div>'
                                        + '</form>';
                                    paintHtml(window.PortalForm.renderCreate({
                                        portal: portalConfig(),
                                        layout: layoutDoc,
                                        userName: userName,
                                        userAvatarUrl: userAvatarUrl,
                                        deskId: deskId,
                                        deskTitle: deskTitle,
                                        typeTitle: typeTitle,
                                        fieldsHtml: formInner
                                    }));
                                    var formEl = document.getElementById('cp-create-form');
                                    if (formEl) {
                                        mountDynamic(formEl, fields);
                                        wireJiraFields(formEl, {
                                            projectKey: projectKey || formEl.getAttribute('data-project') || ''
                                        });
                                        wireDropzones(formEl);
                                        formEl.addEventListener('submit', onCreateSubmit);
                                    }
                                });
                            });
                        });
                    });
                });
            });
        });
    }

    function resolveDeskProjectKey(deskId, desk, done) {
        var pk = desk && (desk.projectKey || desk.projectNameKey) || '';
        if (pk) {
            done(pk);
            return;
        }
        if (!deskId) {
            done('');
            return;
        }
        getJson(assetHubApi('/portals/' + encodeURIComponent(deskId)), function (st, tx) {
            if (st >= 200 && st < 300) {
                try {
                    var body = JSON.parse(tx) || {};
                    if (body.projectKey) {
                        done(String(body.projectKey));
                        return;
                    }
                } catch (e) {}
            }
            if (desk && desk.projectId) {
                getJson(api('/rest/api/2/project/' + encodeURIComponent(desk.projectId)), function (st2, tx2) {
                    if (st2 >= 200 && st2 < 300) {
                        try {
                            var project = JSON.parse(tx2) || {};
                            done(project.key || '');
                            return;
                        } catch (e2) {}
                    }
                    done('');
                });
                return;
            }
            done('');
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
        var missing = missingRequiredFields(formEl, values, files);
        if (missing.length) {
            if (!formEl.getAttribute('data-invalid-wired')) {
                formEl.setAttribute('data-invalid-wired', '1');
                var clearInvalid = function (ev) {
                    var f = ev.target && ev.target.closest ? ev.target.closest('.cp-field.is-invalid') : null;
                    if (f) {
                        f.classList.remove('is-invalid');
                    }
                };
                formEl.addEventListener('input', clearInvalid);
                formEl.addEventListener('change', clearInvalid);
                formEl.addEventListener('click', clearInvalid);
            }
            if (status) {
                status.hidden = false;
                status.className = 'cp-status cp-error';
                status.textContent = 'Заполните обязательные поля: ' + missing.join(', ');
            }
            var firstBad = formEl.querySelector('.cp-field.is-invalid input:not([type="hidden"]), '
                + '.cp-field.is-invalid textarea, .cp-field.is-invalid button, .cp-field.is-invalid select');
            if (firstBad && firstBad.focus) {
                firstBad.focus();
            }
            refitPortalBoard();
            return;
        }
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
            var assetId = '';
            var ahField = formEl.querySelector('input[data-ah-value="1"]');
            if (ahField && /^\d+$/.test(ahField.value || '')) {
                assetId = ahField.value;
                rememberAssetHubId(assetId);
            }
            var createHeaders = assetId ? { 'X-AssetHub-Asset': assetId } : null;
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
                    if (assetId && issueKey) {
                        sendJson('POST',
                            assetHubApi('/portal/assets/' + encodeURIComponent(assetId)
                                + '/requests/' + encodeURIComponent(issueKey)),
                            {}, function () { go('/request/' + issueKey); });
                        return;
                    }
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
            }, createHeaders);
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

    // Kinds whose empty value readJiraValues leaves out. Asset, Insight and
    // dynamic pickers keep their own state and are checked by Jira.
    var REQUIRED_CHECK_KINDS = {
        text: 1, textarea: 1, url: 1, number: 1, date: 1, datetime: 1, select: 1, radio: 1,
        checkboxes: 1, multi: 1, labels: 1, cascade: 1, user: 1, users: 1, group: 1, groups: 1,
        attachment: 1
    };

    /** Marks visible required fields left empty. Returns their names. */
    function missingRequiredFields(formEl, values, files) {
        var hosts = formEl.querySelectorAll('.cp-field[data-required="1"]');
        var missing = [];
        var i;
        for (i = 0; i < hosts.length; i++) {
            var host = hosts[i];
            var id = host.getAttribute('data-field-id') || '';
            var kind = host.getAttribute('data-field-kind') || 'text';
            if (!REQUIRED_CHECK_KINDS[kind] || host.offsetParent === null) {
                host.classList.remove('is-invalid');
                continue;
            }
            var v = values[id];
            var empty = kind === 'attachment'
                ? !(files && files.length)
                : (v == null || v === '' || (v.length === 0 && typeof v === 'object'));
            host.classList.toggle('is-invalid', empty);
            if (empty) {
                var label = host.querySelector('label, .cp-field-label');
                missing.push(trim(((label && label.textContent) || id).replace(/\*/g, '')));
            }
        }
        return missing;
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

    function wireRequestsTable() {
        var root = document.querySelector('.pf-free-board') || document.getElementById('cp-app') || document;
        var panel = root.querySelector('.pf-req-panel');
        if (!panel || panel.getAttribute('data-wired') === '1') {
            return;
        }
        panel.setAttribute('data-wired', '1');
        var statusSel = root.querySelector('[data-req-filter="status"]');
        var scopeSel = root.querySelector('[data-req-filter="scope"]');
        var typeSel = root.querySelector('[data-req-filter="type"]');
        var search = root.querySelector('[data-req-search], .pf-req-search');
        var footer = panel.querySelector('.pf-req-footer');
        var footerOn = !!(footer && !footer.hidden);
        var empty = panel.querySelector('.pf-req-empty-filter');
        var total = Number(panel.getAttribute('data-req-total') || 0);

        function apply() {
            var statusMode = (statusSel && statusSel.value) || 'open';
            var scopeMode = (scopeSel && scopeSel.value) || 'involved';
            var typeId = (typeSel && typeSel.value) || '';
            var query = String((search && search.value) || '').toLowerCase().replace(/\s+/g, ' ').trim();
            var rows = panel.querySelectorAll('.pf-req-row');
            var shown = 0;
            var i;
            for (i = 0; i < rows.length; i++) {
                var row = rows[i];
                var open = row.getAttribute('data-open') === '1';
                var statusOk = statusMode === 'all'
                    || (statusMode === 'open' && open)
                    || (statusMode === 'closed' && !open);
                var mine = row.getAttribute('data-mine') === '1';
                var scopeOk = scopeMode !== 'mine' || mine;
                var typeOk = !typeId || row.getAttribute('data-type') === typeId;
                var hay = row.getAttribute('data-hay') || '';
                var searchOk = !query || hay.indexOf(query) >= 0;
                var hit = statusOk && scopeOk && typeOk && searchOk;
                row.classList.toggle('is-hidden', !hit);
                if (hit) {
                    shown += 1;
                }
            }
            if (empty) {
                empty.hidden = shown > 0 || total === 0;
            }
            if (footer) {
                // Counts what the filters left. "1–2 из 3" read as a second page.
                footer.hidden = !footerOn || !shown;
                footer.textContent = shown ? ('1–' + shown + ' из ' + shown) : '';
            }
            refitPortalBoard();
        }

        if (statusSel) {
            statusSel.addEventListener('change', apply);
        }
        if (scopeSel) {
            scopeSel.addEventListener('change', apply);
        }
        if (typeSel) {
            typeSel.addEventListener('change', apply);
        }
        if (search) {
            search.addEventListener('input', apply);
            search.addEventListener('keydown', function (evt) {
                if (evt.key === 'Enter' || evt.keyCode === 13) {
                    evt.preventDefault();
                }
            });
        }
        panel.addEventListener('click', function (evt) {
            var keyLink = evt.target.closest ? evt.target.closest('a.pf-req-key') : null;
            if (keyLink) {
                return;
            }
            var row = evt.target.closest ? evt.target.closest('.pf-req-row') : null;
            if (!row || row.classList.contains('is-hidden')) {
                return;
            }
            var href = row.getAttribute('data-href');
            if (href) {
                window.location.hash = href;
            }
        });
        apply();
    }

    function renderRequests(seq) {
        loading('Загрузка заявок…');
        getJson(api('/rest/servicedeskapi/request?limit=50&expand=requestType'), function (status, text) {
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
            var slaKeys = [];
            var i;
            clearSlaTimers();
            for (i = 0; i < values.length; i++) {
                var issueKey = values[i] && (values[i].issueKey || values[i].key);
                if (issueKey) {
                    slaKeys.push(String(issueKey).toUpperCase());
                }
            }
            enrichRequestsWithTypeIcons(values, function (enriched) {
                if (!isCurrentRoute(seq, 'requests')) {
                    return;
                }
                loadDesks(function (deskErr, desks) {
                    if (!isCurrentRoute(seq, 'requests')) {
                        return;
                    }
                    var deskNames = {};
                    var d;
                    for (d = 0; d < (desks || []).length; d++) {
                        if (!desks[d] || desks[d].id == null) {
                            continue;
                        }
                        deskNames[String(desks[d].id)] = desks[d].projectName || desks[d].name || '';
                    }
                    loadLayout(function () {
                        if (!isCurrentRoute(seq, 'requests')) {
                            return;
                        }
                        if (window.PortalForm && window.PortalForm.renderRequests) {
                            paintHtml(window.PortalForm.renderRequests({
                                portal: portalConfig(),
                                layout: layoutDoc,
                                userName: userName,
                                userKey: userKey || userName,
                                userAvatarUrl: userAvatarUrl,
                                items: enriched,
                                deskNames: deskNames
                            }));
                            wireRequestsTable();
                            return;
                        }
                        fail('UI портала не загружен');
                    });
                });
            });
        });
    }

    function loadRequestMeta(issueKey, done) {
        getJson(api('/rest/dynamic-fields/1.0/portal-request/'
            + encodeURIComponent(issueKey) + '/meta'), function (status, text) {
            if (status < 200 || status >= 300) {
                done(null);
                return;
            }
            try {
                done(JSON.parse(text) || null);
            } catch (e) {
                done(null);
            }
        });
    }

    function personHtml(user, fallbackLabel) {
        if (!user) {
            return escapeHtml(fallbackLabel || '—');
        }
        var label = user.displayName || user.name || fallbackLabel || 'Пользователь';
        return '<span class="cp-person">'
            + avatarHtml(authorAvatarUrl(user), label, 'cp-avatar-inline')
            + '<span>' + escapeHtml(label) + '</span></span>';
    }

    function personCardHtml(user, roleLabel, showEmail) {
        if (!user) {
            return '<div class="cp-person-card cp-person-card-empty">'
                + '<span class="cp-meta">Не назначен</span></div>';
        }
        var label = user.displayName || user.name || 'Пользователь';
        var email = showEmail === false ? '' : (user.emailAddress || user.email || '');
        var role = roleLabel || user.jobTitle || '';
        return ''
            + '<div class="cp-person-card">'
            +   '<div class="cp-person-card-head">'
            +     avatarHtml(authorAvatarUrl(user), label, 'cp-avatar-lg')
            +     '<div class="cp-person-card-copy">'
            +       '<strong>' + escapeHtml(label) + '</strong>'
            +       (role ? '<span class="cp-person-role">' + escapeHtml(role) + '</span>' : '')
            +     '</div>'
            +   '</div>'
            +   (email
                ? ('<a class="cp-person-email" href="mailto:' + escapeHtml(email) + '">'
                    + '<span aria-hidden="true">✉</span> ' + escapeHtml(email) + '</a>')
                : '')
            + '</div>';
    }

    function fileKindOf(name, mime) {
        var ext = '';
        var dot = String(name || '').lastIndexOf('.');
        if (dot >= 0 && dot < String(name).length - 1) {
            ext = String(name).substring(dot + 1).toLowerCase();
        }
        mime = String(mime || '').toLowerCase();
        if (mime.indexOf('image/') === 0 || ext === 'png' || ext === 'jpg' || ext === 'jpeg'
                || ext === 'gif' || ext === 'webp' || ext === 'svg') {
            return 'image';
        }
        if (ext === 'pdf' || mime.indexOf('pdf') >= 0) return 'pdf';
        if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') return 'sheet';
        if (ext === 'doc' || ext === 'docx' || ext === 'txt' || ext === 'rtf') return 'doc';
        if (ext === 'zip' || ext === 'rar' || ext === '7z') return 'zip';
        return 'file';
    }

    function fileSizeLabel(size) {
        var n = Number(size);
        if (!isFinite(n) || n < 0) {
            return '';
        }
        if (n < 1024) return Math.round(n) + ' Б';
        if (n < 1024 * 1024) return (Math.round(n / 102.4) / 10) + ' КБ';
        return (Math.round(n / (1024 * 102.4)) / 10) + ' МБ';
    }

    function attachmentsBlockHtml(attachmentList) {
        var items = attachmentList || [];
        if (!items.length) {
            return '';
        }
        var cards = '';
        var i;
        for (i = 0; i < items.length; i++) {
            var att = items[i] || {};
            var name = att.filename || 'файл';
            var href = att.url || '#';
            var kind = fileKindOf(name, att.mimeType);
            var ext = 'FILE';
            var dot = String(name).lastIndexOf('.');
            if (dot >= 0 && dot < String(name).length - 1) {
                ext = String(name).substring(dot + 1).toUpperCase();
            }
            if (ext.length > 4) ext = ext.substring(0, 4);
            var sizeText = fileSizeLabel(att.size);
            var meta = ext + (sizeText ? (' · ' + sizeText) : '');
            var mark = kind === 'image'
                ? ('<img class="cp-file-thumb" alt="" src="' + escapeHtml(href) + '"/>')
                : escapeHtml(ext);
            cards += '<a class="cp-file-card" href="' + escapeHtml(href)
                + '" target="_blank" rel="noopener noreferrer">'
                + '<span class="cp-file-mark" data-kind="' + kind + '">' + mark + '</span>'
                + '<span class="cp-file-copy"><strong>' + escapeHtml(name) + '</strong>'
                + '<em>' + escapeHtml(meta) + '</em></span></a>';
        }
        var n = items.length;
        var n10 = n % 10;
        var n100 = n % 100;
        var word = (n10 === 1 && n100 !== 11) ? 'файл'
            : ((n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) ? 'файла' : 'файлов');
        var countLabel = 'Вложения: ' + n + ' ' + word;
        return '<div class="cp-detail-attachments">'
            + '<span class="cp-detail-attach-label">' + escapeHtml(countLabel) + '</span>'
            + '<div class="cp-file-list">' + cards + '</div></div>';
    }

    function participantsSectionHtml(issueKey, opts) {
        opts = opts || {};
        var compact = !!opts.compact;
        var title = opts.title || 'Участники запроса';
        var titleTag = compact ? 'h3' : 'h2';
        var titleClass = compact ? 'cp-detail-col-title' : 'pf-section-title';
        var rootClass = compact
            ? 'cp-detail-col cp-detail-col-people cp-participants cp-participants-compact'
            : 'cp-participants';
        return ''
            + '<section class="' + rootClass + '" data-issue-key="' + escapeHtml(issueKey) + '">'
            +   '<' + titleTag + ' class="' + titleClass + '">' + escapeHtml(title) + '</' + titleTag + '>'
            +   '<div class="cp-participant-list' + (compact ? ' cp-participant-list-compact' : '')
            +     '" id="cp-participant-list">'
            +     '<p class="cp-empty">Загрузка…</p>'
            +   '</div>'
            + (opts.spanAdd ? '</section>' : '')
            +   '<div class="cp-participant-add' + (opts.spanAdd ? ' cp-participant-add-span' : '') + '">'
            +     (compact ? ''
                : '<label class="cp-participant-add-label" for="cp-participant-input">Добавить участника</label>')
            +     '<div class="cp-picker" data-picker="user" data-participant-add="1">'
            +       '<input id="cp-participant-input" class="cp-picker-input" type="text"'
            +       ' placeholder="' + escapeHtml(opts.placeholder
                || (compact ? 'Добавить участника' : 'Имя или логин')) + '"'
            +       ' aria-label="Добавить участника" autocomplete="off"/>'
            +       '<div class="cp-picker-results" hidden></div>'
            +       '<div class="cp-picker-chips" hidden></div>'
            +     '</div>'
            +     '<div class="cp-participant-status" id="cp-participant-status" hidden></div>'
            +   '</div>'
            + (opts.spanAdd ? '' : '</section>');
    }

    function participantUserKey(user) {
        if (!user) {
            return '';
        }
        return String(user.name || user.key || user.accountId || '');
    }

    function renderParticipantList(users) {
        var list = document.getElementById('cp-participant-list');
        if (!list) {
            return;
        }
        if (!users || !users.length) {
            list.innerHTML = '<p class="cp-empty">Пока только автор заявки. Добавьте коллег, чтобы они видели запрос.</p>';
            return;
        }
        var compact = list.classList.contains('cp-participant-list-compact');
        var html = '';
        var i;
        for (i = 0; i < users.length; i++) {
            var u = users[i] || {};
            var key = participantUserKey(u);
            var label = u.displayName || u.name || key || 'Участник';
            var role = u.role || u.participantRole || '';
            if (compact) {
                html += '<div class="cp-participant-row" data-username="' + escapeHtml(key) + '">'
                    + avatarHtml(authorAvatarUrl(u), label, 'cp-avatar-sm')
                    + '<div class="cp-participant-copy"><strong>' + escapeHtml(label) + '</strong>'
                    + (role ? '<span class="cp-person-role">' + escapeHtml(role) + '</span>' : '')
                    + '</div>'
                    + (key
                        ? '<button type="button" class="cp-participant-remove" data-username="'
                            + escapeHtml(key) + '" title="Удалить">×</button>'
                        : '')
                    + '</div>';
            } else {
                html += '<div class="cp-participant-row" data-username="' + escapeHtml(key) + '">'
                    + personHtml(u, label)
                    + (key
                        ? '<button type="button" class="cp-participant-remove" data-username="'
                            + escapeHtml(key) + '" title="Удалить">×</button>'
                        : '')
                    + '</div>';
            }
        }
        list.innerHTML = html;
    }

    function setParticipantStatus(message, isError) {
        var el = document.getElementById('cp-participant-status');
        if (!el) {
            return;
        }
        if (!message) {
            el.hidden = true;
            el.textContent = '';
            el.className = 'cp-participant-status';
            return;
        }
        el.hidden = false;
        el.textContent = message;
        el.className = 'cp-participant-status' + (isError ? ' is-error' : '');
    }

    function loadRequestParticipants(issueKey, done) {
        getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey) + '/participant'),
            function (status, text) {
                var values = [];
                if (status >= 200 && status < 300) {
                    try {
                        values = pageValues(JSON.parse(text));
                    } catch (e) {
                        values = [];
                    }
                }
                if (typeof done === 'function') {
                    done(status, values);
                }
            });
    }

    function wireRequestParticipants(issueKey) {
        var root = document.querySelector('.cp-participants[data-issue-key="'
            + String(issueKey || '').replace(/"/g, '') + '"]');
        if (!root || root.getAttribute('data-wired') === '1') {
            return;
        }
        root.setAttribute('data-wired', '1');
        var picker = root.querySelector('.cp-picker[data-participant-add="1"]');
        if (!picker && root.nextElementSibling) {
            var addRow = root.nextElementSibling;
            if (addRow.className && String(addRow.className).indexOf('cp-participant-add') >= 0) {
                picker = addRow.querySelector('.cp-picker[data-participant-add="1"]');
            }
        }
        var input = picker && picker.querySelector('.cp-picker-input');
        var results = picker && picker.querySelector('.cp-picker-results');

        function refresh() {
            loadRequestParticipants(issueKey, function (status, values) {
                if (status < 200 || status >= 300) {
                    renderParticipantList([]);
                    if (status !== 404) {
                        setParticipantStatus('Не удалось загрузить участников (' + status + ')', true);
                    }
                    refitPortalBoard();
                    return;
                }
                setParticipantStatus('', false);
                renderParticipantList(values);
                refitPortalBoard();
            });
        }

        function addUser(username, label) {
            if (!username) {
                return;
            }
            setParticipantStatus('Добавление…', false);
            sendJson('POST',
                api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey) + '/participant'),
                { usernames: [username] },
                function (status) {
                    if (status >= 200 && status < 300) {
                        setParticipantStatus(label ? ('Добавлен: ' + label) : 'Участник добавлен', false);
                        if (input) {
                            input.value = '';
                        }
                        if (results) {
                            results.hidden = true;
                            results.innerHTML = '';
                        }
                        refresh();
                        return;
                    }
                    setParticipantStatus('Не удалось добавить участника (' + status + ')', true);
                });
        }

        function removeUser(username) {
            if (!username) {
                return;
            }
            setParticipantStatus('Удаление…', false);
            sendJson('DELETE',
                api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey) + '/participant'),
                { usernames: [username] },
                function (status) {
                    if (status >= 200 && status < 300) {
                        setParticipantStatus('Участник удалён', false);
                        refresh();
                        return;
                    }
                    setParticipantStatus('Не удалось удалить участника (' + status + ')', true);
                });
        }

        root.addEventListener('click', function (evt) {
            var btn = evt.target.closest ? evt.target.closest('.cp-participant-remove') : null;
            if (btn) {
                evt.preventDefault();
                removeUser(btn.getAttribute('data-username') || '');
            }
        });

        if (picker && input && results) {
            var timer = null;
            var seq = 0;

            function hideResults() {
                results.hidden = true;
                results.innerHTML = '';
            }

            function showResults(items) {
                results.innerHTML = '';
                if (!items || !items.length) {
                    results.innerHTML = '<div class="cp-picker-empty">Ничего не найдено</div>';
                    results.hidden = false;
                    return;
                }
                var i;
                for (i = 0; i < items.length; i++) {
                    (function (item) {
                        var btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'cp-picker-option';
                        btn.setAttribute('data-value', item.value);
                        btn.appendChild(document.createTextNode(item.label));
                        btn.addEventListener('click', function (evt) {
                            evt.preventDefault();
                            addUser(item.value, item.label);
                            hideResults();
                        });
                        results.appendChild(btn);
                    })(items[i]);
                }
                results.hidden = false;
            }

            function searchUsers(query) {
                var my = ++seq;
                getJson(api('/rest/api/2/user/picker?query=' + encodeURIComponent(query) + '&maxResults=8'),
                    function (st, tx) {
                        if (my !== seq) {
                            return;
                        }
                        var mapped = [];
                        if (st >= 200 && st < 300) {
                            try {
                                var body = JSON.parse(tx) || {};
                                mapped = (body.users || []).map(function (u) {
                                    return {
                                        value: u.name || u.key || '',
                                        label: (u.displayName || u.name || '')
                                            + (u.emailAddress ? ' (' + u.emailAddress + ')' : '')
                                    };
                                }).filter(function (x) { return x.value; });
                            } catch (e) {
                                mapped = [];
                            }
                        }
                        if (mapped.length) {
                            showResults(mapped);
                            return;
                        }
                        getJson(api('/rest/api/2/user/search?username=' + encodeURIComponent(query)
                            + '&maxResults=8'), function (st2, tx2) {
                            if (my !== seq) {
                                return;
                            }
                            var list = [];
                            if (st2 >= 200 && st2 < 300) {
                                try {
                                    list = JSON.parse(tx2) || [];
                                } catch (e2) {
                                    list = [];
                                }
                            }
                            showResults((list || []).map(function (u) {
                                return {
                                    value: u.name || u.key || '',
                                    label: (u.displayName || u.name || '')
                                        + (u.emailAddress ? ' (' + u.emailAddress + ')' : '')
                                };
                            }).filter(function (x) { return x.value; }));
                        });
                    });
            }

            input.addEventListener('input', function () {
                var q = trim(input.value);
                if (timer) {
                    clearTimeout(timer);
                }
                if (q.length < 2) {
                    hideResults();
                    return;
                }
                timer = setTimeout(function () {
                    searchUsers(q);
                }, 220);
            });
            input.addEventListener('keydown', function (evt) {
                if (evt.key === 'Escape') {
                    hideResults();
                    return;
                }
                if (evt.key === 'Enter' || evt.keyCode === 13) {
                    evt.preventDefault();
                    var first = results.querySelector('.cp-picker-option');
                    if (first && !results.hidden) {
                        addUser(first.getAttribute('data-value') || '', first.textContent || '');
                        hideResults();
                        return;
                    }
                    var q = trim(input.value);
                    if (q) {
                        addUser(q, q);
                    }
                }
            });
            document.addEventListener('click', function (evt) {
                if (!picker.contains(evt.target)) {
                    hideResults();
                }
            });
        }

        refresh();
    }

    function renderRequest(issueKey, seq, layoutReady) {
        loading('Загрузка заявки…');
        if (!layoutReady) {
            // Designer props (details columns, comment toolbar, SLA slot) must be known
            // before the card HTML is built — cold deep links skip other routes' loadLayout.
            loadLayout(function () {
                if (isCurrentRoute(seq, 'request')) {
                    renderRequest(issueKey, seq, true);
                }
            });
            return;
        }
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
                loadRequestMeta(issueKey, function (meta) {
                if (!isCurrentRoute(seq, 'request')) {
                    return;
                }
                var title = requestTitle(item, issueKey);
                var summaryText = requestSummaryText(item);
                var descriptionText = requestDescriptionText(item);
                loadAssetHubFieldIds(function () {
                    if (!isCurrentRoute(seq, 'request')) {
                        return;
                    }
                    var attrRows = [];
                    var assetIds = [];
                    function pushAttr(label, valueHtml) {
                        if (!valueHtml) {
                            return;
                        }
                        attrRows.push('<div class="cp-attr-row"><div class="cp-attr-label">'
                            + escapeHtml(label) + '</div><div class="cp-attr-value">'
                            + valueHtml + '</div></div>');
                    }
                    pushAttr('Статус', escapeHtml((item.currentStatus && item.currentStatus.status) || '—'));
                    if (summaryText && summaryText !== title && summaryText !== (item.issueKey || issueKey)) {
                        pushAttr('Тема', escapeHtml(summaryText));
                    }
                    if (item.requestType && item.requestType.name) {
                        pushAttr('Тип', escapeHtml(item.requestType.name));
                    }
                    var reporter = item.reporter || null;
                    if (reporter) {
                        var reporterLabel = reporter.displayName || reporter.name || 'Автор';
                        pushAttr('Автор', personHtml(reporter, reporterLabel));
                    }
                    if (meta && meta.assignee) {
                        pushAttr('Исполнитель', personHtml(meta.assignee, 'Исполнитель'));
                    } else {
                        pushAttr('Исполнитель', '<span class="cp-meta">Не назначен</span>');
                    }
                    if (item.createdDate && item.createdDate.friendly) {
                        pushAttr('Создано', escapeHtml(item.createdDate.friendly));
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
                        shownFieldIds[entry.fieldId] = true;
                        var rawVal = entry.value;
                        var assetId = extractAssetHubId(rawVal);
                        if (assetId && (isAssetHubFieldId(entry.fieldId)
                                || isAssetHubField({ fieldId: entry.fieldId, name: entry.label }))) {
                            assetIds.push(assetId);
                            continue;
                        }
                        var formatted = formatRequestFieldValue(rawVal);
                        if (!formatted) {
                            continue;
                        }
                        // Numeric-only value on unknown CF — try as AssetsHub id
                        if (/^\d+$/.test(formatted) && isAssetHubFieldId(entry.fieldId)) {
                            assetIds.push(formatted);
                            continue;
                        }
                        pushAttr(entry.label || entry.fieldId, renderMultilineHtml(formatted));
                    }
                    for (i = 0; i < rows.length; i++) {
                        pushAttr(rows[i].label || rows[i].fieldId || '', escapeHtml(rows[i].value || ''));
                    }
                    // A never-saved layout has no request page yet. Build it from the
                    // defaults first, or the assignee/people rules below see no blocks
                    // and the assignee shows both in details and as its own card.
                    if (layoutDoc && window.PortalForm && window.PortalForm.pageElements
                            && (!layoutDoc.pages || !layoutDoc.pages.request)) {
                        if (!layoutDoc.pages) {
                            layoutDoc.pages = {};
                        }
                        window.PortalForm.pageElements(layoutDoc, 'request', portalConfig());
                    }
                    var bodyProps = (window.PortalForm && window.PortalForm.findPageElementProps)
                        ? window.PortalForm.findPageElementProps(layoutDoc, 'request', 'requestBody')
                        : {};
                    var detailsLayout = (bodyProps && bodyProps.detailsLayout === 'columns')
                        ? 'columns' : 'stack';
                    var assigneeInDetails = !bodyProps || bodyProps.assigneeInDetails !== false;
                    var showAssigneeCol = assigneeInDetails && !(bodyProps && bodyProps.showAssignee === false);
                    var showPeopleCol = !(bodyProps && bodyProps.showPeople === false);
                    var showAttachments = !(bodyProps && bodyProps.showAttachments === false);
                    var showMetaAttrs = !(bodyProps && bodyProps.showMeta === false);
                    var descTitle = (bodyProps && bodyProps.descTitle) || 'Описание';
                    var assigneeTitle = (bodyProps && bodyProps.assigneeTitle) || 'Исполнитель';
                    var peopleTitle = (bodyProps && bodyProps.peopleTitle) || 'Участники';
                    // Freeform slaBlock owns placement when present; otherwise use in-details slot.
                    var hasFreeSla = !!(layoutDoc && layoutDoc.pages && layoutDoc.pages.request
                        && layoutDoc.pages.request.elements
                        && (function (els) {
                            var si;
                            for (si = 0; si < els.length; si++) {
                                if (els[si] && els[si].type === 'slaBlock' && !els[si].hidden) {
                                    return true;
                                }
                            }
                            return false;
                        })(layoutDoc.pages.request.elements));
                    if (window.PortalForm && window.PortalForm.ensureRequestRegionBlocks) {
                        window.PortalForm.ensureRequestRegionBlocks(layoutDoc, portalConfig());
                    }
                    if (window.PortalForm && window.PortalForm.ensureRequestPeopleBlocks) {
                        window.PortalForm.ensureRequestPeopleBlocks(layoutDoc, portalConfig());
                    }
                    if (window.PortalForm && window.PortalForm.applyAssigneePlace) {
                        window.PortalForm.applyAssigneePlace(layoutDoc);
                    }
                    bodyProps = (window.PortalForm && window.PortalForm.findPageElementProps)
                        ? window.PortalForm.findPageElementProps(layoutDoc, 'request', 'requestBody')
                        : bodyProps;
                    assigneeInDetails = !bodyProps || bodyProps.assigneeInDetails !== false;
                    showAssigneeCol = false;
                    if (window.PortalForm && window.PortalForm.tightenAssetChrome) {
                        window.PortalForm.tightenAssetChrome(layoutDoc);
                    }
                    function pageHasBlock(type) {
                        return !!(window.PortalForm && window.PortalForm.pageHasElement
                            && window.PortalForm.pageHasElement(layoutDoc, 'request', type));
                    }
                    var hasAssetBlock = pageHasBlock('reqAssets');
                    var hasCommentList = pageHasBlock('reqCommentList');
                    var hasCommentCompose = pageHasBlock('reqCommentCompose');
                    if (pageHasBlock('reqAssignee')) {
                        showAssigneeCol = false;
                    }
                    if (pageHasBlock('reqParticipants')) {
                        showPeopleCol = false;
                    }
                    if (pageHasBlock('reqAttachments')) {
                        showAttachments = false;
                    }
                    function buildDetailsHtml(attachmentList) {
                        var details = '';
                        var attachHtml = showAttachments ? attachmentsBlockHtml(attachmentList) : '';
                        var descHtml = descriptionText
                            ? ('<div class="cp-request-body">' + renderMultilineHtml(descriptionText) + '</div>')
                            : '<div class="cp-request-body cp-meta">Без описания</div>';
                        if (detailsLayout === 'columns') {
                            details += '<div class="cp-detail-grid cp-detail-cols-'
                                + (1 + (showAssigneeCol ? 1 : 0) + (showPeopleCol ? 1 : 0)) + '">';
                            details += '<section class="cp-detail-col cp-detail-col-desc">'
                                + '<h3 class="cp-detail-col-title">' + escapeHtml(descTitle) + '</h3>'
                                + descHtml + attachHtml;
                            if (showMetaAttrs && attrRows.length) {
                                // In columns mode keep status/type/etc. under description, without assignee row.
                                var metaOnly = [];
                                var mi;
                                for (mi = 0; mi < attrRows.length; mi++) {
                                    if ((showAssigneeCol || !assigneeInDetails) && attrRows[mi]
                                            && attrRows[mi].indexOf('>Исполнитель<') >= 0) {
                                        continue;
                                    }
                                    metaOnly.push(attrRows[mi]);
                                }
                                if (metaOnly.length) {
                                    details += '<div class="cp-attrs cp-attrs-compact">'
                                        + metaOnly.join('') + '</div>';
                                }
                            }
                            details += '</section>';
                            if (showAssigneeCol) {
                                details += '<section class="cp-detail-col cp-detail-col-assignee">'
                                    + '<h3 class="cp-detail-col-title">' + escapeHtml(assigneeTitle) + '</h3>'
                                    + personCardHtml(meta && meta.assignee,
                                        (bodyProps && bodyProps.assigneeRole) || '')
                                    + '</section>';
                            }
                            if (showPeopleCol) {
                                details += participantsSectionHtml(issueKey, {
                                    compact: true,
                                    spanAdd: true,
                                    title: peopleTitle
                                });
                            }
                            details += '</div>';
                        } else {
                            if (showMetaAttrs && attrRows.length) {
                                var stackRows = [];
                                var si;
                                for (si = 0; si < attrRows.length; si++) {
                                    if (!assigneeInDetails && attrRows[si]
                                            && attrRows[si].indexOf('>Исполнитель<') >= 0) {
                                        continue;
                                    }
                                    stackRows.push(attrRows[si]);
                                }
                                if (stackRows.length) {
                                    details += '<div class="cp-attrs">' + stackRows.join('') + '</div>';
                                }
                            }
                            details += descHtml + attachHtml;
                            if (showPeopleCol) {
                                details += participantsSectionHtml(issueKey);
                            }
                        }
                        // A freeform request page shows SLA only in its own block.
                        // Deleting that block removes SLA from the page.
                        var freeformRequest = !!(layoutDoc && layoutDoc.freeform);
                        if (!hasFreeSla && !freeformRequest) {
                            details += slaSlot('in-details');
                        }
                        if (!hasAssetBlock) {
                            details += '<div class="cp-ah-request" id="cp-ah-request" hidden></div>';
                        }
                        return details;
                    }
                    loadIssueAttachments(issueKey, function (attachmentIndex, attachmentList) {
                        if (!isCurrentRoute(seq, 'request')) {
                            return;
                        }
                        var details = buildDetailsHtml(attachmentList || []);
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
                            var commentProps = (window.PortalForm && window.PortalForm.findPageElementProps)
                                ? window.PortalForm.findPageElementProps(layoutDoc, 'request', 'requestComments')
                                : {};
                            if (!commentProps) {
                                commentProps = {};
                            }
                            var composeSource = hasCommentCompose
                                ? ((window.PortalForm && window.PortalForm.findPageElementProps)
                                    ? (window.PortalForm.findPageElementProps(layoutDoc, 'request', 'reqCommentCompose') || {})
                                    : {})
                                : commentProps;
                            if (composeSource.buttonMode == null) {
                                composeSource.buttonMode = commentProps.buttonMode == null
                                    ? 'text' : commentProps.buttonMode;
                            }
                            if (composeSource.buttonSplit == null) {
                                composeSource.buttonSplit = commentProps.buttonSplit == null
                                    ? false : commentProps.buttonSplit;
                            }
                            if (commentProps.buttonMode == null) {
                                commentProps.buttonMode = 'text';
                            }
                            if (commentProps.buttonSplit == null) {
                                commentProps.buttonSplit = false;
                            }
                            commentProps = hasCommentCompose ? composeSource : commentProps;
                            var attachStyle = commentProps.attachStyle === 'dropzone' ? 'dropzone' : 'toolbar';
                            var sendBtn = (window.PortalForm && window.PortalForm.liveSendButtonHtml)
                                ? window.PortalForm.liveSendButtonHtml(commentProps, 'Отправить')
                                : '<button type="submit" class="cp-btn cp-btn-primary">Отправить</button>';
                            var attachBlock = '';
                            if (attachStyle === 'toolbar'
                                    && window.PortalForm && window.PortalForm.commentAttachToolbarHtml) {
                                attachBlock = window.PortalForm.commentAttachToolbarHtml(commentProps, {
                                    live: true,
                                    inputId: 'cp-comment-files'
                                });
                            } else {
                                attachBlock = ''
                                    + '<div class="cp-field" data-field-id="attachment"><label>Вложения</label>'
                                    +   fileDropzoneHtml('cp-comment-files', 'attachment',
                                        'Файлы прикрепятся к комментарию.')
                                    + '</div>'
                                    + '<div class="cp-actions">' + sendBtn + '</div>';
                            }
                            function partProps(type) {
                                if (window.PortalForm && window.PortalForm.findPageElementProps) {
                                    return window.PortalForm.findPageElementProps(layoutDoc, 'request', type) || {};
                                }
                                return {};
                            }
                            var descPart = partProps('reqDescription');
                            var assigneePart = partProps('reqAssignee');
                            var peoplePart = partProps('reqParticipants');
                            var attachPart = partProps('reqAttachments');
                            var fieldsPart = partProps('reqFields');
                            var listPart = partProps('reqCommentList');
                            var inputPart = partProps('reqCommentInput');
                            var sendPart = partProps('reqCommentSend');
                            var clipPart = partProps('reqCommentAttach');
                            var partTitle = function (props, fallback) {
                                return escapeHtml((props && props.text) || fallback);
                            };
                            var fieldRows = [];
                            var fi;
                            for (fi = 0; fi < attrRows.length; fi++) {
                                var row = attrRows[fi] || '';
                                if (!assigneeInDetails && row.indexOf('>Исполнитель<') >= 0) continue;
                                if (fieldsPart.showStatus === false && row.indexOf('>Статус<') >= 0) continue;
                                if (fieldsPart.showType === false && row.indexOf('>Тип<') >= 0) continue;
                                if (fieldsPart.showReporter === false && row.indexOf('>Автор<') >= 0) continue;
                                if (fieldsPart.showCreated === false && row.indexOf('>Создано<') >= 0) continue;
                                if (fieldsPart.showCustom === false
                                        && row.indexOf('>Статус<') < 0
                                        && row.indexOf('>Тип<') < 0
                                        && row.indexOf('>Автор<') < 0
                                        && row.indexOf('>Создано<') < 0
                                        && row.indexOf('>Тема<') < 0
                                        && row.indexOf('>Исполнитель<') < 0) {
                                    continue;
                                }
                                fieldRows.push(row);
                            }
                            var formHtml = ''
                                + '<form id="cp-comment-form" class="cp-form cp-comment-form" data-key="'
                                +   escapeHtml(issueKey) + '" data-desk="'
                                +   escapeHtml(String(item.serviceDeskId || '')) + '"'
                                +   ' data-attach-style="' + escapeHtml(attachStyle) + '">'
                                +   (attachStyle === 'toolbar'
                                    ? ('<div class="cp-comment-composer">'
                                        + '<h3 class="cp-comment-composer-title">'
                                        + partTitle(hasCommentCompose ? composeSource : null, 'Добавить комментарий')
                                        + '</h3>'
                                        + '<label class="cp-sr-only" for="cp-comment">Новый комментарий</label>'
                                        + '<textarea id="cp-comment" name="body" rows="3"'
                                        + ' placeholder="Напишите комментарий… (поддерживается Markdown)"></textarea>'
                                        + attachBlock
                                        + '</div>')
                                    : ('<div class="cp-field"><label for="cp-comment">Новый комментарий</label>'
                                        + '<textarea id="cp-comment" name="body" rows="3"></textarea></div>'
                                        + attachBlock))
                                +   '<div id="cp-comment-status" class="cp-status" hidden></div>'
                                + '</form>';
                            var sendHtml = (window.PortalForm && window.PortalForm.liveSendButtonHtml)
                                ? window.PortalForm.liveSendButtonHtml(sendPart, 'Отправить')
                                : '<button type="button" class="cp-btn cp-btn-primary">Отправить</button>';
                            if (!hasCommentCompose) {
                                sendHtml = sendHtml.replace('<button', '<button id="cp-comment-send"');
                            }
                            var clipHtml = ''
                                + '<div class="cp-comment-toolbar"><div class="cp-comment-tools">'
                                + '<label class="cp-tool-btn" title="Прикрепить файл" for="cp-comment-files">'
                                + '<input id="cp-comment-files" name="attachment" type="file" class="cp-file cp-file-hidden" multiple/>'
                                + (window.PortalForm && window.PortalForm.paperclipIconHtml
                                    ? '' : '')
                                + '<svg class="cp-tool-ico" viewBox="0 0 24 24" aria-hidden="true">'
                                + '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"'
                                + ' d="M16 7.5l-6.2 6.2a2.2 2.2 0 1 1-3.1-3.1l6.4-6.4a3.6 3.6 0 0 1 5.1 5.1l-6.6 6.6a5 5 0 0 1-7.1-7.1L11 2.3"/>'
                                + '</svg></label></div>'
                                + '<div class="cp-attach-names" data-attach-names hidden></div></div>';
                            var partsHtml = {
                                reqDescription: '<h3 class="cp-detail-col-title">' + partTitle(descPart, 'Описание') + '</h3>'
                                    + (descriptionText
                                        ? ('<div class="cp-request-body">' + renderMultilineHtml(descriptionText) + '</div>')
                                        : '<div class="cp-request-body cp-meta">Без описания</div>'),
                                reqAssignee: '<h3 class="cp-detail-col-title">' + partTitle(assigneePart, 'Исполнитель') + '</h3>'
                                    + personCardHtml(meta && meta.assignee, assigneePart.assigneeRole || '',
                                        assigneePart.showEmail !== false),
                                reqParticipants: participantsSectionHtml(issueKey, {
                                    compact: true,
                                    title: (peoplePart && peoplePart.text) || 'Участники',
                                    placeholder: peoplePart && peoplePart.placeholder
                                }),
                                reqAttachments: '<h3 class="cp-detail-col-title">' + partTitle(attachPart, 'Вложения') + '</h3>'
                                    + (attachmentsBlockHtml(attachmentList || [])
                                        || '<div class="cp-meta">Нет вложений</div>'),
                                reqFields: '<h3 class="cp-detail-col-title">' + partTitle(fieldsPart, 'Поля заявки') + '</h3>'
                                    + '<div class="cp-attrs cp-attrs-compact">' + fieldRows.join('') + '</div>',
                                reqAssets: '<div class="cp-ah-request" id="cp-ah-request"></div>',
                                reqCommentList: '<h3 class="cp-detail-col-title">' + partTitle(listPart, 'Комментарий') + '</h3>'
                                    + commentsHtml,
                                reqCommentCompose: formHtml,
                                reqCommentInput: hasCommentCompose
                                    ? ('<textarea rows="3" disabled placeholder="'
                                        + escapeHtml((inputPart && inputPart.placeholder) || 'Напишите комментарий…')
                                        + '"></textarea>')
                                    : ('<label class="cp-sr-only" for="cp-comment">Новый комментарий</label>'
                                        + '<textarea id="cp-comment" name="body" rows="3" placeholder="'
                                        + escapeHtml((inputPart && inputPart.placeholder) || 'Напишите комментарий…')
                                        + '"></textarea>'
                                        + '<div id="cp-comment-status" class="cp-status" hidden></div>'),
                                reqCommentSend: sendHtml,
                                reqCommentAttach: hasCommentCompose ? '' : clipHtml
                            };
                            loadLayout(function () {
                                if (!isCurrentRoute(seq, 'request')) {
                                    return;
                                }
                                if (!(window.PortalForm && window.PortalForm.renderRequest)) {
                                    fail('UI портала не загружен');
                                    return;
                                }
                                var detailsHtml = '<div class="cp-detail'
                                    + (detailsLayout === 'columns' ? ' cp-detail-columns' : '')
                                    + '">' + details + '</div>';
                                var commentsBlockHtml = '<div class="pf-comments">';
                                if (!hasCommentList) {
                                    commentsBlockHtml += '<h2 class="pf-section-title">Комментарии</h2>' + commentsHtml;
                                }
                                if (!hasCommentCompose) {
                                    commentsBlockHtml += formHtml;
                                }
                                commentsBlockHtml += '</div>';
                                paintHtml(window.PortalForm.renderRequest({
                                    portal: portalConfig(),
                                    layout: layoutDoc,
                                    userName: userName,
                                    userAvatarUrl: userAvatarUrl,
                                    issueKey: item.issueKey || issueKey,
                                    summary: title,
                                    detailsHtml: detailsHtml,
                                    commentsHtml: commentsBlockHtml,
                                    partsHtml: partsHtml,
                                    // Legacy single-host layouts still accept combined bodyHtml.
                                    bodyHtml: detailsHtml + commentsBlockHtml
                                }));
                                var form = document.getElementById('cp-comment-form');
                                if (form) {
                                    wireDropzones(form);
                                    wireCommentAttachToolbar(form);
                                    form.addEventListener('submit', onCommentSubmit);
                                }
                                wireAtomicCommentParts(issueKey, item.serviceDeskId);
                                paintRequestAssets(issueKey, item, assetIds);
                                wireRequestParticipants(issueKey);
                                loadRequestSla(issueKey, false);
                                setTimeout(refitPortalBoard, 80);
                                setTimeout(refitPortalBoard, 400);
                            });
                        });
                    });
                });
                });
            });
        });
    }

    function extractAssetHubId(value) {
        if (value == null || value === '') {
            return '';
        }
        if (typeof value === 'number' && isFinite(value)) {
            return String(Math.floor(value));
        }
        if (typeof value === 'string' && /^\d+$/.test(trim(value))) {
            return trim(value);
        }
        if (typeof value === 'object') {
            if (value.id != null && /^\d+$/.test(String(value.id))) {
                return String(value.id);
            }
            if (value.value != null && /^\d+$/.test(String(value.value))) {
                return String(value.value);
            }
        }
        return '';
    }

    var assetSupportCache = {};

    function setAssetLayersAbsent(absent) {
        var layers = document.querySelectorAll('.pf-layer[data-el-type="reqAssets"]');
        var i;
        for (i = 0; i < layers.length; i++) {
            if (absent) {
                layers[i].setAttribute('data-asset-absent', '1');
            } else {
                layers[i].removeAttribute('data-asset-absent');
            }
        }
    }

    function requestTypeSupportsAssets(item, done) {
        if (!assetHubFieldIds || !assetHubFieldIds.length) {
            done(false);
            return;
        }
        var deskId = item && item.serviceDeskId;
        var typeId = item && item.requestType && item.requestType.id;
        if (deskId == null || typeId == null) {
            done(true);
            return;
        }
        var cacheKey = String(deskId) + ':' + String(typeId);
        if (assetSupportCache[cacheKey] != null) {
            done(!!assetSupportCache[cacheKey]);
            return;
        }
        getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(deskId)
                + '/requesttype/' + encodeURIComponent(typeId) + '/field'), function (st, tx) {
            var supports = false;
            if (st >= 200 && st < 300) {
                var fields = [];
                try {
                    var body = JSON.parse(tx) || {};
                    fields = pageValues(body);
                    if (!fields.length && body.requestTypeFields) {
                        fields = body.requestTypeFields;
                    }
                } catch (e) {
                    fields = [];
                }
                var i;
                for (i = 0; i < fields.length; i++) {
                    if (isAssetHubField(fields[i])) {
                        supports = true;
                        break;
                    }
                }
            } else {
                supports = true;
            }
            assetSupportCache[cacheKey] = supports;
            done(supports);
        });
    }

    function paintRequestAssets(issueKey, item, assetIds) {
        var host = document.getElementById('cp-ah-request');
        requestTypeSupportsAssets(item, function (supports) {
            if (!supports) {
                setAssetLayersAbsent(true);
                if (host) {
                    host.hidden = true;
                    host.innerHTML = '';
                }
                refitPortalBoard();
                return;
            }
            setAssetLayersAbsent(false);
            paintRequestAssetsNow(issueKey, item, assetIds);
        });
    }

    function paintRequestAssetsNow(issueKey, item, assetIds) {
        var host = document.getElementById('cp-ah-request');
        if (!host) {
            return;
        }
        ensureAssetHubCss();
        var ids = [];
        var seen = {};
        var i;
        for (i = 0; i < (assetIds || []).length; i++) {
            var id = String(assetIds[i] || '');
            if (/^\d+$/.test(id) && !seen[id]) {
                seen[id] = true;
                ids.push(id);
            }
        }
        var projectKey = '';
        if (item && item.requestFieldValues) {
            // best-effort: issue key prefix often matches project
        }
        if (issueKey && issueKey.indexOf('-') > 0) {
            projectKey = issueKey.split('-')[0];
        }

        function finish(assets, layout) {
            if (!assets.length) {
                host.hidden = true;
                host.innerHTML = '';
                refitPortalBoard();
                return;
            }
            host.hidden = false;
            var html = '<div class="cp-ah-request-grid">';
            var a;
            for (a = 0; a < assets.length; a++) {
                html += renderAssetHubPickCardHtml(assets[a], layout, false);
            }
            html += '</div>';
            host.innerHTML = html;
            host.onclick = function (evt) {
                var fold = evt.target.closest ? evt.target.closest('[data-ah-fold]') : null;
                if (!fold) return;
                evt.preventDefault();
                var preview = fold.closest
                    ? fold.closest('.asset-tree-picker-preview')
                    : null;
                if (!preview) return;
                var open = preview.className.indexOf('is-collapsed') >= 0;
                var foldBody = preview.querySelector
                    ? preview.querySelector('.asset-tree-picker-preview-fold-body')
                    : null;
                if (open) {
                    preview.className = preview.className.replace(/\s*is-collapsed\b/g, '');
                    fold.textContent = 'Свернуть';
                    if (foldBody) {
                        foldBody.style.display = '';
                    }
                } else {
                    if (preview.className.indexOf('is-collapsed') < 0) {
                        preview.className += ' is-collapsed';
                    }
                    fold.textContent = 'Подробнее';
                    if (foldBody) {
                        foldBody.style.display = 'none';
                    }
                }
                refitPortalBoard();
                if (window.requestAnimationFrame) {
                    window.requestAnimationFrame(function () {
                        refitPortalBoard();
                    });
                }
            };
            refitPortalBoard();
        }

        function loadAssets(done) {
            var assets = [];
            function afterIds() {
                if (assets.length) {
                    done(assets);
                    return;
                }
                var issueId = item && (item.issueId || item.id);
                function fetchIssueAssets(id) {
                    if (!id) {
                        done([]);
                        return;
                    }
                    getJson(assetHubApi('/issues/' + encodeURIComponent(id) + '/assets'),
                        function (st, tx) {
                            if (st >= 200 && st < 300) {
                                try {
                                    var list = JSON.parse(tx) || [];
                                    if (!Array.isArray(list)) {
                                        list = list.values || list.assets || [];
                                    }
                                    assets = list;
                                } catch (e) {}
                            }
                            done(assets);
                        });
                }
                if (issueId) {
                    fetchIssueAssets(issueId);
                    return;
                }
                getJson(api('/rest/api/2/issue/' + encodeURIComponent(issueKey) + '?fields=id'),
                    function (st, tx) {
                        var id = null;
                        if (st >= 200 && st < 300) {
                            try {
                                id = (JSON.parse(tx) || {}).id;
                            } catch (e2) {}
                        }
                        fetchIssueAssets(id);
                    });
            }
            if (!ids.length) {
                afterIds();
                return;
            }
            var pending = ids.length;
            var j;
            for (j = 0; j < ids.length; j++) {
                (function (assetId) {
                    getJson(assetHubApi('/portal/assets/' + encodeURIComponent(assetId) + '?view=pick'),
                        function (st, tx) {
                            if (st >= 200 && st < 300) {
                                try {
                                    assets.push(JSON.parse(tx));
                                } catch (e) {
                                    assets.push({ id: assetId, name: 'Актив #' + assetId });
                                }
                            }
                            pending -= 1;
                            if (pending <= 0) {
                                afterIds();
                            }
                        });
                })(ids[j]);
            }
        }

        var assetProps = (window.PortalForm && window.PortalForm.findPageElementProps)
            ? (window.PortalForm.findPageElementProps(layoutDoc, 'request', 'reqAssets') || {})
            : {};
        var forcedLayout = assetProps.assetLayout && assetProps.assetLayout !== 'auto'
            ? knownPickLayout(assetProps.assetLayout)
            : '';
        loadPickLayout(projectKey, function (layout) {
            loadAssets(function (assets) {
                finish(assets, forcedLayout || layout || 'fold');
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
        var area = form.querySelector('textarea') || document.getElementById('cp-comment');
        var status = document.getElementById('cp-comment-status');
        var button = form.querySelector('button[type="submit"]')
            || document.getElementById('cp-comment-send');
        var body = area ? trim(area.value) : '';
        var files = collectAttachmentFiles(form);
        if (!body && !files.length) {
            return;
        }
        if (button) {
            button.disabled = true;
        }
        if (status) {
            status.hidden = false;
            status.className = 'cp-status';
            status.textContent = files.length ? 'Загрузка вложений…' : 'Отправка…';
        }
        refitPortalBoard();

        function failComment(message) {
            if (button) {
                button.disabled = false;
            }
            if (status) {
                status.hidden = false;
                status.className = 'cp-status cp-error';
                status.textContent = message || 'Не удалось отправить комментарий';
            }
            refitPortalBoard();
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

        function afterCommentOk() {
            if (status) {
                status.hidden = false;
                status.className = 'cp-status cp-ok';
                status.textContent = 'Отправлено';
            }
            if (area) {
                area.value = '';
            }
            // Must refresh via go()/routeSeq — bare renderRequest(key) aborts every
            // callback (seq === undefined) and leaves «Отправка…» stuck under the card.
            clearSoftLoading();
            go('/request/' + encodeURIComponent(key));
        }

        if (!files.length) {
            postTextComment(function (err) {
                if (err) {
                    failComment(err);
                    return;
                }
                afterCommentOk();
            });
            return;
        }

        resolveServiceDeskId(form, key, function (deskErr, deskId) {
            if (deskErr) {
                failComment(deskErr);
                return;
            }
            if (status) {
                status.hidden = false;
                status.className = 'cp-status';
                status.textContent = 'Отправка…';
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
                    afterCommentOk();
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
                userKey = String(me.name || me.key || me.accountId || userKey || '');
                userAvatarUrl = pickAvatarUrl(me.avatarUrls) || userAvatarUrl;
            }
            var name = (me && me.displayName) || userName || 'Пользователь';
            var email = (me && (me.emailAddress || me.email)) || '';
            var key = (me && (me.name || me.key || me.accountId)) || userKey || '';
            var avatar = pickAvatarUrl(me && me.avatarUrls) || userAvatarUrl;
            loadLayout(function () {
                if (!isCurrentRoute(seq, 'profile')) {
                    return;
                }
                if (!(window.PortalForm && window.PortalForm.renderProfile)) {
                    fail('UI портала не загружен');
                    return;
                }
                paintHtml(window.PortalForm.renderProfile({
                    portal: portalConfig(),
                    layout: layoutDoc,
                    userName: userName || name,
                    userAvatarUrl: avatar || userAvatarUrl,
                    name: name,
                    email: email,
                    key: key,
                    avatarUrl: avatar
                }));
                paintAssetHubMine();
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
                    if (me) {
                        userKey = String(me.name || me.key || me.accountId || userKey || '');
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

    if ('scrollRestoration' in history) {
        try {
            history.scrollRestoration = 'manual';
        } catch (eScroll) {}
    }
    function designerPageHash(page, deskId, force, issueKey) {
        if (!force || !page) {
            return '';
        }
        if (page === 'home') {
            return '#/';
        }
        if (page === 'requests') {
            return '#/requests';
        }
        if (page === 'profile') {
            return '#/profile';
        }
        if ((page === 'desk' || page === 'create') && deskId) {
            return '#/desk/' + deskId;
        }
        if (page === 'request') {
            if (issueKey) {
                var requestHash = '#/request/' + String(issueKey).toUpperCase();
                if ((location.hash || '') === requestHash) {
                    return '';
                }
                return requestHash;
            }
            if (parseRoute().name === 'request') {
                return '';
            }
            // No request to open yet: stay put. The designer sends a key
            // as soon as the request list has loaded.
            return '';
        }
        return '';
    }

    window.addEventListener('message', function (evt) {
        if (window.parent === window || !evt || evt.source !== window.parent) {
            return;
        }
        if (evt.origin && window.location.origin && evt.origin !== window.location.origin) {
            return;
        }
        var data = evt.data;
        if (!data || data.type !== 'pd-layout-preview' || !data.layout) {
            return;
        }
        var parsed = acceptLayout(data.layout);
        if (!parsed) {
            return;
        }
        designerPreviewLayout = true;
        layoutDoc = parsed;
        document.documentElement.setAttribute('data-pf-hold', '1');
        var hash = designerPageHash(data.page, data.deskId, !!data.forcePage, data.issueKey);
        var here = location.hash || '#/';
        if (hash && here !== hash) {
            location.hash = hash;
            return;
        }
        paintKeepScroll = true;
        route();
        setTimeout(function () {
            paintKeepScroll = false;
        }, 1600);
    });

    window.addEventListener('hashchange', route);
    // Always refresh branding from REST so designer saves show up after reload.
    loadBranding(function () {
        loadCurrentUser(function () {
            route();
        });
    });
})();
