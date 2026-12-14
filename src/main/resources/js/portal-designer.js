/**
 * WYSIWYG portal designer — canvas, layers, inspector, drag/resize.
 * ES5 + AJS.$ when available. AUI button/form classes for Jira admin look.
 */
(function () {
    'use strict';

    var root = null;
    var contextPath = '';
    var portalPath = '';
    var branding = {};
    var slaLayout = null;
    var slaProjects = [];
    var slaProjectKey = '';
    var slaDirty = false;
    var doc = null;
    var pageId = 'home';
    var selectedId = null;
    var zoom = 1;
    var fitMode = true;
    var tool = 'select';
    var drag = null;
    var history = [];
    var historyIndex = -1;
    var dirty = false;
    var propsOpen = false;
    var propsTab = 'page'; // page | object | layers
    var MAX_IMAGE_BYTES = 450000;
    /** Live JSM snapshot for artboard preview (falls back to fixtures). */
    var livePreview = {
        ready: false,
        loading: false,
        desks: [],
        types: [],
        avatarMap: {},
        requests: [],
        request: null,
        detailsHtml: '',
        commentsHtml: '',
        profile: null,
        createTypeTitle: '',
        slaIssueKey: '',
        slaModel: null,
        source: 'demo',
        error: '',
        gen: 0
    };

    var PAGE_LABELS = {
        home: 'Главная',
        desk: 'Портал',
        create: 'Создание',
        requests: 'Мои заявки',
        request: 'Заявка',
        profile: 'Профиль'
    };

    var TYPE_LABELS = {
        nav: 'Навигация',
        hero: 'Баннер',
        text: 'Текст',
        image: 'Изображение',
        rect: 'Прямоугольник',
        button: 'Кнопка',
        portalGrid: 'Сетка порталов',
        portalTile: 'Плитка портала',
        requestTypeGrid: 'Типы запросов',
        createForm: 'Форма заявки',
        requestList: 'Список заявок',
        requestDetail: 'Карточка заявки',
        requestHeader: 'Шапка заявки',
        requestFields: 'Поля заявки',
        requestComments: 'Комментарии',
        profileCard: 'Карточка профиля',
        slaBlock: 'SLA'
    };

    /** Same stacks as custom-portal.js — preview must match the live portal. */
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

    function ensureDesignerFonts(bodyKey, displayKey) {
        var body = FONT_STACKS[bodyKey] || FONT_STACKS.manrope;
        var display = FONT_STACKS[displayKey] || FONT_STACKS.fraunces;
        var families = [];
        if (body.google) {
            families.push(body.google);
        }
        if (display.google && display.google !== body.google) {
            families.push(display.google);
        }
        var old = document.getElementById('pd-theme-fonts');
        if (old && old.parentNode) {
            old.parentNode.removeChild(old);
        }
        if (!families.length) {
            return;
        }
        var link = document.createElement('link');
        link.id = 'pd-theme-fonts';
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family='
            + families.join('&family=')
            + '&display=swap';
        document.head.appendChild(link);
    }

    function applyArtboardThemeFonts() {
        var board = document.getElementById('pd-artboard');
        if (!board) {
            return;
        }
        var bodyKey = branding.fontBody || 'manrope';
        var displayKey = branding.fontDisplay || 'fraunces';
        var bodyFont = FONT_STACKS[bodyKey] || FONT_STACKS.manrope;
        var displayFont = FONT_STACKS[displayKey] || FONT_STACKS.fraunces;
        ensureDesignerFonts(bodyKey, displayKey);
        board.style.fontFamily = bodyFont.css;
        board.style.color = branding.inkColor || '#102A33';
        // Same tokens as live custom-portal.css / applySiteChrome.
        board.style.setProperty('--pd-font-body', bodyFont.css);
        board.style.setProperty('--pd-font-display', displayFont.css);
        board.style.setProperty('--cp-font-body', bodyFont.css);
        board.style.setProperty('--cp-font-display', displayFont.css);
        board.style.setProperty('--cp-ink', branding.inkColor || '#102A33');
        board.style.setProperty('--cp-accent', branding.accentColor || '#0052CC');
        board.style.setProperty('--cp-btn-radius',
            (branding.buttonRadius != null ? branding.buttonRadius : 999) + 'px');
        board.style.setProperty('--cp-radius',
            (branding.surfaceRadius != null ? branding.surfaceRadius : 22) + 'px');
        if (branding.buttonBackground) {
            board.style.setProperty('--cp-btn-bg', String(branding.buttonBackground));
        }
        if (branding.buttonColor) {
            board.style.setProperty('--cp-btn-color', String(branding.buttonColor));
        }
        if (branding.surfaceColor) {
            board.style.setProperty('--cp-surface', String(branding.surfaceColor));
        }
        if (branding.surfaceBorder) {
            board.style.setProperty('--cp-surface-border', String(branding.surfaceBorder));
        }
        if (branding.mutedColor) {
            board.style.setProperty('--cp-muted', String(branding.mutedColor));
        }
    }

    function layerDisplayName(el) {
        if (!el) {
            return '';
        }
        if (el.type === 'portalTile') {
            var tileName = (el.props && el.props.title) || el.name || '';
            if (tileName && tileName !== el.type && tileName !== 'portalTile') {
                return tileName;
            }
            return TYPE_LABELS.portalTile;
        }
        var typed = TYPE_LABELS[el.type] || el.type;
        var name = el.name || '';
        // Migrate leftover English tool names from older templates.
        if (!name || name === el.type || name === 'Hero' || name === 'Rect'
                || name === 'Image' || name === 'Nav' || name === 'Text') {
            return typed;
        }
        return name;
    }

    function safeParse(text, fallback) {
        try {
            return JSON.parse(text || '');
        } catch (e) {
            return fallback;
        }
    }

    function block(type, x, y, w, h, z, props) {
        return {
            id: type + '-' + z + '-' + x,
            type: type,
            name: TYPE_LABELS[type] || type,
            x: x,
            y: y,
            w: w,
            h: h,
            z: z,
            locked: false,
            hidden: false,
            props: props || {}
        };
    }

    function starterTemplate() {
        return {
            version: 1,
            artboardWidth: 1200,
            artboardHeight: 980,
            pages: {
                home: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {
                        borderRadius: 16,
                        background: 'rgba(255,255,255,0.92)',
                        color: '#172B4D',
                        buttonRadius: 999,
                        buttonBackground: '#0052CC',
                        buttonColor: '#FFFFFF'
                    }),
                    block('hero', 40, 108, 1120, 340, 20, {
                        useBrand: true,
                        borderRadius: 3,
                        padding: 36,
                        color: '#FFFFFF',
                        background: 'linear-gradient(135deg,#0052CC,#0747A6)',
                        gradientAngle: 135,
                        gradientFrom: '#0052CC',
                        gradientTo: '#0747A6'
                    }),
                    block('portalGrid', 40, 472, 1120, 460, 30, {
                        title: 'Куда обратиться',
                        lead: 'Те же проекты и типы запросов Jira Service Management.',
                        tileBackground: '#FFFFFF',
                        tileColor: '#172B4D',
                        tileTitleColor: '#172B4D',
                        tileBorder: '1px solid #DFE1E6',
                        tileBorderRadius: 3,
                        tilePadding: 16,
                        tileShadow: '0 1px 1px rgba(9,30,66,0.13)'
                    })
                ] },
                desk: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)', color: '#172B4D',
                        buttonRadius: 999, buttonBackground: '#0052CC', buttonColor: '#FFFFFF'
                    }),
                    block('text', 40, 108, 1120, 48, 20, { text: 'Типы запросов', fontSize: 28, fontWeight: 700, color: '#172B4D' }),
                    block('requestTypeGrid', 40, 172, 1120, 720, 30, {
                        title: '',
                        lead: '',
                        tileBackground: '#FFFFFF',
                        tileColor: '#5E6C84',
                        tileTitleColor: '#172B4D',
                        tileBorder: '1px solid #DFE1E6',
                        tileBorderRadius: 8,
                        tilePadding: 20,
                        tileShadow: 'none'
                    })
                ] },
                create: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)', color: '#172B4D',
                        buttonRadius: 999, buttonBackground: '#0052CC', buttonColor: '#FFFFFF'
                    }),
                    block('createForm', 40, 108, 1120, 760, 30, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.9)', title: 'Новая заявка'
                    })
                ] },
                requests: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)', color: '#172B4D',
                        buttonRadius: 999, buttonBackground: '#0052CC', buttonColor: '#FFFFFF'
                    }),
                    block('requestList', 40, 108, 1120, 760, 30, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.9)', title: 'Мои заявки'
                    })
                ] },
                request: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)', color: '#172B4D',
                        buttonRadius: 999, buttonBackground: '#0052CC', buttonColor: '#FFFFFF'
                    }),
                    block('requestHeader', 40, 108, 760, 110, 20, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)',
                        title: 'DEMO-123 Не печатает принтер'
                    }),
                    block('requestFields', 40, 236, 760, 280, 21, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)',
                        title: 'Детали'
                    }),
                    block('requestComments', 40, 532, 760, 340, 22, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)',
                        title: 'Комментарии'
                    }),
                    block('slaBlock', 820, 108, 340, 280, 25, {
                        title: 'SLA',
                        borderRadius: 16,
                        background: 'rgba(255,255,255,0.92)'
                    })
                ] },
                profile: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)', color: '#172B4D',
                        buttonRadius: 999, buttonBackground: '#0052CC', buttonColor: '#FFFFFF'
                    }),
                    block('profileCard', 40, 108, 1120, 320, 20, {
                        borderRadius: 16, background: 'rgba(255,255,255,0.92)',
                        title: 'Профиль',
                        lead: 'Данные вашей учётной записи в Jira.'
                    })
                ] }
            }
        };
    }

    function ensureProfilePage(layout) {
        if (!layout || !layout.pages) {
            return layout;
        }
        var page = layout.pages.profile;
        if (!page || !page.elements || !page.elements.length) {
            layout.pages.profile = starterTemplate().pages.profile;
        }
        return layout;
    }

    function ensureRequestSlaBlock(layout) {
        if (!layout || !layout.pages || !layout.pages.request) {
            return layout;
        }
        var page = layout.pages.request;
        if (!page.elements) {
            page.elements = [];
        }
        var i;
        for (i = 0; i < page.elements.length; i++) {
            if (page.elements[i] && page.elements[i].type === 'slaBlock') {
                return layout;
            }
        }
        page.elements.push(block('slaBlock', 820, 108, 340, 280, 25, {
            title: 'SLA',
            borderRadius: 16,
            background: 'rgba(255,255,255,0.92)'
        }));
        return layout;
    }

    function pageHasRequestRegions(page) {
        if (!page || !page.elements) {
            return false;
        }
        var i;
        for (i = 0; i < page.elements.length; i++) {
            var t = page.elements[i] && page.elements[i].type;
            if (t === 'requestHeader' || t === 'requestFields' || t === 'requestComments') {
                return true;
            }
        }
        return false;
    }

    /** Split legacy monolithic requestDetail into movable regions (Figma path). */
    function ensureRequestRegions(layout) {
        if (!layout || !layout.pages || !layout.pages.request) {
            return layout;
        }
        var page = layout.pages.request;
        if (!page.elements) {
            page.elements = [];
        }
        var detail = null;
        var next = [];
        var i;
        for (i = 0; i < page.elements.length; i++) {
            if (page.elements[i] && page.elements[i].type === 'requestDetail') {
                detail = page.elements[i];
            } else {
                next.push(page.elements[i]);
            }
        }
        if (pageHasRequestRegions(page)) {
            if (detail) {
                page.elements = next;
                dirty = true;
            }
            if (repairRequestRegionStack(page)) {
                dirty = true;
            }
            return layout;
        }
        var x = detail ? (detail.x || 40) : 40;
        var y = detail ? (detail.y || 108) : 108;
        var w = detail ? (detail.w || 760) : 760;
        var h = detail ? (detail.h || 760) : 760;
        var z = detail ? (detail.z || 20) : 20;
        var bg = (detail && detail.props && detail.props.background) || 'rgba(255,255,255,0.92)';
        var radius = (detail && detail.props && detail.props.borderRadius != null)
            ? detail.props.borderRadius : 16;
        var title = (detail && detail.props && detail.props.title) || 'Заявка';
        var headerH = Math.max(96, Math.min(140, Math.round(h * 0.14)));
        var fieldsH = Math.max(200, Math.min(320, Math.round(h * 0.34)));
        var gap = 16;
        var commentsY = y + headerH + gap + fieldsH + gap;
        var commentsH = Math.max(220, h - headerH - fieldsH - gap * 2);
        next.push(block('requestHeader', x, y, w, headerH, z, {
            title: title, borderRadius: radius, background: bg
        }));
        next.push(block('requestFields', x, y + headerH + gap, w, fieldsH, z + 1, {
            title: 'Детали', borderRadius: radius, background: bg
        }));
        next.push(block('requestComments', x, commentsY, w, commentsH, z + 2, {
            title: 'Комментарии', borderRadius: radius, background: bg
        }));
        page.elements = next;
        return layout;
    }

    /**
     * Reading order on the request page: header → fields → comments (top to bottom).
     * If the user/migration left the title under «Детали», restack without changing x/w.
     */
    function repairRequestRegionStack(page) {
        if (!page || !page.elements) {
            return false;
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
            return false;
        }
        if ((header.y || 0) <= (fields.y || 0)) {
            return false;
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
        var commentsH = comments ? (comments.h || 340) : 0;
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
            comments.h = commentsH;
        }
        return true;
    }

    function isBlank(layout) {
        var pages;
        var name;
        if (!layout || !layout.pages) {
            return true;
        }
        pages = layout.pages;
        for (name in pages) {
            if (pages.hasOwnProperty(name) && pages[name].elements && pages[name].elements.length) {
                return false;
            }
        }
        return true;
    }

    function readJsonScript(id) {
        var node = document.getElementById(id);
        if (!node) {
            return null;
        }
        return safeParse(node.textContent || node.innerText || '', null);
    }

    function uid(prefix) {
        return (prefix || 'el') + '-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 10000);
    }

    function page() {
        if (!doc.pages[pageId]) {
            doc.pages[pageId] = { elements: [] };
        }
        return doc.pages[pageId];
    }

    function elements() {
        return page().elements || (page().elements = []);
    }

    function find(id) {
        var list = elements();
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i].id === id) {
                return list[i];
            }
        }
        return null;
    }

    function sorted() {
        return elements().slice().sort(function (a, b) {
            return (a.z || 0) - (b.z || 0);
        });
    }

    function pushHistory() {
        history = history.slice(0, historyIndex + 1);
        history.push(JSON.stringify(doc));
        if (history.length > 80) {
            history.shift();
        }
        historyIndex = history.length - 1;
        dirty = true;
    }

    function undo() {
        if (historyIndex <= 0) {
            return;
        }
        historyIndex -= 1;
        doc = JSON.parse(history[historyIndex]);
        selectedId = null;
        renderAll();
    }

    function redo() {
        if (historyIndex >= history.length - 1) {
            return;
        }
        historyIndex += 1;
        doc = JSON.parse(history[historyIndex]);
        selectedId = null;
        renderAll();
    }

    function api(path) {
        return contextPath + path;
    }

    function putJson(url, body, ok, fail) {
        var xhr = new XMLHttpRequest();
        xhr.open('PUT', url, true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4) {
                if (xhr.status >= 200 && xhr.status < 300) {
                    ok && ok(xhr.responseText || '');
                } else {
                    fail && fail(xhr.status, xhr.responseText || '');
                }
            }
        };
        xhr.send(JSON.stringify(body));
    }

    function setStatus(text) {
        var node = document.getElementById('pd-status');
        if (node) {
            node.textContent = text || '';
        }
    }

    function zoomPercent() {
        return Math.round(zoom * 100) + '%';
    }

    function updateZoomLabel() {
        var node = document.getElementById('pd-zoom-label');
        if (node) {
            node.textContent = zoomPercent();
        }
    }

    function fitZoom() {
        var wrap = document.querySelector('.pd-canvas-wrap');
        var aw = doc.artboardWidth || 1200;
        var ah = doc.artboardHeight || 900;
        if (!wrap) {
            zoom = 0.55;
            return;
        }
        // Leave room for dock, HUD and side margins so the whole board fits on screen.
        var availW = Math.max(160, wrap.clientWidth - 48);
        var availH = Math.max(160, wrap.clientHeight - 96);
        var byW = availW / aw;
        var byH = availH / ah;
        zoom = Math.max(0.15, Math.min(0.85, Math.min(byW, byH)));
        fitMode = true;
        updateZoomLabel();
    }

    function applyWheelZoom(evt) {
        if (!evt) {
            return;
        }
        evt.preventDefault();
        fitMode = false;
        var step = evt.deltaY > 0 ? -0.05 : 0.05;
        // Some mice report large deltas — keep steps small.
        if (Math.abs(evt.deltaY) > 80) {
            step = evt.deltaY > 0 ? -0.08 : 0.08;
        }
        zoom = Math.max(0.15, Math.min(1.5, Math.round((zoom + step) * 100) / 100));
        renderCanvas();
    }

    function setPropsOpen(open) {
        propsOpen = !!open;
        if (!root) {
            return;
        }
        if (propsOpen) {
            root.classList.add('pd-props-open');
        } else {
            root.classList.remove('pd-props-open');
        }
        var drawer = document.getElementById('pd-drawer');
        if (drawer) {
            drawer.setAttribute('aria-hidden', propsOpen ? 'false' : 'true');
        }
        var toggle = document.getElementById('pd-props-toggle');
        if (toggle) {
            if (propsOpen) {
                toggle.classList.add('pd-active');
            } else {
                toggle.classList.remove('pd-active');
            }
        }
    }

    function shell() {
        // Layout C: full canvas, floating dock, non-modal properties drawer.
        // Click/drag never auto-opens properties — only «Свойства» or double-click.
        root.innerHTML = ''
            + '<div class="pd-top">'
            +   '<div class="pd-pages" id="pd-pages"></div>'
            +   '<div class="pd-top-right">'
            +     '<span class="pd-status" id="pd-status"></span>'
            +     '<button type="button" class="aui-button" id="pd-live-refresh" title="Подтянуть порталы, типы, заявки и SLA из JSM">Живые данные</button>'
            +     '<button type="button" class="aui-button" id="pd-props-toggle">Свойства</button>'
            +     '<button type="button" class="aui-button aui-button-primary" id="pd-save">Сохранить</button>'
            +   '</div>'
            + '</div>'
            + '<div class="pd-contract" role="note">'
            +   '<strong>Контракт артборда:</strong> x/y/w/h слоёв = портал. '
            +   'Виджеты — тот же <code>cp-*</code> markup (PortalWidgets). '
            +   'Превью подтягивает живые данные JSM (порталы, типы, заявки, комментарии, SLA); '
            +   'если API пуст — DEMO-fixtures.'
            + '</div>'
            + '<div class="pd-workspace">'
            +   '<div class="pd-canvas-wrap">'
            +     '<div class="pd-canvas-hud">'
            +       '<button type="button" class="pd-hud-btn" id="pd-undo" title="Отменить">↩</button>'
            +       '<button type="button" class="pd-hud-btn" id="pd-redo" title="Повторить">↪</button>'
            +       '<button type="button" class="pd-hud-btn" id="pd-zoom-out" title="Уменьшить">−</button>'
            +       '<span class="pd-zoom-label" id="pd-zoom-label">100%</span>'
            +       '<button type="button" class="pd-hud-btn" id="pd-zoom-in" title="Увеличить">+</button>'
            +       '<button type="button" class="pd-hud-btn" id="pd-zoom-fit" title="Вписать">Вписать</button>'
            +     '</div>'
            +     '<div class="pd-canvas-stage" id="pd-stage">'
            +       '<div class="pd-artboard" id="pd-artboard"></div>'
            +     '</div>'
            +   '</div>'
            +   '<aside class="pd-drawer" id="pd-drawer" aria-hidden="true">'
            +     '<div class="pd-drawer-head">'
            +       '<strong class="pd-drawer-title">Свойства</strong>'
            +       '<button type="button" class="pd-icon-btn" id="pd-drawer-close" title="Закрыть">✕</button>'
            +     '</div>'
            +     '<div class="pd-drawer-tabs" id="pd-drawer-tabs">'
            +       '<button type="button" class="pd-drawer-tab" data-props-tab="page">Страница</button>'
            +       '<button type="button" class="pd-drawer-tab" data-props-tab="object">Объект</button>'
            +       '<button type="button" class="pd-drawer-tab" data-props-tab="layers">Слои</button>'
            +     '</div>'
            +     '<div class="pd-drawer-body">'
            +       '<div class="pd-props" id="pd-props-page"><div id="pd-inspector-page"></div></div>'
            +       '<div class="pd-props" id="pd-props-object" hidden><div id="pd-inspector-object"></div></div>'
            +       '<div class="pd-layers" id="pd-props-layers" hidden>'
            +         '<div id="pd-layer-list"></div>'
            +       '</div>'
            +     '</div>'
            +   '</aside>'
            +   '<nav class="pd-dock" aria-label="Инструменты">'
            +     '<div class="pd-dock-inner">'
            +       '<div class="pd-tools" id="pd-tools"></div>'
            +       '<span class="pd-dock-sep"></span>'
            +       '<div class="pd-dock-actions">'
            +         '<button type="button" class="pd-dock-btn" id="pd-reset" title="Шаблон портала">Шаблон</button>'
            +         '<button type="button" class="pd-dock-btn" id="pd-portal-tiles" title="Создать отдельный объект на каждый проект">Плитки проектов</button>'
            +         '<button type="button" class="pd-dock-btn" id="pd-backup" title="Скачать бэкап">Бэкап</button>'
            +         '<a class="pd-dock-btn" href="' + portalPath + '" target="_blank" rel="noopener">Портал</a>'
            +       '</div>'
            +     '</div>'
            +   '</nav>'
            + '</div>';
        syncPropsTabUi();
    }

    function syncPropsTabUi() {
        var tabs = document.querySelectorAll('[data-props-tab]');
        var i;
        for (i = 0; i < tabs.length; i++) {
            var tab = tabs[i];
            if (tab.getAttribute('data-props-tab') === propsTab) {
                tab.classList.add('pd-active');
            } else {
                tab.classList.remove('pd-active');
            }
        }
        var page = document.getElementById('pd-props-page');
        var object = document.getElementById('pd-props-object');
        var layers = document.getElementById('pd-props-layers');
        if (page) {
            page.hidden = propsTab !== 'page';
        }
        if (object) {
            object.hidden = propsTab !== 'object';
        }
        if (layers) {
            layers.hidden = propsTab !== 'layers';
        }
    }

    function setPropsTab(tab) {
        if (tab !== 'page' && tab !== 'object' && tab !== 'layers') {
            return;
        }
        propsTab = tab;
        syncPropsTabUi();
    }

    function toolButtons() {
        var host = document.getElementById('pd-tools');
        var tools = [
            ['select', 'Выбор'],
            ['text', 'Текст'],
            ['hero', 'Баннер'],
            ['rect', 'Прямоуг.'],
            ['image', 'Картинка'],
            ['button', 'Кнопка'],
            ['nav', 'Нав.'],
            ['portalGrid', 'Порталы'],
            ['portalTile', 'Плитка'],
            ['requestTypeGrid', 'Типы'],
            ['createForm', 'Форма'],
            ['requestList', 'Заявки'],
            ['requestDetail', 'Карточка'],
            ['requestHeader', 'Шапка заявки'],
            ['requestFields', 'Поля'],
            ['requestComments', 'Коммент.'],
            ['slaBlock', 'SLA'],
            ['profileCard', 'Профиль']
        ];
        var html = '';
        var i;
        for (i = 0; i < tools.length; i++) {
            html += '<button type="button" class="pd-dock-btn' + (tool === tools[i][0] ? ' pd-active' : '')
                + '" data-tool="' + tools[i][0] + '">' + tools[i][1] + '</button>';
        }
        host.innerHTML = html;
    }

    function pageTabs() {
        var host = document.getElementById('pd-pages');
        var ids = ['home', 'desk', 'create', 'requests', 'request', 'profile'];
        var html = '';
        var i;
        for (i = 0; i < ids.length; i++) {
            html += '<button type="button" class="pd-page-tab' + (pageId === ids[i] ? ' pd-active' : '')
                + '" data-page="' + ids[i] + '">' + PAGE_LABELS[ids[i]] + '</button>';
        }
        host.innerHTML = html;
    }

    function propsOf(el) {
        return el.props || (el.props = {});
    }

    function hexForPicker(value, fallback) {
        var raw = String(value || '').trim();
        if (/^#[0-9A-Fa-f]{6}$/.test(raw)) {
            return raw;
        }
        if (/^#[0-9A-Fa-f]{3}$/.test(raw)) {
            return '#' + raw.charAt(1) + raw.charAt(1) + raw.charAt(2) + raw.charAt(2) + raw.charAt(3) + raw.charAt(3);
        }
        return fallback || '#0052CC';
    }

    function parseGradient(bg) {
        var raw = String(bg || '');
        var angle = 135;
        var from = '#0052CC';
        var to = '#0747A6';
        var m = raw.match(/linear-gradient\(\s*([\d.]+)deg\s*,\s*(#[0-9A-Fa-f]{3,8})[^,]*,\s*(#[0-9A-Fa-f]{3,8})/i);
        if (m) {
            angle = parseFloat(m[1]) || 135;
            from = hexForPicker(m[2], from);
            to = hexForPicker(m[3], to);
        }
        return { angle: angle, from: from, to: to };
    }

    function buildGradient(angle, from, to) {
        return 'linear-gradient(' + (angle || 135) + 'deg,' + (from || '#0052CC') + ',' + (to || '#0747A6') + ')';
    }

    function ensureGradientProps(p) {
        if (!p.gradientFrom || !p.gradientTo) {
            var g = parseGradient(p.background || '');
            if (!p.gradientAngle && p.gradientAngle !== 0) {
                p.gradientAngle = g.angle;
            }
            if (!p.gradientFrom) {
                p.gradientFrom = g.from;
            }
            if (!p.gradientTo) {
                p.gradientTo = g.to;
            }
        }
        if (p.useGradient !== false && (p.background || '').indexOf('linear-gradient') === 0) {
            p.useGradient = true;
        }
    }

    function renderElement(el) {
        var node = document.createElement('div');
        node.className = 'pd-el pd-el-' + el.type + (el.id === selectedId ? ' pd-selected' : '')
            + (el.hidden ? ' pd-hidden-el' : '');
        node.setAttribute('data-id', el.id);
        node.style.left = (el.x || 0) + 'px';
        node.style.top = (el.y || 0) + 'px';
        node.style.width = (el.w || 100) + 'px';
        node.style.height = (el.h || 40) + 'px';
        node.style.zIndex = String(el.z || 1);
        node.style.opacity = propsOf(el).opacity == null ? '1' : String(propsOf(el).opacity);
        fillPreview(node, el);
        if (el.id === selectedId) {
            addHandles(node);
        }
        return node;
    }

    function tilePreviewHtml(p) {
        var mode = p.displayMode || 'cards';
        var style = 'background:' + (p.tileBackground || '#FFFFFF')
            + ';color:' + (p.tileColor || '#172B4D')
            + ';border:' + (p.tileBorder || '1px solid #DFE1E6')
            + ';border-radius:' + (p.tileBorderRadius != null ? p.tileBorderRadius : 3) + 'px'
            + ';padding:' + (p.tilePadding != null ? p.tilePadding : 16) + 'px'
            + ';box-shadow:' + (p.tileShadow || 'none');
        var titleColor = p.tileTitleColor || p.tileColor || '#172B4D';
        var map = p.iconMap || {};
        var keys = [];
        var k;
        for (k in map) {
            if (map.hasOwnProperty(k) && map[k]) {
                keys.push(k);
            }
        }
        var iconA = keys[0] ? '<img class="pd-tile-icon" src="' + esc(map[keys[0]]) + '" alt=""/>' : '<span class="pd-tile-icon pd-tile-icon-fallback">I</span>';
        var iconB = keys[1] ? '<img class="pd-tile-icon" src="' + esc(map[keys[1]]) + '" alt=""/>' : '<span class="pd-tile-icon pd-tile-icon-fallback">H</span>';
        var leadA = mode === 'compact' ? '' : '<span>Пример проекта</span>';
        var leadB = mode === 'compact' ? '' : '<span>Пример проекта</span>';
        var wrapClass = 'pd-tile-preview'
            + (mode === 'list' ? ' pd-tile-preview-list' : '')
            + (mode === 'compact' ? ' pd-tile-preview-compact' : '');
        return '<div class="' + wrapClass + '">'
            + '<div class="pd-tile" style="' + style + '">' + iconA + '<div><strong style="color:' + titleColor + '">IT Support</strong>' + leadA + '</div></div>'
            + '<div class="pd-tile" style="' + style + '">' + iconB + '<div><strong style="color:' + titleColor + '">HR Help</strong>' + leadB + '</div></div>'
            + '</div>';
    }

    function chromeProps() {
        return {
            borderRadius: branding.headerBorderRadius != null ? branding.headerBorderRadius : 16,
            background: branding.headerBackground || 'rgba(255,255,255,0.92)',
            color: branding.headerColor || '#172B4D',
            border: branding.headerBorder || '1px solid rgba(16,42,51,0.08)',
            buttonRadius: branding.buttonRadius != null ? branding.buttonRadius : 999,
            buttonBackground: branding.buttonBackground || branding.accentColor || '#0052CC',
            buttonColor: branding.buttonColor || '#FFFFFF'
        };
    }

    function applyChromeToNavProps(p) {
        var chrome = chromeProps();
        p.borderRadius = chrome.borderRadius;
        p.background = chrome.background;
        p.color = chrome.color;
        p.border = chrome.border;
        p.buttonRadius = chrome.buttonRadius;
        p.buttonBackground = chrome.buttonBackground;
        p.buttonColor = chrome.buttonColor;
    }

    function syncChromeToAllPages() {
        if (!doc || !doc.pages) {
            return;
        }
        var name;
        for (name in doc.pages) {
            if (!doc.pages.hasOwnProperty(name) || !doc.pages[name].elements) {
                continue;
            }
            var els = doc.pages[name].elements;
            var i;
            for (i = 0; i < els.length; i++) {
                if (els[i].type === 'nav') {
                    applyChromeToNavProps(propsOf(els[i]));
                }
            }
        }
    }

    function hydrateBrandingChromeFromNav() {
        if (!doc || !doc.pages || !doc.pages.home) {
            return;
        }
        var els = doc.pages.home.elements || [];
        var i;
        var nav = null;
        for (i = 0; i < els.length; i++) {
            if (els[i].type === 'nav') {
                nav = propsOf(els[i]);
                break;
            }
        }
        if (!nav) {
            return;
        }
        if (!branding.headerBackground && nav.background) {
            branding.headerBackground = nav.background;
        }
        if (!branding.headerColor && nav.color) {
            branding.headerColor = nav.color;
        }
        if (!branding.headerBorder && nav.border) {
            branding.headerBorder = nav.border;
        }
        if (branding.headerBorderRadius == null && nav.borderRadius != null) {
            branding.headerBorderRadius = nav.borderRadius;
        }
        if (!branding.buttonBackground && nav.buttonBackground) {
            branding.buttonBackground = nav.buttonBackground;
        }
        if (!branding.buttonColor && nav.buttonColor) {
            branding.buttonColor = nav.buttonColor;
        }
        if (branding.buttonRadius == null && nav.buttonRadius != null) {
            branding.buttonRadius = nav.buttonRadius;
        }
        syncChromeToAllPages();
    }

    function liveFieldText(item, fieldId) {
        var values = item && item.requestFieldValues;
        var i;
        if (!values || !values.length) {
            return '';
        }
        for (i = 0; i < values.length; i++) {
            if (!values[i] || values[i].fieldId !== fieldId) {
                continue;
            }
            var v = values[i].value;
            if (v == null) {
                return '';
            }
            if (typeof v === 'string' || typeof v === 'number') {
                return String(v);
            }
            if (typeof v === 'object') {
                if (v.value != null) {
                    return String(v.value);
                }
                if (v.name != null) {
                    return String(v.name);
                }
                if (v.displayName != null) {
                    return String(v.displayName);
                }
            }
            return '';
        }
        return '';
    }

    function liveRequestTitle(item, issueKey) {
        return liveFieldText(item, 'summary')
            || (item && item.summary)
            || (item && item.requestType && item.requestType.name)
            || (item && item.issueKey)
            || issueKey
            || 'Заявка';
    }

    function desksToFixtures(desks) {
        var out = [];
        var i;
        for (i = 0; i < desks.length; i++) {
            var d = desks[i] || {};
            var title = d.projectName || d.name || ('Портал ' + (d.id || ''));
            out.push({
                title: title,
                lead: (d.projectKey || '') + (d.name && d.projectName ? ' · ' + d.name : ''),
                letter: String(title).charAt(0).toUpperCase()
            });
        }
        return out;
    }

    function typesToFixtures(types) {
        var out = [];
        var i;
        for (i = 0; i < types.length; i++) {
            var t = types[i] || {};
            var title = t.name || ('Тип ' + (t.id || ''));
            out.push({
                title: title,
                lead: t.description || t.helpText || '',
                letter: String(title).charAt(0).toUpperCase()
            });
        }
        return out;
    }

    function resolveDesignerMappedIcon(tileProps, kind, id, deskId) {
        var map = (tileProps && tileProps.iconMap) || {};
        if (kind === 'desk') {
            return map['desk:' + id] || map[String(id)]
                || (livePreview.avatarMap && livePreview.avatarMap[id]) || '';
        }
        return map['type:' + deskId + ':' + id] || map['type:' + id] || map[String(id)] || '';
    }

    function designerTileStyleAttr(p) {
        var styles = [];
        if (!p) {
            return '';
        }
        if (p.tileBackground) {
            styles.push('background:' + p.tileBackground);
        }
        if (p.tileColor) {
            styles.push('color:' + p.tileColor);
        }
        if (p.tileBorderRadius != null && p.tileBorderRadius !== '') {
            var radius = parseInt(p.tileBorderRadius, 10);
            if (isNaN(radius)) {
                radius = 18;
            }
            radius = Math.min(radius, 22);
            styles.push('border-radius:' + radius + 'px');
        }
        if (p.tileBorder) {
            styles.push('border:' + p.tileBorder);
        }
        if (p.tileShadow) {
            styles.push('box-shadow:' + p.tileShadow);
        }
        if (p.tilePadding != null && p.tilePadding !== '') {
            styles.push('padding:' + p.tilePadding + 'px');
        }
        return styles.length ? ' style="' + esc(styles.join(';')) + '"' : '';
    }

    function renderDesignerTileHtml(title, lead, iconUrl, tileProps) {
        var icon = iconUrl
            ? '<img class="cp-tile-icon" src="' + esc(iconUrl) + '" alt=""/>'
            : '<div class="cp-tile-icon cp-tile-icon-fallback" aria-hidden="true">'
                + esc(String(title || '?').charAt(0)) + '</div>';
        var titleStyle = (tileProps && tileProps.tileTitleColor)
            ? ' style="color:' + esc(tileProps.tileTitleColor) + '"'
            : '';
        return '<a class="cp-tile" href="#"' + designerTileStyleAttr(tileProps) + '>'
            + icon
            + '<div class="cp-tile-copy">'
            +   '<h3' + titleStyle + '>' + esc(title || 'Плитка') + '</h3>'
            +   '<p>' + esc(lead || '') + '</p>'
            + '</div>'
            + '</a>';
    }

    function buildLivePortalTilesHtml(tileProps) {
        var desks = livePreview.desks || [];
        var html = '';
        var i;
        for (i = 0; i < desks.length; i++) {
            var desk = desks[i] || {};
            var title = desk.projectName || desk.name || ('Портал ' + (desk.id || ''));
            var lead = desk.description || desk.projectKey || 'Открыть типы запросов';
            html += renderDesignerTileHtml(title, lead,
                resolveDesignerMappedIcon(tileProps, 'desk', desk.id), tileProps);
        }
        return html;
    }

    function findLiveDesk(deskId) {
        if (deskId == null || deskId === '') {
            return null;
        }
        var desks = livePreview.desks || [];
        var i;
        for (i = 0; i < desks.length; i++) {
            if (String(desks[i].id) === String(deskId)) {
                return desks[i];
            }
        }
        return null;
    }

    function pageHasPortalTiles() {
        var page = doc && doc.pages && doc.pages[pageId];
        var els = (page && page.elements) || [];
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'portalTile' && !els[i].hidden) {
                return true;
            }
        }
        return false;
    }

    function usedPortalTileDeskIds(pageName) {
        var page = doc && doc.pages && doc.pages[pageName || pageId];
        var els = (page && page.elements) || [];
        var used = {};
        var i;
        for (i = 0; i < els.length; i++) {
            if (els[i] && els[i].type === 'portalTile' && els[i].props && els[i].props.deskId) {
                used[String(els[i].props.deskId)] = true;
            }
        }
        return used;
    }

    function defaultPortalTileChrome(fromProps) {
        var src = fromProps || {};
        return {
            tileBackground: src.tileBackground || '#FFFFFF',
            tileColor: src.tileColor || '#172B4D',
            tileTitleColor: src.tileTitleColor || '#172B4D',
            tileBorder: src.tileBorder || '1px solid #DFE1E6',
            tileBorderRadius: src.tileBorderRadius != null ? src.tileBorderRadius : 3,
            tilePadding: src.tilePadding != null ? src.tilePadding : 16,
            tileShadow: src.tileShadow || '0 1px 1px rgba(9,30,66,0.13)',
            displayMode: src.displayMode || 'cards'
        };
    }

    function assignNextDeskToTile(el) {
        if (!el || !el.props) {
            return;
        }
        var desks = livePreview.desks || [];
        var used = usedPortalTileDeskIds();
        var i;
        for (i = 0; i < desks.length; i++) {
            var id = String(desks[i].id);
            if (!used[id]) {
                el.props.deskId = id;
                el.name = desks[i].projectName || desks[i].name || ('Портал ' + id);
                el.props.title = el.name;
                el.props.lead = desks[i].description || desks[i].projectKey || '';
                return;
            }
        }
        if (!el.name || el.name === TYPE_LABELS.portalTile) {
            el.name = 'Плитка портала';
        }
    }

    function explodePortalGridToTiles() {
        if (pageId !== 'home') {
            pageId = 'home';
            renderAll();
        }
        var desks = livePreview.desks || [];
        if (!desks.length) {
            setStatus('Нет живых порталов. Нажмите «Живые данные», затем снова «Плитки проектов».');
            loadLivePreviewData(true);
            return;
        }
        pushHistory();
        var page = doc.pages.home;
        if (!page.elements) {
            page.elements = [];
        }
        var grid = null;
        var i;
        for (i = 0; i < page.elements.length; i++) {
            if (page.elements[i].type === 'portalGrid' && !page.elements[i].hidden) {
                grid = page.elements[i];
                break;
            }
        }
        var used = usedPortalTileDeskIds('home');
        var chrome = defaultPortalTileChrome(grid && grid.props);
        var baseX = grid ? (grid.x || 40) : 40;
        var baseY = grid ? ((grid.y || 472) + 72) : 472;
        var tileW = 280;
        var tileH = 108;
        var gap = 16;
        var cols = 3;
        var maxZ = 1;
        for (i = 0; i < page.elements.length; i++) {
            maxZ = Math.max(maxZ, page.elements[i].z || 1);
        }
        var created = 0;
        for (i = 0; i < desks.length; i++) {
            var d = desks[i] || {};
            var id = String(d.id);
            if (used[id]) {
                continue;
            }
            var col = created % cols;
            var row = Math.floor(created / cols);
            var title = d.projectName || d.name || ('Портал ' + id);
            var props = {
                deskId: id,
                title: title,
                lead: d.description || d.projectKey || '',
                tileBackground: chrome.tileBackground,
                tileColor: chrome.tileColor,
                tileTitleColor: chrome.tileTitleColor,
                tileBorder: chrome.tileBorder,
                tileBorderRadius: chrome.tileBorderRadius,
                tilePadding: chrome.tilePadding,
                tileShadow: chrome.tileShadow,
                displayMode: chrome.displayMode
            };
            if (grid && grid.props && grid.props.iconMap) {
                props.iconMap = grid.props.iconMap;
            }
            page.elements.push({
                id: uid('portalTile'),
                type: 'portalTile',
                name: title,
                x: Math.round(baseX + col * (tileW + gap)),
                y: Math.round(baseY + row * (tileH + gap)),
                w: tileW,
                h: tileH,
                z: maxZ + 1 + created,
                locked: false,
                hidden: false,
                props: props
            });
            created += 1;
        }
        if (grid) {
            grid.props = grid.props || {};
            grid.props.tilesAsObjects = true;
            if ((grid.h || 0) > 100) {
                grid.h = 88;
            }
        }
        dirty = true;
        selectedId = null;
        renderAll();
        if (created) {
            setStatus('Создано объектов-плиток: ' + created + '. Расставьте и сохраните.');
        } else {
            setStatus('Все проекты уже вынесены в отдельные объекты.');
        }
    }

    function buildLiveTypeTilesHtml(tileProps) {
        var types = livePreview.types || [];
        var html = '';
        var i;
        for (i = 0; i < types.length; i++) {
            var type = types[i] || {};
            var title = type.name || ('Тип ' + (type.id || ''));
            var lead = type.description || type.helpText || '';
            var icon = resolveDesignerMappedIcon(tileProps, 'type', type.id)
                || (type.icon && type.icon._links && type.icon._links.iconUrls
                    && (type.icon._links.iconUrls['48x48'] || type.icon._links.iconUrls['32x32']))
                || '';
            html += renderDesignerTileHtml(title, lead, icon, tileProps);
        }
        return html;
    }

    function isDarkHeroInk(color) {
        var c = String(color || '').trim().toLowerCase();
        if (!c || c === '#fff' || c === '#ffffff' || c === 'white') {
            return false;
        }
        // Common ink tokens wrongly stamped onto hero by the color picker default.
        return c === '#172b4d' || c === '#102a33' || c === '#000' || c === '#000000'
            || c === 'rgb(23, 43, 77)' || c === 'rgba(23, 43, 77, 1)';
    }

    function repairHeroColors(documentLayout) {
        if (!documentLayout || !documentLayout.pages) {
            return;
        }
        var pageName;
        for (pageName in documentLayout.pages) {
            if (!documentLayout.pages.hasOwnProperty(pageName)) {
                continue;
            }
            var page = documentLayout.pages[pageName];
            var els = (page && page.elements) || [];
            var i;
            for (i = 0; i < els.length; i++) {
                if (!els[i] || els[i].type !== 'hero') {
                    continue;
                }
                var hp = els[i].props || (els[i].props = {});
                if (!hp.color || isDarkHeroInk(hp.color)) {
                    hp.color = '#FFFFFF';
                }
            }
        }
    }

    function loadProjectAvatarsForPreview(desks, gen, done) {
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
                getJson(api('/rest/api/2/project/' + encodeURIComponent(projectRef)), function (text) {
                    if (gen !== livePreview.gen) {
                        finishOne();
                        return;
                    }
                    try {
                        var project = JSON.parse(text);
                        map[desk.id] = (project.avatarUrls
                            && (project.avatarUrls['48x48'] || project.avatarUrls['32x32']
                                || project.avatarUrls['24x24'])) || '';
                    } catch (e) {
                        // ignore
                    }
                    finishOne();
                }, function () {
                    finishOne();
                });
            })(desks[i]);
        }
        if (pending === 0) {
            done(map);
        }
    }

    function requestsToPreviewItems(values) {
        var out = [];
        var i;
        var limit = Math.min(values.length, 8);
        for (i = 0; i < limit; i++) {
            var item = values[i] || {};
            var reporter = item.reporter || {};
            out.push({
                issueKey: item.issueKey || item.key || '',
                summary: liveRequestTitle(item, item.issueKey || item.key),
                status: (item.currentStatus && item.currentStatus.status) || '',
                reporter: reporter.displayName || reporter.name || ''
            });
        }
        return out;
    }

    function buildLiveDetailsHtml(item, issueKey) {
        var title = liveRequestTitle(item, issueKey);
        var summary = liveFieldText(item, 'summary') || (item && item.summary) || '';
        var html = '';
        html += '<dt>Ключ</dt><dd>' + esc(item.issueKey || issueKey) + '</dd>';
        html += '<dt>Статус</dt><dd>'
            + esc((item.currentStatus && item.currentStatus.status) || '—') + '</dd>';
        if (summary && summary !== title) {
            html += '<dt>Тема</dt><dd>' + esc(summary) + '</dd>';
        }
        if (item.requestType && item.requestType.name) {
            html += '<dt>Тип</dt><dd>' + esc(item.requestType.name) + '</dd>';
        }
        if (item.reporter) {
            var reporterLabel = item.reporter.displayName || item.reporter.name || 'Автор';
            html += '<dt>Автор</dt><dd class="cp-person">'
                + '<span class="cp-avatar cp-avatar-fallback cp-avatar-inline" aria-hidden="true">'
                + esc(String(reporterLabel).charAt(0).toUpperCase())
                + '</span><span>' + esc(reporterLabel) + '</span></dd>';
        }
        if (item.createdDate && item.createdDate.friendly) {
            html += '<dt>Создано</dt><dd>' + esc(item.createdDate.friendly) + '</dd>';
        }
        var shown = { summary: true, description: true, attachment: true };
        var values = item.requestFieldValues || [];
        var i;
        for (i = 0; i < values.length; i++) {
            var entry = values[i];
            if (!entry || !entry.fieldId || shown[entry.fieldId]) {
                continue;
            }
            var text = liveFieldText(item, entry.fieldId);
            if (!text) {
                continue;
            }
            shown[entry.fieldId] = true;
            html += '<dt>' + esc(entry.label || entry.fieldId) + '</dt>';
            html += '<dd>' + esc(text).replace(/\r?\n/g, '<br/>') + '</dd>';
        }
        return html;
    }

    function buildLiveCommentsHtml(comments) {
        var html = '';
        var i;
        for (i = 0; i < comments.length; i++) {
            var c = comments[i] || {};
            var author = c.author || {};
            var authorName = author.displayName || author.name || 'Участник';
            html += ''
                + '<div class="cp-comment">'
                +   '<div class="cp-comment-head">'
                +     '<span class="cp-avatar cp-avatar-fallback cp-avatar-comment" aria-hidden="true">'
                +       esc(String(authorName).charAt(0).toUpperCase())
                +     '</span>'
                +     '<div class="cp-comment-meta">' + esc(authorName)
                +       (c.created && c.created.friendly ? ' · ' + esc(c.created.friendly) : '')
                +     '</div>'
                +   '</div>'
                +   '<div class="cp-comment-body">' + esc(c.body || '').replace(/\r?\n/g, '<br/>') + '</div>'
                + '</div>';
        }
        return html || '<p class="cp-empty">Комментариев пока нет.</p>';
    }

    function paintDesignerSla(host, model) {
        if (!host) {
            return;
        }
        host.innerHTML = '';
        if (!model || !model.enabled || !window.PortalSlaRender
                || typeof window.PortalSlaRender.render !== 'function') {
            host.style.display = 'none';
            return;
        }
        var blocks = model.blocks || [];
        var i;
        for (i = 0; i < blocks.length; i++) {
            var block = blocks[i];
            if (!block || block.zone === 'my-requests') {
                continue;
            }
            var renderBlock = {};
            var key;
            for (key in block) {
                if (block.hasOwnProperty(key)) {
                    renderBlock[key] = block[key];
                }
            }
            renderBlock.collapsed = false;
            var mount = document.createElement('div');
            if (window.PortalSlaRender.render(mount, renderBlock, model, {
                editor: false,
                dense: false,
                embed: true,
                hideEmbedLabel: true
            })) {
                while (mount.firstChild) {
                    var node = mount.firstChild;
                    if (node.nodeType === 1) {
                        node.className = (node.className || '')
                            + ' psla-theme-' + ((block.theme === 'jira') ? 'jira' : 'brand')
                            + ' psla-embed';
                    }
                    host.appendChild(node);
                }
            }
        }
        host.style.display = host.firstChild ? '' : 'none';
    }

    function livePreviewStatusText() {
        if (livePreview.loading) {
            return 'Загрузка живых данных JSM…';
        }
        if (livePreview.source === 'live' && livePreview.request) {
            return 'Живые данные: '
                + (livePreview.desks.length ? livePreview.desks.length + ' порт. · ' : '')
                + (livePreview.requests.length ? livePreview.requests.length + ' заявок · ' : '')
                + (livePreview.slaIssueKey || livePreview.request.issueKey || '');
        }
        if (livePreview.source === 'partial') {
            return 'Частично живые данные'
                + (livePreview.error ? ' (' + livePreview.error + ')' : '')
                + ' — заявка DEMO';
        }
        if (livePreview.error) {
            return 'DEMO-превью (' + livePreview.error + ')';
        }
        return 'DEMO-превью';
    }

    function finishLivePreview(gen, source, error) {
        if (gen !== livePreview.gen) {
            return;
        }
        livePreview.loading = false;
        livePreview.ready = true;
        livePreview.source = source || 'demo';
        livePreview.error = error || '';
        setStatus(livePreviewStatusText());
        renderAll();
    }

    function loadLiveSampleRequest(gen, issueKey, done) {
        getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(issueKey)), function (text) {
            if (gen !== livePreview.gen) {
                return;
            }
            var item;
            try {
                item = JSON.parse(text);
            } catch (e) {
                done && done(null);
                return;
            }
            var key = item.issueKey || issueKey;
            var title = liveRequestTitle(item, key);
            livePreview.request = {
                issueKey: key,
                summary: title,
                status: (item.currentStatus && item.currentStatus.status) || '',
                typeName: (item.requestType && item.requestType.name) || '',
                created: (item.createdDate && item.createdDate.friendly) || '',
                reporter: (item.reporter && (item.reporter.displayName || item.reporter.name)) || '',
                description: liveFieldText(item, 'description') || ''
            };
            livePreview.detailsHtml = buildLiveDetailsHtml(item, key);
            livePreview.slaIssueKey = key;
            getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(key) + '/comment?limit=20'),
                function (cText) {
                    if (gen !== livePreview.gen) {
                        return;
                    }
                    var comments = [];
                    try {
                        comments = pageValues(JSON.parse(cText));
                    } catch (e2) {
                        comments = [];
                    }
                    livePreview.commentsHtml = buildLiveCommentsHtml(comments);
                    getJson(api('/rest/dynamic-fields/1.0/portal-sla/portal/request/'
                        + encodeURIComponent(key)), function (sText) {
                        if (gen !== livePreview.gen) {
                            return;
                        }
                        try {
                            livePreview.slaModel = JSON.parse(sText);
                        } catch (e3) {
                            livePreview.slaModel = null;
                        }
                        done && done(item);
                    }, function () {
                        livePreview.slaModel = null;
                        done && done(item);
                    });
                }, function () {
                    livePreview.commentsHtml = '<p class="cp-empty">Комментариев пока нет.</p>';
                    getJson(api('/rest/dynamic-fields/1.0/portal-sla/portal/request/'
                        + encodeURIComponent(key)), function (sText) {
                        try {
                            livePreview.slaModel = JSON.parse(sText);
                        } catch (e4) {
                            livePreview.slaModel = null;
                        }
                        done && done(item);
                    }, function () {
                        livePreview.slaModel = null;
                        done && done(item);
                    });
                });
        }, function () {
            done && done(null);
        });
    }

    function loadLivePreviewData(force) {
        if (livePreview.loading && !force) {
            return;
        }
        var gen = ++livePreview.gen;
        livePreview.loading = true;
        livePreview.error = '';
        setStatus(livePreviewStatusText());

        var pending = 3;
        var deskOk = false;
        var reqOk = false;
        var meOk = false;

        function tick() {
            pending -= 1;
            if (pending > 0 || gen !== livePreview.gen) {
                return;
            }
            function withAvatars() {
                loadProjectAvatarsForPreview(livePreview.desks || [], gen, function (map) {
                    if (gen !== livePreview.gen) {
                        return;
                    }
                    livePreview.avatarMap = map || {};
                    afterLists();
                });
            }
            if (livePreview.desks.length && !livePreview.types.length) {
                var desk = livePreview.desks[0];
                getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(desk.id)
                    + '/requesttype?limit=50'), function (tText) {
                    if (gen !== livePreview.gen) {
                        return;
                    }
                    try {
                        livePreview.types = pageValues(JSON.parse(tText));
                    } catch (e) {
                        livePreview.types = [];
                    }
                    if (livePreview.types.length) {
                        livePreview.createTypeTitle = livePreview.types[0].name || '';
                    }
                    withAvatars();
                }, function () {
                    withAvatars();
                });
            } else {
                withAvatars();
            }
        }

        function afterLists() {
            if (livePreview.requests.length) {
                var first = livePreview.requests[0];
                var key = first.issueKey || first.key;
                loadLiveSampleRequest(gen, key, function (item) {
                    if (gen !== livePreview.gen) {
                        return;
                    }
                    if (item) {
                        finishLivePreview(gen, 'live', '');
                    } else {
                        finishLivePreview(gen, deskOk || meOk ? 'partial' : 'demo',
                            'не удалось открыть заявку ' + key);
                    }
                });
                return;
            }
            finishLivePreview(gen,
                (deskOk || meOk || livePreview.types.length) ? 'partial' : 'demo',
                reqOk ? 'нет customer-заявок у текущего пользователя' : 'заявки недоступны');
        }

        getJson(api('/rest/api/2/myself'), function (text) {
            if (gen !== livePreview.gen) {
                return;
            }
            try {
                var me = JSON.parse(text);
                livePreview.profile = {
                    name: me.displayName || me.name || 'Пользователь',
                    email: me.emailAddress || '',
                    username: me.name || me.key || ''
                };
                meOk = true;
            } catch (e) {
                livePreview.profile = null;
            }
            tick();
        }, function () {
            tick();
        });

        getJson(api('/rest/servicedeskapi/servicedesk?limit=50'), function (text) {
            if (gen !== livePreview.gen) {
                return;
            }
            try {
                livePreview.desks = pageValues(JSON.parse(text));
                deskOk = livePreview.desks.length > 0;
            } catch (e) {
                livePreview.desks = [];
            }
            tick();
        }, function () {
            tick();
        });

        getJson(api('/rest/servicedeskapi/request?limit=20'), function (text) {
            if (gen !== livePreview.gen) {
                return;
            }
            try {
                livePreview.requests = pageValues(JSON.parse(text));
                reqOk = true;
            } catch (e) {
                livePreview.requests = [];
            }
            tick();
        }, function () {
            tick();
        });
    }

    function fillPreview(node, el) {
        var p = propsOf(el);
        if (el.type === 'nav') {
            applyChromeToNavProps(p);
            node.style.background = 'transparent';
            node.style.padding = '0';
            node.style.overflow = 'hidden';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 16) + 'px';
            if (window.PortalWidgets && window.PortalWidgets.renderNav) {
                node.innerHTML = window.PortalWidgets.renderNav({
                    preview: true,
                    brandName: branding.brandName || 'Niout Help',
                    logoUrl: branding.logoUrl || '',
                    showBrandName: branding.showBrandName !== false,
                    navOrder: branding.navOrder,
                    userName: (livePreview.profile && livePreview.profile.name) || 'Пользователь',
                    active: 'home',
                    borderRadius: p.borderRadius,
                    background: p.background || branding.headerBackground || 'rgba(255,255,255,0.92)',
                    color: p.color || branding.headerColor || '#172B4D',
                    border: p.border || branding.headerBorder || '1px solid rgba(16,42,51,0.08)',
                    buttonRadius: p.buttonRadius,
                    buttonBackground: p.buttonBackground || branding.accentColor || '#0052CC',
                    buttonColor: p.buttonColor || '#FFFFFF',
                    accent: branding.accentColor || '#0052CC'
                });
            } else {
                node.textContent = 'Навигация';
            }
            return;
        }
        if (el.type === 'slaBlock') {
            node.className += ' pd-el-widget pd-el-shared pd-el-sla';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 16) + 'px';
            node.style.background = p.background || 'transparent';
            node.style.overflow = 'visible';
            if (window.PortalWidgets && window.PortalWidgets.renderSlaBlock) {
                if (livePreview.slaModel && livePreview.slaModel.enabled) {
                    node.innerHTML = window.PortalWidgets.renderSlaBlock({
                        title: p.title || 'SLA',
                        hostOnly: true,
                        hideLabel: true
                    });
                    paintDesignerSla(node.querySelector('.cp-sla-canvas'), livePreview.slaModel);
                } else {
                    node.innerHTML = window.PortalWidgets.renderSlaBlock({
                        title: p.title || 'SLA',
                        preview: true
                    });
                }
            } else {
                node.innerHTML = '<p>SLA</p>';
            }
            return;
        }
        if (el.type === 'hero') {
            ensureGradientProps(p);
            var title = p.useBrand !== false ? (branding.brandName || 'Niout Help') : (p.title || 'Баннер');
            var sub = p.useBrand !== false ? (branding.tagline || '') : (p.subtitle || '');
            var bg = p.useGradient ? buildGradient(p.gradientAngle, p.gradientFrom, p.gradientTo) : (p.background || branding.accentColor || '#0052CC');
            if (p.useGradient) {
                p.background = bg;
            }
            // Layer chrome transparent — hero paints itself (same as live .cp-layout-el).
            node.style.background = 'transparent';
            node.style.color = 'inherit';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 28) + 'px';
            node.style.padding = '0';
            node.style.overflow = 'hidden';
            if (window.PortalWidgets) {
                node.innerHTML = window.PortalWidgets.renderHero({
                    title: title,
                    subtitle: sub,
                    background: bg,
                    color: p.color || '#FFFFFF',
                    borderRadius: p.borderRadius != null ? p.borderRadius : 28,
                    padding: p.padding != null ? p.padding : 36
                });
            } else {
                node.style.background = bg;
                node.style.color = p.color || '#FFFFFF';
                node.style.padding = (p.padding != null ? p.padding : 36) + 'px';
                node.innerHTML = '<h1>' + esc(title) + '</h1><p>' + esc(sub) + '</p>';
            }
            return;
        }
        if (el.type === 'text') {
            node.style.color = p.color || '#172B4D';
            node.style.fontSize = (p.fontSize || 16) + 'px';
            node.style.fontWeight = p.fontWeight || 400;
            node.style.fontFamily = p.fontFamily || 'inherit';
            node.style.textAlign = p.align || 'left';
            node.style.background = p.background || 'transparent';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 0) + 'px';
            node.style.padding = (p.padding || 0) + 'px';
            node.textContent = p.text || 'Текст';
            return;
        }
        if (el.type === 'image') {
            if (p.src) {
                node.style.backgroundImage = 'url("' + String(p.src).replace(/"/g, '') + '")';
                node.textContent = '';
            } else {
                node.style.backgroundImage = '';
                node.textContent = 'Загрузите изображение';
            }
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 3) + 'px';
            return;
        }
        if (el.type === 'rect') {
            ensureGradientProps(p);
            node.style.background = p.useGradient
                ? buildGradient(p.gradientAngle, p.gradientFrom, p.gradientTo)
                : (p.background || '#FAFBFC');
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 3) + 'px';
            return;
        }
        if (el.type === 'button') {
            node.style.display = 'grid';
            node.style.placeItems = 'center';
            node.style.background = p.background || (branding.accentColor || '#0052CC');
            node.style.color = p.color || '#FFFFFF';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 3) + 'px';
            node.style.fontWeight = 600;
            node.textContent = p.text || 'Кнопка';
            return;
        }
        if (el.type === 'portalTile') {
            node.className += ' pd-el-widget pd-el-shared pd-el-portal-tile';
            node.style.background = 'transparent';
            node.style.overflow = 'hidden';
            node.style.borderRadius = (p.tileBorderRadius != null ? p.tileBorderRadius : 3) + 'px';
            var desk = findLiveDesk(p.deskId);
            var tileTitle = (p.title != null && String(p.title) !== '')
                ? p.title
                : (desk ? (desk.projectName || desk.name) : 'Плитка портала');
            var tileLead = (p.lead != null && String(p.lead) !== '')
                ? p.lead
                : (desk ? (desk.description || desk.projectKey || '') : 'Выберите проект');
            var tileIcon = p.iconUrl
                || resolveDesignerMappedIcon(p, 'desk', p.deskId)
                || '';
            node.innerHTML = renderDesignerTileHtml(tileTitle, tileLead, tileIcon, p);
            return;
        }
        if (el.type === 'portalGrid' || el.type === 'requestTypeGrid') {
            node.className += ' pd-el-widget pd-el-shared';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 12) + 'px';
            // Match live: only paint layer surface when the layout sets background.
            node.style.background = p.background || 'transparent';
            node.style.overflow = 'visible';
            if (window.PortalWidgets) {
                var gridOpts = {
                    title: p.title || (el.type === 'portalGrid' ? 'Куда обратиться' : TYPE_LABELS[el.type]),
                    lead: p.lead || (el.type === 'portalGrid'
                        ? 'Те же проекты и типы запросов Jira Service Management — в собственной оболочке.'
                        : 'Превью плиток'),
                    preview: true
                };
                var objectTiles = el.type === 'portalGrid'
                    && (p.tilesAsObjects || pageHasPortalTiles());
                if (objectTiles) {
                    gridOpts.omitGrid = true;
                } else if (el.type === 'portalGrid' && livePreview.desks.length) {
                    gridOpts.tilesHtml = buildLivePortalTilesHtml(p);
                } else if (el.type === 'requestTypeGrid' && livePreview.types.length) {
                    gridOpts.tilesHtml = buildLiveTypeTilesHtml(p);
                } else {
                    gridOpts.fixtures = el.type === 'portalGrid'
                        ? window.PortalWidgets.fixtures.portals
                        : window.PortalWidgets.fixtures.types;
                }
                node.innerHTML = window.PortalWidgets.renderGrid(gridOpts);
            } else {
                node.innerHTML = '<h3>' + esc(p.title || TYPE_LABELS[el.type]) + '</h3>'
                    + '<p>' + esc(p.lead || 'Превью плиток') + '</p>' + tilePreviewHtml(p);
            }
            return;
        }
        if (el.type === 'requestList') {
            node.className += ' pd-el-widget pd-el-shared pd-el-request-list';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 16) + 'px';
            node.style.background = p.background || 'transparent';
            node.style.overflow = 'visible';
            if (window.PortalWidgets) {
                var listOpts = {
                    title: p.title || 'Мои заявки',
                    lead: p.lead || (livePreview.requests.length
                        ? 'Живые заявки текущего пользователя'
                        : 'Как список выглядит на портале'),
                    preview: true
                };
                if (livePreview.requests.length) {
                    listOpts.items = requestsToPreviewItems(livePreview.requests);
                }
                node.innerHTML = window.PortalWidgets.renderRequestList(listOpts);
            } else {
                node.innerHTML = '<p>PortalWidgets не загружен</p>';
            }
            return;
        }
        if (el.type === 'createForm') {
            node.className += ' pd-el-widget pd-el-shared pd-el-create-form';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 16) + 'px';
            node.style.background = p.background || 'transparent';
            node.style.overflow = 'visible';
            node.innerHTML = window.PortalWidgets
                ? window.PortalWidgets.renderCreateForm({
                    title: p.title,
                    typeTitle: livePreview.createTypeTitle || undefined,
                    accent: branding.accentColor || '#0052CC',
                    preview: true
                })
                : '<p>PortalWidgets не загружен</p>';
            return;
        }
        if (el.type === 'requestDetail' || el.type === 'requestHeader'
                || el.type === 'requestFields' || el.type === 'requestComments') {
            node.className += ' pd-el-widget pd-el-shared pd-el-request-detail';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 16) + 'px';
            node.style.background = p.background || 'transparent';
            node.style.overflow = 'visible';
            if (!window.PortalWidgets) {
                node.innerHTML = '<p>PortalWidgets не загружен</p>';
                return;
            }
            var hasLiveRequest = !!(livePreview.request && livePreview.request.issueKey);
            var reqOpts = {
                title: p.title,
                accent: branding.accentColor || '#0052CC',
                // Keep form/dropzone inert in the designer; content comes from live data.
                preview: true,
                data: hasLiveRequest ? livePreview.request : undefined,
                detailsHtml: hasLiveRequest ? livePreview.detailsHtml : undefined,
                commentsHtml: hasLiveRequest ? livePreview.commentsHtml : undefined
            };
            if (el.type === 'requestHeader') {
                node.innerHTML = window.PortalWidgets.renderRequestHeader(reqOpts);
            } else if (el.type === 'requestFields') {
                node.innerHTML = window.PortalWidgets.renderRequestFields(reqOpts);
            } else if (el.type === 'requestComments') {
                node.innerHTML = window.PortalWidgets.renderRequestComments(reqOpts);
            } else {
                node.innerHTML = window.PortalWidgets.renderRequestDetail(reqOpts);
            }
            return;
        }
        if (el.type === 'profileCard') {
            node.className += ' pd-el-widget pd-el-shared pd-el-profile-card';
            node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 16) + 'px';
            node.style.background = p.background || 'transparent';
            node.style.overflow = 'visible';
            if (window.PortalWidgets) {
                var profileOpts = {
                    title: p.title || 'Профиль',
                    lead: p.lead || 'Данные вашей учётной записи в Jira.'
                };
                if (livePreview.profile) {
                    profileOpts.data = livePreview.profile;
                } else {
                    profileOpts.preview = true;
                }
                node.innerHTML = window.PortalWidgets.renderProfileCard(profileOpts);
            } else {
                node.innerHTML = '<p>PortalWidgets не загружен</p>';
            }
            return;
        }
        node.className += ' pd-el-widget';
        node.style.borderRadius = (p.borderRadius != null ? p.borderRadius : 12) + 'px';
        node.innerHTML = '<h3>' + esc(TYPE_LABELS[el.type] || el.type) + '</h3>'
            + '<p>' + esc(p.title || p.lead || 'Виджет с данными JSM') + '</p>';
    }

    function addHandles(node) {
        var names = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
        var i;
        for (i = 0; i < names.length; i++) {
            var h = document.createElement('div');
            h.className = 'pd-handle ' + names[i];
            h.setAttribute('data-handle', names[i]);
            node.appendChild(h);
        }
    }

    function esc(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function renderCanvas() {
        var board = document.getElementById('pd-artboard');
        var stage = document.getElementById('pd-stage');
        var aw = doc.artboardWidth || 1200;
        var ah = doc.artboardHeight || 900;
        board.style.width = aw + 'px';
        board.style.height = ah + 'px';
        board.style.transform = 'scale(' + zoom + ')';
        board.style.transformOrigin = 'top left';
        board.style.background = branding.pageBackground
            || 'linear-gradient(165deg, #F3F7F8 0%, #E7EEF1 42%, #F7F1EA 100%)';
        applyArtboardThemeFonts();
        // Size stage to scaled artboard so the wrap does not force scrollbars for overflow from transform.
        stage.style.width = Math.ceil(aw * zoom) + 'px';
        stage.style.height = Math.ceil(ah * zoom) + 'px';
        board.innerHTML = '';
        var list = sorted();
        var i;
        for (i = 0; i < list.length; i++) {
            board.appendChild(renderElement(list[i]));
        }
        updateZoomLabel();
    }

    function renderLayers() {
        var host = document.getElementById('pd-layer-list');
        var list = sorted().slice().reverse();
        var html = '';
        var i;
        for (i = 0; i < list.length; i++) {
            var el = list[i];
            html += '<div class="pd-layer' + (el.id === selectedId ? ' pd-active' : '') + '" data-id="' + el.id + '">'
                + '<button type="button" class="pd-layer-eye" data-eye="' + el.id + '" title="Скрыть/показать">'
                + (el.hidden ? '○' : '●') + '</button>'
                + '<button type="button" class="pd-layer-lock" data-lock="' + el.id + '" title="Замок">'
                + (el.locked ? '🔒' : '🔓') + '</button>'
                + '<span>' + esc(layerDisplayName(el)) + '</span>'
                + '</div>';
        }
        host.innerHTML = html || '<div class="pd-status">Нет слоёв. Добавьте объект с панели инструментов.</div>';
    }

    function field(label, html) {
        return '<div class="pd-field"><label class="pd-field-label">' + esc(label)
            + '</label><div class="pd-field-control">' + html + '</div></div>';
    }

    function sectionTitle(text) {
        return '<div class="pd-section-title">' + esc(text) + '</div>';
    }

    function hint(text) {
        return '<p class="pd-hint">' + text + '</p>';
    }

    function colorField(label, id, value, fallback) {
        var hex = hexForPicker(value, fallback || '#0052CC');
        return field(label,
            '<div class="pd-color-row">'
            + '<input type="color" id="' + id + '-swatch" value="' + esc(hex) + '"/>'
            + '<input class="pd-input" type="text" id="' + id + '" value="' + esc(value || hex) + '"/>'
            + '</div>');
    }

    function rangeField(label, rangeId, numId, value, min, max) {
        var n = value != null ? value : min;
        return field(label,
            '<div class="pd-range-row">'
            + '<input type="range" id="' + rangeId + '" min="' + min + '" max="' + max + '" step="1" value="' + n + '"/>'
            + '<input class="pd-input pd-input-num" type="number" id="' + numId + '" min="' + min + '" max="' + max + '" value="' + n + '"/>'
            + '</div>');
    }

    function radiusField(value) {
        return rangeField('Скругление', 'pd-radius-range', 'pd-radius', value != null ? value : 3, 0, 64);
    }

    function brandPreviewHtml() {
        var accent = branding.accentColor || '#0052CC';
        var name = branding.brandName || 'Niout Help';
        var mark = branding.logoUrl
            ? '<img src="' + esc(branding.logoUrl) + '" alt=""/>'
            : '<div class="pd-brand-mark" style="background:' + esc(accent) + '">'
                + esc(name.charAt(0)) + '</div>';
        return '<div class="pd-brand-preview">' + mark
            + '<div><strong>' + esc(branding.showBrandName === false ? '(только логотип)' : name) + '</strong>'
            + '<span>' + esc(branding.tagline || 'Подзаголовок бренда') + '</span></div></div>';
    }

    function defaultSlaLayout() {
        return {
            version: 1,
            enabled: true,
            hoursPerDay: 0,
            daysPerWeek: 0,
            blocks: [{
                id: 'sla-main',
                variant: 'portal',
                zone: 'in-details',
                title: 'SLA',
                collapsed: false,
                showName: true,
                showStatus: false,
                showPauseIcon: true,
                showBreachTime: true,
                timeMode: 'remaining',
                timeStyle: 'precise',
                textSource: 'portal',
                metricMode: 'all',
                metricIds: [],
                riskPercent: 20,
                refreshSeconds: 60,
                hideWhenEmpty: true,
                showInList: false,
                theme: 'brand',
                customSelector: '',
                customPosition: 'after'
            }],
            selectors: {}
        };
    }

    function ensureSlaLayout() {
        if (!slaLayout || !slaLayout.blocks || !slaLayout.blocks.length) {
            slaLayout = defaultSlaLayout();
        }
        if (!slaLayout.blocks[0]) {
            slaLayout.blocks = defaultSlaLayout().blocks;
        }
        return slaLayout.blocks[0];
    }

    function slaProjectOptionsHtml() {
        var html = '';
        var i;
        if (!slaProjects.length) {
            html += '<option value="">Нет доступных service desk</option>';
            return html;
        }
        for (i = 0; i < slaProjects.length; i++) {
            var p = slaProjects[i];
            html += '<option value="' + esc(p.key) + '"'
                + (String(p.key) === String(slaProjectKey) ? ' selected' : '') + '>'
                + esc((p.name || p.key) + ' (' + p.key + ')') + '</option>';
        }
        return html;
    }

    function slaEditorHtml() {
        var block = ensureSlaLayout();
        var html = '<div class="pd-panel-title" style="margin-top:0.85rem">SLA на портале</div>';
        html += '<p class="pd-status">Настройки <strong>по проекту</strong>: у STP можно выключить список «Мои заявки», '
            + 'у другого проекта — оставить. Сохраняются отдельно для каждого service desk.</p>';
        html += field('Проект',
            '<select class="pd-input" id="pd-sla-project">' + slaProjectOptionsHtml() + '</select>');
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-sla-enabled"'
            + (slaLayout.enabled ? ' checked' : '') + '/> Показывать SLA клиентам</label></div>';
        html += field('Заголовок', '<input class="pd-input" type="text" id="pd-sla-title" value="'
            + esc(block.title || 'SLA') + '"/>');
        html += field('Где на карточке заявки',
            '<select class="pd-input" id="pd-sla-zone">'
            + slaOption('in-details', 'В блоке деталей (рекомендуется)', block.zone || 'in-details')
            + slaOption('after-title', 'Под заголовком', block.zone)
            + slaOption('after-details', 'Под деталями (отдельный блок)', block.zone)
            + slaOption('before-comments', 'Перед комментариями', block.zone)
            + slaOption('after-comments', 'После комментариев', block.zone)
            + slaOption('my-requests', 'Только в «Мои заявки»', block.zone)
            + '</select>');
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-sla-in-list"'
            + (block.showInList ? ' checked' : '')
            + (block.zone === 'my-requests' ? ' disabled' : '')
            + '/> Также компактно в списке «Мои заявки»</label></div>';
        html += field('Тема оформления',
            '<select class="pd-input" id="pd-sla-theme">'
            + slaOption('brand', 'Бренд портала (accent / ink)', block.theme || 'brand')
            + slaOption('jira', 'Классический Jira', block.theme)
            + '</select>');
        html += field('Как показывать',
            '<select class="pd-input" id="pd-sla-variant">'
            + slaOption('portal', 'Как в портале', block.variant)
            + slaOption('plain', 'Одной фразой', block.variant)
            + slaOption('when', 'Дата срока', block.variant)
            + slaOption('facts', 'Осталось и срок', block.variant)
            + slaOption('compact', 'Компактный список', block.variant)
            + slaOption('badges', 'Плашки', block.variant)
            + slaOption('progress', 'Полоса', block.variant)
            + slaOption('cards', 'Подробно', block.variant)
            + slaOption('timeline', 'Хронология', block.variant)
            + slaOption('status-strip', 'В одну строку', block.variant)
            + slaOption('clock', 'Часы', block.variant)
            + slaOption('traffic', 'Светофор', block.variant)
            + '</select>');
        html += field('Какие SLA',
            '<select class="pd-input" id="pd-sla-metric-mode">'
            + slaOption('all', 'Все SLA как у агента', block.metricMode || 'all')
            + slaOption('customer-visible', 'Только с галкой Display on customer portal', block.metricMode)
            + '</select>');
        html += '<p class="pd-status">Агенский вид Jira всегда показывает SLA. Режим «Display on customer portal» '
            + 'нужен только если хотите повторить штатный customer portal. Для кастомного портала обычно — «Все SLA».</p>';
        html += field('Какое время',
            '<select class="pd-input" id="pd-sla-time-mode">'
            + slaOption('remaining', 'Осталось', block.timeMode)
            + slaOption('elapsed', 'Прошло', block.timeMode)
            + slaOption('goal', 'Цель', block.timeMode)
            + '</select>');
        html += field('Формат времени',
            '<select class="pd-input" id="pd-sla-time-style">'
            + slaOption('precise', 'Две единицы (1 д. 2 ч.)', block.timeStyle)
            + slaOption('largest', 'Крупная единица (1 д.)', block.timeStyle)
            + slaOption('spoken', 'Словами', block.timeStyle)
            + '</select>');
        html += field('Откуда текст',
            '<select class="pd-input" id="pd-sla-text-source">'
            + slaOption('portal', 'Стиль портала', block.textSource)
            + slaOption('jira', 'Формат Jira', block.textSource)
            + '</select>');
        html += '<div class="pd-row">'
            + field('Порог «истекает», %', '<input class="pd-input" type="number" id="pd-sla-risk" min="1" max="99" value="'
                + (block.riskPercent != null ? block.riskPercent : 20) + '"/>')
            + field('Обновление, сек', '<input class="pd-input" type="number" id="pd-sla-refresh" min="15" max="600" value="'
                + (block.refreshSeconds != null ? block.refreshSeconds : 60) + '"/>')
            + '</div>';
        html += '<div class="pd-row">'
            + field('Часов в дне (0 = Jira)', '<input class="pd-input" type="number" id="pd-sla-hpd" min="0" max="24" value="'
                + (slaLayout.hoursPerDay != null ? slaLayout.hoursPerDay : 0) + '"/>')
            + field('Дней в неделе (0 = Jira)', '<input class="pd-input" type="number" id="pd-sla-dpw" min="0" max="7" value="'
                + (slaLayout.daysPerWeek != null ? slaLayout.daysPerWeek : 0) + '"/>')
            + '</div>';
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-sla-show-name"'
            + (block.showName !== false ? ' checked' : '') + '/> Имена метрик</label></div>';
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-sla-pause"'
            + (block.showPauseIcon !== false ? ' checked' : '') + '/> Значок паузы</label></div>';
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-sla-breach"'
            + (block.showBreachTime !== false ? ' checked' : '') + '/> Дата срока</label></div>';
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-sla-collapsed"'
            + (block.collapsed ? ' checked' : '') + '/> Свёрнут по умолчанию</label></div>';
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-sla-hide-empty"'
            + (block.hideWhenEmpty !== false ? ' checked' : '') + '/> Скрывать, если SLA нет</label></div>';
        html += '<div class="pd-actions-inline" style="margin-top:8px">'
            + '<button type="button" class="aui-button" id="pd-sla-reset">Сбросить SLA</button>'
            + '</div>';
        return html;
    }

    function slaOption(value, label, current) {
        return '<option value="' + esc(value) + '"'
            + (String(current || '') === value ? ' selected' : '') + '>' + esc(label) + '</option>';
    }

    function themeFontOption(value, label, current) {
        return slaOption(value, label, current);
    }

    function applyThemePreset(name) {
        if (name === 'minimal') {
            branding.fontBody = 'dm-sans';
            branding.fontDisplay = 'georgia';
            branding.surfaceColor = '#FFFFFF';
            branding.surfaceBorder = '1px solid #E6E8EB';
            branding.surfaceRadius = 8;
            branding.mutedColor = '#6B7280';
            branding.density = 'comfortable';
            branding.pageBackground = 'linear-gradient(180deg, #F7F8FA 0%, #EEF1F4 100%)';
            branding.accentColor = branding.accentColor || '#2563EB';
            branding.buttonRadius = 8;
            return;
        }
        if (name === 'editorial') {
            branding.fontBody = 'source-sans';
            branding.fontDisplay = 'literata';
            branding.surfaceColor = 'rgba(255,252,247,0.96)';
            branding.surfaceBorder = '1px solid rgba(60,40,20,0.12)';
            branding.surfaceRadius = 4;
            branding.mutedColor = '#6B5A4A';
            branding.density = 'comfortable';
            branding.pageBackground = 'linear-gradient(165deg, #F7F1EA 0%, #EFE6DA 100%)';
            branding.buttonRadius = 4;
            return;
        }
        if (name === 'tech') {
            branding.fontBody = 'ibm-plex';
            branding.fontDisplay = 'ibm-plex';
            branding.surfaceColor = 'rgba(16,24,32,0.92)';
            branding.surfaceBorder = '1px solid rgba(140,170,190,0.22)';
            branding.surfaceRadius = 12;
            branding.mutedColor = '#9BB0BF';
            branding.inkColor = '#E8F1F5';
            branding.headerBackground = 'rgba(12,18,24,0.94)';
            branding.headerColor = '#E8F1F5';
            branding.density = 'compact';
            branding.pageBackground = 'radial-gradient(900px 500px at 10% 0%, rgba(40,120,140,0.28), transparent 55%), linear-gradient(160deg, #0B1218 0%, #121C24 100%)';
            branding.buttonRadius = 6;
            return;
        }
        // niout default look
        branding.fontBody = 'manrope';
        branding.fontDisplay = 'fraunces';
        branding.surfaceColor = 'rgba(255,255,255,0.92)';
        branding.surfaceBorder = '1px solid rgba(16,42,51,0.08)';
        branding.surfaceRadius = 22;
        branding.mutedColor = '#5B6B73';
        branding.density = 'comfortable';
        branding.inkColor = '#102A33';
        branding.headerBackground = 'rgba(255,255,255,0.92)';
        branding.headerColor = '#172B4D';
        branding.pageBackground = defaultPageBackground();
        branding.buttonRadius = 999;
    }

    function readSlaFromForm() {
        if (!document.getElementById('pd-sla-enabled')) {
            return;
        }
        var block = ensureSlaLayout();
        slaLayout.enabled = !!document.getElementById('pd-sla-enabled').checked;
        slaLayout.hoursPerDay = parseInt(val('pd-sla-hpd'), 10);
        if (isNaN(slaLayout.hoursPerDay)) {
            slaLayout.hoursPerDay = 0;
        }
        slaLayout.daysPerWeek = parseInt(val('pd-sla-dpw'), 10);
        if (isNaN(slaLayout.daysPerWeek)) {
            slaLayout.daysPerWeek = 0;
        }
        block.title = val('pd-sla-title') || 'SLA';
        block.variant = val('pd-sla-variant') || 'portal';
        block.metricMode = val('pd-sla-metric-mode') || 'customer-visible';
        block.timeMode = val('pd-sla-time-mode') || 'remaining';
        block.timeStyle = val('pd-sla-time-style') || 'precise';
        block.textSource = val('pd-sla-text-source') || 'portal';
        block.riskPercent = parseInt(val('pd-sla-risk'), 10);
        if (isNaN(block.riskPercent)) {
            block.riskPercent = 20;
        }
        block.refreshSeconds = parseInt(val('pd-sla-refresh'), 10);
        if (isNaN(block.refreshSeconds)) {
            block.refreshSeconds = 60;
        }
        block.showName = !!document.getElementById('pd-sla-show-name').checked;
        block.showPauseIcon = !!document.getElementById('pd-sla-pause').checked;
        block.showBreachTime = !!document.getElementById('pd-sla-breach').checked;
        block.collapsed = !!document.getElementById('pd-sla-collapsed').checked;
        block.hideWhenEmpty = !!document.getElementById('pd-sla-hide-empty').checked;
        block.zone = val('pd-sla-zone') || 'in-details';
        block.theme = val('pd-sla-theme') || 'brand';
        block.showInList = block.zone === 'my-requests'
            ? true
            : !!document.getElementById('pd-sla-in-list').checked;
        block.customSelector = '';
        block.customPosition = 'after';
        block.metricIds = block.metricIds || [];
        slaDirty = true;
    }

    function wireSlaFields() {
        if (!document.getElementById('pd-sla-enabled')) {
            return;
        }
        function onSla() {
            readSlaFromForm();
            var list = document.getElementById('pd-sla-in-list');
            if (list) {
                list.disabled = (val('pd-sla-zone') || '') === 'my-requests';
                if (list.disabled) {
                    list.checked = true;
                }
            }
            dirty = true;
        }
        ['pd-sla-enabled', 'pd-sla-title', 'pd-sla-zone', 'pd-sla-in-list', 'pd-sla-theme', 'pd-sla-variant',
            'pd-sla-metric-mode', 'pd-sla-time-mode', 'pd-sla-time-style', 'pd-sla-text-source',
            'pd-sla-risk', 'pd-sla-refresh', 'pd-sla-hpd', 'pd-sla-dpw',
            'pd-sla-show-name', 'pd-sla-pause', 'pd-sla-breach', 'pd-sla-collapsed', 'pd-sla-hide-empty']
            .forEach(function (id) {
                var node = document.getElementById(id);
                if (node) {
                    node.addEventListener('change', onSla);
                    node.addEventListener('input', onSla);
                }
            });
        var projectSelect = document.getElementById('pd-sla-project');
        if (projectSelect) {
            projectSelect.addEventListener('change', function () {
                var next = val('pd-sla-project');
                if (!next || next === slaProjectKey) {
                    return;
                }
                if (slaDirty && !window.confirm('Есть несохранённые настройки SLA. Переключить проект без сохранения?')) {
                    projectSelect.value = slaProjectKey;
                    return;
                }
                loadSlaConfigForProject(next, function () {
                    renderInspector();
                    setStatus('SLA проекта ' + next);
                });
            });
        }
        var reset = document.getElementById('pd-sla-reset');
        if (reset) {
            reset.onclick = function () {
                if (!window.confirm('Вернуть настройки SLA этого проекта по умолчанию?')) {
                    return;
                }
                slaLayout = defaultSlaLayout();
                slaDirty = true;
                dirty = true;
                renderInspector();
                setStatus('SLA сброшен — нажмите «Сохранить»');
            };
        }
    }

    function loadSlaProjects(done) {
        getJson(api('/rest/dynamic-fields/1.0/portal-sla/projects'), function (text) {
            var body = safeParse(text, []);
            slaProjects = Object.prototype.toString.call(body) === '[object Array]' ? body : (body.items || []);
            if (!slaProjectKey && slaProjects.length) {
                slaProjectKey = slaProjects[0].key;
            }
            if (done) {
                done();
            }
        }, function () {
            slaProjects = [];
            if (done) {
                done();
            }
        });
    }

    function loadSlaConfigForProject(projectKey, done) {
        if (!projectKey) {
            slaLayout = defaultSlaLayout();
            if (done) {
                done();
            }
            return;
        }
        getJson(api('/rest/dynamic-fields/1.0/portal-sla/config?projectKey=' + encodeURIComponent(projectKey)),
            function (text) {
                var body = safeParse(text, null) || {};
                slaProjectKey = body.projectKey || projectKey;
                slaLayout = body.layout || defaultSlaLayout();
                ensureSlaLayout();
                slaDirty = false;
                if (done) {
                    done();
                }
            }, function () {
                slaProjectKey = projectKey;
                slaLayout = defaultSlaLayout();
                if (done) {
                    done();
                }
            });
    }

    function loadSlaConfig(done) {
        loadSlaProjects(function () {
            loadSlaConfigForProject(slaProjectKey || (slaProjects[0] && slaProjects[0].key) || '', done);
        });
    }

    function saveSlaConfig(done, fail) {
        readSlaFromForm();
        var key = val('pd-sla-project') || slaProjectKey;
        if (!key) {
            if (fail) {
                fail('Выберите проект для SLA');
            }
            return;
        }
        slaProjectKey = key;
        putJson(api('/rest/dynamic-fields/1.0/portal-sla/config?projectKey=' + encodeURIComponent(key)),
            slaLayout, function (text) {
                var body = safeParse(text, null) || {};
                if (body.layout) {
                    slaLayout = body.layout;
                }
                slaDirty = false;
                if (done) {
                    done();
                }
            }, fail);
    }

    function defaultPageBackground() {
        return 'linear-gradient(165deg, #F3F7F8 0%, #E7EEF1 42%, #F7F1EA 100%)';
    }

    function pageBackgroundPresets() {
        return [
            { label: 'Светлый', value: defaultPageBackground() },
            { label: 'Бирюза', value: 'linear-gradient(160deg, #E8F6F5 0%, #F3F7F8 55%, #EEF2F6 100%)' },
            { label: 'Серый', value: '#EEF1F4' },
            { label: 'Белый', value: '#FFFFFF' },
            { label: 'Тёплый', value: 'linear-gradient(165deg, #F7F1EA 0%, #F3F7F8 55%, #E7EEF1 100%)' }
        ];
    }

    function pageBackgroundMode(bg) {
        var raw = String(bg || '');
        if (raw.indexOf('linear-gradient') === 0) {
            return 'gradient';
        }
        if (/^#|^rgb|^hsl/i.test(raw)) {
            return 'solid';
        }
        return raw ? 'custom' : 'gradient';
    }

    function pageBackgroundEditorHtml() {
        var bg = branding.pageBackground || defaultPageBackground();
        var mode = pageBackgroundMode(bg);
        var g = parseGradient(mode === 'gradient' ? bg : '');
        var solid = mode === 'solid' ? bg : '#F3F7F8';
        var presets = pageBackgroundPresets();
        var html = sectionTitle('Фон портала');
        html += hint('Цвет или градиент всей страницы (не шапки).');
        html += '<div class="pd-page-bg-box">';
        html += '<div class="pd-page-bg-preview" id="pd-page-bg-preview" style="background:'
            + esc(bg) + '"></div>';
        html += '<div class="pd-page-bg-presets" id="pd-page-bg-presets">';
        var i;
        for (i = 0; i < presets.length; i++) {
            html += '<button type="button" class="aui-button" data-page-bg-preset="'
                + esc(presets[i].value) + '">' + esc(presets[i].label) + '</button>';
        }
        html += '</div>';
        html += '<div class="checkbox"><label><input type="radio" name="pd-page-bg-mode" id="pd-page-bg-mode-solid"'
            + (mode === 'solid' ? ' checked' : '') + ' value="solid"/> Сплошной цвет</label></div>';
        html += '<div class="checkbox"><label><input type="radio" name="pd-page-bg-mode" id="pd-page-bg-mode-gradient"'
            + (mode !== 'solid' ? ' checked' : '') + ' value="gradient"/> Градиент</label></div>';
        html += '<div id="pd-page-bg-solid-wrap"' + (mode === 'solid' ? '' : ' style="display:none"') + '>'
            + colorField('Цвет фона', 'pd-page-bg-solid', solid, '#F3F7F8')
            + '</div>';
        html += '<div id="pd-page-bg-grad-wrap"' + (mode === 'solid' ? ' style="display:none"' : '') + '>'
            + '<div class="pd-gradient-box">'
            + field('Угол °', '<input class="pd-input" type="range" id="pd-page-bg-angle" min="0" max="360" value="'
                + g.angle + '"/>')
            + colorField('Цвет 1', 'pd-page-bg-from', g.from, '#F3F7F8')
            + colorField('Цвет 2', 'pd-page-bg-to', g.to, '#E7EEF1')
            + '</div></div>';
        html += field('Дополнительный CSS фона',
            '<textarea class="pd-input pd-textarea" id="pd-page-bg" rows="2" placeholder="или вставьте свой CSS-фон">'
            + esc(branding.pageBackground || '') + '</textarea>');
        html += '</div>';
        return html;
    }

    function composePageBackgroundFromControls() {
        var solidMode = document.getElementById('pd-page-bg-mode-solid');
        if (solidMode && solidMode.checked) {
            return val('pd-page-bg-solid') || '#F3F7F8';
        }
        var angle = parseInt(val('pd-page-bg-angle'), 10);
        if (isNaN(angle)) {
            angle = 165;
        }
        return buildGradient(angle, val('pd-page-bg-from') || '#F3F7F8', val('pd-page-bg-to') || '#E7EEF1');
    }

    function syncPageBackgroundPreview(value) {
        var preview = document.getElementById('pd-page-bg-preview');
        if (preview) {
            preview.style.background = value || defaultPageBackground();
        }
        var area = document.getElementById('pd-page-bg');
        if (area && area.value !== value) {
            area.value = value || '';
        }
    }

    function navOrderLabels() {
        return { portals: 'Порталы', requests: 'Мои заявки', profile: 'Профиль' };
    }

    function parseDesignerNavOrder() {
        var raw = String(branding.navOrder || 'portals,requests,profile').split(',');
        var out = [];
        var seen = {};
        var i;
        for (i = 0; i < raw.length; i++) {
            var key = String(raw[i] || '').trim().toLowerCase();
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

    function navOrderEditorHtml() {
        var order = parseDesignerNavOrder();
        var labels = navOrderLabels();
        var html = '<div class="pd-order-list" id="pd-nav-order">';
        var i;
        for (i = 0; i < order.length; i++) {
            html += '<div class="pd-order-row" data-nav-key="' + esc(order[i]) + '">'
                + '<span>' + esc(labels[order[i]] || order[i]) + '</span>'
                + '<span class="pd-order-actions">'
                +   '<button type="button" class="aui-button" data-nav-up="' + esc(order[i]) + '"'
                +     (i === 0 ? ' disabled' : '') + '>↑</button>'
                +   '<button type="button" class="aui-button" data-nav-down="' + esc(order[i]) + '"'
                +     (i === order.length - 1 ? ' disabled' : '') + '>↓</button>'
                + '</span></div>';
        }
        html += '</div>';
        return field('Порядок кнопок шапки', html);
    }

    function renderInspector() {
        renderPageInspector();
        renderObjectInspector();
    }

    function renderPageInspector() {
        var host = document.getElementById('pd-inspector-page');
        if (!host) {
            return;
        }
        var html = '';
        html += sectionTitle('Бренд');
        html += hint('После «Сохранить» обновите портал (F5).');
        html += field('Режим портала',
            '<select class="pd-input" id="pd-portal-layout">'
            + '<option value="simple"' + (branding.portalLayout !== 'artboard' ? ' selected' : '')
            + '>Простой (рекомендуется) — чистый UI + Jira API</option>'
            + '<option value="artboard"' + (branding.portalLayout === 'artboard' ? ' selected' : '')
            + '>Артборд — координаты слоёв с холста</option>'
            + '</select>');
        html += hint('По умолчанию портал не использует кривой артборд: как обычная форма поверх JSM API. '
            + 'Артборд включайте только если сознательно нужны x/y/w/h.');
        html += brandPreviewHtml();
        html += field('Название', '<input class="pd-input" type="text" id="pd-brand" value="'
            + esc(branding.brandName || '') + '" placeholder="Niout Help"/>');
        html += field('Подзаголовок', '<input class="pd-input" type="text" id="pd-tagline" value="' + esc(branding.tagline || '') + '"/>');
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-show-brand-name"'
            + (branding.showBrandName === false ? '' : ' checked') + '/> Показывать название рядом с логотипом</label></div>';
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-brand-compact"'
            + (branding.brandCompact ? ' checked' : '') + '/> Компактный бренд (меньше логотип и текст)</label></div>';
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-header-fit"'
            + (branding.headerFitContent ? ' checked' : '') + '/> Короткая шапка (по ширине содержимого, без растягивания)</label></div>';
        html += '<div class="pd-row">'
            + colorField('Акцент', 'pd-accent', branding.accentColor || '', '#0052CC')
            + colorField('Текст', 'pd-ink', branding.inkColor || '', '#172B4D')
            + '</div>';
        html += field('Логотип URL', '<input class="pd-input" type="text" id="pd-logo" value="' + esc(branding.logoUrl || '') + '"/>');
        html += '<div class="pd-file-row">'
            + '<label>Загрузить логотип</label>'
            + '<input type="file" id="pd-logo-file" accept="image/*"/>'
            + '</div>';
        html += pageBackgroundEditorHtml();
        html += sectionTitle('Шапка');
        html += colorField('Фон шапки', 'pd-header-bg', branding.headerBackground || 'rgba(255,255,255,0.92)', '#FFFFFF');
        html += colorField('Текст шапки', 'pd-header-color', branding.headerColor || '#172B4D', '#172B4D');
        html += field('Рамка шапки', '<input class="pd-input" type="text" id="pd-header-border" value="'
            + esc(branding.headerBorder || '1px solid rgba(16,42,51,0.08)') + '"/>');
        html += rangeField('Скругление шапки', 'pd-header-radius-range', 'pd-header-radius',
            branding.headerBorderRadius != null ? branding.headerBorderRadius : 16, 0, 64);
        html += colorField('Фон кнопки', 'pd-site-btn-bg', branding.buttonBackground || branding.accentColor || '#0052CC', '#0052CC');
        html += colorField('Текст кнопки', 'pd-site-btn-color', branding.buttonColor || '#FFFFFF', '#FFFFFF');
        html += rangeField('Скругление кнопок', 'pd-site-btn-radius-range', 'pd-site-btn-radius',
            branding.buttonRadius != null ? branding.buttonRadius : 999, 0, 999);
        html += sectionTitle('Тема интерфейса');
        html += hint('Шрифты, панели и плотность — на весь портал.');
        html += '<div class="pd-seg" role="group" aria-label="Пресеты темы">'
            + '<button type="button" class="pd-seg-btn" data-theme-preset="niout">Niout</button>'
            + '<button type="button" class="pd-seg-btn" data-theme-preset="minimal">Минимализм</button>'
            + '<button type="button" class="pd-seg-btn" data-theme-preset="editorial">Редакционный</button>'
            + '<button type="button" class="pd-seg-btn" data-theme-preset="tech">Техно</button>'
            + '</div>';
        html += field('Шрифт текста',
            '<select class="pd-input" id="pd-font-body">'
            + themeFontOption('montserrat', 'Montserrat', branding.fontBody)
            + themeFontOption('manrope', 'Manrope', branding.fontBody)
            + themeFontOption('dm-sans', 'DM Sans', branding.fontBody)
            + themeFontOption('ibm-plex', 'IBM Plex Sans', branding.fontBody)
            + themeFontOption('source-sans', 'Source Sans 3', branding.fontBody)
            + themeFontOption('system', 'Системный', branding.fontBody)
            + '</select>');
        html += field('Шрифт заголовков',
            '<select class="pd-input" id="pd-font-display">'
            + themeFontOption('montserrat', 'Montserrat', branding.fontDisplay)
            + themeFontOption('fraunces', 'Fraunces', branding.fontDisplay)
            + themeFontOption('source-serif', 'Source Serif 4', branding.fontDisplay)
            + themeFontOption('literata', 'Literata', branding.fontDisplay)
            + themeFontOption('ibm-plex', 'IBM Plex Sans', branding.fontDisplay)
            + themeFontOption('georgia', 'Georgia', branding.fontDisplay)
            + '</select>');
        html += colorField('Фон панелей', 'pd-surface', branding.surfaceColor || 'rgba(255,255,255,0.92)', '#FFFFFF');
        html += field('Рамка панелей', '<input class="pd-input" type="text" id="pd-surface-border" value="'
            + esc(branding.surfaceBorder || '1px solid rgba(16,42,51,0.08)') + '"/>');
        html += rangeField('Скругление панелей', 'pd-surface-radius-range', 'pd-surface-radius',
            branding.surfaceRadius != null ? branding.surfaceRadius : 22, 0, 48);
        html += colorField('Приглушённый текст', 'pd-muted', branding.mutedColor || '#5B6B73', '#5B6B73');
        html += field('Плотность',
            '<select class="pd-input" id="pd-density">'
            + themeFontOption('comfortable', 'Обычная', branding.density || 'comfortable')
            + themeFontOption('compact', 'Компактная', branding.density)
            + '</select>');
        html += navOrderEditorHtml();
        html += field('Свой CSS', '<textarea class="pd-input pd-textarea" id="pd-css" rows="6">' + esc(branding.customCss || '') + '</textarea>');
        html += hint('Свой CSS перекрывает тему (<code>.cp-panel</code>, <code>--cp-*</code>).');
        html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-redirect"'
            + (branding.redirectStockPortal ? ' checked' : '') + '/> '
            + 'Редирект /servicedesk/customer → кастомный портал</label></div>';
        html += '<div class="pd-row">'
            + field('Ширина артборда', '<input class="pd-input" type="number" id="pd-aw" value="' + (doc.artboardWidth || 1200) + '"/>')
            + field('Высота артборда', '<input class="pd-input" type="number" id="pd-ah" value="' + (doc.artboardHeight || 900) + '"/>')
            + '</div>';
        html += slaEditorHtml();
        host.innerHTML = html;
        wireSiteFields();
        wireSlaFields();
    }

    function renderObjectInspector() {
        var host = document.getElementById('pd-inspector-object');
        if (!host) {
            return;
        }
        var el = selectedId ? find(selectedId) : null;
        if (!el) {
            host.innerHTML = hint('Выберите объект на холсте. Двойной клик открывает эту вкладку.')
                + hint('Перемещение: один клик и тяните — свойства сами не откроются.');
            return;
        }
        var p = propsOf(el);
        var html = '';
        html += sectionTitle('Объект · ' + (TYPE_LABELS[el.type] || el.type));
        html += field('Имя слоя', '<input class="pd-input" type="text" id="pd-name" value="' + esc(el.name || '') + '"/>');
        html += '<div class="pd-row">'
            + field('X', '<input class="pd-input" type="number" id="pd-x" value="' + (el.x || 0) + '"/>')
            + field('Y', '<input class="pd-input" type="number" id="pd-y" value="' + (el.y || 0) + '"/>')
            + '</div><div class="pd-row">'
            + field('W', '<input class="pd-input" type="number" id="pd-w" value="' + (el.w || 0) + '"/>')
            + field('H', '<input class="pd-input" type="number" id="pd-h" value="' + (el.h || 0) + '"/>')
            + '</div>';
        html += field('Z-index', '<input class="pd-input" type="number" id="pd-z" value="' + (el.z || 1) + '"/>');
        if (el.type === 'text' || el.type === 'button') {
            html += field('Текст', '<textarea class="pd-input pd-textarea" id="pd-text">' + esc(p.text || '') + '</textarea>');
        }
        if (el.type === 'nav') {
            html += '<p class="pd-status">Слой «Навигация» ставится на портал по x/y/w/h. Цвета кнопок/фона — здесь или в «Бренд». '
                + 'Если nav скрыт — портал покажет sticky-шапку из бренда.</p>';
        }
        if (el.type === 'hero') {
            html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-use-brand"'
                + (p.useBrand !== false ? ' checked' : '') + '/> Брать название/слоган из бренда</label></div>';
            html += field('Заголовок', '<input class="pd-input" type="text" id="pd-title" value="' + esc(p.title || '') + '"/>');
            html += field('Подзаголовок', '<input class="pd-input" type="text" id="pd-subtitle" value="' + esc(p.subtitle || '') + '"/>');
        }
        if (el.type === 'requestDetail' || el.type === 'requestHeader' || el.type === 'requestFields'
                || el.type === 'requestComments' || el.type === 'requestList' || el.type === 'createForm'
                || el.type === 'profileCard' || el.type === 'slaBlock') {
            html += field('Заголовок', '<input class="pd-input" type="text" id="pd-title" value="' + esc(p.title || '') + '"/>');
        }
        if (el.type === 'requestHeader' || el.type === 'requestFields' || el.type === 'requestComments') {
            html += '<p class="pd-status">Регион карточки заявки: двигай и масштабируй отдельно. '
                + 'На портале сюда попадут живые данные этой части заявки.</p>';
        }
        if (el.type === 'requestDetail') {
            html += '<p class="pd-status">Целая карточка (legacy). Для свободной раскладки лучше слои '
                + '«Шапка заявки», «Поля», «Комментарии».</p>';
        }
        if (el.type === 'slaBlock') {
            html += '<p class="pd-status">Блок SLA на холсте: живые метрики рисуются сюда. Зоны в панели SLA '
                + 'игнорируются, если на странице есть этот слой.</p>';
        }
        if (el.type === 'profileCard') {
            html += field('Подзаголовок', '<input class="pd-input" type="text" id="pd-lead" value="' + esc(p.lead || '') + '"/>');
        }
        if (el.type === 'image') {
            html += field('URL картинки', '<input class="pd-input" type="text" id="pd-src" value="' + esc(p.src || '') + '"/>');
            html += '<div class="pd-file-row">'
                + '<label>Загрузить картинку</label>'
                + '<input type="file" id="pd-image-file" accept="image/*"/>'
                + '</div>';
        }
        if (el.type === 'portalTile') {
            html += '<p class="pd-status">Отдельный объект кнопки проекта: позиция и размер с холста уходят на портал как есть.</p>';
            var deskOpts = '<option value="">— выберите проект —</option>';
            var desks = livePreview.desks || [];
            var di;
            for (di = 0; di < desks.length; di++) {
                var d = desks[di] || {};
                var did = String(d.id);
                var dlabel = (d.projectName || d.name || ('Портал ' + did))
                    + (d.projectKey ? ' (' + d.projectKey + ')' : '');
                deskOpts += '<option value="' + esc(did) + '"'
                    + (String(p.deskId) === did ? ' selected' : '') + '>'
                    + esc(dlabel) + '</option>';
            }
            html += field('Проект / портал', '<select class="pd-input" id="pd-desk-id">' + deskOpts + '</select>');
            html += field('Заголовок', '<input class="pd-input" type="text" id="pd-title" value="' + esc(p.title || '') + '"/>');
            html += field('Подзаголовок', '<input class="pd-input" type="text" id="pd-lead" value="' + esc(p.lead || '') + '"/>');
            html += field('URL иконки', '<input class="pd-input" type="text" id="pd-icon-url" value="' + esc(p.iconUrl || '') + '"/>');
            html += '<div class="pd-panel-title" style="margin-top:0.85rem">Вид плитки</div>';
            html += colorField('Фон плитки', 'pd-tile-bg', p.tileBackground || '#FFFFFF', '#FFFFFF');
            html += colorField('Цвет текста', 'pd-tile-color', p.tileColor || '#172B4D', '#172B4D');
            html += colorField('Цвет заголовка', 'pd-tile-title', p.tileTitleColor || '#172B4D', '#172B4D');
            html += field('Рамка', '<input class="pd-input" type="text" id="pd-tile-border" value="' + esc(p.tileBorder || '1px solid #DFE1E6') + '"/>');
            html += field('Тень', '<input class="pd-input" type="text" id="pd-tile-shadow" value="' + esc(p.tileShadow || '') + '"/>');
            html += field('Отступ плитки', '<input class="pd-input" type="number" id="pd-tile-padding" value="'
                + (p.tilePadding != null ? p.tilePadding : 16) + '"/>');
            html += field('Скругление плитки',
                '<div class="pd-range-row">'
                + '<input type="range" id="pd-tile-radius-range" min="0" max="48" step="1" value="'
                + (p.tileBorderRadius != null ? p.tileBorderRadius : 3) + '"/>'
                + '<input class="pd-input" type="number" id="pd-tile-radius" min="0" max="999" value="'
                + (p.tileBorderRadius != null ? p.tileBorderRadius : 3) + '"/>'
                + '</div>');
        }
        if (el.type === 'portalGrid' || el.type === 'requestTypeGrid') {
            html += field('Заголовок секции', '<input class="pd-input" type="text" id="pd-title" value="' + esc(p.title || '') + '"/>');
            html += field('Описание', '<input class="pd-input" type="text" id="pd-lead" value="' + esc(p.lead || '') + '"/>');
            if (el.type === 'portalGrid') {
                html += '<p class="pd-status">Чтобы двигать каждый проект отдельно, нажмите «Разбить на объекты».</p>';
                html += '<div class="pd-actions-inline" style="margin-bottom:0.75rem">'
                    + '<button type="button" class="aui-button" id="pd-explode-tiles">Разбить на объекты</button>'
                    + '</div>';
            }
            html += field('Вариант отображения',
                '<select class="pd-input" id="pd-display-mode">'
                + '<option value="cards"' + (p.displayMode === 'cards' || !p.displayMode ? ' selected' : '') + '>Карточки</option>'
                + '<option value="list"' + (p.displayMode === 'list' ? ' selected' : '') + '>Список</option>'
                + '<option value="compact"' + (p.displayMode === 'compact' ? ' selected' : '') + '>Компактные плитки</option>'
                + '</select>');
            html += '<div class="pd-panel-title" style="margin-top:0.85rem">Порядок '
                + (el.type === 'portalGrid' ? 'порталов' : 'типов запросов') + '</div>';
            html += '<p class="pd-status">↑↓ меняют порядок на портале после сохранения.</p>';
            html += '<div id="pd-item-order" class="pd-order-list"><div class="pd-status">Загрузка…</div></div>';
            html += '<div class="pd-panel-title" style="margin-top:0.85rem">Плитки</div>';
            html += colorField('Фон плитки', 'pd-tile-bg', p.tileBackground || '#FFFFFF', '#FFFFFF');
            html += colorField('Цвет текста', 'pd-tile-color', p.tileColor || '#172B4D', '#172B4D');
            html += colorField('Цвет заголовка', 'pd-tile-title', p.tileTitleColor || '#172B4D', '#172B4D');
            html += field('Рамка', '<input class="pd-input" type="text" id="pd-tile-border" value="' + esc(p.tileBorder || '1px solid #DFE1E6') + '"/>');
            html += field('Тень', '<input class="pd-input" type="text" id="pd-tile-shadow" value="' + esc(p.tileShadow || '') + '"/>');
            html += field('Отступ плитки', '<input class="pd-input" type="number" id="pd-tile-padding" value="'
                + (p.tilePadding != null ? p.tilePadding : 16) + '"/>');
            html += field('Скругление плитки',
                '<div class="pd-range-row">'
                + '<input type="range" id="pd-tile-radius-range" min="0" max="48" step="1" value="'
                + (p.tileBorderRadius != null ? p.tileBorderRadius : 3) + '"/>'
                + '<input class="pd-input" type="number" id="pd-tile-radius" min="0" max="999" value="'
                + (p.tileBorderRadius != null ? p.tileBorderRadius : 3) + '"/>'
                + '</div>');
            html += '<div class="pd-panel-title" style="margin-top:0.85rem">Иконки</div>';
            html += '<p class="pd-status">Загрузите свои иконки для проектов/типов. Без загрузки берутся аватар проекта / иконка типа из JSM.</p>';
            html += '<div id="pd-icon-map" class="pd-icon-map"><div class="pd-status">Загрузка списка…</div></div>';
        }
        if (el.type === 'hero' || el.type === 'rect') {
            ensureGradientProps(p);
            html += '<div class="checkbox"><label><input type="checkbox" class="checkbox" id="pd-use-gradient"'
                + (p.useGradient !== false && (p.background || '').indexOf('linear-gradient') === 0 ? ' checked' : (p.useGradient ? ' checked' : ''))
                + '/> Использовать градиент</label></div>';
            html += '<div class="pd-gradient-box">'
                + '<div class="pd-gradient-swatch" id="pd-grad-swatch" style="background:'
                + esc(buildGradient(p.gradientAngle, p.gradientFrom, p.gradientTo)) + '"></div>'
                + field('Угол °', '<input class="pd-input" type="range" id="pd-grad-angle" min="0" max="360" value="'
                    + (p.gradientAngle != null ? p.gradientAngle : 135) + '"/>')
                + colorField('Цвет 1', 'pd-grad-from', p.gradientFrom || '#0052CC', '#0052CC')
                + colorField('Цвет 2', 'pd-grad-to', p.gradientTo || '#0747A6', '#0747A6')
                + '</div>';
        }
        // Hero text is on a brand fill — default white. Empty+ink fallback was stamping #172B4D into props.
        html += colorField('Цвет', 'pd-color',
            p.color || (el.type === 'hero' ? '#FFFFFF' : ''),
            el.type === 'hero' ? '#FFFFFF' : '#172B4D');
        if (!(el.type === 'hero' || el.type === 'rect') || p.useGradient === false) {
            html += colorField('Фон', 'pd-bg', p.background || '', '#FFFFFF');
        } else {
            html += '<input type="hidden" id="pd-bg" value="' + esc(p.background || '') + '"/>';
        }
        html += '<div class="pd-row">'
            + field('Шрифт px', '<input class="pd-input" type="number" id="pd-fs" value="' + (p.fontSize || 16) + '"/>')
            + '</div>';
        html += radiusField(p.borderRadius != null ? p.borderRadius : (el.type === 'button' ? 3 : 3));
        html += field('Прозрачность',
            '<div class="pd-range-row">'
            + '<input type="range" id="pd-opacity-range" min="0" max="1" step="0.05" value="'
            + (p.opacity == null ? 1 : p.opacity) + '"/>'
            + '<input class="pd-input" type="number" id="pd-opacity" min="0" max="1" step="0.05" value="'
            + (p.opacity == null ? 1 : p.opacity) + '"/>'
            + '</div>');
        html += '<div class="pd-actions-inline">'
            + '<button type="button" class="aui-button" id="pd-front">Наверх</button>'
            + '<button type="button" class="aui-button" id="pd-back">Вниз</button>'
            + '<button type="button" class="aui-button" id="pd-delete">Удалить</button>'
            + '</div>';
        host.innerHTML = html;
        wireObjectFields(el);
        if (el.type === 'portalGrid' || el.type === 'requestTypeGrid') {
            wireIconMap(el);
            wireItemOrder(el);
        }
        var explodeBtn = document.getElementById('pd-explode-tiles');
        if (explodeBtn) {
            explodeBtn.addEventListener('click', function () {
                explodePortalGridToTiles();
            });
        }
    }

    function getJson(url, ok, fail) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4) {
                if (xhr.status >= 200 && xhr.status < 300) {
                    ok && ok(xhr.responseText || '');
                } else {
                    fail && fail(xhr.status);
                }
            }
        };
        xhr.send();
    }

    function pageValues(body) {
        if (!body) {
            return [];
        }
        if (body.values) {
            return body.values;
        }
        return Object.prototype.toString.call(body) === '[object Array]' ? body : [];
    }

    function setIconMapValue(el, key, url) {
        var p = propsOf(el);
        p.iconMap = p.iconMap || {};
        if (!url) {
            delete p.iconMap[key];
        } else {
            p.iconMap[key] = url;
        }
        dirty = true;
        renderCanvas();
        renderLayers();
    }

    function wireIconMap(el) {
        var host = document.getElementById('pd-icon-map');
        if (!host) {
            return;
        }
        var p = propsOf(el);
        p.iconMap = p.iconMap || {};

        function rowHtml(key, label, current) {
            return '<div class="pd-icon-row" data-icon-key="' + esc(key) + '">'
                + '<div class="pd-icon-row-main">'
                +   (current ? '<img class="pd-icon-thumb" src="' + esc(current) + '" alt=""/>'
                    : '<span class="pd-icon-thumb pd-icon-thumb-empty">?</span>')
                +   '<div><strong>' + esc(label) + '</strong><div class="pd-status">' + esc(key) + '</div></div>'
                + '</div>'
                + '<div class="pd-icon-row-actions">'
                +   '<input type="file" accept="image/*" data-icon-file="' + esc(key) + '"/>'
                +   '<button type="button" class="aui-button" data-icon-clear="' + esc(key) + '">Сброс</button>'
                + '</div>'
                + '</div>';
        }

        if (el.type === 'portalGrid') {
            getJson(api('/rest/servicedeskapi/servicedesk?limit=50'), function (text) {
                var desks = [];
                try {
                    desks = pageValues(JSON.parse(text));
                } catch (e) {
                    desks = [];
                }
                if (!desks.length) {
                    host.innerHTML = '<div class="pd-status">Нет доступных порталов (проверьте права admin к JSM).</div>';
                    return;
                }
                var html = '';
                var i;
                for (i = 0; i < desks.length; i++) {
                    var key = 'desk:' + desks[i].id;
                    var label = desks[i].projectName || desks[i].name || ('Портал ' + desks[i].id);
                    html += rowHtml(key, label, p.iconMap[key] || '');
                }
                host.innerHTML = html;
                bindIconRows(el, host);
            }, function () {
                host.innerHTML = '<div class="pd-status">Не удалось загрузить порталы.</div>';
            });
            return;
        }

        // requestTypeGrid — load desks then types for the first few desks
        getJson(api('/rest/servicedeskapi/servicedesk?limit=20'), function (text) {
            var desks = [];
            try {
                desks = pageValues(JSON.parse(text));
            } catch (e2) {
                desks = [];
            }
            if (!desks.length) {
                host.innerHTML = '<div class="pd-status">Нет порталов для типов запросов.</div>';
                return;
            }
            var pending = desks.length;
            var chunks = [];
            var d;
            for (d = 0; d < desks.length; d++) {
                (function (desk) {
                    getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(desk.id) + '/requesttype?limit=100'), function (typeText) {
                        var types = [];
                        try {
                            types = pageValues(JSON.parse(typeText));
                        } catch (e3) {
                            types = [];
                        }
                        var block = '<div class="pd-icon-group"><div class="pd-status">'
                            + esc(desk.projectName || desk.name || ('Портал ' + desk.id)) + '</div>';
                        var t;
                        for (t = 0; t < types.length; t++) {
                            var key = 'type:' + desk.id + ':' + types[t].id;
                            block += rowHtml(key, types[t].name || ('Тип ' + types[t].id), p.iconMap[key] || '');
                        }
                        if (!types.length) {
                            block += '<div class="pd-status">Нет типов</div>';
                        }
                        block += '</div>';
                        chunks.push(block);
                        pending -= 1;
                        if (pending <= 0) {
                            host.innerHTML = chunks.join('') || '<div class="pd-status">Типы не найдены.</div>';
                            bindIconRows(el, host);
                        }
                    }, function () {
                        pending -= 1;
                        if (pending <= 0) {
                            host.innerHTML = chunks.join('') || '<div class="pd-status">Типы не найдены.</div>';
                            bindIconRows(el, host);
                        }
                    });
                })(desks[d]);
            }
        }, function () {
            host.innerHTML = '<div class="pd-status">Не удалось загрузить порталы.</div>';
        });
    }

    function bindIconRows(el, host) {
        host.onchange = function (evt) {
            var input = evt.target;
            var key = input.getAttribute && input.getAttribute('data-icon-file');
            if (!key || !input.files || !input.files[0]) {
                return;
            }
            readFileAsDataUrl(input.files[0], function (dataUrl) {
                setStatus('Загрузка иконки…');
                uploadAsset(dataUrl, function (url) {
                    pushHistory();
                    setIconMapValue(el, key, url);
                    var thumb = host.querySelector('[data-icon-key="' + key + '"] .pd-icon-thumb');
                    if (thumb) {
                        if (thumb.tagName && thumb.tagName.toLowerCase() === 'img') {
                            thumb.src = url;
                        } else {
                            var img = document.createElement('img');
                            img.className = 'pd-icon-thumb';
                            img.src = url;
                            img.alt = '';
                            thumb.parentNode.replaceChild(img, thumb);
                        }
                    }
                    setStatus('Иконка загружена — нажмите «Сохранить»');
                }, function (status) {
                    setStatus('Иконка не загружена (' + status + ')');
                });
            });
        };
        host.onclick = function (evt) {
            var btn = evt.target.getAttribute && evt.target.getAttribute('data-icon-clear');
            if (!btn) {
                return;
            }
            pushHistory();
            setIconMapValue(el, btn, '');
            wireIconMap(el);
            setStatus('Иконка сброшена — нажмите «Сохранить»');
        };
    }

    function readBrandingFromForm() {
        if (document.getElementById('pd-portal-layout')) {
            branding.portalLayout = val('pd-portal-layout') === 'artboard' ? 'artboard' : 'simple';
        }
        if (document.getElementById('pd-brand')) {
            branding.brandName = val('pd-brand');
        }
        if (document.getElementById('pd-tagline')) {
            branding.tagline = val('pd-tagline');
        }
        if (document.getElementById('pd-accent')) {
            branding.accentColor = val('pd-accent');
        }
        if (document.getElementById('pd-ink')) {
            branding.inkColor = val('pd-ink');
        }
        if (document.getElementById('pd-logo')) {
            branding.logoUrl = val('pd-logo');
        }
        if (document.getElementById('pd-css')) {
            branding.customCss = val('pd-css');
        }
        if (document.activeElement && document.activeElement.id === 'pd-page-bg') {
            branding.pageBackground = val('pd-page-bg');
            syncPageBackgroundPreview(branding.pageBackground);
        } else if (document.getElementById('pd-page-bg-mode-solid')
                || document.getElementById('pd-page-bg-mode-gradient')) {
            branding.pageBackground = composePageBackgroundFromControls();
            syncPageBackgroundPreview(branding.pageBackground);
        } else if (document.getElementById('pd-page-bg')) {
            branding.pageBackground = val('pd-page-bg');
        }
        if (document.getElementById('pd-header-bg')) {
            branding.headerBackground = val('pd-header-bg');
        }
        if (document.getElementById('pd-header-color')) {
            branding.headerColor = val('pd-header-color');
        }
        if (document.getElementById('pd-header-border')) {
            branding.headerBorder = val('pd-header-border');
        }
        if (document.getElementById('pd-header-radius')) {
            branding.headerBorderRadius = parseInt(val('pd-header-radius'), 10);
            if (isNaN(branding.headerBorderRadius)) {
                branding.headerBorderRadius = 16;
            }
        }
        if (document.getElementById('pd-site-btn-bg')) {
            branding.buttonBackground = val('pd-site-btn-bg');
        }
        if (document.getElementById('pd-site-btn-color')) {
            branding.buttonColor = val('pd-site-btn-color');
        }
        if (document.getElementById('pd-site-btn-radius')) {
            branding.buttonRadius = parseInt(val('pd-site-btn-radius'), 10);
            if (isNaN(branding.buttonRadius)) {
                branding.buttonRadius = 999;
            }
        }
        if (document.getElementById('pd-font-body')) {
            branding.fontBody = val('pd-font-body') || 'manrope';
        }
        if (document.getElementById('pd-font-display')) {
            branding.fontDisplay = val('pd-font-display') || 'fraunces';
        }
        if (document.getElementById('pd-surface')) {
            branding.surfaceColor = val('pd-surface');
        }
        if (document.getElementById('pd-surface-border')) {
            branding.surfaceBorder = val('pd-surface-border');
        }
        if (document.getElementById('pd-surface-radius')) {
            branding.surfaceRadius = parseInt(val('pd-surface-radius'), 10);
            if (isNaN(branding.surfaceRadius)) {
                branding.surfaceRadius = 22;
            }
        }
        if (document.getElementById('pd-muted')) {
            branding.mutedColor = val('pd-muted');
        }
        if (document.getElementById('pd-density')) {
            branding.density = val('pd-density') || 'comfortable';
        }
        var showName = document.getElementById('pd-show-brand-name');
        if (showName) {
            branding.showBrandName = !!showName.checked;
        }
        var compact = document.getElementById('pd-brand-compact');
        if (compact) {
            branding.brandCompact = !!compact.checked;
        }
        var fit = document.getElementById('pd-header-fit');
        if (fit) {
            branding.headerFitContent = !!fit.checked;
        }
        var box = document.getElementById('pd-redirect');
        if (box) {
            branding.redirectStockPortal = !!box.checked;
        }
        branding.navOrder = parseDesignerNavOrder().join(',');
        syncChromeToAllPages();
    }

    function moveNavOrder(key, dir) {
        var order = parseDesignerNavOrder();
        var idx = order.indexOf(key);
        if (idx < 0) {
            return;
        }
        var swap = idx + dir;
        if (swap < 0 || swap >= order.length) {
            return;
        }
        var tmp = order[idx];
        order[idx] = order[swap];
        order[swap] = tmp;
        branding.navOrder = order.join(',');
        dirty = true;
        renderCanvas();
        renderInspector();
    }

    function moveItemOrder(el, id, dir) {
        var p = propsOf(el);
        p.itemOrder = p.itemOrder || [];
        var order = p.itemOrder.slice();
        var idx = -1;
        var i;
        for (i = 0; i < order.length; i++) {
            if (String(order[i]) === String(id)) {
                idx = i;
                break;
            }
        }
        if (idx < 0) {
            return;
        }
        var swap = idx + dir;
        if (swap < 0 || swap >= order.length) {
            return;
        }
        var tmp = order[idx];
        order[idx] = order[swap];
        order[swap] = tmp;
        p.itemOrder = order;
        dirty = true;
        renderCanvas();
        wireItemOrder(el);
    }

    function wireItemOrder(el) {
        var host = document.getElementById('pd-item-order');
        if (!host) {
            return;
        }
        var p = propsOf(el);
        p.itemOrder = p.itemOrder || [];

        function renderRows(items, idOf, labelOf) {
            var byId = {};
            var i;
            for (i = 0; i < items.length; i++) {
                byId[String(idOf(items[i]))] = items[i];
            }
            var order = [];
            for (i = 0; i < p.itemOrder.length; i++) {
                if (byId[String(p.itemOrder[i])]) {
                    order.push(String(p.itemOrder[i]));
                }
            }
            for (i = 0; i < items.length; i++) {
                var id = String(idOf(items[i]));
                if (order.indexOf(id) < 0) {
                    order.push(id);
                }
            }
            p.itemOrder = order;
            var html = '';
            for (i = 0; i < order.length; i++) {
                var item = byId[order[i]];
                html += '<div class="pd-order-row" data-item-id="' + esc(order[i]) + '">'
                    + '<span>' + esc(labelOf(item)) + '</span>'
                    + '<span class="pd-order-actions">'
                    +   '<button type="button" class="aui-button" data-item-up="' + esc(order[i]) + '"'
                    +     (i === 0 ? ' disabled' : '') + '>↑</button>'
                    +   '<button type="button" class="aui-button" data-item-down="' + esc(order[i]) + '"'
                    +     (i === order.length - 1 ? ' disabled' : '') + '>↓</button>'
                    + '</span></div>';
            }
            host.innerHTML = html || '<div class="pd-status">Нет элементов.</div>';
            host.onclick = function (evt) {
                var up = evt.target.getAttribute && evt.target.getAttribute('data-item-up');
                var down = evt.target.getAttribute && evt.target.getAttribute('data-item-down');
                if (up) {
                    pushHistory();
                    moveItemOrder(el, up, -1);
                } else if (down) {
                    pushHistory();
                    moveItemOrder(el, down, 1);
                }
            };
        }

        if (el.type === 'portalGrid') {
            getJson(api('/rest/servicedeskapi/servicedesk?limit=50'), function (text) {
                var desks = [];
                try {
                    desks = pageValues(JSON.parse(text));
                } catch (e) {
                    desks = [];
                }
                renderRows(desks, function (d) { return d.id; }, function (d) {
                    return d.projectName || d.name || ('Портал ' + d.id);
                });
            }, function () {
                host.innerHTML = '<div class="pd-status">Не удалось загрузить порталы.</div>';
            });
            return;
        }
        getJson(api('/rest/servicedeskapi/servicedesk?limit=20'), function (text) {
            var desks = [];
            try {
                desks = pageValues(JSON.parse(text));
            } catch (e) {
                desks = [];
            }
            if (!desks.length) {
                host.innerHTML = '<div class="pd-status">Нет порталов для типов.</div>';
                return;
            }
            var desk = desks[0];
            getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(desk.id) + '/requesttype?limit=100'),
                function (typeText) {
                    var types = [];
                    try {
                        types = pageValues(JSON.parse(typeText));
                    } catch (e2) {
                        types = [];
                    }
                    renderRows(types, function (t) { return t.id; }, function (t) {
                        return t.name || ('Тип ' + t.id);
                    });
                }, function () {
                    host.innerHTML = '<div class="pd-status">Не удалось загрузить типы.</div>';
                });
        }, function () {
            host.innerHTML = '<div class="pd-status">Не удалось загрузить порталы.</div>';
        });
    }

    function val(id) {
        var node = document.getElementById(id);
        return node ? node.value : '';
    }

    function fireInput(node) {
        var evt;
        if (!node) {
            return;
        }
        if (typeof Event === 'function') {
            try {
                node.dispatchEvent(new Event('input', { bubbles: true }));
                return;
            } catch (e) {
                // fall through for older engines
            }
        }
        if (document.createEvent) {
            evt = document.createEvent('HTMLEvents');
            evt.initEvent('input', true, false);
            node.dispatchEvent(evt);
        }
    }

    function syncColorPair(textId) {
        var text = document.getElementById(textId);
        var swatch = document.getElementById(textId + '-swatch');
        if (!text || !swatch) {
            return;
        }
        swatch.addEventListener('input', function () {
            text.value = swatch.value;
            fireInput(text);
        });
        text.addEventListener('input', function () {
            swatch.value = hexForPicker(text.value, swatch.value);
        });
    }

    function readFileAsDataUrl(file, done) {
        if (!file) {
            return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            setStatus('Файл слишком большой (макс ~450 КБ)');
            return;
        }
        var reader = new FileReader();
        reader.onload = function () {
            done(String(reader.result || ''));
        };
        reader.onerror = function () {
            setStatus('Не удалось прочитать файл');
        };
        reader.readAsDataURL(file);
    }

    function uploadAsset(dataUrl, done, fail) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', api('/rest/dynamic-fields/1.0/portal-asset'), true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4) {
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        var body = JSON.parse(xhr.responseText || '{}');
                        if (body.url) {
                            done(body.url);
                            return;
                        }
                    } catch (e) {
                        // fall through
                    }
                    fail && fail(xhr.status);
                } else {
                    fail && fail(xhr.status);
                }
            }
        };
        xhr.send(JSON.stringify({ dataUrl: dataUrl }));
    }

    function downloadBackup() {
        setStatus('Готовим бэкап…');
        var xhr = new XMLHttpRequest();
        xhr.open('GET', api('/rest/dynamic-fields/1.0/portal-backup'), true);
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4) {
                if (xhr.status >= 200 && xhr.status < 300) {
                    var blob = new Blob([xhr.responseText || '{}'], { type: 'application/json' });
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    a.href = url;
                    a.download = 'portal-backup.json';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                    setStatus('Бэкап скачан');
                } else {
                    setStatus('Бэкап не удалось скачать (' + xhr.status + ')');
                }
            }
        };
        xhr.send();
    }

    function wireSiteFields() {
        function onSite() {
            readBrandingFromForm();
            doc.artboardWidth = parseInt(val('pd-aw'), 10) || 1200;
            doc.artboardHeight = parseInt(val('pd-ah'), 10) || 900;
            dirty = true;
            if (fitMode) {
                fitZoom();
            }
            renderCanvas();
            var preview = document.querySelector('.pd-brand-preview');
            if (preview) {
                // Refresh brand preview without wiping the whole inspector (keeps focus).
                var tmp = document.createElement('div');
                tmp.innerHTML = brandPreviewHtml();
                preview.parentNode.replaceChild(tmp.firstChild, preview);
            }
        }
        ['pd-portal-layout', 'pd-brand', 'pd-tagline', 'pd-accent', 'pd-ink', 'pd-logo', 'pd-css', 'pd-aw', 'pd-ah',
            'pd-page-bg', 'pd-page-bg-solid', 'pd-page-bg-from', 'pd-page-bg-to', 'pd-page-bg-angle',
            'pd-header-bg', 'pd-header-color', 'pd-header-border', 'pd-header-radius',
            'pd-site-btn-bg', 'pd-site-btn-color', 'pd-site-btn-radius',
            'pd-font-body', 'pd-font-display', 'pd-surface', 'pd-surface-border', 'pd-surface-radius',
            'pd-muted', 'pd-density',
            'pd-show-brand-name', 'pd-brand-compact', 'pd-header-fit'].forEach(function (id) {
            var node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', onSite);
                node.addEventListener('input', onSite);
            }
        });
        syncColorPair('pd-accent');
        syncColorPair('pd-ink');
        syncColorPair('pd-page-bg-solid');
        syncColorPair('pd-page-bg-from');
        syncColorPair('pd-page-bg-to');
        syncColorPair('pd-header-bg');
        syncColorPair('pd-header-color');
        syncColorPair('pd-site-btn-bg');
        syncColorPair('pd-site-btn-color');
        syncColorPair('pd-surface');
        syncColorPair('pd-muted');
        var themePresets = document.querySelectorAll('[data-theme-preset]');
        var pi;
        for (pi = 0; pi < themePresets.length; pi++) {
            themePresets[pi].onclick = function (evt) {
                var name = evt.currentTarget.getAttribute('data-theme-preset');
                applyThemePreset(name);
                dirty = true;
                renderInspector();
                renderCanvas();
                setStatus('Пресет «' + name + '» применён — нажмите «Сохранить»');
            };
        }
        function setPageBgMode(mode) {
            var solidWrap = document.getElementById('pd-page-bg-solid-wrap');
            var gradWrap = document.getElementById('pd-page-bg-grad-wrap');
            if (solidWrap) {
                solidWrap.style.display = mode === 'solid' ? '' : 'none';
            }
            if (gradWrap) {
                gradWrap.style.display = mode === 'solid' ? 'none' : '';
            }
            onSite();
        }
        var modeSolid = document.getElementById('pd-page-bg-mode-solid');
        var modeGrad = document.getElementById('pd-page-bg-mode-gradient');
        if (modeSolid) {
            modeSolid.addEventListener('change', function () {
                if (modeSolid.checked) {
                    setPageBgMode('solid');
                }
            });
        }
        if (modeGrad) {
            modeGrad.addEventListener('change', function () {
                if (modeGrad.checked) {
                    setPageBgMode('gradient');
                }
            });
        }
        var presetsHost = document.getElementById('pd-page-bg-presets');
        if (presetsHost) {
            presetsHost.onclick = function (evt) {
                var preset = evt.target.getAttribute && evt.target.getAttribute('data-page-bg-preset');
                if (!preset) {
                    return;
                }
                branding.pageBackground = preset;
                var area = document.getElementById('pd-page-bg');
                if (area) {
                    area.value = preset;
                }
                var isSolid = pageBackgroundMode(preset) === 'solid';
                if (modeSolid) {
                    modeSolid.checked = isSolid;
                }
                if (modeGrad) {
                    modeGrad.checked = !isSolid;
                }
                if (isSolid) {
                    var solid = document.getElementById('pd-page-bg-solid');
                    var solidSw = document.getElementById('pd-page-bg-solid-swatch');
                    if (solid) {
                        solid.value = preset;
                    }
                    if (solidSw) {
                        solidSw.value = hexForPicker(preset, '#F3F7F8');
                    }
                } else {
                    var g = parseGradient(preset);
                    var angle = document.getElementById('pd-page-bg-angle');
                    var from = document.getElementById('pd-page-bg-from');
                    var to = document.getElementById('pd-page-bg-to');
                    var fromSw = document.getElementById('pd-page-bg-from-swatch');
                    var toSw = document.getElementById('pd-page-bg-to-swatch');
                    if (angle) {
                        angle.value = g.angle;
                    }
                    if (from) {
                        from.value = g.from;
                    }
                    if (to) {
                        to.value = g.to;
                    }
                    if (fromSw) {
                        fromSw.value = hexForPicker(g.from, '#F3F7F8');
                    }
                    if (toSw) {
                        toSw.value = hexForPicker(g.to, '#E7EEF1');
                    }
                }
                setPageBgMode(isSolid ? 'solid' : 'gradient');
            };
        }
        var pageBgArea = document.getElementById('pd-page-bg');
        if (pageBgArea) {
            pageBgArea.addEventListener('change', function () {
                branding.pageBackground = pageBgArea.value;
                syncPageBackgroundPreview(pageBgArea.value);
                dirty = true;
                renderCanvas();
            });
        }
        function linkSiteRange(rangeId, inputId) {
            var range = document.getElementById(rangeId);
            var input = document.getElementById(inputId);
            if (!range || !input) {
                return;
            }
            range.addEventListener('input', function () {
                input.value = range.value;
                onSite();
            });
            range.addEventListener('change', function () {
                input.value = range.value;
                onSite();
            });
            input.addEventListener('input', function () {
                range.value = input.value;
            });
        }
        linkSiteRange('pd-header-radius-range', 'pd-header-radius');
        linkSiteRange('pd-site-btn-radius-range', 'pd-site-btn-radius');
        linkSiteRange('pd-surface-radius-range', 'pd-surface-radius');
        var navOrderHost = document.getElementById('pd-nav-order');
        if (navOrderHost) {
            navOrderHost.onclick = function (evt) {
                var up = evt.target.getAttribute && evt.target.getAttribute('data-nav-up');
                var down = evt.target.getAttribute && evt.target.getAttribute('data-nav-down');
                if (up) {
                    pushHistory();
                    moveNavOrder(up, -1);
                } else if (down) {
                    pushHistory();
                    moveNavOrder(down, 1);
                }
            };
        }
        var redirect = document.getElementById('pd-redirect');
        if (redirect) {
            redirect.addEventListener('change', function () {
                readBrandingFromForm();
                dirty = true;
                setStatus(redirect.checked ? 'Редирект будет включён после сохранения' : 'Редирект будет выключен после сохранения');
            });
        }
        var logoFile = document.getElementById('pd-logo-file');
        if (logoFile) {
            logoFile.addEventListener('change', function () {
                readFileAsDataUrl(logoFile.files && logoFile.files[0], function (dataUrl) {
                    setStatus('Загрузка логотипа…');
                    uploadAsset(dataUrl, function (url) {
                        branding.logoUrl = url;
                        var logoInput = document.getElementById('pd-logo');
                        if (logoInput) {
                            logoInput.value = url;
                        }
                        dirty = true;
                        renderCanvas();
                        renderInspector();
                        setStatus('Логотип загружен — нажмите «Сохранить»');
                    }, function (status) {
                        setStatus('Логотип не загружен (' + status + ')');
                    });
                });
            });
        }
    }

    function wireObjectFields(el) {
        var applying = false;

        function apply(fromHistory) {
            if (applying) {
                return;
            }
            applying = true;
            if (!fromHistory) {
                pushHistory();
            }
            el.name = val('pd-name') || el.type;
            el.x = parseInt(val('pd-x'), 10) || 0;
            el.y = parseInt(val('pd-y'), 10) || 0;
            el.w = Math.max(20, parseInt(val('pd-w'), 10) || 20);
            el.h = Math.max(20, parseInt(val('pd-h'), 10) || 20);
            el.z = parseInt(val('pd-z'), 10) || 1;
            var p = propsOf(el);
            if (document.getElementById('pd-text')) {
                p.text = val('pd-text');
            }
            if (document.getElementById('pd-desk-id')) {
                var prevDesk = p.deskId;
                p.deskId = val('pd-desk-id');
                if (p.deskId && p.deskId !== String(prevDesk || '')) {
                    var picked = findLiveDesk(p.deskId);
                    if (picked) {
                        var autoTitle = picked.projectName || picked.name || ('Портал ' + p.deskId);
                        if (!p.title || p.title === el.name || String(prevDesk || '') === '') {
                            p.title = autoTitle;
                            var titleInput = document.getElementById('pd-title');
                            if (titleInput) {
                                titleInput.value = autoTitle;
                            }
                        }
                        if (!p.lead) {
                            p.lead = picked.description || picked.projectKey || '';
                            var leadInput = document.getElementById('pd-lead');
                            if (leadInput) {
                                leadInput.value = p.lead;
                            }
                        }
                        el.name = p.title || autoTitle;
                        var nameInput = document.getElementById('pd-name');
                        if (nameInput) {
                            nameInput.value = el.name;
                        }
                    }
                }
            }
            if (document.getElementById('pd-icon-url')) {
                p.iconUrl = val('pd-icon-url');
            }
            if (document.getElementById('pd-title')) {
                p.title = val('pd-title');
            }
            if (document.getElementById('pd-subtitle')) {
                p.subtitle = val('pd-subtitle');
            }
            if (document.getElementById('pd-lead')) {
                p.lead = val('pd-lead');
            }
            if (document.getElementById('pd-display-mode')) {
                p.displayMode = val('pd-display-mode') || 'cards';
            }
            if (document.getElementById('pd-src')) {
                p.src = val('pd-src');
            }
            if (document.getElementById('pd-use-brand')) {
                p.useBrand = document.getElementById('pd-use-brand').checked;
            }
            if (document.getElementById('pd-use-gradient')) {
                p.useGradient = document.getElementById('pd-use-gradient').checked;
            }
            if (document.getElementById('pd-grad-angle')) {
                p.gradientAngle = parseInt(val('pd-grad-angle'), 10) || 0;
                p.gradientFrom = val('pd-grad-from') || '#0052CC';
                p.gradientTo = val('pd-grad-to') || '#0747A6';
                if (p.useGradient) {
                    p.background = buildGradient(p.gradientAngle, p.gradientFrom, p.gradientTo);
                    var sw = document.getElementById('pd-grad-swatch');
                    if (sw) {
                        sw.style.background = p.background;
                    }
                    var bgHidden = document.getElementById('pd-bg');
                    if (bgHidden) {
                        bgHidden.value = p.background;
                    }
                }
            }
            if (document.getElementById('pd-tile-bg')) {
                p.tileBackground = val('pd-tile-bg');
                p.tileColor = val('pd-tile-color');
                p.tileTitleColor = val('pd-tile-title');
                p.tileBorder = val('pd-tile-border');
                p.tileShadow = val('pd-tile-shadow');
                p.tilePadding = parseInt(val('pd-tile-padding'), 10);
                if (isNaN(p.tilePadding)) {
                    p.tilePadding = 16;
                }
                p.tileBorderRadius = parseInt(val('pd-tile-radius'), 10);
                if (isNaN(p.tileBorderRadius)) {
                    p.tileBorderRadius = 3;
                }
            }
            if (!p.useGradient) {
                p.color = val('pd-color');
                if (document.getElementById('pd-bg') && document.getElementById('pd-bg').type !== 'hidden') {
                    p.background = val('pd-bg');
                } else if (!p.useGradient && document.getElementById('pd-bg')) {
                    p.background = val('pd-bg');
                }
            } else {
                p.color = val('pd-color');
            }
            if (!p.useGradient && document.getElementById('pd-bg')) {
                p.background = val('pd-bg');
            }
            p.fontSize = parseInt(val('pd-fs'), 10) || 16;
            var radiusRaw = val('pd-radius');
            p.borderRadius = radiusRaw === '' ? 0 : (parseInt(radiusRaw, 10) || 0);
            p.opacity = parseFloat(val('pd-opacity'));
            if (isNaN(p.opacity)) {
                p.opacity = 1;
            }
            if (el.type === 'nav') {
                applyChromeToNavProps(p);
            }
            renderCanvas();
            renderLayers();
            applying = false;
        }

        function liveApply() {
            // Avoid flooding history while dragging sliders: update canvas only.
            applying = true;
            var p = propsOf(el);
            if (document.getElementById('pd-radius')) {
                p.borderRadius = parseInt(val('pd-radius'), 10) || 0;
            }
            if (document.getElementById('pd-opacity')) {
                p.opacity = parseFloat(val('pd-opacity'));
                if (isNaN(p.opacity)) {
                    p.opacity = 1;
                }
            }
            if (document.getElementById('pd-grad-angle')) {
                p.gradientAngle = parseInt(val('pd-grad-angle'), 10) || 0;
                p.gradientFrom = val('pd-grad-from') || p.gradientFrom;
                p.gradientTo = val('pd-grad-to') || p.gradientTo;
                if (document.getElementById('pd-use-gradient')) {
                    p.useGradient = document.getElementById('pd-use-gradient').checked;
                }
                if (p.useGradient) {
                    p.background = buildGradient(p.gradientAngle, p.gradientFrom, p.gradientTo);
                    var sw = document.getElementById('pd-grad-swatch');
                    if (sw) {
                        sw.style.background = p.background;
                    }
                }
            }
            if (document.getElementById('pd-tile-radius')) {
                p.tileBorderRadius = parseInt(val('pd-tile-radius'), 10) || 0;
            }
            if (document.getElementById('pd-tile-bg')) {
                p.tileBackground = val('pd-tile-bg');
                p.tileColor = val('pd-tile-color');
                p.tileTitleColor = val('pd-tile-title');
                p.tileBorder = val('pd-tile-border');
                p.tileShadow = val('pd-tile-shadow');
                p.tilePadding = parseInt(val('pd-tile-padding'), 10) || 16;
            }
            if (document.getElementById('pd-color')) {
                p.color = val('pd-color');
            }
            if (document.getElementById('pd-bg') && document.getElementById('pd-bg').type !== 'hidden' && !p.useGradient) {
                p.background = val('pd-bg');
            }
            if (document.getElementById('pd-src')) {
                p.src = val('pd-src');
            }
            if (document.getElementById('pd-text')) {
                p.text = val('pd-text');
            }
            if (document.getElementById('pd-title')) {
                p.title = val('pd-title');
            }
            if (document.getElementById('pd-subtitle')) {
                p.subtitle = val('pd-subtitle');
            }
            if (document.getElementById('pd-lead')) {
                p.lead = val('pd-lead');
            }
            if (document.getElementById('pd-display-mode')) {
                p.displayMode = val('pd-display-mode') || 'cards';
            }
            if (document.getElementById('pd-use-brand')) {
                p.useBrand = document.getElementById('pd-use-brand').checked;
            }
            dirty = true;
            renderCanvas();
            applying = false;
        }

        var ids = ['pd-name', 'pd-x', 'pd-y', 'pd-w', 'pd-h', 'pd-z', 'pd-text', 'pd-title', 'pd-subtitle',
            'pd-lead', 'pd-display-mode', 'pd-src', 'pd-desk-id', 'pd-icon-url',
            'pd-color', 'pd-bg', 'pd-fs', 'pd-radius', 'pd-opacity', 'pd-use-brand',
            'pd-use-gradient', 'pd-grad-angle', 'pd-grad-from', 'pd-grad-to',
            'pd-tile-bg', 'pd-tile-color', 'pd-tile-title', 'pd-tile-border', 'pd-tile-shadow',
            'pd-tile-padding', 'pd-tile-radius'];
        ids.forEach(function (id) {
            var node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', function () {
                    apply(false);
                });
                node.addEventListener('input', liveApply);
            }
        });

        ['pd-color', 'pd-bg', 'pd-grad-from', 'pd-grad-to', 'pd-tile-bg', 'pd-tile-color', 'pd-tile-title']
            .forEach(syncColorPair);

        function linkRange(rangeId, inputId) {
            var range = document.getElementById(rangeId);
            var input = document.getElementById(inputId);
            if (!range || !input) {
                return;
            }
            range.addEventListener('input', function () {
                input.value = range.value;
                liveApply();
            });
            range.addEventListener('change', function () {
                input.value = range.value;
                apply(false);
            });
            input.addEventListener('input', function () {
                range.value = input.value;
            });
        }
        linkRange('pd-radius-range', 'pd-radius');
        linkRange('pd-opacity-range', 'pd-opacity');
        linkRange('pd-tile-radius-range', 'pd-tile-radius');

        var imageFile = document.getElementById('pd-image-file');
        if (imageFile) {
            imageFile.addEventListener('change', function () {
                readFileAsDataUrl(imageFile.files && imageFile.files[0], function (dataUrl) {
                    setStatus('Загрузка картинки…');
                    uploadAsset(dataUrl, function (url) {
                        pushHistory();
                        propsOf(el).src = url;
                        var src = document.getElementById('pd-src');
                        if (src) {
                            src.value = url;
                        }
                        dirty = true;
                        renderCanvas();
                        setStatus('Картинка загружена — нажмите «Сохранить»');
                    }, function (status) {
                        setStatus('Картинка не загружена (' + status + ')');
                    });
                });
            });
        }

        var del = document.getElementById('pd-delete');
        if (del) {
            del.addEventListener('click', function () {
                pushHistory();
                page().elements = elements().filter(function (item) {
                    return item.id !== el.id;
                });
                selectedId = null;
                renderAll();
            });
        }
        var front = document.getElementById('pd-front');
        if (front) {
            front.addEventListener('click', function () {
                pushHistory();
                var max = 1;
                elements().forEach(function (item) {
                    max = Math.max(max, item.z || 1);
                });
                el.z = max + 1;
                renderAll();
            });
        }
        var back = document.getElementById('pd-back');
        if (back) {
            back.addEventListener('click', function () {
                pushHistory();
                el.z = 1;
                renderAll();
            });
        }
    }

    function createElement(type, x, y) {
        var defaults = {
            text: { w: 360, h: 48, props: { text: 'Новый текст', fontSize: 24, fontWeight: 600, color: '#172B4D' } },
            hero: {
                w: 1120, h: 320, props: {
                    useBrand: true, borderRadius: 3, padding: 36, color: '#FFFFFF',
                    useGradient: true, gradientAngle: 135, gradientFrom: '#0052CC', gradientTo: '#0747A6',
                    background: 'linear-gradient(135deg,#0052CC,#0747A6)'
                }
            },
            rect: {
                w: 240, h: 160, props: {
                    background: '#FAFBFC', borderRadius: 3, useGradient: false,
                    gradientAngle: 135, gradientFrom: '#DEEBFF', gradientTo: '#FFFFFF'
                }
            },
            image: { w: 320, h: 200, props: { src: '', borderRadius: 3 } },
            button: {
                w: 160, h: 44, props: {
                    text: 'Действие', borderRadius: 3,
                    background: branding.accentColor || '#0052CC', color: '#FFFFFF'
                }
            },
            nav: {
                w: 1120, h: 64, props: {
                    borderRadius: 16, background: 'rgba(255,255,255,0.92)', color: '#172B4D',
                    buttonRadius: 999, buttonBackground: branding.accentColor || '#0052CC', buttonColor: '#FFFFFF',
                    border: '1px solid rgba(16,42,51,0.08)'
                }
            },
            portalGrid: {
                w: 1120, h: 280, props: {
                    title: 'Куда обратиться', lead: '',
                    tileBackground: '#FFFFFF', tileColor: '#172B4D', tileTitleColor: '#172B4D',
                    tileBorder: '1px solid #DFE1E6', tileBorderRadius: 3, tilePadding: 16,
                    tileShadow: '0 1px 1px rgba(9,30,66,0.13)'
                }
            },
            portalTile: {
                w: 280, h: 108, props: {
                    deskId: '',
                    title: '',
                    lead: '',
                    iconUrl: '',
                    tileBackground: '#FFFFFF', tileColor: '#172B4D', tileTitleColor: '#172B4D',
                    tileBorder: '1px solid #DFE1E6', tileBorderRadius: 3, tilePadding: 16,
                    tileShadow: '0 1px 1px rgba(9,30,66,0.13)'
                }
            },
            requestTypeGrid: {
                w: 1120, h: 360, props: {
                    title: 'Типы запросов',
                    tileBackground: '#FFFFFF', tileColor: '#172B4D', tileTitleColor: '#172B4D',
                    tileBorder: '1px solid #DFE1E6', tileBorderRadius: 3, tilePadding: 16,
                    tileShadow: '0 1px 1px rgba(9,30,66,0.13)'
                }
            },
            createForm: {
                w: 1120, h: 560, props: {
                    title: 'Новая заявка', borderRadius: 16, background: 'rgba(255,255,255,0.92)'
                }
            },
            requestList: {
                w: 1120, h: 480, props: {
                    title: 'Мои заявки', borderRadius: 16, background: 'rgba(255,255,255,0.92)'
                }
            },
            requestDetail: {
                w: 760, h: 640, props: {
                    title: 'DEMO-123 Не печатает принтер',
                    borderRadius: 16, background: 'rgba(255,255,255,0.92)'
                }
            },
            requestHeader: {
                w: 760, h: 110, props: {
                    title: 'DEMO-123 Не печатает принтер',
                    borderRadius: 16, background: 'rgba(255,255,255,0.92)'
                }
            },
            requestFields: {
                w: 760, h: 280, props: {
                    title: 'Детали',
                    borderRadius: 16, background: 'rgba(255,255,255,0.92)'
                }
            },
            requestComments: {
                w: 760, h: 340, props: {
                    title: 'Комментарии',
                    borderRadius: 16, background: 'rgba(255,255,255,0.92)'
                }
            },
            profileCard: {
                w: 1120, h: 280, props: {
                    title: 'Профиль',
                    lead: 'Данные вашей учётной записи в Jira.',
                    borderRadius: 16, background: 'rgba(255,255,255,0.92)'
                }
            },
            slaBlock: {
                w: 340, h: 280, props: {
                    title: 'SLA',
                    borderRadius: 16,
                    background: 'rgba(255,255,255,0.92)'
                }
            }
        };
        var conf = defaults[type] || { w: 200, h: 80, props: {} };
        var maxZ = 1;
        elements().forEach(function (item) {
            maxZ = Math.max(maxZ, item.z || 1);
        });
        var created = {
            id: uid(type),
            type: type,
            name: TYPE_LABELS[type] || type,
            x: Math.round(x),
            y: Math.round(y),
            w: conf.w,
            h: conf.h,
            z: maxZ + 1,
            locked: false,
            hidden: false,
            props: JSON.parse(JSON.stringify(conf.props || {}))
        };
        if (type === 'portalTile') {
            assignNextDeskToTile(created);
        }
        return created;
    }

    function artboardPoint(evt) {
        var board = document.getElementById('pd-artboard');
        var rect = board.getBoundingClientRect();
        return {
            x: (evt.clientX - rect.left) / zoom,
            y: (evt.clientY - rect.top) / zoom
        };
    }

    function onBoardMouseDown(evt) {
        var handle = evt.target.getAttribute && evt.target.getAttribute('data-handle');
        var node = evt.target.closest ? evt.target.closest('.pd-el') : null;
        if (!node && evt.target.className && String(evt.target.className).indexOf('pd-el') !== -1) {
            node = evt.target;
        }
        if (tool !== 'select') {
            var pt = artboardPoint(evt);
            pushHistory();
            var created = createElement(tool, pt.x, pt.y);
            elements().push(created);
            selectedId = created.id;
            tool = 'select';
            renderAll();
            return;
        }
        if (handle && selectedId) {
            var el = find(selectedId);
            if (!el || el.locked) {
                return;
            }
            pushHistory();
            drag = {
                mode: 'resize',
                handle: handle,
                id: selectedId,
                startX: evt.clientX,
                startY: evt.clientY,
                orig: { x: el.x, y: el.y, w: el.w, h: el.h }
            };
            evt.preventDefault();
            return;
        }
        if (node) {
            var id = node.getAttribute('data-id');
            selectedId = id;
            var selected = find(id);
            renderAll();
            if (!selected || selected.locked) {
                return;
            }
            pushHistory();
            drag = {
                mode: 'move',
                id: id,
                startX: evt.clientX,
                startY: evt.clientY,
                orig: { x: selected.x, y: selected.y, w: selected.w, h: selected.h }
            };
            evt.preventDefault();
            return;
        }
        selectedId = null;
        renderAll();
    }

    function onMouseMove(evt) {
        if (!drag) {
            return;
        }
        var el = find(drag.id);
        if (!el) {
            return;
        }
        var dx = (evt.clientX - drag.startX) / zoom;
        var dy = (evt.clientY - drag.startY) / zoom;
        if (drag.mode === 'move') {
            el.x = Math.round(drag.orig.x + dx);
            el.y = Math.round(drag.orig.y + dy);
        } else {
            var o = drag.orig;
            var h = drag.handle;
            var x = o.x;
            var y = o.y;
            var w = o.w;
            var hh = o.h;
            if (h.indexOf('e') !== -1) {
                w = Math.max(20, o.w + dx);
            }
            if (h.indexOf('s') !== -1) {
                hh = Math.max(20, o.h + dy);
            }
            if (h.indexOf('w') !== -1) {
                w = Math.max(20, o.w - dx);
                x = o.x + (o.w - w);
            }
            if (h.indexOf('n') !== -1) {
                hh = Math.max(20, o.h - dy);
                y = o.y + (o.h - hh);
            }
            el.x = Math.round(x);
            el.y = Math.round(y);
            el.w = Math.round(w);
            el.h = Math.round(hh);
        }
        renderCanvas();
    }

    function onMouseUp() {
        if (drag) {
            drag = null;
            dirty = true;
            renderLayers();
            renderInspector();
        }
    }

    function parseApiError(status, body) {
        var parsed = safeParse(body, null);
        if (parsed && parsed.error) {
            return String(status) + ': ' + parsed.error;
        }
        if (body && String(body).length && String(body).length < 180) {
            return String(status) + ': ' + String(body);
        }
        return String(status || 'ошибка');
    }

    /** Accept object JSON, or a once-quoted JSON string from older REST writers. */
    function acceptObjectPayload(text, fallback) {
        var parsed = safeParse(text, null);
        if (parsed && typeof parsed === 'object' && !isArray(parsed)) {
            return parsed;
        }
        if (typeof parsed === 'string') {
            var again = safeParse(parsed, null);
            if (again && typeof again === 'object' && !isArray(again)) {
                return again;
            }
        }
        return fallback || null;
    }

    function isArray(value) {
        return Object.prototype.toString.call(value) === '[object Array]';
    }

    function applySavedLayout(payload) {
        var next = acceptObjectPayload(payload, null);
        if (!next || !next.pages) {
            return false;
        }
        doc = ensureRequestSlaBlock(ensureRequestRegions(ensureProfilePage(next)));
        repairHeroColors(doc);
        return true;
    }

    function saveAll() {
        readBrandingFromForm();
        readSlaFromForm();
        syncChromeToAllPages();
        setStatus('Сохранение…');
        var layoutJson;
        try {
            layoutJson = JSON.stringify(doc);
        } catch (e) {
            setStatus('Макет не сериализуется — обновите страницу и попробуйте снова');
            return;
        }
        if (layoutJson.length > 1800000) {
            setStatus('Макет слишком большой (' + Math.round(layoutJson.length / 1000)
                + ' КБ). Уберите тяжёлые data-URL из иконок/картинок.');
            return;
        }

        var brandOk = false;
        var layoutOk = false;
        var brandErr = '';
        var layoutErr = '';
        var pending = 2;

        function doneOne() {
            pending -= 1;
            if (pending > 0) {
                return;
            }
            if (layoutOk) {
                saveSlaConfig(function () {
                    dirty = false;
                    renderCanvas();
                    renderInspector();
                    if (brandOk) {
                        setStatus('Сохранено. Откройте портал и нажмите F5.');
                    } else {
                        setStatus('Макет сохранён, бренд нет (' + brandErr + ')');
                    }
                }, function (status, body) {
                    dirty = false;
                    renderCanvas();
                    setStatus('Макет сохранён, SLA нет (' + parseApiError(status, body) + ')');
                });
                return;
            }
            setStatus('Не сохранено — макет: ' + (layoutErr || 'ошибка')
                + (brandErr ? '; бренд: ' + brandErr : ''));
        }

        // Layout and branding are independent — a brand failure must not block the artboard.
        putJson(api('/rest/dynamic-fields/1.0/portal-layout'), doc, function (text) {
            if (applySavedLayout(text)) {
                layoutOk = true;
            } else {
                // Server may ack without a usable body; keep in-memory doc and verify via GET.
                getJson(api('/rest/dynamic-fields/1.0/portal-layout'), function (stored) {
                    if (applySavedLayout(stored)) {
                        layoutOk = true;
                    } else {
                        layoutErr = 'ответ без pages';
                    }
                    doneOne();
                }, function (status) {
                    layoutErr = 'нет подтверждения (' + status + ')';
                    doneOne();
                });
                return;
            }
            doneOne();
        }, function (status, body) {
            layoutErr = parseApiError(status, body);
            doneOne();
        });

        putJson(api('/rest/dynamic-fields/1.0/portal-branding'), branding, function (brandText) {
            var savedBrand = acceptObjectPayload(brandText, null);
            if (savedBrand && (savedBrand.brandName != null || savedBrand.accentColor != null
                    || savedBrand.logoUrl != null || savedBrand.pageBackground != null)) {
                branding = savedBrand;
                brandOk = true;
            } else if (savedBrand) {
                branding = savedBrand;
                brandOk = true;
            } else {
                brandErr = 'пустой ответ';
            }
            doneOne();
        }, function (status, body) {
            brandErr = parseApiError(status, body);
            doneOne();
        });
    }

    function renderAll() {
        toolButtons();
        pageTabs();
        renderCanvas();
        renderLayers();
        renderInspector();
    }

    function bind() {
        document.getElementById('pd-tools').addEventListener('click', function (evt) {
            var btn = evt.target.closest ? evt.target.closest('[data-tool]') : null;
            if (!btn) {
                return;
            }
            tool = btn.getAttribute('data-tool');
            toolButtons();
        });
        document.getElementById('pd-pages').addEventListener('click', function (evt) {
            var btn = evt.target.closest ? evt.target.closest('[data-page]') : null;
            if (!btn) {
                return;
            }
            pageId = btn.getAttribute('data-page');
            selectedId = null;
            renderAll();
        });
        document.getElementById('pd-layer-list').addEventListener('click', function (evt) {
            var eye = evt.target.getAttribute('data-eye');
            var lock = evt.target.getAttribute('data-lock');
            var row = evt.target.closest ? evt.target.closest('[data-id]') : null;
            if (eye) {
                pushHistory();
                var e = find(eye);
                if (e) {
                    e.hidden = !e.hidden;
                }
                renderAll();
                return;
            }
            if (lock) {
                pushHistory();
                var l = find(lock);
                if (l) {
                    l.locked = !l.locked;
                }
                renderAll();
                return;
            }
            if (row) {
                selectedId = row.getAttribute('data-id');
                renderAll();
            }
        });
        document.getElementById('pd-props-toggle').addEventListener('click', function () {
            if (!propsOpen && selectedId) {
                setPropsTab('object');
            }
            setPropsOpen(!propsOpen);
        });
        document.getElementById('pd-drawer-close').addEventListener('click', function () {
            setPropsOpen(false);
        });
        document.getElementById('pd-drawer-tabs').addEventListener('click', function (evt) {
            var tab = evt.target.closest ? evt.target.closest('[data-props-tab]') : null;
            if (!tab) {
                return;
            }
            setPropsTab(tab.getAttribute('data-props-tab'));
        });
        document.getElementById('pd-artboard').addEventListener('mousedown', onBoardMouseDown);
        document.getElementById('pd-artboard').addEventListener('dblclick', function (evt) {
            var node = evt.target.closest ? evt.target.closest('.pd-el') : null;
            if (!node) {
                return;
            }
            selectedId = node.getAttribute('data-id');
            setPropsTab('object');
            setPropsOpen(true);
            renderAll();
        });
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
        document.getElementById('pd-save').addEventListener('click', saveAll);
        document.getElementById('pd-live-refresh').addEventListener('click', function () {
            loadLivePreviewData(true);
        });
        document.getElementById('pd-backup').addEventListener('click', downloadBackup);
        document.getElementById('pd-reset').addEventListener('click', function () {
            pushHistory();
            doc = starterTemplate();
            selectedId = null;
            pageId = 'home';
            dirty = true;
            fitZoom();
            renderAll();
            setStatus('Подставлен текущий вид портала. Нажмите «Сохранить».');
        });
        var portalTilesBtn = document.getElementById('pd-portal-tiles');
        if (portalTilesBtn) {
            portalTilesBtn.addEventListener('click', function () {
                explodePortalGridToTiles();
            });
        }
        document.getElementById('pd-undo').addEventListener('click', undo);
        document.getElementById('pd-redo').addEventListener('click', redo);
        document.getElementById('pd-zoom-in').addEventListener('click', function () {
            fitMode = false;
            zoom = Math.min(1.5, Math.round((zoom + 0.1) * 10) / 10);
            renderCanvas();
        });
        document.getElementById('pd-zoom-out').addEventListener('click', function () {
            fitMode = false;
            zoom = Math.max(0.2, Math.round((zoom - 0.1) * 10) / 10);
            renderCanvas();
        });
        document.getElementById('pd-zoom-fit').addEventListener('click', function () {
            fitZoom();
            renderCanvas();
        });
        var canvasWrap = document.querySelector('.pd-canvas-wrap');
        if (canvasWrap && canvasWrap.addEventListener) {
            try {
                canvasWrap.addEventListener('wheel', applyWheelZoom, { passive: false });
            } catch (wheelErr) {
                canvasWrap.addEventListener('wheel', applyWheelZoom, false);
            }
        }
        window.addEventListener('resize', function () {
            if (fitMode) {
                fitZoom();
                renderCanvas();
            }
        });
        window.addEventListener('keydown', function (evt) {
            if (evt.key === 'Escape' && propsOpen && !isTyping(evt.target)) {
                setPropsOpen(false);
                return;
            }
            if ((evt.metaKey || evt.ctrlKey) && evt.key === 's') {
                evt.preventDefault();
                saveAll();
            }
            if ((evt.metaKey || evt.ctrlKey) && evt.key === 'z') {
                evt.preventDefault();
                if (evt.shiftKey) {
                    redo();
                } else {
                    undo();
                }
            }
            if ((evt.key === 'Delete' || evt.key === 'Backspace') && selectedId && !isTyping(evt.target)) {
                var el = find(selectedId);
                if (el && !el.locked) {
                    pushHistory();
                    page().elements = elements().filter(function (item) {
                        return item.id !== selectedId;
                    });
                    selectedId = null;
                    renderAll();
                }
            }
        });
    }

    function isTyping(node) {
        if (!node || !node.tagName) {
            return false;
        }
        var tag = node.tagName.toLowerCase();
        return tag === 'input' || tag === 'textarea' || node.isContentEditable;
    }

    function boot() {
        root = document.getElementById('pd-app');
        if (!root || root.getAttribute('data-booted') === '1') {
            return;
        }
        root.setAttribute('data-booted', '1');
        contextPath = root.getAttribute('data-context-path') || '';
        portalPath = root.getAttribute('data-portal-path') || (contextPath + '/plugins/servlet/custom-portal');
        branding = readJsonScript('pd-branding-json') || safeParse(root.getAttribute('data-branding'), {}) || {};
        doc = readJsonScript('pd-layout-json') || safeParse(root.getAttribute('data-layout'), null);
        if (!doc || !doc.pages || isBlank(doc)) {
            doc = starterTemplate();
        }
        ensureRequestSlaBlock(ensureRequestRegions(ensureProfilePage(doc)));
        repairHeroColors(doc);
        hydrateBrandingChromeFromNav();
        syncChromeToAllPages();
        shell();
        bind();
        pushHistory();
        dirty = false;
        loadSlaConfig(function () {
            // Fit after layout so canvas width is known.
            setTimeout(function () {
                fitZoom();
                renderAll();
                setStatus('Открыт текущий вид портала');
                loadLivePreviewData(false);
            }, 0);
        });
    }

    if (window.AJS && AJS.$) {
        AJS.$(boot);
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
