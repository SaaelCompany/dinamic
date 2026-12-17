/**
 * Visual constructor for the HTML portal.
 * Same look as the live portal; each layer can be moved, resized and styled.
 */
(function () {
    'use strict';

    function whenReady(fn) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', fn);
        } else {
            fn();
        }
    }

    whenReady(function () {
        var root = document.getElementById('pd-app');
        if (!root) {
            return;
        }
        bootDesigner(root);
    });

    function bootDesigner(root) {
        if (!window.PortalForm || !window.PortalForm.defaultPortal) {
            root.innerHTML = '<div class="pd-form-status" style="padding:1rem;color:#de350b">'
                + 'Не загружен PortalForm. Обновите плагин / сбросьте кэш.</div>';
            return;
        }

        var contextPath = root.getAttribute('data-context-path') || '';
        var portalPath = root.getAttribute('data-portal-path')
            || (contextPath + '/plugins/servlet/custom-portal');
        var branding = {};
        var portal = window.PortalForm.defaultPortal();
        var layout = {
            version: 5,
            mode: 'html-portal',
            freeform: true,
            artboardWidth: 960,
            artboardHeight: 900,
            portal: portal,
            pages: {}
        };
        var pageId = 'home';
        var selectedId = null;
        var dirty = false;
        var saving = false;
        var desks = [];
        var types = [];
        var typeGroups = [];
        var requests = [];
        var previewIssueKey = '';
        var previewBundle = null;
        var previewLoadingKey = '';
        var previewLoadSeq = 0;
        var me = { displayName: 'admin', emailAddress: '', name: 'admin' };
        var drag = null;
        var dragMoved = false;
        var previewMode = false;
        var undoStack = [];
        var redoStack = [];
        var historyLock = false;
        var historyBatch = false;
        // Left = layers only. Right = one properties panel with Портал | Блок.
        var propsMode = 'portal';
        var portalOpen = { canvas: true, brand: false, sla: false, portals: false, advanced: false };
        var portalSection = 'canvas';
        var inspOpen = { content: true, look: false, type: false };
        var inspSection = 'content';
        var SLA_VARIANTS = [
            { v: 'banner', label: 'Баннер (макет)' },
            { v: 'portal', label: 'Как в портале' },
            { v: 'plain', label: 'Одной фразой' },
            { v: 'when', label: 'Дата срока' },
            { v: 'facts', label: 'Осталось и срок' },
            { v: 'clock', label: 'Часы' },
            { v: 'traffic', label: 'Светофор' },
            { v: 'compact', label: 'Компактный' },
            { v: 'badges', label: 'Плашки' },
            { v: 'progress', label: 'Полоса' },
            { v: 'cards', label: 'Подробно' },
            { v: 'timeline', label: 'Хронология' },
            { v: 'status-strip', label: 'В одну строку' }
        ];
        var slaUi = {
            projectKey: '',
            projects: [],
            layout: null,
            catalog: [],
            loading: false,
            saving: false,
            dirty: false,
            notice: '',
            error: ''
        };

        function esc(v) {
            return String(v == null ? '' : v)
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }

        function api(path) {
            return contextPath + path;
        }

        function parseJson(text, fallback) {
            try {
                return JSON.parse(text || '');
            } catch (e) {
                return fallback;
            }
        }

        function readBootJson(id) {
            var node = document.getElementById(id);
            return node ? parseJson(node.textContent, {}) : {};
        }

        function setStatus(text) {
            var el = document.getElementById('pd-status');
            if (el) {
                el.textContent = text || '';
                el.hidden = !text;
            }
        }

        function closeDesignerMenus() {
            var nodes = root.querySelectorAll('.pd-more-menu, .pd-add-menu');
            var i;
            for (i = 0; i < nodes.length; i++) {
                nodes[i].hidden = true;
            }
        }

        function toggleDesignerMenu(id) {
            var menu = document.getElementById(id);
            if (!menu) {
                return;
            }
            var open = !!menu.hidden;
            closeDesignerMenus();
            menu.hidden = !open;
        }

        function layerIcon(name) {
            var paths = {
                eye: '<path fill="currentColor" d="M8 3.2C4.7 3.2 2 5.3.8 8 2 10.7 4.7 12.8 8 12.8S14 10.7 15.2 8C14 5.3 11.3 3.2 8 3.2zm0 7.8A3 3 0 1 1 8 5a3 3 0 0 1 0 6z"/>',
                eyeOff: '<path fill="currentColor" d="M2.1 1.4l.8-.8 12.5 12.5-.8.8-2.2-2.2A9 9 0 0 1 8 13.2C4.7 13.2 2 11.1.8 8.4c.6-1.2 1.6-2.3 2.8-3.2L2.1 1.4zM8 5.2c.4 0 .8.1 1.1.2L6.4 8.1A2.2 2.2 0 0 1 8 5.2zM4.2 6.1l1.3 1.3a2.8 2.8 0 0 0 3.9 3.9l1.1 1.1A8 8 0 0 1 2 8.2c.5-.9 1.2-1.7 2.2-2.1zM8 3.2c1.3 0 2.5.3 3.6.9l-1.2 1.2A2.8 2.8 0 0 0 6.3 9.4L5 10.7A8.2 8.2 0 0 1 .8 8.4C2 5.3 4.7 3.2 8 3.2z"/>',
                lock: '<path fill="currentColor" d="M4.8 7V5.1a3.2 3.2 0 0 1 6.4 0V7H12v6.2H4V7h.8zm1.3 0h3.8V5.1a1.9 1.9 0 0 0-3.8 0V7z"/>',
                unlock: '<path fill="currentColor" d="M5.2 7V5.1a3.2 3.2 0 0 1 5.5-2.2l-1.1 1.1a1.9 1.9 0 0 0-3.1 1.1V7H12v6.2H4V7h1.2z"/>',
                up: '<path fill="currentColor" d="M8 4.2l4.4 4.5-1.2 1.1L8 6.6 4.8 9.8 3.6 8.7 8 4.2z"/>',
                down: '<path fill="currentColor" d="M8 11.8L3.6 7.3l1.2-1.1L8 9.4l3.2-3.2 1.2 1.1L8 11.8z"/>',
                close: '<path fill="currentColor" d="M4.2 3.1L8 6.9l3.8-3.8 1.1 1.1L9.1 8l3.8 3.8-1.1 1.1L8 9.1l-3.8 3.8-1.1-1.1L6.9 8 3.1 4.2l1.1-1.1z"/>',
                undo: '<path fill="currentColor" d="M6.2 4.2L3.4 7l2.8 2.8V7.8h3.4a2.6 2.6 0 0 1 0 5.2H6.2V14h3.4a3.8 3.8 0 0 0 0-7.6H6.2V4.2z"/>',
                redo: '<path fill="currentColor" d="M9.8 4.2V6.4h-3.4a3.8 3.8 0 0 0 0 7.6h3.4v-1.2H6.4a2.6 2.6 0 0 1 0-5.2h3.4v2.2L12.6 7 9.8 4.2z"/>'
            };
            return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">'
                + (paths[name] || '') + '</svg>';
        }

        function getJson(url, ok, fail) {
            var xhr = new XMLHttpRequest();
            xhr.open('GET', url, true);
            xhr.setRequestHeader('Accept', 'application/json');
            xhr.setRequestHeader('X-Atlassian-Token', 'no-check');
            xhr.setRequestHeader('X-ExperimentalApi', 'opt-in');
            xhr.onreadystatechange = function () {
                if (xhr.readyState === 4) {
                    if (xhr.status >= 200 && xhr.status < 300) {
                        ok && ok(xhr.responseText || '');
                    } else {
                        fail && fail(xhr.status, xhr.responseText || '');
                    }
                }
            };
            xhr.send();
        }

        function sendJson(method, url, body, ok, fail) {
            var xhr = new XMLHttpRequest();
            xhr.open(method, url, true);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.setRequestHeader('Accept', 'application/json');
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

        function pageValues(body) {
            if (!body) {
                return [];
            }
            if (body.values) {
                return body.values;
            }
            return Array.isArray(body) ? body : [];
        }

        function ensurePages() {
            var names = ['home', 'desk', 'create', 'requests', 'profile', 'request'];
            var i;
            layout.pages = layout.pages || {};
            for (i = 0; i < names.length; i++) {
                if (!layout.pages[names[i]] || !layout.pages[names[i]].elements
                        || !layout.pages[names[i]].elements.length) {
                    layout.pages[names[i]] = {
                        elements: window.PortalForm.defaultPageElements(names[i], portal)
                    };
                } else {
                    layout.pages[names[i]].elements = window.PortalForm.migrateNavElements(
                        layout.pages[names[i]].elements, names[i], portal);
                }
            }
            if (window.PortalForm.ensureSharedChrome) {
                window.PortalForm.ensureSharedChrome(layout, portal);
            }
            if (window.PortalForm.ensureReqControlElements) {
                window.PortalForm.ensureReqControlElements(layout, portal);
            }
            if (window.PortalForm.ensureHomeSearchElement) {
                window.PortalForm.ensureHomeSearchElement(layout, portal);
            }
            if (window.PortalForm.ensureRequestBodyElement) {
                window.PortalForm.ensureRequestBodyElement(layout, portal);
            }
            if (window.PortalForm.ensureRequestCommentsElement) {
                window.PortalForm.ensureRequestCommentsElement(layout, portal);
            }
            if (window.PortalForm.ensureCreateFormElement) {
                window.PortalForm.ensureCreateFormElement(layout, portal);
            }
            if (window.PortalForm.ensureSlaBlockElement) {
                window.PortalForm.ensureSlaBlockElement(layout, portal);
            }
            layout.freeform = true;
            layout.mode = 'html-portal';
            layout.portal = portal;
            hydrateBoardSettings();
        }

        /**
         * Board chrome lives on both {@code layout.*} and {@code portal.card*}.
         * Reopen must restore from either side — never fall back to a different default.
         */
        function hydrateBoardSettings() {
            var p = portal || {};
            var width = Number(layout.artboardWidth);
            if (isNaN(width) || width < 480) {
                width = Number(p.cardMaxWidth);
            }
            if (isNaN(width) || width < 480) {
                width = 960;
            }
            layout.artboardWidth = Math.min(2400, Math.round(width));

            var height = Number(layout.artboardHeight);
            if (isNaN(height) || height < 400) {
                height = 900;
            }
            layout.artboardHeight = Math.min(5000, Math.round(height));

            var radius = Number(layout.boardRadius);
            if (isNaN(radius)) {
                radius = Number(p.cardRadius);
            }
            if (isNaN(radius)) {
                radius = 28;
            }
            layout.boardRadius = Math.max(0, Math.min(48, Math.round(radius)));

            if (layout.boardBackground == null || layout.boardBackground === '') {
                layout.boardBackground = p.cardBg || '#ffffff';
            }
            if (layout.autoBoardHeight == null) {
                layout.autoBoardHeight = true;
            }
            if (layout.snapToGrid == null) {
                layout.snapToGrid = true;
            }
            if (layout.gridSize == null || isNaN(Number(layout.gridSize))) {
                layout.gridSize = 8;
            }
            if (layout.boardBgAlpha == null || isNaN(Number(layout.boardBgAlpha))) {
                layout.boardBgAlpha = 100;
            }
            if (layout.boardBlur == null || isNaN(Number(layout.boardBlur))) {
                layout.boardBlur = 0;
            }
            if (!layout.boardBgSize) {
                layout.boardBgSize = 'cover';
            }
            if (layout.boardGradientAngle == null || isNaN(Number(layout.boardGradientAngle))) {
                layout.boardGradientAngle = 160;
            }
            p.cardMaxWidth = String(layout.artboardWidth);
            p.cardRadius = String(layout.boardRadius);
            p.cardBg = layout.boardBackground || p.cardBg || '#ffffff';
            portal = p;
            layout.portal = portal;
        }

        function applyStoredLayout(stored) {
            if (!stored || !(stored.portal || stored.form || stored.pages)) {
                return false;
            }
            layout = stored;
            portal = window.PortalForm.mergePortal(stored.portal || stored.form || portal);
            layout.portal = portal;
            if (stored.freeform || (stored.pages && stored.pages.home
                    && stored.pages.home.elements && stored.pages.home.elements.length)) {
                layout.freeform = true;
            }
            layout.freeform = true;
            layout.mode = 'html-portal';
            layout.version = Math.max(5, Number(layout.version || 5));
            ensurePages();
            hydrateBoardSettings();
            return true;
        }

        function remigratePages() {
            var pn;
            for (pn in layout.pages) {
                if (!layout.pages.hasOwnProperty(pn)) {
                    continue;
                }
                layout.pages[pn].elements = window.PortalForm.migrateNavElements(
                    layout.pages[pn].elements || [], pn, portal);
            }
        }

        function refreshDesignerChrome() {
            renderTabs();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }

        function isChromeType(type) {
            return window.PortalForm && window.PortalForm.isChromeType
                ? window.PortalForm.isChromeType(type)
                : (type === 'brand' || type === 'nav' || type === 'navButton');
        }

        function chromeElements() {
            ensurePages();
            if (!layout.chrome || !layout.chrome.elements) {
                layout.chrome = {
                    elements: window.PortalForm.chromeDefaults
                        ? window.PortalForm.chromeDefaults('chrome', portal)
                        : []
                };
            }
            return layout.chrome.elements;
        }

        function pageBodyOnly() {
            ensurePages();
            var els = layout.pages[pageId].elements || [];
            return els.filter(function (el) {
                return el && !isChromeType(el.type);
            });
        }

        function elements() {
            return chromeElements().concat(pageBodyOnly());
        }

        function findEl(id) {
            var chrome = chromeElements();
            var i;
            for (i = 0; i < chrome.length; i++) {
                if (chrome[i].id === id) {
                    return chrome[i];
                }
            }
            var els = pageBodyOnly();
            for (i = 0; i < els.length; i++) {
                if (els[i].id === id) {
                    return els[i];
                }
            }
            return null;
        }

        function removeElById(id) {
            var chrome = chromeElements();
            var i;
            for (i = 0; i < chrome.length; i++) {
                if (chrome[i].id === id) {
                    chrome.splice(i, 1);
                    return true;
                }
            }
            var els = layout.pages[pageId].elements || [];
            for (i = 0; i < els.length; i++) {
                if (els[i].id === id) {
                    els.splice(i, 1);
                    return true;
                }
            }
            return false;
        }

        function uid(prefix) {
            return prefix + '-' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
        }

        function gridSize() {
            var n = Number(layout.gridSize);
            if (isNaN(n) || n < 2) {
                return 8;
            }
            return Math.min(64, Math.round(n));
        }

        function snapEnabled() {
            return layout.snapToGrid !== false && !previewMode;
        }

        function snapValue(value) {
            if (!snapEnabled()) {
                return Math.round(value);
            }
            var g = gridSize();
            return Math.round(Number(value) / g) * g;
        }

        function cloneDesignerState() {
            return JSON.parse(JSON.stringify({
                layout: layout,
                portal: portal,
                pageId: pageId,
                selectedId: selectedId
            }));
        }

        function applyDesignerState(state) {
            if (!state) {
                return;
            }
            historyLock = true;
            layout = state.layout || layout;
            portal = state.portal || portal;
            layout.portal = portal;
            pageId = state.pageId || pageId;
            selectedId = state.selectedId || null;
            ensurePages();
            historyLock = false;
            historyBatch = false;
            renderTabs();
            renderTools();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }

        function pushHistory() {
            if (historyLock) {
                return;
            }
            undoStack.push(cloneDesignerState());
            if (undoStack.length > 60) {
                undoStack.shift();
            }
            redoStack = [];
            historyBatch = true;
            updateHistoryButtons();
        }

        function beforeChange() {
            if (historyLock || historyBatch) {
                return;
            }
            pushHistory();
        }

        function endHistoryBatch() {
            historyBatch = false;
        }

        var historyTimer = null;
        function scheduleEndHistoryBatch() {
            if (historyTimer) {
                clearTimeout(historyTimer);
            }
            historyTimer = setTimeout(function () {
                endHistoryBatch();
                updateHistoryButtons();
            }, 700);
        }

        function undoChange() {
            if (!undoStack.length) {
                return;
            }
            redoStack.push(cloneDesignerState());
            var prev = undoStack.pop();
            dirty = true;
            setStatus('Отменено. Сохраните, чтобы применить на портале.');
            applyDesignerState(prev);
        }

        function redoChange() {
            if (!redoStack.length) {
                return;
            }
            undoStack.push(cloneDesignerState());
            var next = redoStack.pop();
            dirty = true;
            setStatus('Повторено. Сохраните, чтобы применить на портале.');
            applyDesignerState(next);
        }

        function updateHistoryButtons() {
            var undoBtn = document.getElementById('pd-undo');
            var redoBtn = document.getElementById('pd-redo');
            if (undoBtn) {
                undoBtn.disabled = !undoStack.length;
            }
            if (redoBtn) {
                redoBtn.disabled = !redoStack.length;
            }
            var previewBtn = document.getElementById('pd-preview');
            if (previewBtn) {
                previewBtn.className = 'pd-btn' + (previewMode ? ' pd-btn-primary' : '');
                previewBtn.textContent = previewMode ? 'Редактор' : 'Превью';
            }
            if (root.firstChild) {
                root.firstChild.classList.toggle('pd-live-preview', !!previewMode);
            }
        }

        function togglePreviewMode() {
            previewMode = !previewMode;
            if (previewMode) {
                selectedId = null;
            }
            setStatus(previewMode
                ? 'Живое превью: как на портале. Esc или «Редактор» — назад.'
                : 'Режим редактора.');
            renderTools();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }

        function buildUi() {
            root.innerHTML = ''
                + '<div class="pd-form-app pd-viz">'
                +   '<header class="pd-form-top">'
                +     '<div class="pd-brand-lockup">'
                +       '<strong>Конструктор портала</strong>'
                +       '<span id="pd-status" class="pd-form-status" hidden></span>'
                +     '</div>'
                +     '<div class="pd-form-actions">'
                +       '<div class="pd-action-group">'
                +         '<button type="button" class="pd-btn pd-btn-icon" id="pd-undo" title="Отменить (Ctrl+Z)" disabled>'
                +           layerIcon('undo') + '</button>'
                +         '<button type="button" class="pd-btn pd-btn-icon" id="pd-redo" title="Повторить (Ctrl+Y)" disabled>'
                +           layerIcon('redo') + '</button>'
                +       '</div>'
                +       '<div class="pd-action-group">'
                +         '<button type="button" class="pd-btn" id="pd-preview" title="Живое превью страницы">Превью</button>'
                +         '<a class="pd-btn" href="' + esc(portalPath) + '" target="_blank" rel="noopener">Портал</a>'
                +       '</div>'
                +       '<div class="pd-more">'
                +         '<button type="button" class="pd-btn" id="pd-more">Ещё<span class="pd-caret"></span></button>'
                +         '<div class="pd-more-menu" id="pd-more-menu" hidden>'
                +           '<button type="button" class="pd-menu-item" id="pd-export">Скачать макет</button>'
                +           '<button type="button" class="pd-menu-item" id="pd-import">Загрузить макет</button>'
                +           '<button type="button" class="pd-menu-item pd-menu-danger" id="pd-reset">Вернуть по умолчанию</button>'
                +         '</div>'
                +       '</div>'
                +       '<input type="file" id="pd-import-file" accept="application/json,.json" hidden/>'
                +       '<button type="button" class="pd-btn pd-btn-primary" id="pd-save">Сохранить</button>'
                +     '</div>'
                +   '</header>'
                +   '<div class="pd-chrome-bar">'
                +     '<div class="pd-preview-tabs" id="pd-tabs"></div>'
                +     '<div class="pd-tools" id="pd-tools"></div>'
                +   '</div>'
                +   '<div class="pd-viz-grid">'
                +     '<aside class="pd-form-side" id="pd-side"></aside>'
                +     '<main class="pd-canvas-wrap" id="pd-canvas-wrap">'
                +       '<div class="pd-canvas" id="pd-canvas"></div>'
                +     '</main>'
                +     '<aside class="pd-inspector" id="pd-inspector"></aside>'
                +   '</div>'
                + '</div>';
            renderTabs();
            renderTools();
            renderSide();
            renderCanvas();
            renderInspector();
            document.getElementById('pd-save').addEventListener('click', saveAll);
            document.getElementById('pd-more').addEventListener('click', function (evt) {
                evt.stopPropagation();
                toggleDesignerMenu('pd-more-menu');
            });
            document.addEventListener('click', function () {
                closeDesignerMenus();
            });
            document.getElementById('pd-export').addEventListener('click', exportLayoutFile);
            document.getElementById('pd-import').addEventListener('click', function () {
                document.getElementById('pd-import-file').click();
            });
            document.getElementById('pd-import-file').addEventListener('change', onImportFile);
            document.getElementById('pd-reset').addEventListener('click', resetLayoutToDefault);
            document.getElementById('pd-undo').addEventListener('click', undoChange);
            document.getElementById('pd-redo').addEventListener('click', redoChange);
            document.getElementById('pd-preview').addEventListener('click', togglePreviewMode);
            bindCanvas();
            bindLiveFrame();
            updateHistoryButtons();
        }

        var liveTimer = null;
        var liveForcePage = false;

        function scheduleLivePortal(forcePage) {
            if (forcePage) {
                liveForcePage = true;
            }
            if (liveTimer) {
                clearTimeout(liveTimer);
            }
            liveTimer = setTimeout(function () {
                liveTimer = null;
                var force = liveForcePage;
                liveForcePage = false;
                pushLivePortal(force);
            }, 280);
        }

        function pushLivePortal(forcePage) {
            var frame = document.getElementById('pd-live-frame');
            if (!frame || !frame.contentWindow) {
                return;
            }
            var plain;
            try {
                plain = JSON.parse(JSON.stringify(layoutSnapshot()));
            } catch (e) {
                return;
            }
            var deskId = desks && desks.length ? desks[0].id : '';
                frame.contentWindow.postMessage({
                type: 'pd-layout-preview',
                layout: plain,
                page: pageId,
                deskId: deskId ? String(deskId) : '',
                issueKey: selectedPreviewKey(),
                forcePage: !!forcePage
            }, window.location.origin || '*');
        }

        function bindLiveFrame() {
            var frame = document.getElementById('pd-live-frame');
            var reload = document.getElementById('pd-live-reload');
            var bar = document.getElementById('pd-split-bar');
            var split = document.getElementById('pd-split');
            var design = document.querySelector('.pd-split-design');
            if (frame) {
                frame.addEventListener('load', function () {
                    pushLivePortal(true);
                });
            }
            if (reload && frame) {
                reload.addEventListener('click', function () {
                    frame.src = portalPath;
                });
            }
            if (!bar || !split || !design) {
                return;
            }
            bar.addEventListener('mousedown', function (evt) {
                evt.preventDefault();
                document.body.classList.add('pd-split-drag');
                function move(e) {
                    var rect = split.getBoundingClientRect();
                    var x = e.clientX - rect.left;
                    var w = Math.max(460, Math.min(rect.width - 360, x));
                    design.style.flex = '0 0 ' + w + 'px';
                }
                function up() {
                    document.body.classList.remove('pd-split-drag');
                    window.removeEventListener('mousemove', move);
                    window.removeEventListener('mouseup', up);
                }
                window.addEventListener('mousemove', move);
                window.addEventListener('mouseup', up);
            });
        }

        function layoutSnapshot() {
            ensurePages();
            layout.portal = portal;
            layout.freeform = true;
            layout.mode = 'html-portal';
            layout.version = Math.max(5, Number(layout.version || 5));
            return layout;
        }

        function exportLayoutFile() {
            var data = layoutSnapshot();
            var json = JSON.stringify(data, null, 2);
            var blob = new Blob([json], { type: 'application/json;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            var stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
            a.href = url;
            a.download = 'portal-layout-' + stamp + '.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () {
                URL.revokeObjectURL(url);
            }, 1000);
            setStatus('Макет экспортирован в файл.');
        }

        function onImportFile(evt) {
            var input = evt.target;
            var file = input.files && input.files[0];
            input.value = '';
            if (!file) {
                return;
            }
            var reader = new FileReader();
            reader.onload = function () {
                var data = parseJson(String(reader.result || ''), null);
                if (!data || typeof data !== 'object') {
                    setStatus('Импорт: файл не является JSON-макетом.');
                    return;
                }
                if (!data.pages && !data.chrome && !data.portal && !data.form) {
                    setStatus('Импорт: в файле нет pages/chrome/portal.');
                    return;
                }
                beforeChange();
                applyImportedLayout(data);
                endHistoryBatch();
            };
            reader.onerror = function () {
                setStatus('Импорт: не удалось прочитать файл.');
            };
            reader.readAsText(file);
        }

        function applyImportedLayout(data) {
            if (!applyStoredLayout(data)) {
                setStatus('Импорт: в файле нет portal/pages.');
                return;
            }
            selectedId = null;
            pageId = layout.pages.home ? 'home' : pageId;
            dirty = true;
            setStatus('Макет импортирован. Проверьте страницы и сохраните.');
            refreshDesignerChrome();
        }

        function resetLayoutToDefault() {
            if (!window.confirm('Сбросить макет к виду по умолчанию?\n'
                + 'Текущие правки на холсте будут заменены. Чтобы применить на портале — нажмите «Сохранить».')) {
                return;
            }
            beforeChange();
            portal = window.PortalForm.defaultPortal();
            if (branding.logoUrl) {
                portal.logoUrl = branding.logoUrl;
            }
            if (branding.accentColor) {
                portal.accentFrom = branding.accentColor;
            }
            if (branding.pageBackground) {
                portal.pageBg = branding.pageBackground;
            }
            if (branding.customCss) {
                portal.customCss = branding.customCss;
            }
            layout = {
                version: 5,
                mode: 'html-portal',
                freeform: true,
                artboardWidth: Number(portal.cardMaxWidth || 960) || 960,
                artboardHeight: 900,
                autoBoardHeight: true,
                boardBackground: portal.cardBg || '#ffffff',
                boardRadius: Number(portal.cardRadius || 28) || 28,
                portal: portal,
                pages: {},
                chrome: {
                    elements: window.PortalForm.chromeDefaults
                        ? window.PortalForm.chromeDefaults('chrome', portal)
                        : []
                }
            };
            ensurePages();
            selectedId = null;
            pageId = 'home';
            dirty = true;
            setStatus('Макет сброшен к умолчанию. Сохраните, чтобы применить на портале.');
            endHistoryBatch();
            renderTabs();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }

        function defaultRadiusFor(el) {
            if (!el) {
                return 0;
            }
            if (el.type === 'button' || el.type === 'navButton') {
                return 999;
            }
            if (el.type === 'reqFilterStatus' || el.type === 'reqFilterScope'
                    || el.type === 'reqFilterType' || el.type === 'reqSearch'
                    || el.type === 'homeSearch') {
                return 8;
            }
            if (el.type === 'slaBlock') {
                return 12;
            }
            if (el.type === 'panel' || el.type === 'profileCard'
                    || el.type === 'createForm' || el.type === 'requestBody'
                    || el.type === 'requestComments' || el.type === 'reqAssets'
                    || el.type === 'reqCommentList' || el.type === 'reqCommentCompose'
                    || el.type === 'reqDescription' || el.type === 'reqAssignee'
                    || el.type === 'reqParticipants' || el.type === 'reqAttachments'
                    || el.type === 'reqFields') {
                return 18;
            }
            if (el.type === 'image') {
                return 12;
            }
            return 0;
        }

        function parseBorderParts(props) {
            props = props || {};
            if (props.borderWidth != null || props.borderColor || props.borderStyle) {
                return {
                    width: props.borderWidth != null ? props.borderWidth : 0,
                    color: props.borderColor || '#e2e8f0',
                    style: props.borderStyle || 'solid'
                };
            }
            var raw = String(props.border || '').trim();
            if (!raw || raw === 'none') {
                return { width: 0, color: '#e2e8f0', style: 'solid' };
            }
            var m = raw.match(/^(\d+(?:\.\d+)?)px\s+(\w+)\s+(.+)$/i);
            if (m) {
                return { width: Number(m[1]) || 0, style: m[2] || 'solid', color: m[3] || '#e2e8f0' };
            }
            return { width: 0, color: '#e2e8f0', style: 'solid' };
        }

        function renderTabs() {
            var host = document.getElementById('pd-tabs');
            var pages = [
                { id: 'home', label: 'Проекты' },
                { id: 'desk', label: 'Типы' },
                { id: 'create', label: 'Создание' },
                { id: 'requests', label: 'Заявки' },
                { id: 'profile', label: 'Профиль' },
                { id: 'request', label: 'Карточка заявки' }
            ];
            var html = '';
            var i;
            for (i = 0; i < pages.length; i++) {
                html += '<button type="button" class="pd-tab'
                    + (pageId === pages[i].id ? ' is-active' : '')
                    + '" data-page="' + esc(pages[i].id) + '">' + esc(pages[i].label) + '</button>';
            }
            host.innerHTML = html;
            host.onclick = function (evt) {
                var btn = evt.target.closest ? evt.target.closest('[data-page]') : null;
                if (!btn) {
                    return;
                }
                pageId = btn.getAttribute('data-page');
                selectedId = null;
                propsMode = 'portal';
                scheduleLivePortal(true);
                renderTabs();
                renderTools();
                renderSide();
                renderCanvas();
                renderInspector();
            };
        }

        function renderTools() {
            var host = document.getElementById('pd-tools');
            if (previewMode) {
                host.innerHTML = '<div class="pd-preview-banner">Живое превью · Esc или «Редактор» — назад к правкам</div>';
                return;
            }
            var groups = [
                { label: 'Текст', items: [
                    ['heading', 'Заголовок'],
                    ['text', 'Текст'],
                    ['image', 'Картинка']
                ] },
                { label: 'Кнопки и шапка', items: [
                    ['button', 'Кнопка'],
                    ['navButton', 'Кнопка меню'],
                    ['panel', 'Панель'],
                    ['brand', 'Бренд']
                ] },
                { label: 'Портал', items: [
                    ['homeSearch', 'Поиск'],
                    ['projectList', 'Список проектов']
                ] },
                { label: 'Типы запросов', items: [
                    ['typeList', 'Список типов']
                ] },
                { label: 'Создание заявки', items: [
                    ['createForm', 'Поля формы'],
                    ['createSubmit', 'Кнопка отправки'],
                    ['createCancel', 'Отмена']
                ] },
                { label: 'Список заявок', items: [
                    ['reqFilterStatus', 'Фильтр статуса'],
                    ['reqFilterScope', 'Фильтр автора'],
                    ['reqFilterType', 'Фильтр типа'],
                    ['reqSearch', 'Поиск заявок'],
                    ['requestList', 'Таблица заявок']
                ] },
                { label: 'Профиль', items: [
                    ['profileAvatar', 'Аватар'],
                    ['profileName', 'Имя'],
                    ['profileEmail', 'Почта'],
                    ['profileLogin', 'Логин'],
                    ['profileCard', 'Карточка целиком']
                ] },
                { label: 'Карточка заявки', items: [
                    ['requestBody', 'Детали заявки'],
                    ['reqAssets', 'Активы'],
                    ['reqCommentList', 'Комментарий'],
                    ['reqCommentCompose', 'Добавление комментария'],
                    ['slaBlock', 'SLA'],
                    ['reqDescription', 'Описание'],
                    ['reqAssignee', 'Исполнитель'],
                    ['reqParticipants', 'Участники'],
                    ['reqAttachments', 'Вложения'],
                    ['reqFields', 'Поля заявки'],
                    ['reqCommentInput', 'Поле комментария'],
                    ['reqCommentSend', 'Кнопка отправки'],
                    ['reqCommentAttach', 'Скрепка'],
                    ['requestComments', 'Комментарии целиком']
                ] }
            ];
            var html = '<div class="pd-add">'
                + '<button type="button" class="pd-tool" id="pd-add-toggle">'
                + '<span class="pd-tool-plus">+</span>Добавить блок<span class="pd-caret"></span></button>'
                + '<div class="pd-add-menu" id="pd-add-menu" hidden>';
            var g;
            var i;
            for (g = 0; g < groups.length; g++) {
                html += '<div class="pd-add-sec">' + esc(groups[g].label) + '</div>';
                for (i = 0; i < groups[g].items.length; i++) {
                    html += '<button type="button" class="pd-add-item" data-add="'
                        + esc(groups[g].items[i][0]) + '">'
                        + esc(groups[g].items[i][1]) + '</button>';
                }
            }
            host.innerHTML = html + '</div></div>'
                + '<button type="button" class="pd-tool" id="pd-canvas-settings">Холст</button>'
                + '<span class="pd-board-size">'
                +   '<input class="pd-input" type="number" id="pd-bar-w" min="480" max="2400" step="10"'
                +     ' title="Ширина холста" value="' + esc(layout.artboardWidth || 960) + '"/>'
                +   '<span>×</span>'
                +   '<input class="pd-input" type="number" id="pd-bar-h" min="400" max="5000" step="10"'
                +     ' title="Высота холста" value="' + esc(layout.artboardHeight || 900) + '"/>'
                +   '<span>px</span>'
                +   '<span title="Масштаб сразу всех блоков">Все</span>'
                +   '<input class="pd-input" type="number" id="pd-bar-scale" min="50" max="100" step="5"'
                +     ' title="Масштаб всех блоков" value="'
                +     esc(Math.round((layout.uiScale != null ? Number(layout.uiScale) : 1) * 100)) + '"/>'
                +   '<span>%</span>'
                + '</span>'
                + previewIssueSelectHtml()
                + '<p class="pd-tools-note">Размер — в полях или за край белой карточки. «Все» уменьшает каждый блок.</p>';
            host.onclick = function (evt) {
                var canvasBtn = evt.target.closest ? evt.target.closest('#pd-canvas-settings') : null;
                if (canvasBtn) {
                    evt.preventDefault();
                    closeDesignerMenus();
                    selectedId = null;
                    propsMode = 'portal';
                    portalSection = 'canvas';
                    renderSide();
                    renderCanvas();
                    renderInspector();
                    return;
                }
                var toggle = evt.target.closest ? evt.target.closest('#pd-add-toggle') : null;
                if (toggle) {
                    evt.preventDefault();
                    evt.stopPropagation();
                    toggleDesignerMenu('pd-add-menu');
                    return;
                }
                var btn = evt.target.closest ? evt.target.closest('[data-add]') : null;
                if (!btn) {
                    return;
                }
                addElement(btn.getAttribute('data-add'));
            };
            var barW = document.getElementById('pd-bar-w');
            var barH = document.getElementById('pd-bar-h');
            if (barW) {
                barW.addEventListener('input', onBarBoardSize);
                barW.addEventListener('change', onBarBoardSize);
            }
            if (barH) {
                barH.addEventListener('input', onBarBoardSize);
                barH.addEventListener('change', onBarBoardSize);
            }
            var barScale = document.getElementById('pd-bar-scale');
            if (barScale) {
                barScale.addEventListener('input', onBarBoardSize);
                barScale.addEventListener('change', onBarBoardSize);
            }
            var issuePick = document.getElementById('pd-preview-issue');
            if (issuePick) {
                issuePick.addEventListener('change', function () {
                    previewIssueKey = issuePick.value;
                    previewBundle = null;
                    loadPreviewIssue(previewIssueKey);
                    if (pageId === 'request') {
                        renderCanvas();
                    }
                    scheduleLivePortal(true);
                });
            }
        }

        function syncBoardSizeInputs() {
            var pairs = [
                ['pd-bar-w', layout.artboardWidth],
                ['pf-board-w', layout.artboardWidth],
                ['pd-bar-h', layout.artboardHeight],
                ['pf-board-h', layout.artboardHeight],
                ['pd-bar-scale', Math.round((layout.uiScale != null ? Number(layout.uiScale) : 1) * 100)],
                ['pf-ui-scale', Math.round((layout.uiScale != null ? Number(layout.uiScale) : 1) * 100)]
            ];
            var i;
            for (i = 0; i < pairs.length; i++) {
                var node = document.getElementById(pairs[i][0]);
                if (node && document.activeElement !== node) {
                    node.value = String(pairs[i][1]);
                }
            }
            var autoH = document.getElementById('pf-auto-h');
            if (autoH && document.activeElement !== autoH) {
                autoH.checked = layout.autoBoardHeight !== false;
            }
            var scalePct = Math.round((layout.uiScale != null ? Number(layout.uiScale) : 1) * 100);
            var scaleRange = document.getElementById('pf-ui-scale-range');
            if (scaleRange && document.activeElement !== scaleRange) {
                scaleRange.value = String(scalePct);
            }
            var scaleLabel = document.querySelector('[data-for="pf-ui-scale"]');
            if (scaleLabel && document.activeElement !== document.getElementById('pf-ui-scale')) {
                scaleLabel.textContent = scalePct + '%';
            }
        }

        function onBarBoardSize() {
            var barW = document.getElementById('pd-bar-w');
            var barH = document.getElementById('pd-bar-h');
            var barScale = document.getElementById('pd-bar-scale');
            var inspW = document.getElementById('pf-board-w');
            var inspH = document.getElementById('pf-board-h');
            var inspScale = document.getElementById('pf-ui-scale');
            if (inspW && barW && document.activeElement === barW) {
                inspW.value = barW.value;
            }
            if (inspH && barH && document.activeElement === barH) {
                inspH.value = barH.value;
            }
            if (inspScale && barScale && document.activeElement === barScale) {
                inspScale.value = barScale.value;
            }
            if (inspW && inspH) {
                onThemeEdit();
                return;
            }
            beforeChange();
            var nextW = Number(barW && barW.value);
            var nextH = Number(barH && barH.value);
            if (!isNaN(nextW) && nextW >= 480) {
                layout.artboardWidth = Math.min(2400, Math.round(nextW));
            }
            if (!isNaN(nextH) && nextH >= 400) {
                layout.artboardHeight = Math.min(5000, Math.round(nextH));
            }
            var nextScale = Number(barScale && barScale.value);
            if (!isNaN(nextScale) && nextScale >= 50) {
                layout.uiScale = Math.max(0.5, Math.min(1, nextScale / 100));
            }
            hydrateBoardSettings();
            dirty = true;
            setStatus('Холст ' + layout.artboardWidth + ' × ' + layout.artboardHeight + ' px');
            scheduleEndHistoryBatch();
            syncBoardSizeInputs();
            renderCanvas();
        }

        function addElement(type) {
            var uniqueHosts = {
                requestBody: 'Детали заявки',
                requestComments: 'Комментарии',
                reqAssets: 'Активы',
                reqAssignee: 'Исполнитель',
                reqParticipants: 'Участники',
                reqCommentList: 'Комментарий',
                reqCommentCompose: 'Добавление комментария',
                createForm: 'Форма',
                createSubmit: 'Кнопка заявки',
                slaBlock: 'SLA',
                projectList: 'Список проектов',
                typeList: 'Список типов',
                requestList: 'Таблица заявок',
                profileCard: 'Карточка профиля'
            };
            if (uniqueHosts[type]) {
                var existing = elements();
                var ei;
                for (ei = 0; ei < existing.length; ei++) {
                    if (existing[ei] && existing[ei].type === type && !existing[ei].hidden) {
                        setStatus('Блок «' + uniqueHosts[type] + '» уже есть на странице.');
                        select(existing[ei].id);
                        return;
                    }
                }
            }
            beforeChange();
            var els = elements();
            var isReqCtrl = type === 'reqFilterStatus' || type === 'reqFilterScope'
                || type === 'reqFilterType' || type === 'reqSearch' || type === 'homeSearch';
            var partSize = {
                reqDescription: [420, 200],
                reqAssignee: [280, 180],
                reqParticipants: [280, 240],
                reqAttachments: [360, 130],
                reqFields: [320, 200],
                reqCommentList: [560, 240],
                reqCommentCompose: [560, 180],
                reqAssets: [560, 160],
                reqCommentInput: [560, 130],
                reqCommentSend: [180, 48],
                reqCommentAttach: [48, 48],
                profileAvatar: [72, 72],
                profileName: [280, 40],
                profileEmail: [280, 32],
                profileLogin: [280, 32],
                createSubmit: [220, 48],
                createCancel: [140, 48],
                projectList: [560, 280],
                typeList: [560, 280],
                requestList: [720, 360],
                profileCard: [360, 120]
            };
            var typeNames = {
                brand: 'Бренд',
                navButton: 'Кнопка меню',
                homeSearch: 'Поиск проектов',
                reqFilterStatus: 'Фильтр статуса',
                reqFilterScope: 'Фильтр автора',
                reqFilterType: 'Фильтр типа',
                reqSearch: 'Поиск заявок',
                slaBlock: 'SLA',
                requestBody: 'Детали заявки',
                requestComments: 'Комментарии целиком',
                reqAssets: 'Активы',
                reqCommentCompose: 'Добавление комментария',
                reqDescription: 'Описание',
                reqAssignee: 'Исполнитель',
                reqParticipants: 'Участники',
                reqAttachments: 'Вложения',
                reqFields: 'Поля заявки',
                reqCommentList: 'Комментарий',
                reqCommentInput: 'Поле комментария',
                reqCommentSend: 'Кнопка отправки',
                reqCommentAttach: 'Скрепка',
                profileAvatar: 'Аватар',
                profileName: 'Имя',
                profileEmail: 'Почта',
                profileLogin: 'Логин',
                profileCard: 'Карточка профиля',
                createForm: 'Поля формы',
                createSubmit: 'Кнопка заявки',
                createCancel: 'Отмена',
                projectList: 'Список проектов',
                typeList: 'Список типов',
                requestList: 'Таблица заявок'
            };
            var el = {
                id: uid(type),
                type: type,
                x: 80,
                y: 80 + els.length * 12,
                h: partSize[type] ? partSize[type][1]
                    : (type === 'heading' ? 48
                        : (type === 'slaBlock' ? 120
                            : (type === 'requestBody' ? 280
                                : (type === 'requestComments' ? 320
                                    : (type === 'navButton' || type === 'button' || isReqCtrl ? 40 : 80))))),
                w: partSize[type] ? partSize[type][0]
                    : (type === 'image' ? 240
                        : (type === 'navButton' ? 140
                            : (type === 'button' ? 180
                                : (type === 'reqSearch' || type === 'homeSearch' || type === 'slaBlock'
                                    || type === 'requestBody' || type === 'requestComments' ? 560
                                    : (isReqCtrl ? 200 : 320))))),
                z: 100 + els.length,
                locked: false,
                hidden: false,
                name: typeNames[type] || type,
                props: {
                    text: type === 'heading' ? 'Новый заголовок'
                        : (type === 'text' ? 'Новый текст'
                            : (type === 'button' || type === 'navButton' ? 'Кнопка'
                                : (type === 'reqSearch' ? 'Поиск запросов'
                                    : (type === 'homeSearch' ? 'Поиск по проектам и заявкам'
                                        : (type === 'slaBlock' ? 'SLA'
                                            : (partSize[type] ? (typeNames[type] || '') : '')))))),
                    title: type === 'slaBlock' ? 'SLA' : undefined,
                    fontSize: type === 'heading' ? 28 : 14,
                    fontWeight: type === 'heading' ? 700 : 600,
                    color: type === 'navButton' || type === 'button' ? '#ffffff'
                        : (isReqCtrl ? '#172b4d' : '#0f172a'),
                    align: type === 'navButton' || type === 'button' ? 'center' : 'left',
                    background: type === 'panel' || type === 'requestBody' || type === 'requestComments'
                        || type === 'reqAssets' || type === 'reqCommentList' || type === 'reqCommentCompose'
                        || (partSize[type] && type !== 'reqCommentSend' && type !== 'reqCommentAttach'
                            && type !== 'createSubmit' && type !== 'createCancel' && type !== 'profileAvatar')
                        ? '#ffffff'
                        : (type === 'navButton' ? '#0047BB'
                            : (isReqCtrl ? '#ffffff'
                                : (type === 'slaBlock' ? 'transparent' : 'transparent'))),
                    useGradient: type === 'button' || type === 'navButton',
                    gradientFrom: portal.accentFrom || '#0047BB',
                    gradientTo: portal.accentTo || '#0097D2',
                    gradientAngle: 90,
                    borderRadius: (type === 'button' || type === 'navButton') ? 999
                        : (type === 'requestBody' || type === 'requestComments'
                            || type === 'reqAssets' || type === 'reqCommentList'
                            || type === 'reqCommentCompose' ? 18
                            : (type === 'homeSearch' ? 12 : (isReqCtrl ? 8 : 12))),
                    padding: type === 'requestBody' || type === 'requestComments'
                        || type === 'reqAssets' || type === 'reqCommentList'
                        || type === 'reqCommentCompose' ? 16
                        : (type === 'reqCommentSend' || type === 'reqCommentAttach'
                            || type === 'createSubmit' || type === 'createCancel' || type === 'profileAvatar' ? 0
                            : (partSize[type] ? 12 : 8)),
                    borderWidth: type === 'homeSearch' ? 2 : (isReqCtrl ? 1 : 0),
                    borderStyle: 'solid',
                    borderColor: '#dfe1e6',
                    border: type === 'homeSearch' ? '2px solid #e2e8f0'
                        : (isReqCtrl ? '1px solid #dfe1e6' : ''),
                    src: '',
                    href: '#/',
                    navKey: type === 'navButton' ? 'home' : '',
                    layout: 'list',
                    tileRadius: 16,
                    tileGap: 10,
                    tileBg: '#ffffff',
                    tileBorder: '1px solid #e2e8f0',
                    columns: 2,
                    iconMap: {},
                    detailsLayout: type === 'requestBody' ? 'columns' : undefined,
                    showAssignee: type === 'requestBody' ? true : undefined,
                    showPeople: type === 'requestBody' ? true : undefined,
                    showAttachments: type === 'requestBody' ? true : undefined,
                    showMeta: type === 'requestBody' ? true : undefined,
                    descTitle: type === 'requestBody' ? 'Описание' : undefined,
                    assigneeTitle: type === 'requestBody' ? 'Исполнитель' : undefined,
                    peopleTitle: type === 'requestBody' ? 'Участники' : undefined,
                    attachStyle: (type === 'requestComments' || type === 'reqCommentCompose') ? 'toolbar' : undefined,
                    buttonMode: (type === 'requestComments' || type === 'reqCommentCompose'
                        || type === 'reqCommentSend' || type === 'createSubmit')
                        ? 'text' : undefined,
                    buttonSplit: (type === 'requestComments' || type === 'reqCommentCompose') ? false : undefined,
                    buttonText: (type === 'requestComments' || type === 'reqCommentCompose'
                        || type === 'reqCommentSend') ? 'Отправить'
                        : (type === 'createSubmit' ? 'Отправить заявку' : undefined),
                    buttonBg: (type === 'reqCommentSend' || type === 'createSubmit')
                        ? (portal.accentFrom || '#0047BB') : undefined,
                    buttonColor: (type === 'reqCommentSend' || type === 'createSubmit') ? '#ffffff' : undefined,
                    buttonRadius: (type === 'reqCommentSend' || type === 'createSubmit') ? 8 : undefined,
                    autoHeight: (type === 'reqCommentSend' || type === 'reqCommentAttach'
                        || type === 'createSubmit' || type === 'createCancel' || type === 'profileAvatar')
                        ? false : true,
                    placeholder: type === 'reqCommentInput' ? 'Напишите комментарий…'
                        : (type === 'reqParticipants' ? 'Добавить участника' : undefined),
                    showEmail: type === 'reqAssignee' ? true : undefined,
                    showStatus: type === 'reqFields' ? true : undefined,
                    showType: type === 'reqFields' ? true : undefined,
                    showReporter: type === 'reqFields' ? true : undefined,
                    showCreated: type === 'reqFields' ? true : undefined,
                    showCustom: type === 'reqFields' ? true : undefined
                }
            };
            if (isChromeType(type)) {
                chromeElements().push(el);
            } else {
                layout.pages[pageId].elements = pageBodyOnly();
                layout.pages[pageId].elements.push(el);
            }
            selectedId = el.id;
            propsMode = 'block';
            inspOpen.content = true;
            inspOpen.look = false;
            inspOpen.type = true;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            endHistoryBatch();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }


        function field(label, control) {
            return '<div class="pd-field"><label>' + esc(label) + '</label>' + control + '</div>';
        }

        function cell(label, control) {
            return '<div class="pd-field" style="margin:0"><label>' + esc(label) + '</label>' + control + '</div>';
        }

        function acc(id, title, openMap, bodyHtml) {
            var open = !!(openMap && openMap[id]);
            return ''
                + '<div class="pd-acc' + (open ? ' is-open' : '') + '" data-acc="' + esc(id) + '">'
                +   '<button type="button" class="pd-acc-hd" data-acc-toggle="' + esc(id) + '">'
                +     '<span>' + esc(title) + '</span><span class="pd-acc-chev">▸</span>'
                +   '</button>'
                +   '<div class="pd-acc-bd">' + bodyHtml + '</div>'
                + '</div>';
        }

        /** Visual slider + hidden value (no typing). */
        function sliderField(label, id, min, max, value, unit) {
            return field(label, sliderInner(id, min, max, value, unit));
        }

        function sliderInner(id, min, max, value, unit) {
            var v = Number(value);
            if (isNaN(v)) v = min;
            var shown = v > max ? max : v;
            var display = (v > max ? String(value) : String(shown)) + (unit || '');
            return ''
                + '<div class="pd-slider" data-slider="' + esc(id) + '">'
                +   '<input class="pd-range" type="range" id="' + esc(id) + '-range" min="' + min
                +     '" max="' + max + '" value="' + esc(shown) + '"/>'
                +   '<input type="hidden" id="' + esc(id) + '" value="' + esc(value) + '"/>'
                +   '<span class="pd-slider-val" data-for="' + esc(id) + '" data-unit="' + esc(unit || '') + '">'
                +     esc(display) + '</span>'
                + '</div>';
        }

        function visualNumber(label, id, min, max, value, unit, presets) {
            return field(label,
                (presets && presets.length ? presetRow(id, presets, value) : '')
                + sliderInner(id, min, max, value, unit));
        }

        function presetRow(targetId, items, current) {
            var html = '<div class="pd-presets pd-presets-soft">';
            var i;
            for (i = 0; i < items.length; i++) {
                var it = items[i];
                var on = String(current) === String(it.v);
                html += '<button type="button" class="pd-chip' + (on ? ' is-on' : '') + '"'
                    + ' data-set-target="' + esc(targetId) + '" data-set-value="' + esc(it.v) + '"'
                    + (it.range != null ? ' data-set-range="' + esc(it.range) + '"' : '')
                    + '>' + esc(it.label) + '</button>';
            }
            return html + '</div>';
        }

        function segField(label, id, items, current) {
            var html = '<div class="pd-seg" data-seg="' + esc(id) + '">';
            var i;
            for (i = 0; i < items.length; i++) {
                var it = items[i];
                html += '<button type="button" class="' + (String(current) === String(it.v) ? 'is-on' : '') + '"'
                    + ' data-set-target="' + esc(id) + '" data-set-value="' + esc(it.v) + '">'
                    + esc(it.label) + '</button>';
            }
            return field(label, html + '<input type="hidden" id="' + esc(id) + '" value="' + esc(current) + '"/>');
        }

        function colorField(label, id, value, fallback) {
            var hex = colorOr(value, fallback || '#ffffff');
            return field(label,
                '<div class="pd-color">'
                +   '<input class="pd-color-swatch" type="color" id="' + esc(id) + '-swatch" value="' + esc(hex) + '"/>'
                +   '<span class="pd-color-hex" data-hex-for="' + esc(id) + '">' + esc(String(hex).toUpperCase()) + '</span>'
                +   '<input type="hidden" id="' + esc(id) + '" value="' + esc(value || hex) + '"/>'
                + '</div>');
        }

        function bindVisualControls(host, onChange) {
            if (!host) return;
            host.addEventListener('click', function (evt) {
                var btn = evt.target.closest ? evt.target.closest('[data-set-target]') : null;
                if (!btn || !host.contains(btn)) return;
                evt.preventDefault();
                var targetId = btn.getAttribute('data-set-target');
                var value = btn.getAttribute('data-set-value');
                var input = document.getElementById(targetId);
                var range = document.getElementById(targetId + '-range');
                var readout = host.querySelector('[data-for="' + targetId + '"]');
                if (input) input.value = value;
                if (range) {
                    var rv = btn.getAttribute('data-set-range');
                    range.value = rv != null ? rv : String(Math.min(Number(range.max), Number(value) || 0));
                }
                if (readout) {
                    readout.textContent = value + (readout.getAttribute('data-unit') || '');
                }
                var group = btn.parentNode;
                if (group) {
                    var chips = group.querySelectorAll('[data-set-target="' + targetId + '"]');
                    var i;
                    for (i = 0; i < chips.length; i++) {
                        if (chips[i].classList) {
                            chips[i].classList.toggle('is-on', chips[i] === btn);
                        }
                    }
                }
                if (onChange) onChange();
            });
            var ranges = host.querySelectorAll('.pd-range');
            var ri;
            for (ri = 0; ri < ranges.length; ri++) {
                (function (range) {
                    range.addEventListener('input', function () {
                        var id = range.id.replace(/-range$/, '');
                        var input = document.getElementById(id);
                        var readout = host.querySelector('[data-for="' + id + '"]');
                        if (input) input.value = range.value;
                        if (readout) {
                            readout.textContent = range.value + (readout.getAttribute('data-unit') || '');
                        }
                        if (onChange) onChange();
                    });
                })(ranges[ri]);
            }
            var swatches = host.querySelectorAll('input[type="color"][id$="-swatch"]');
            var si;
            for (si = 0; si < swatches.length; si++) {
                (function (sw) {
                    sw.addEventListener('input', function () {
                        var id = sw.id.replace(/-swatch$/, '');
                        var input = document.getElementById(id);
                        var hexLabel = host.querySelector('[data-hex-for="' + id + '"]');
                        if (input) input.value = sw.value;
                        if (hexLabel) hexLabel.textContent = String(sw.value || '').toUpperCase();
                        if (onChange) onChange();
                    });
                })(swatches[si]);
            }
        }

        function bindAcc(host, openMap, redraw) {
            host.addEventListener('click', function (evt) {
                var btn = evt.target.closest ? evt.target.closest('[data-acc-toggle]') : null;
                if (!btn) return;
                var id = btn.getAttribute('data-acc-toggle');
                openMap[id] = !openMap[id];
                if (redraw) redraw();
            });
        }

        function buildCanvasPropsHtml() {
            var boardW = layout.artboardWidth || 960;
            var boardH = layout.artboardHeight || 900;
            var scalePct = Math.round((layout.uiScale != null ? Number(layout.uiScale) : 1) * 100);
            if (isNaN(scalePct)) scalePct = 100;
            var boardRadius = layout.boardRadius != null ? layout.boardRadius : 28;
            var boardBg = layout.boardBackground || portal.cardBg || '#ffffff';
            return ''
                + field('Ширина холста',
                    presetRow('pf-board-w', [
                        { v: 720, label: '720' },
                        { v: 960, label: '960' },
                        { v: 1200, label: '1200' },
                        { v: 1440, label: '1440' }
                    ], boardW)
                    + '<div class="pd-inline-px">'
                    +   '<input class="pd-input" type="number" id="pf-board-w" min="480" max="2400" step="10" value="'
                    +     esc(boardW) + '"/>'
                    +   '<span class="pd-px-unit">px</span>'
                    + '</div>')
                + field('Высота',
                    '<div class="pd-inline-px">'
                    +   '<input class="pd-input" type="number" id="pf-board-h" min="400" max="5000" step="10" value="'
                    +     esc(boardH) + '"/>'
                    +   '<span class="pd-px-unit">px</span>'
                    + '</div>')
                + visualNumber('Масштаб', 'pf-ui-scale', 50, 100, scalePct, '%', [
                    { v: 100, label: '100%' },
                    { v: 90, label: '90%' },
                    { v: 80, label: '80%' },
                    { v: 70, label: '70%' }
                ])
                + '<p class="pd-hint">Уменьшает все блоки, включая SLA, чтобы они помещались на холст.</p>'
                + '<label class="pd-check"><input type="checkbox" id="pf-auto-h"'
                    + (layout.autoBoardHeight === false ? '' : ' checked')
                    + '/> Автовысота по контенту</label>'
                + '<label class="pd-check"><input type="checkbox" id="pf-snap-grid"'
                    + (layout.snapToGrid === false ? '' : ' checked')
                    + '/> Сетка</label>'
                + sliderField('Шаг сетки', 'pf-grid-size', 4, 32, gridSize(), 'px')
                + sliderField('Скругление карточки', 'pf-board-radius', 0, 48, boardRadius, 'px')
                + colorField('Цвет карточки', 'pf-board-bg', boardBg, '#ffffff')
                + sliderField('Прозрачность карточки', 'pf-board-bg-alpha', 0, 100,
                    layout.boardBgAlpha != null ? layout.boardBgAlpha : 100, '%')
                + sliderField('Стекло карточки', 'pf-board-blur', 0, 40,
                    layout.boardBlur != null ? layout.boardBlur : 0, 'px')
                + field('Фон-картинка карточки',
                    '<input class="pd-input pd-file" type="file" id="pf-board-bg-file" accept="image/*"/>'
                    + (layout.boardBgImage
                        ? '<button type="button" class="aui-button" id="pf-board-bg-clear" style="margin-top:0.35rem;width:100%">Убрать</button>'
                        : ''))
                + '<input type="hidden" id="pf-board-bg-image" value="'
                + esc(layout.boardBgImage && layout.boardBgImage.indexOf('data:') === 0
                    ? '…загружено…' : (layout.boardBgImage || '')) + '"/>'
                + segField('Масштаб картинки', 'pf-board-bg-size', [
                    { v: 'cover', label: 'Cover' },
                    { v: 'contain', label: 'Contain' },
                    { v: 'auto', label: 'Авто' }
                ], layout.boardBgSize || 'cover')
                + '<label class="pd-check"><input type="checkbox" id="pf-board-grad"'
                    + (layout.boardUseGradient ? ' checked' : '') + '/> Градиент карточки</label>'
                + '<div class="pd-row pd-row-2">'
                +   colorField('От', 'pf-board-gfrom', layout.boardGradientFrom || '#ffffff', '#ffffff')
                +   colorField('До', 'pf-board-gto', layout.boardGradientTo || '#f0f5fc', '#f0f5fc')
                + '</div>'
                + sliderField('Угол', 'pf-board-gangle', 0, 360,
                    layout.boardGradientAngle != null ? layout.boardGradientAngle : 160, '°');
        }

        function buildBrandPropsHtml() {
            return ''
                + '<p class="pd-hint">Название и подпись бренда — двойной клик по тексту на холсте.</p>'
                + '<input type="hidden" id="pf-logo-text" value="' + esc(portal.logoText || '') + '"/>'
                + '<input type="hidden" id="pf-logo-accent" value="' + esc(portal.logoAccent || '') + '"/>'
                + field('Логотип', '<input class="pd-input pd-file" type="file" id="pf-logo-file" accept="image/*"/>')
                + '<input type="hidden" id="pf-logo-url" value="' + esc(portal.logoUrl || '') + '"/>'
                + '<div class="pd-row pd-row-2">'
                +   colorField('Цвет 1', 'pf-accent-from', portal.accentFrom || '#0047BB', '#0047BB')
                +   colorField('Цвет 2', 'pf-accent-to', portal.accentTo || '#0097D2', '#0097D2')
                + '</div>'
                + (function () {
                    if (portal.pageBgUseGradient == null
                            && /^linear-gradient/i.test(String(portal.pageBg || ''))) {
                        portal.pageBgUseGradient = true;
                    }
                    return '';
                })()
                + colorField('Фон страницы', 'pf-page-bg',
                    /^#/.test(portal.pageBg || '') ? portal.pageBg : (portal.pageBgFrom || '#f0f5fc'), '#f0f5fc')
                + '<label class="pd-check"><input type="checkbox" id="pf-page-grad"'
                    + (portal.pageBgUseGradient ? ' checked' : '') + '/> Градиент фона страницы</label>'
                + '<div class="pd-row pd-row-2">'
                +   colorField('От', 'pf-page-gfrom', portal.pageBgFrom || '#f0f5fc', '#f0f5fc')
                +   colorField('До', 'pf-page-gto', portal.pageBgTo || '#ffffff', '#ffffff')
                + '</div>'
                + sliderField('Угол фона', 'pf-page-gangle', 0, 360,
                    portal.pageBgAngle != null ? portal.pageBgAngle : 145, '°')
                + field('Фон-картинка страницы',
                    '<input class="pd-input pd-file" type="file" id="pf-page-bg-file" accept="image/*"/>'
                    + (portal.pageBgImage
                        ? '<button type="button" class="aui-button" id="pf-page-bg-clear" style="margin-top:0.35rem;width:100%">Убрать</button>'
                        : ''))
                + '<input type="hidden" id="pf-page-bg-image" value="'
                + esc(portal.pageBgImage && portal.pageBgImage.indexOf('data:') === 0
                    ? '…загружено…' : (portal.pageBgImage || '')) + '"/>'
                + segField('Масштаб фона', 'pf-page-bg-size', [
                    { v: 'cover', label: 'Cover' },
                    { v: 'contain', label: 'Contain' },
                    { v: 'auto', label: 'Авто' }
                ], portal.pageBgSize || 'cover')
                + field('Шрифт', '<select class="pd-input" id="pf-font-family">'
                    + opt('Montserrat', portal.fontFamily || 'Montserrat', 'Montserrat')
                    + opt('Manrope', portal.fontFamily, 'Manrope')
                    + opt('PT Sans', portal.fontFamily, 'PT Sans')
                    + opt('Georgia', portal.fontFamily, 'Georgia')
                    + '</select>')
                + acc('advanced', 'Свой CSS', portalOpen,
                    field('CSS', '<textarea class="pd-input pd-textarea" id="pf-custom-css" rows="3">'
                        + esc(portal.customCss || '') + '</textarea>'));
        }

        function buildPortalsOrderHtml() {
            var portalRows = '';
            var portalItems = sampleProjects();
            normalizePortalOrder(portalItems);
            var pi;
            for (pi = 0; pi < portalItems.length; pi++) {
                var portalItem = portalItems[pi];
                portalRows += '<div class="pd-chrome-row" data-portal-id="' + esc(portalItem.id) + '">'
                    + '<span>' + esc(portalItem.projectName || portalItem.name || ('Портал ' + portalItem.id)) + '</span>'
                    + '<span class="pd-chrome-btns">'
                    +   '<button type="button" class="aui-button" data-portal-move="-1" data-portal-id="'
                    +     esc(portalItem.id) + '" title="Выше">↑</button>'
                    +   '<button type="button" class="aui-button" data-portal-move="1" data-portal-id="'
                    +     esc(portalItem.id) + '" title="Ниже">↓</button>'
                    + '</span>'
                    + '</div>';
            }
            return ''
                + '<p class="pd-hint" style="margin:0 0 0.5rem;font-size:11px;color:#64748b">'
                + 'Порядок на главной. Сохраните макет после правок.</p>'
                + '<div class="pd-chrome-order" id="pd-portal-order">'
                + (portalRows || '<p class="pd-hint">Нет порталов — «Обновить JSM» слева</p>')
                + '</div>';
        }

        function bindPortalPropControls(host) {
            if (!host) {
                return;
            }
            var nodes = host.querySelectorAll('input, textarea, select');
            var i;
            for (i = 0; i < nodes.length; i++) {
                if (nodes[i].type === 'file' || nodes[i].type === 'range' || nodes[i].type === 'color') {
                    continue;
                }
                if ((nodes[i].id || '').indexOf('pd-sla-') === 0) {
                    continue;
                }
                nodes[i].addEventListener('input', onThemeEdit);
                nodes[i].addEventListener('change', onThemeEdit);
            }
            bindVisualControls(host, function () {
                onThemeEdit();
                onSlaEdit();
            });
            var logoFile = host.querySelector('#pf-logo-file');
            if (logoFile) {
                logoFile.addEventListener('change', function () {
                    readImageFile(logoFile.files && logoFile.files[0], function (dataUrl) {
                        beforeChange();
                        portal.logoUrl = dataUrl;
                        var url = document.getElementById('pf-logo-url');
                        if (url) url.value = dataUrl;
                        dirty = true;
                        setStatus('Логотип загружен. Сохраните.');
                        endHistoryBatch();
                        renderCanvas();
                        updateHistoryButtons();
                    });
                });
            }
            var pageBgFile = host.querySelector('#pf-page-bg-file');
            if (pageBgFile) {
                pageBgFile.addEventListener('change', function () {
                    readImageFile(pageBgFile.files && pageBgFile.files[0], function (dataUrl) {
                        beforeChange();
                        portal.pageBgImage = dataUrl;
                        dirty = true;
                        setStatus('Фон страницы загружен. Сохраните.');
                        endHistoryBatch();
                        renderInspector();
                        renderCanvas();
                        updateHistoryButtons();
                    });
                });
            }
            var pageBgClear = host.querySelector('#pf-page-bg-clear');
            if (pageBgClear) {
                pageBgClear.addEventListener('click', function () {
                    beforeChange();
                    portal.pageBgImage = '';
                    dirty = true;
                    setStatus('Фон-картинка страницы убрана.');
                    endHistoryBatch();
                    renderInspector();
                    renderCanvas();
                    updateHistoryButtons();
                });
            }
            var boardBgFile = host.querySelector('#pf-board-bg-file');
            if (boardBgFile) {
                boardBgFile.addEventListener('change', function () {
                    readImageFile(boardBgFile.files && boardBgFile.files[0], function (dataUrl) {
                        beforeChange();
                        layout.boardBgImage = dataUrl;
                        dirty = true;
                        setStatus('Фон карточки загружен. Сохраните.');
                        endHistoryBatch();
                        renderInspector();
                        renderCanvas();
                        updateHistoryButtons();
                    });
                });
            }
            var boardBgClear = host.querySelector('#pf-board-bg-clear');
            if (boardBgClear) {
                boardBgClear.addEventListener('click', function () {
                    beforeChange();
                    layout.boardBgImage = '';
                    dirty = true;
                    setStatus('Фон-картинка карточки убрана.');
                    endHistoryBatch();
                    renderInspector();
                    renderCanvas();
                    updateHistoryButtons();
                });
            }
            bindSlaSideControls(host);
        }

        function selectElement(id) {
            selectedId = id || null;
            if (!selectedId) {
                propsMode = 'portal';
                portalSection = 'canvas';
                renderSide();
                renderCanvas();
                renderInspector();
                return;
            }
            propsMode = 'block';
            inspOpen.content = true;
            inspOpen.look = false;
            inspOpen.type = true;
            var picked = findEl(selectedId);
            if (picked && picked.type === 'slaBlock') {
                inspSection = 'type';
                if (!slaUi.layout && !slaUi.loading) {
                    loadSlaConfig();
                }
            }
            renderSide();
            renderCanvas();
            renderInspector();
        }

        function renderSide() {
            var host = document.getElementById('pd-side');
            if (previewMode) {
                host.innerHTML = '<div class="pd-empty-insp" style="padding:0.85rem">Превью: слои скрыты.</div>';
                return;
            }
            var els = layersByZ();
            var layers = '';
            var i;
            for (i = 0; i < els.length; i++) {
                var row = els[i];
                var layerLabel = row.name || row.type;
                if (isChromeType(row.type)) {
                    layerLabel = 'Шапка · ' + layerLabel;
                }
                layers += '<div class="pd-layer-row'
                    + (row.id === selectedId ? ' is-active' : '')
                    + (isChromeType(row.type) ? ' is-chrome' : '')
                    + (row.hidden ? ' is-hidden' : '')
                    + (row.locked ? ' is-locked' : '')
                    + '" data-select="' + esc(row.id) + '">'
                    + '<button type="button" class="pd-layer-pick" data-select="'
                    + esc(row.id) + '" title="z=' + esc(row.z || 0) + '">'
                    + esc(layerLabel) + '</button>'
                    + '<span class="pd-layer-ops">'
                    +   '<button type="button" class="pd-layer-op" data-layer-vis="'
                    +     esc(row.id) + '" title="' + (row.hidden ? 'Показать' : 'Скрыть') + '">'
                    +     layerIcon(row.hidden ? 'eyeOff' : 'eye') + '</button>'
                    +   '<button type="button" class="pd-layer-op' + (row.locked ? ' is-on' : '')
                    +     '" data-layer-lock="' + esc(row.id)
                    +     '" title="' + (row.locked ? 'Разблокировать' : 'Заблокировать') + '">'
                    +     layerIcon(row.locked ? 'lock' : 'unlock') + '</button>'
                    +   '<button type="button" class="pd-layer-op" data-layer-z="1" data-layer-id="'
                    +     esc(row.id) + '" title="Выше"' + (i === 0 ? ' disabled' : '') + '>'
                    +     layerIcon('up') + '</button>'
                    +   '<button type="button" class="pd-layer-op" data-layer-z="-1" data-layer-id="'
                    +     esc(row.id) + '" title="Ниже"'
                    +     (i === els.length - 1 ? ' disabled' : '') + '>'
                    +     layerIcon('down') + '</button>'
                    +   '<button type="button" class="pd-layer-del" data-del="'
                    +     esc(row.id) + '" title="Удалить">' + layerIcon('close') + '</button>'
                    + '</span>'
                    + '</div>';
            }
            host.innerHTML = ''
                + '<div class="pd-side-head">Слои <span class="pd-side-sub">верхний перекрывает</span></div>'
                + '<div class="pd-side-body">'
                +   '<div class="pd-layer-list">' + (layers || '<p class="pd-hint">Нет блоков</p>') + '</div>'
                + '</div>'
                + '<div class="pd-side-foot">'
                +   '<button type="button" class="pd-btn" id="pf-refresh-jsm">Обновить данные JSM</button>'
                + '</div>';
            host.onclick = function (evt) {
                var vis = evt.target.closest ? evt.target.closest('[data-layer-vis]') : null;
                if (vis) {
                    evt.preventDefault();
                    evt.stopPropagation();
                    toggleLayerHidden(vis.getAttribute('data-layer-vis'));
                    return;
                }
                var lock = evt.target.closest ? evt.target.closest('[data-layer-lock]') : null;
                if (lock) {
                    evt.preventDefault();
                    evt.stopPropagation();
                    toggleLayerLocked(lock.getAttribute('data-layer-lock'));
                    return;
                }
                var zBtn = evt.target.closest ? evt.target.closest('[data-layer-z]') : null;
                if (zBtn && !zBtn.disabled) {
                    evt.preventDefault();
                    evt.stopPropagation();
                    moveLayerZ(zBtn.getAttribute('data-layer-id'),
                        Number(zBtn.getAttribute('data-layer-z')) || 0);
                    return;
                }
                var del = evt.target.closest ? evt.target.closest('[data-del]') : null;
                if (del) {
                    evt.preventDefault();
                    evt.stopPropagation();
                    deleteElement(del.getAttribute('data-del'));
                    return;
                }
                var btn = evt.target.closest ? evt.target.closest('[data-select]') : null;
                if (!btn) return;
                selectElement(btn.getAttribute('data-select'));
            };
            var refresh = document.getElementById('pf-refresh-jsm');
            if (refresh) {
                refresh.onclick = loadJsmData;
            }
        }

        function defaultSlaBlock() {
            return {
                id: 'sla-main',
                variant: 'banner',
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
            };
        }

        function ensureSlaLayoutObj() {
            if (!slaUi.layout) {
                slaUi.layout = {
                    version: 1,
                    enabled: true,
                    hoursPerDay: 0,
                    daysPerWeek: 0,
                    blocks: [defaultSlaBlock()],
                    selectors: {}
                };
            }
            if (!slaUi.layout.blocks || !slaUi.layout.blocks.length) {
                slaUi.layout.blocks = [defaultSlaBlock()];
            }
            return slaUi.layout.blocks[0];
        }

        function bannerOrderIds(block) {
            var raw = String((block && block.bannerOrder) || 'brand,time,badge').split(',');
            var known = { brand: 1, time: 1, badge: 1 };
            var out = [];
            var seen = {};
            var i;
            for (i = 0; i < raw.length; i++) {
                var id = String(raw[i] || '').replace(/^\s+|\s+$/g, '');
                if (known[id] && !seen[id]) {
                    seen[id] = 1;
                    out.push(id);
                }
            }
            var defaults = ['brand', 'time', 'badge'];
            for (i = 0; i < defaults.length; i++) {
                if (!seen[defaults[i]]) out.push(defaults[i]);
            }
            return out;
        }

        function bannerLayoutFields(block) {
            block = block || {};
            var labels = { brand: 'Название', time: 'Время', badge: 'Статус' };
            var show = {
                brand: block.showBannerBrand !== false,
                time: block.showBannerTime !== false,
                badge: block.showBannerBadge !== false
            };
            var order = bannerOrderIds(block);
            var rows = '';
            var i;
            for (i = 0; i < order.length; i++) {
                var id = order[i];
                rows += '<div class="pd-banner-part">'
                    + '<label class="pd-check" style="margin:0"><input type="checkbox" id="pd-sla-show-'
                    + id + '"' + (show[id] ? ' checked' : '') + '/> ' + esc(labels[id]) + '</label>'
                    + '<span class="pd-banner-moves">'
                    + '<button type="button" data-banner-move="' + id + '" data-banner-dir="-1"'
                    + (i === 0 ? ' disabled' : '') + '>↑</button>'
                    + '<button type="button" data-banner-move="' + id + '" data-banner-dir="1"'
                    + (i === order.length - 1 ? ' disabled' : '') + '>↓</button>'
                    + '</span></div>';
            }
            var open = (block.variant || 'banner') === 'banner';
            return '<div id="pd-sla-banner-box"' + (open ? '' : ' hidden') + '>'
                + '<p class="pd-hint" style="margin:0.35rem 0">Текст баннера меняется двойным кликом '
                + 'по надписи на холсте. Здесь — порядок и разделение частей.</p>'
                + '<div class="pd-field"><span class="pd-label">Порядок частей</span>' + rows + '</div>'
                + '<label class="pd-check"><input type="checkbox" id="pd-sla-banner-split"'
                + (block.bannerSplit ? ' checked' : '')
                + '/> Разделить части (каждая отдельно)</label>'
                + '</div>';
        }

        function buildSlaSideHtml() {
            if (slaUi.loading && !slaUi.layout) {
                return '<p class="pd-hint">Загрузка SLA…</p>'
                    + (slaUi.error ? '<p class="pd-hint" style="color:#de350b">'
                        + esc(slaUi.error) + '</p>' : '');
            }
            var block = ensureSlaLayoutObj();
            var zones = [
                ['in-details', 'В деталях заявки'],
                ['after-title', 'После заголовка'],
                ['after-details', 'После деталей'],
                ['before-comments', 'Перед комментариями'],
                ['after-comments', 'После комментариев'],
                ['my-requests', 'Только в «Мои заявки»']
            ];
            var zoneOpts = '';
            var i;
            for (i = 0; i < zones.length; i++) {
                zoneOpts += '<option value="' + esc(zones[i][0]) + '"'
                    + (block.zone === zones[i][0] ? ' selected' : '') + '>'
                    + esc(zones[i][1]) + '</option>';
            }
            return ''
                + '<p class="pd-hint" style="margin:0 0 0.5rem;font-size:11px;color:#64748b">'
                + 'Встроено в этот плагин (отдельный SLA-плагин не нужен). Один вид для всех проектов: '
                + 'на заявке показываются только те метрики, которые у неё есть '
                + '(если нет «времени до решения» — карточка просто не появится).</p>'
                + '<label class="pd-check"><input type="checkbox" id="pd-sla-enabled"'
                    + (slaUi.layout && slaUi.layout.enabled ? ' checked' : '') 
                    + '/> Показывать клиентам</label>'
                + ((block.variant || 'banner') === 'banner'
                    ? '<p class="pd-hint" style="margin:0 0 0.5rem">Заголовок баннера — двойной клик по слову на холсте.</p>'
                    : field('Заголовок', '<input class="pd-input" id="pd-sla-title" value="'
                        + esc(block.title || 'SLA') + '"/>'))
                + bannerLayoutFields(block)
                + field('Как показывать',
                    presetRow('pd-sla-variant', SLA_VARIANTS, block.variant || 'banner')
                    + '<input type="hidden" id="pd-sla-variant" value="'
                    + esc(block.variant || 'banner') + '"/>')
                + segField('Тема', 'pd-sla-theme', [
                    { v: 'brand', label: 'Портал' },
                    { v: 'jira', label: 'Jira' }
                ], block.theme === 'jira' ? 'jira' : 'brand')
                + field('Зона (если нет блока на холсте)', '<select class="pd-input" id="pd-sla-zone">'
                    + zoneOpts + '</select>')
                + segField('Какое время', 'pd-sla-timemode', [
                    { v: 'remaining', label: 'Осталось' },
                    { v: 'elapsed', label: 'Прошло' },
                    { v: 'goal', label: 'Цель' }
                ], block.timeMode || 'remaining')
                + segField('Формат времени', 'pd-sla-timestyle', [
                    { v: 'spoken', label: 'Словами' },
                    { v: 'largest', label: 'Крупно' },
                    { v: 'precise', label: 'Точно' }
                ], block.timeStyle || 'precise')
                + segField('Откуда текст', 'pd-sla-textsource', [
                    { v: 'portal', label: 'Портал' },
                    { v: 'jira', label: 'Jira' }
                ], block.textSource === 'jira' ? 'jira' : 'portal')
                + segField('Какие SLA', 'pd-sla-metricmode', [
                    { v: 'customer-visible', label: 'На портале' },
                    { v: 'all', label: 'Все' },
                    { v: 'selected', label: 'Выбранные' }
                ], block.metricMode || 'all')
                + '<label class="pd-check"><input type="checkbox" id="pd-sla-showname"'
                    + (block.showName !== false ? ' checked' : '') + '/> Имена метрик</label>'
                + '<label class="pd-check"><input type="checkbox" id="pd-sla-pause"'
                    + (block.showPauseIcon !== false ? ' checked' : '') + '/> Значок паузы</label>'
                + '<label class="pd-check"><input type="checkbox" id="pd-sla-breach"'
                    + (block.showBreachTime !== false ? ' checked' : '') + '/> Дата срока</label>'
                + '<label class="pd-check"><input type="checkbox" id="pd-sla-collapsed"'
                    + (block.collapsed ? ' checked' : '') + '/> Свёрнут по умолчанию</label>'
                + '<label class="pd-check"><input type="checkbox" id="pd-sla-hideempty"'
                    + (block.hideWhenEmpty !== false ? ' checked' : '') + '/> Скрывать, если SLA нет</label>'
                + '<label class="pd-check"><input type="checkbox" id="pd-sla-inlist"'
                    + (block.showInList ? ' checked' : '') + '/> Показывать в «Мои заявки»</label>'
                + sliderField('Порог «истекает», %', 'pd-sla-risk', 5, 50,
                    block.riskPercent != null ? block.riskPercent : 20, '%')
                + sliderField('Обновление, сек', 'pd-sla-refresh', 15, 300,
                    block.refreshSeconds != null ? block.refreshSeconds : 60, 'с')
                + '<p class="pd-hint">Сохраняется вместе с макетом, кнопкой «Сохранить».</p>'
                + (slaUi.notice ? '<p class="pd-hint" style="color:#006644">'
                    + esc(slaUi.notice) + '</p>' : '')
                + (slaUi.error ? '<p class="pd-hint" style="color:#de350b">'
                    + esc(slaUi.error) + '</p>' : '');
        }

        function bindSlaSideControls(host) {
            var scope = host || document.getElementById('pd-inspector') || document;
            var ids = [
                'pd-sla-enabled', 'pd-sla-title', 'pd-sla-variant', 'pd-sla-theme', 'pd-sla-zone',
                'pd-sla-banner-split',
                'pd-sla-show-brand', 'pd-sla-show-time', 'pd-sla-show-badge',
                'pd-sla-timemode', 'pd-sla-timestyle', 'pd-sla-textsource', 'pd-sla-metricmode',
                'pd-sla-showname', 'pd-sla-pause', 'pd-sla-breach', 'pd-sla-collapsed',
                'pd-sla-hideempty', 'pd-sla-inlist', 'pd-sla-risk', 'pd-sla-refresh'
            ];
            var i;
            for (i = 0; i < ids.length; i++) {
                var node = document.getElementById(ids[i]);
                if (!node) continue;
                node.addEventListener('change', onSlaEdit);
                if (node.type !== 'checkbox' && node.type !== 'range') {
                    node.addEventListener('input', onSlaEdit);
                }
            }
            var slaRanges = scope.querySelectorAll
                ? scope.querySelectorAll('#pd-sla-risk-range, #pd-sla-refresh-range')
                : [];
            var sri;
            for (sri = 0; sri < slaRanges.length; sri++) {
                (function (range) {
                    range.addEventListener('input', function () {
                        var id = range.id.replace(/-range$/, '');
                        var input = document.getElementById(id);
                        var readout = scope.querySelector
                            ? scope.querySelector('[data-for="' + id + '"]')
                            : null;
                        if (input) input.value = range.value;
                        if (readout) {
                            readout.textContent = range.value
                                + (readout.getAttribute('data-unit') || '');
                        }
                        onSlaEdit();
                    });
                })(slaRanges[sri]);
            }
            if (scope.addEventListener) {
                scope.addEventListener('click', function (evt) {
                    var btn = evt.target && evt.target.closest
                        ? evt.target.closest('[data-banner-move]') : null;
                    if (!btn || !scope.contains(btn) || btn.disabled) return;
                    evt.preventDefault();
                    var block = ensureSlaLayoutObj();
                    var order = bannerOrderIds(block);
                    var id = btn.getAttribute('data-banner-move');
                    var dir = Number(btn.getAttribute('data-banner-dir')) || 0;
                    var idx = order.indexOf(id);
                    var next = idx + dir;
                    if (idx < 0 || next < 0 || next >= order.length) return;
                    var tmp = order[idx];
                    order[idx] = order[next];
                    order[next] = tmp;
                    block.bannerOrder = order.join(',');
                    slaUi.dirty = true;
                    renderInspector();
                    if (pageId === 'request') renderCanvas();
                });
            }
        }

        function stretchBlockToBoard(el) {
            if (!el) return;
            beforeChange();
            el.x = 0;
            var fullW = Number(layout.artboardWidth || 960) || 960;
            var fullScale = layout.uiScale != null ? Number(layout.uiScale) : 1;
            if (!isNaN(fullScale) && fullScale > 0 && fullScale < 0.999) {
                if (fullScale < 0.5) fullScale = 0.5;
                fullW = Math.round(fullW / fullScale);
            }
            el.w = fullW;
            dirty = true;
            renderCanvas();
            renderInspector();
            endHistoryBatch();
        }

        function focusSlaSettings() {
            propsMode = 'portal';
            portalSection = 'sla';
            portalOpen.sla = true;
            portalOpen.canvas = false;
            portalOpen.brand = false;
            if (!slaUi.layout && !slaUi.loading) {
                loadSlaConfig();
            }
        }

        function slaControl(pdId) {
            return document.getElementById(pdId) || document.getElementById(String(pdId || '').replace(/^pd-/, 'el-'));
        }

        function onSlaEdit() {
            var block = ensureSlaLayoutObj();
            var enabled = document.getElementById('pd-sla-enabled');
            if (enabled) slaUi.layout.enabled = !!enabled.checked;
            var title = document.getElementById('pd-sla-title');
            if (title) block.title = title.value || 'SLA';
            var split = document.getElementById('pd-sla-banner-split');
            if (split) block.bannerSplit = !!split.checked;
            var showBrand = document.getElementById('pd-sla-show-brand');
            if (showBrand) block.showBannerBrand = !!showBrand.checked;
            var showTime = document.getElementById('pd-sla-show-time');
            if (showTime) block.showBannerTime = !!showTime.checked;
            var showBadge = document.getElementById('pd-sla-show-badge');
            if (showBadge) block.showBannerBadge = !!showBadge.checked;
            var variant = slaControl('pd-sla-variant');
            if (variant) block.variant = variant.value || 'banner';
            var bannerBox = document.getElementById('pd-sla-banner-box');
            if (bannerBox) bannerBox.hidden = (block.variant || 'banner') !== 'banner';
            var theme = slaControl('pd-sla-theme');
            if (theme) block.theme = theme.value || 'brand';
            var zone = document.getElementById('pd-sla-zone');
            if (zone) block.zone = zone.value || 'in-details';
            var timeMode = slaControl('pd-sla-timemode');
            if (timeMode) block.timeMode = timeMode.value || 'remaining';
            var timeStyle = slaControl('pd-sla-timestyle');
            if (timeStyle) block.timeStyle = timeStyle.value || 'precise';
            var textSource = document.getElementById('pd-sla-textsource');
            if (textSource) block.textSource = textSource.value || 'portal';
            var metricMode = document.getElementById('pd-sla-metricmode');
            if (metricMode) block.metricMode = metricMode.value || 'all';
            var showName = document.getElementById('pd-sla-showname');
            if (showName) block.showName = !!showName.checked;
            var pause = document.getElementById('pd-sla-pause');
            if (pause) block.showPauseIcon = !!pause.checked;
            var breach = document.getElementById('pd-sla-breach');
            if (breach) block.showBreachTime = !!breach.checked;
            var collapsed = document.getElementById('pd-sla-collapsed');
            if (collapsed) block.collapsed = !!collapsed.checked;
            var hideEmpty = document.getElementById('pd-sla-hideempty');
            if (hideEmpty) block.hideWhenEmpty = !!hideEmpty.checked;
            var inList = document.getElementById('pd-sla-inlist');
            if (inList) block.showInList = !!inList.checked;
            var risk = document.getElementById('pd-sla-risk');
            if (risk) block.riskPercent = Number(risk.value) || 20;
            var refresh = document.getElementById('pd-sla-refresh');
            if (refresh) block.refreshSeconds = Number(refresh.value) || 60;
            slaUi.dirty = true;
            slaUi.notice = '';
            slaUi.error = '';
            if (pageId === 'request') {
                renderCanvas();
            }
        }

        function loadSlaProjects() {
            // Appearance is site-wide; projects list is optional/legacy.
            loadSlaConfig();
        }

        function loadSlaConfig() {
            if (slaUi.loading) {
                return;
            }
            slaUi.loading = true;
            slaUi.error = '';
            slaUi.notice = '';
            slaUi.projectKey = '';
            getJson(api('/rest/dynamic-fields/1.0/portal-sla/config'), function (text) {
                slaUi.loading = false;
                var body = parseJson(text, {});
                slaUi.layout = body.layout || body;
                slaUi.catalog = body.catalog || [];
                slaUi.dirty = false;
                slaUi.ready = true;
                ensureSlaLayoutObj();
                renderInspector();
            }, function (status) {
                slaUi.loading = false;
                slaUi.error = 'Не удалось загрузить SLA (' + status + ')';
                slaUi.layout = {
                    version: 1,
                    enabled: true,
                    hoursPerDay: 0,
                    daysPerWeek: 0,
                    blocks: [defaultSlaBlock()],
                    selectors: {}
                };
                renderInspector();
            });
        }

        function saveSlaConfig(done) {
            if (!slaUi.layout || slaUi.saving) {
                if (done) {
                    done(!slaUi.saving, slaUi.saving ? 'SLA уже сохраняется' : '');
                }
                return;
            }
            if (document.getElementById('pd-sla-enabled') || document.getElementById('pd-sla-title')) {
                onSlaEdit();
            }
            slaUi.saving = true;
            slaUi.notice = '';
            slaUi.error = '';
            sendJson('PUT',
                api('/rest/dynamic-fields/1.0/portal-sla/config'),
                slaUi.layout,
                function (text) {
                    slaUi.saving = false;
                    var body = parseJson(text, {});
                    if (body.layout) {
                        slaUi.layout = body.layout;
                    }
                    slaUi.dirty = false;
                    slaUi.ready = true;
                    slaUi.notice = '';
                    if (done) {
                        done(true);
                    }
                },
                function (status, text) {
                    slaUi.saving = false;
                    var body = parseJson(text, {});
                    var message = (body && body.message) || ('Ошибка сохранения SLA (' + status + ')');
                    slaUi.error = message;
                    if (done) {
                        done(false, message);
                    }
                });
        }

        function readImageFile(file, done) {
            if (!file) return;
            if (file.size > 450000) {
                setStatus('Файл слишком большой (макс ~450 КБ).');
                return;
            }
            var reader = new FileReader();
            reader.onload = function () { done(String(reader.result || '')); };
            reader.onerror = function () { setStatus('Не удалось прочитать файл'); };
            reader.readAsDataURL(file);
        }

        function syncBrandChromeFromPortal() {
            var chrome = (layout && layout.chrome && layout.chrome.elements) || [];
            var i;
            for (i = 0; i < chrome.length; i++) {
                if (!chrome[i] || chrome[i].type !== 'brand') {
                    continue;
                }
                chrome[i].props = chrome[i].props || {};
                chrome[i].props.logoText = portal.logoText || '';
                chrome[i].props.logoAccent = portal.logoAccent || '';
                if (portal.accentFrom) {
                    chrome[i].props.accentFrom = portal.accentFrom;
                    chrome[i].props.accentColor = portal.accentFrom;
                }
                if (portal.accentTo) {
                    chrome[i].props.accentTo = portal.accentTo;
                }
            }
        }

        function onThemeEdit() {
            beforeChange();
            var logoTextEl = document.getElementById('pf-logo-text');
            var logoAccentEl = document.getElementById('pf-logo-accent');
            var accentFromEl = document.getElementById('pf-accent-from');
            var accentToEl = document.getElementById('pf-accent-to');
            var pageBgEl = document.getElementById('pf-page-bg');
            var fontEl = document.getElementById('pf-font-family');
            var cssEl = document.getElementById('pf-custom-css');
            if (logoTextEl) {
                portal.logoText = logoTextEl.value;
            }
            if (logoAccentEl) {
                portal.logoAccent = logoAccentEl.value;
            }
            var logoUrlVal = document.getElementById('pf-logo-url');
            if (logoUrlVal && logoUrlVal.value && logoUrlVal.value.indexOf('…') < 0) {
                portal.logoUrl = logoUrlVal.value;
            }
            if (accentFromEl) {
                portal.accentFrom = accentFromEl.value;
            }
            if (accentToEl) {
                portal.accentTo = accentToEl.value;
            }
            var pageGradEl = document.getElementById('pf-page-grad');
            var pageFromEl = document.getElementById('pf-page-gfrom');
            var pageToEl = document.getElementById('pf-page-gto');
            var pageAngleEl = document.getElementById('pf-page-gangle');
            if (pageGradEl) {
                portal.pageBgUseGradient = pageGradEl.checked;
                if (pageFromEl) {
                    portal.pageBgFrom = pageFromEl.value || '#f0f5fc';
                }
                if (pageToEl) {
                    portal.pageBgTo = pageToEl.value || '#ffffff';
                }
                if (pageAngleEl) {
                    portal.pageBgAngle = Number(pageAngleEl.value) || 145;
                }
                if (portal.pageBgUseGradient) {
                    portal.pageBg = 'linear-gradient(' + (portal.pageBgAngle || 145) + 'deg, '
                        + (portal.pageBgFrom || '#f0f5fc') + ', ' + (portal.pageBgTo || '#ffffff') + ')';
                } else if (pageBgEl && pageBgEl.value) {
                    portal.pageBg = pageBgEl.value;
                }
            }
            if (fontEl) {
                portal.fontFamily = fontEl.value;
            }
            if (cssEl) {
                portal.customCss = cssEl.value;
            }
            var boardWEl = document.getElementById('pf-board-w');
            var boardHEl = document.getElementById('pf-board-h');
            var nextW = Number(boardWEl && boardWEl.value);
            var nextH = Number(boardHEl && boardHEl.value);
            if (!isNaN(nextW) && nextW >= 480) {
                layout.artboardWidth = Math.min(2400, Math.round(nextW));
            }
            if (!isNaN(nextH) && nextH >= 400) {
                layout.artboardHeight = Math.min(5000, Math.round(nextH));
            }
            var scaleEl = document.getElementById('pf-ui-scale');
            if (scaleEl) {
                var scalePct = Number(scaleEl.value);
                if (!isNaN(scalePct) && scalePct >= 50) {
                    layout.uiScale = Math.max(0.5, Math.min(1, scalePct / 100));
                }
            }
            var autoH = document.getElementById('pf-auto-h');
            if (autoH) {
                layout.autoBoardHeight = autoH.checked;
            }
            var snapEl = document.getElementById('pf-snap-grid');
            if (snapEl) {
                layout.snapToGrid = snapEl.checked;
            }
            var gridEl = document.getElementById('pf-grid-size');
            if (gridEl) {
                var gs = Number(gridEl.value);
                layout.gridSize = isNaN(gs) ? 8 : Math.max(4, Math.min(64, gs));
            }
            var radiusEl = document.getElementById('pf-board-radius');
            if (radiusEl) {
                var nextRadius = Number(radiusEl.value);
                if (!isNaN(nextRadius)) {
                    layout.boardRadius = Math.max(0, Math.min(48, Math.round(nextRadius)));
                }
            }
            var boardBgEl = document.getElementById('pf-board-bg');
            if (boardBgEl && boardBgEl.value) {
                layout.boardBackground = boardBgEl.value;
            }
            var boardAlphaEl = document.getElementById('pf-board-bg-alpha');
            if (boardAlphaEl) {
                var boardAlpha = Number(boardAlphaEl.value);
                layout.boardBgAlpha = isNaN(boardAlpha) ? 100 : Math.max(0, Math.min(100, boardAlpha));
            }
            var boardBlurEl = document.getElementById('pf-board-blur');
            if (boardBlurEl) {
                var boardBlur = Number(boardBlurEl.value);
                layout.boardBlur = isNaN(boardBlur) ? 0 : Math.max(0, Math.min(40, boardBlur));
            }
            var boardBgSizeEl = document.getElementById('pf-board-bg-size');
            if (boardBgSizeEl) {
                layout.boardBgSize = boardBgSizeEl.value || 'cover';
            }
            var boardImgHidden = document.getElementById('pf-board-bg-image');
            if (boardImgHidden && boardImgHidden.value.indexOf('…') < 0) {
                layout.boardBgImage = boardImgHidden.value || '';
            }
            var boardGradEl = document.getElementById('pf-board-grad');
            if (boardGradEl) {
                layout.boardUseGradient = boardGradEl.checked;
            }
            var gFrom = document.getElementById('pf-board-gfrom');
            var gTo = document.getElementById('pf-board-gto');
            var gAngle = document.getElementById('pf-board-gangle');
            if (gFrom) {
                layout.boardGradientFrom = gFrom.value;
            }
            if (gTo) {
                layout.boardGradientTo = gTo.value;
            }
            if (gAngle) {
                layout.boardGradientAngle = Number(gAngle.value) || 160;
            }
            var pageBgSizeEl = document.getElementById('pf-page-bg-size');
            if (pageBgSizeEl) {
                portal.pageBgSize = pageBgSizeEl.value || 'cover';
            }
            var pageImgHidden = document.getElementById('pf-page-bg-image');
            if (pageImgHidden && pageImgHidden.value.indexOf('…') < 0) {
                portal.pageBgImage = pageImgHidden.value || '';
            }
            hydrateBoardSettings();
            syncBrandChromeFromPortal();
            dirty = true;
            setStatus('Есть несохранённые изменения');
            scheduleEndHistoryBatch();
            syncBoardSizeInputs();
            renderCanvas();
        }

        function normalizePortalOrder(list) {
            var items = list || [];
            var order = Array.isArray(layout.portalOrder) ? layout.portalOrder.slice() : [];
            var seen = {};
            var out = [];
            var i;
            for (i = 0; i < order.length; i++) {
                var id = String(order[i]);
                var found = null;
                var j;
                for (j = 0; j < items.length; j++) {
                    if (String(items[j].id) === id) {
                        found = items[j];
                        break;
                    }
                }
                if (found && !seen[id]) {
                    seen[id] = true;
                    out.push(id);
                }
            }
            for (i = 0; i < items.length; i++) {
                var nid = String(items[i].id);
                if (!seen[nid]) {
                    seen[nid] = true;
                    out.push(nid);
                }
            }
            layout.portalOrder = out;
            return out;
        }

        function orderedProjects(list) {
            var items = list || [];
            var order = normalizePortalOrder(items);
            var rank = {};
            var i;
            for (i = 0; i < order.length; i++) {
                rank[String(order[i])] = i;
            }
            return items.slice().sort(function (a, b) {
                var ra = rank.hasOwnProperty(String(a.id)) ? rank[String(a.id)] : 10000;
                var rb = rank.hasOwnProperty(String(b.id)) ? rank[String(b.id)] : 10000;
                return ra - rb;
            });
        }

        function sampleProjects() {
            if (desks.length) {
                return orderedProjects(desks.map(function (d) {
                    return {
                        id: d.id,
                        name: d.name,
                        projectName: d.projectName || d.name,
                        projectKey: d.projectKey,
                        description: d.description,
                        iconUrl: ''
                    };
                }));
            }
            return orderedProjects([{
                id: '1',
                projectName: 'Служба технической поддержки',
                projectKey: 'STP',
                description: 'STP'
            }]);
        }

        function movePortalOrder(id, dir) {
            var order = normalizePortalOrder(sampleProjects());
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
            var next = idx + dir;
            if (next < 0 || next >= order.length) {
                return;
            }
            var tmp = order[idx];
            order[idx] = order[next];
            order[next] = tmp;
            layout.portalOrder = order;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            renderSide();
            renderCanvas();
        }

        function sampleTypes() {
            if (types.length) {
                return types;
            }
            return [
                { id: '10', name: 'Инцидент', description: 'Что-то сломалось', groupIds: ['1'] },
                { id: '11', name: 'Запрос', description: 'Нужна помощь', groupIds: ['1'] },
                { id: '12', name: 'Доступ', description: 'Выдать доступ', groupIds: ['2'] },
                { id: '13', name: 'Оборудование', description: 'Заказать технику', groupIds: ['2'] }
            ];
        }

        function sampleGroups() {
            if (typeGroups.length) {
                return typeGroups;
            }
            return [
                { id: '1', name: 'Общие запросы в ИТ' },
                { id: '2', name: 'Проектный офис' }
            ];
        }

        function sampleRequests() {
            if (requests.length) {
                return requests;
            }
            return [
                {
                    issueKey: 'STP-3',
                    summary: 'Тест',
                    currentStatus: { status: 'Ожидание поддержки', statusCategory: 'NEW' },
                    requestType: { id: '10', name: 'Инцидент' },
                    serviceDeskName: 'Служба технической поддержки',
                    reporter: { displayName: 'admin' }
                },
                {
                    issueKey: 'STP-1',
                    summary: 'Что я просматриваю?',
                    currentStatus: { status: 'В процессе', statusCategory: 'INDETERMINATE' },
                    requestType: { id: '10', name: 'Инцидент' },
                    serviceDeskName: 'Служба технической поддержки',
                    reporter: { displayName: 'admin' }
                },
                {
                    issueKey: 'STP-2',
                    summary: 'Уведомление участнику',
                    currentStatus: { status: 'В процессе', statusCategory: 'INDETERMINATE' },
                    requestType: { id: '10', name: 'Инцидент' },
                    serviceDeskName: 'Служба технической поддержки',
                    reporter: { displayName: 'коллега', name: 'colleague' }
                }
            ];
        }

        function previewAvatarUrl() {
            var urls = me && me.avatarUrls;
            if (!urls) {
                return '';
            }
            return urls['48x48'] || urls['32x32'] || urls['24x24'] || urls['16x16'] || '';
        }

        function selectedPreviewKey() {
            if (previewIssueKey) {
                return previewIssueKey;
            }
            if (requests.length && requests[0] && requests[0].issueKey) {
                return requests[0].issueKey;
            }
            return '';
        }

        function previewIssueSelectHtml() {
            var key = selectedPreviewKey();
            if (!requests.length) {
                return '<span class="pd-preview-issue">Заявка: нет доступных</span>';
            }
            var html = '<label class="pd-preview-issue">Заявка <select id="pd-preview-issue"'
                + ' title="Настоящая заявка на карточке">';
            var i;
            for (i = 0; i < requests.length; i++) {
                var row = requests[i] || {};
                var issue = row.issueKey || '';
                if (!issue) {
                    continue;
                }
                var label = issue + (row.summary ? (' — ' + row.summary) : '');
                html += '<option value="' + esc(issue) + '"'
                    + (issue === key ? ' selected' : '') + '>' + esc(label) + '</option>';
            }
            return html + '</select></label>';
        }

        function fieldPlain(value) {
            if (value == null) {
                return '';
            }
            if (typeof value === 'string' || typeof value === 'number') {
                return String(value);
            }
            if (value.displayName) {
                return String(value.displayName);
            }
            if (value.name && !value.filename) {
                return String(value.name);
            }
            if (value.value != null && typeof value.value !== 'object') {
                return String(value.value);
            }
            if (value.label) {
                return String(value.label);
            }
            if (Object.prototype.toString.call(value) === '[object Array]') {
                var parts = [];
                var i;
                for (i = 0; i < value.length; i++) {
                    var piece = fieldPlain(value[i]);
                    if (piece) {
                        parts.push(piece);
                    }
                }
                return parts.join(', ');
            }
            return '';
        }

        function requestField(item, fieldId) {
            var rows = item && item.requestFieldValues ? item.requestFieldValues : [];
            var i;
            for (i = 0; i < rows.length; i++) {
                if (rows[i] && String(rows[i].fieldId) === String(fieldId)) {
                    return rows[i];
                }
            }
            return null;
        }

        function personCardHtml(user, role) {
            if (!user) {
                return '<div class="cp-person-card cp-person-card-empty"><span class="cp-meta">Не назначен</span></div>';
            }
            var name = user.displayName || user.name || '—';
            var email = user.emailAddress || '';
            return '<div class="cp-person-card"><div class="cp-person-card-head">'
                + '<span class="cp-avatar cp-avatar-fallback cp-avatar-lg" aria-hidden="true">'
                + esc(String(name).charAt(0)) + '</span>'
                + '<div class="cp-person-card-copy"><strong>' + esc(name) + '</strong>'
                + (role ? '<span class="cp-person-role">' + esc(role) + '</span>' : '')
                + '</div></div>'
                + (email
                    ? ('<a class="cp-person-email" href="mailto:' + esc(email) + '">'
                        + '<span aria-hidden="true">✉</span> ' + esc(email) + '</a>')
                    : '')
                + '</div>';
        }

        function fileCardsHtml(list) {
            var items = list || [];
            if (!items.length) {
                return '<p class="cp-empty">Вложений нет.</p>';
            }
            var html = '<div class="cp-file-list">';
            var i;
            for (i = 0; i < items.length; i++) {
                var att = items[i] || {};
                var name = att.filename || att.name || 'файл';
                html += '<span class="cp-file-card"><span class="cp-file-copy"><strong>'
                    + esc(name) + '</strong></span></span>';
            }
            return html + '</div>';
        }

        function realAssetCardsHtml(assets) {
            var list = assets || [];
            if (!list.length) {
                return '<p class="cp-empty">К заявке не приложены активы.</p>';
            }
            var html = '<div class="cp-ah-request"><div class="cp-ah-request-grid">';
            var i;
            for (i = 0; i < list.length; i++) {
                var asset = list[i] || {};
                var name = asset.name || asset.title || ('Актив ' + (asset.id || ''));
                var assetKey = asset.key || asset.assetKey || '';
                var sub = asset.place || asset.location || asset.status || '';
                html += '<div class="asset-tree-picker-preview is-row"><div class="asset-tree-picker-preview-card">'
                    + '<div class="asset-tree-portal-mine-icon" aria-hidden="true">' + esc(String(name).charAt(0)) + '</div>'
                    + '<div class="asset-tree-picker-preview-copy">'
                    + '<div class="asset-tree-picker-preview-title"><strong>' + esc(name) + '</strong>'
                    + (assetKey ? ' <span class="asset-tree-picker-preview-key">' + esc(assetKey) + '</span>' : '')
                    + '</div>'
                    + (sub ? '<p class="asset-tree-picker-preview-sub">' + esc(sub) + '</p>' : '')
                    + '</div></div></div>';
            }
            return html + '</div></div>';
        }

        function slaPreviewHtml(model, block) {
            var sample = window.PortalForm && window.PortalForm.sampleSlaPreviewHtml
                ? window.PortalForm.sampleSlaPreviewHtml(block, block && block.theme)
                : '';
            if (!window.PortalSlaRender || !model || model.enabled === false
                    || !model.metrics || !model.metrics.length) {
                return sample;
            }
            var previewBlock = {};
            var key;
            var src = block || {};
            for (key in src) {
                if (Object.prototype.hasOwnProperty.call(src, key)) {
                    previewBlock[key] = src[key];
                }
            }
            previewBlock.variant = previewBlock.variant || 'banner';
            previewBlock.zone = previewBlock.zone || 'in-details';
            previewBlock.hideWhenEmpty = false;
            previewBlock.collapsed = false;
            previewBlock.metricMode = 'all';
            previewBlock.metricIds = [];
            var holder = document.createElement('div');
            var painted = window.PortalSlaRender.render(holder, previewBlock, model, {
                editor: true,
                embed: true,
                hideEmbedLabel: true
            });
            if (!painted || !holder.querySelector || !holder.querySelector('.psla-block')) {
                return sample;
            }
            return holder.innerHTML;
        }

        function buildPreviewBundle(bag) {
            var item = bag.item || {};
            var key = item.issueKey || bag.key;
            var summary = item.summary || '';
            var descField = requestField(item, 'description');
            var description = fieldPlain(descField && descField.value) || summary || '';
            var status = (item.currentStatus && item.currentStatus.status) || '—';
            var typeName = (item.requestType && item.requestType.name) || '';
            var reporter = item.reporter || null;
            var assignee = bag.meta && bag.meta.assignee ? bag.meta.assignee : null;
            var attrs = '<div class="cp-attr-row"><div class="cp-attr-label">Статус</div>'
                + '<div class="cp-attr-value">' + esc(status) + '</div></div>';
            if (typeName) {
                attrs += '<div class="cp-attr-row"><div class="cp-attr-label">Тип</div>'
                    + '<div class="cp-attr-value">' + esc(typeName) + '</div></div>';
            }
            if (reporter) {
                attrs += '<div class="cp-attr-row"><div class="cp-attr-label">Автор</div>'
                    + '<div class="cp-attr-value">' + esc(reporter.displayName || reporter.name || '') + '</div></div>';
            }
            var rows = item.requestFieldValues || [];
            var i;
            for (i = 0; i < rows.length; i++) {
                var row = rows[i];
                if (!row || row.fieldId === 'description' || row.fieldId === 'summary'
                        || row.fieldId === 'attachment') {
                    continue;
                }
                var text = fieldPlain(row.value);
                if (!text) {
                    continue;
                }
                attrs += '<div class="cp-attr-row"><div class="cp-attr-label">' + esc(row.label || row.fieldId) + '</div>'
                    + '<div class="cp-attr-value">' + esc(text) + '</div></div>';
            }
            var details = '<div class="cp-detail"><div class="cp-attrs">' + attrs + '</div>'
                + '<div class="cp-request-body">' + esc(description).replace(/\n/g, '<br/>') + '</div>'
                + fileCardsHtml(bag.attachments) + '</div>';
            var comments = '';
            var list = bag.comments || [];
            for (i = 0; i < list.length; i++) {
                var comment = list[i] || {};
                var author = comment.author || {};
                var authorName = author.displayName || author.name || 'Участник';
                var when = comment.created && comment.created.friendly ? comment.created.friendly : '';
                comments += '<div class="cp-comment"><div class="cp-comment-meta">' + esc(authorName)
                    + (when ? ' · ' + esc(when) : '') + '</div><div class="cp-comment-body">'
                    + esc(comment.body || '').replace(/\n/g, '<br/>') + '</div></div>';
            }
            if (!comments) {
                comments = '<p class="cp-empty">Комментариев пока нет.</p>';
            }
            var people = '';
            var participants = bag.participants || [];
            if (reporter) {
                people += '<div class="cp-participant-row"><span class="cp-avatar cp-avatar-fallback cp-avatar-sm">'
                    + esc(String(reporter.displayName || reporter.name || 'А').charAt(0)) + '</span>'
                    + '<div class="cp-participant-copy"><strong>'
                    + esc(reporter.displayName || reporter.name || '') + '</strong>'
                    + '<span class="cp-person-role">Автор</span></div></div>';
            }
            for (i = 0; i < participants.length; i++) {
                var person = participants[i] || {};
                people += '<div class="cp-participant-row"><span class="cp-avatar cp-avatar-fallback cp-avatar-sm">'
                    + esc(String(person.displayName || person.name || 'У').charAt(0)) + '</span>'
                    + '<div class="cp-participant-copy"><strong>'
                    + esc(person.displayName || person.name || '') + '</strong></div></div>';
            }
            if (!people) {
                people = '<p class="cp-empty">Участников нет.</p>';
            }
            var assetsHtml = '';
            if (bag.assetState === 'absent') {
                assetsHtml = '<div class="pf-empty-host"><strong>Активы</strong>'
                    + '<span>В проекте '
                    + esc(bag.projectKey || 'этой заявки')
                    + ' активов нет. На портале этот блок скрыт.</span></div>';
            } else {
                assetsHtml = realAssetCardsHtml(bag.assets);
            }
            var slaBlock = null;
            if (slaUi.layout && slaUi.layout.blocks && slaUi.layout.blocks[0]) {
                slaBlock = slaUi.layout.blocks[0];
            }
            return {
                key: key,
                summary: summary,
                assetState: bag.assetState,
                assetsHtml: assetsHtml,
                slaHtml: slaPreviewHtml(bag.sla, slaBlock),
                detailsHtml: details,
                commentsHtml: comments,
                parts: {
                    reqDescription: '<h3 class="cp-detail-col-title">Описание</h3><div class="cp-request-body">'
                        + esc(description).replace(/\n/g, '<br/>') + '</div>',
                    reqAssignee: '<h3 class="cp-detail-col-title">Исполнитель</h3>' + personCardHtml(assignee, ''),
                    reqParticipants: '<h3 class="cp-detail-col-title">Участники</h3>'
                        + '<div class="cp-participant-list cp-participant-list-compact">' + people + '</div>',
                    reqAttachments: '<h3 class="cp-detail-col-title">Вложения</h3>' + fileCardsHtml(bag.attachments),
                    reqFields: '<h3 class="cp-detail-col-title">Поля</h3><div class="cp-attrs cp-attrs-compact">'
                        + attrs + '</div>',
                    reqCommentList: comments,
                    reqAssets: assetsHtml
                }
            };
        }

        function loadPreviewIssue(key) {
            if (!key || previewLoadingKey === key) {
                return;
            }
            previewLoadingKey = key;
            var seq = ++previewLoadSeq;
            var bag = {
                key: key,
                item: null,
                comments: [],
                participants: [],
                attachments: [],
                meta: null,
                sla: null,
                assets: [],
                assetState: 'unknown',
                projectKey: key.indexOf('-') > 0 ? key.split('-')[0] : '',
                assetFieldIds: null,
                typeFields: null
            };
            var pending = 8;
            function finish() {
                pending -= 1;
                if (pending > 0 || seq !== previewLoadSeq) {
                    return;
                }
                var supports = false;
                if (bag.assetFieldIds && bag.assetFieldIds.length && bag.typeFieldsKnown && bag.typeFields) {
                    var i;
                    var j;
                    for (i = 0; i < bag.typeFields.length; i++) {
                        var field = bag.typeFields[i] || {};
                        var fieldId = field.fieldId;
                        var custom = field.jiraSchema && field.jiraSchema.custom
                            ? String(field.jiraSchema.custom).toLowerCase() : '';
                        if (custom.indexOf('asset-cf') >= 0 || custom.indexOf('asset-tree') >= 0
                                || custom.indexOf('assethub') >= 0) {
                            supports = true;
                        }
                        for (j = 0; j < bag.assetFieldIds.length; j++) {
                            if (fieldId && String(bag.assetFieldIds[j]) === String(fieldId)) {
                                supports = true;
                            }
                        }
                    }
                    bag.assetState = supports ? 'ok' : 'absent';
                } else if (bag.assetFieldIds && !bag.assetFieldIds.length) {
                    bag.assetState = 'absent';
                }
                previewLoadingKey = '';
                previewBundle = buildPreviewBundle(bag);
                if (pageId === 'request') {
                    renderCanvas();
                }
            }
            function settle() {
                finish();
            }
            getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(key)), function (text) {
                bag.item = parseJson(text, null);
                if (bag.item && bag.item.serviceDeskId != null && bag.item.requestType && bag.item.requestType.id) {
                    getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(bag.item.serviceDeskId)
                            + '/requesttype/' + encodeURIComponent(bag.item.requestType.id) + '/field'),
                        function (fieldText) {
                            var parsed = parseJson(fieldText, {});
                            bag.typeFields = parsed.values || parsed.requestTypeFields || [];
                            if (!bag.typeFields.length && Object.prototype.toString.call(parsed) === '[object Array]') {
                                bag.typeFields = parsed;
                            }
                            bag.typeFieldsKnown = true;
                            settle();
                        }, function () {
                            bag.typeFields = null;
                            bag.typeFieldsKnown = false;
                            settle();
                        });
                } else {
                    bag.typeFields = [];
                    settle();
                }
                settle();
            }, function () {
                bag.typeFields = [];
                settle();
                settle();
            });
            getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(key) + '/comment?limit=50'), function (text) {
                var parsed = parseJson(text, {});
                bag.comments = parsed.values || [];
                settle();
            }, function () { settle(); });
            getJson(api('/rest/servicedeskapi/request/' + encodeURIComponent(key) + '/participant'), function (text) {
                var parsed = parseJson(text, {});
                bag.participants = parsed.values || [];
                settle();
            }, function () { settle(); });
            getJson(api('/rest/dynamic-fields/1.0/portal-request/' + encodeURIComponent(key) + '/meta'), function (text) {
                bag.meta = parseJson(text, null);
                settle();
            }, function () { settle(); });
            getJson(api('/rest/dynamic-fields/1.0/portal-sla/portal/request/' + encodeURIComponent(key)), function (text) {
                bag.sla = parseJson(text, null);
                settle();
            }, function () { settle(); });
            getJson(api('/rest/api/2/issue/' + encodeURIComponent(key) + '?fields=attachment,project'), function (text) {
                var issue = parseJson(text, {});
                var fields = issue.fields || {};
                bag.attachments = fields.attachment || [];
                if (fields.project && fields.project.key) {
                    bag.projectKey = fields.project.key;
                }
                var issueId = issue.id;
                if (!issueId) {
                    settle();
                    return;
                }
                getJson(api('/rest/asset-tree/1.0/issues/' + encodeURIComponent(issueId) + '/assets'), function (assetText) {
                    var parsed = parseJson(assetText, []);
                    bag.assets = Object.prototype.toString.call(parsed) === '[object Array]'
                        ? parsed : (parsed.values || parsed.assets || []);
                    settle();
                }, function () { settle(); });
            }, function () { settle(); });
            getJson(api('/rest/asset-tree/1.0/asset-fields'), function (text) {
                var parsed = parseJson(text, []);
                var ids = [];
                var rows = Object.prototype.toString.call(parsed) === '[object Array]'
                    ? parsed : (parsed.fields || parsed.values || parsed.ids || []);
                var i;
                for (i = 0; i < rows.length; i++) {
                    if (rows[i] == null) {
                        continue;
                    }
                    ids.push(typeof rows[i] === 'string' ? rows[i] : (rows[i].id || rows[i].fieldId || ''));
                }
                bag.assetFieldIds = ids;
                settle();
            }, function () {
                bag.assetFieldIds = [];
                settle();
            });
        }

        function previewHtml() {
            var p = window.PortalForm.mergePortal(portal);
            var userName = me.displayName || 'admin';
            var userAvatarUrl = previewAvatarUrl();
            var projects = sampleProjects();
            var typeList = sampleTypes();
            var desk = projects[0] || { id: '1', projectName: 'Проект' };
            layout.portal = p;
            layout.freeform = true;
            if (pageId === 'desk') {
                return window.PortalForm.renderDesk({
                    portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                    deskId: String(desk.id), deskTitle: desk.projectName || desk.name,
                    types: typeList,
                    groups: sampleGroups()
                });
            }
            if (pageId === 'create') {
                return window.PortalForm.renderCreate({
                    portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                    deskId: String(desk.id), deskTitle: desk.projectName || 'Проект',
                    typeTitle: (typeList[0] && typeList[0].name) || 'Заявка',
                    previewCreate: true,
                    fieldsHtml: ''
                });
            }
            if (pageId === 'requests') {
                return window.PortalForm.renderRequests({
                    portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                    items: sampleRequests()
                });
            }
            if (pageId === 'profile') {
                return window.PortalForm.renderProfile({
                    portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                    name: me.displayName || userName,
                    email: me.emailAddress || '',
                    key: me.name || '',
                    avatarUrl: userAvatarUrl
                });
            }
            if (pageId === 'request') {
                var slaBlockCfg = null;
                if (slaUi.layout && slaUi.layout.blocks && slaUi.layout.blocks[0]) {
                    slaBlockCfg = slaUi.layout.blocks[0];
                }
                var previewKey = selectedPreviewKey();
                var bundle = previewBundle && previewBundle.key === previewKey ? previewBundle : null;
                if (previewKey && !bundle) {
                    loadPreviewIssue(previewKey);
                }
                if (bundle) {
                    return window.PortalForm.renderRequest({
                        portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                        issueKey: bundle.key, summary: bundle.summary,
                        previewSla: false,
                        previewComments: false,
                        previewDetails: false,
                        slaHtml: bundle.slaHtml,
                        slaBlock: slaBlockCfg,
                        slaTheme: slaBlockCfg && slaBlockCfg.theme,
                        detailsHtml: bundle.detailsHtml,
                        commentsHtml: bundle.commentsHtml,
                        partsHtml: bundle.parts,
                        assetsHtml: bundle.assetsHtml,
                        assetState: bundle.assetState,
                        bodyHtml: ''
                    });
                }
                if (previewKey) {
                    return window.PortalForm.renderRequest({
                        portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                        issueKey: previewKey, summary: 'Загрузка заявки…',
                        previewSla: true,
                        previewComments: false,
                        previewDetails: false,
                        detailsHtml: '<p class="cp-empty">Загрузка заявки ' + esc(previewKey) + '…</p>',
                        commentsHtml: '<p class="cp-empty">Загрузка комментариев…</p>',
                        partsHtml: {
                            reqAssets: '<p class="cp-empty">Загрузка активов…</p>'
                        },
                        slaBlock: slaBlockCfg,
                        bodyHtml: ''
                    });
                }
                return window.PortalForm.renderRequest({
                    portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                    issueKey: 'STP-1', summary: 'Не печатает принтер',
                    previewSla: true,
                    previewComments: true,
                    previewDetails: true,
                    slaBlock: slaBlockCfg,
                    slaTheme: slaBlockCfg && slaBlockCfg.theme,
                    detailsHtml: '',
                    commentsHtml: '',
                    bodyHtml: ''
                });
            }
            return window.PortalForm.renderHome({
                portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                projects: projects
            });
        }

        function renderCanvas() {
            var host = document.getElementById('pd-canvas');
            if (!host) {
                return;
            }
            host.innerHTML = previewHtml();
            if (layout && layout._requestRegionsDirty) {
                delete layout._requestRegionsDirty;
                dirty = true;
                setStatus(layout._layoutNote || 'Макет страницы заявки обновлён. Сохраните.');
                delete layout._layoutNote;
                renderSide();
            }
            var board = host.querySelector('.pf-free-board');
            if (board && snapEnabled()) {
                board.classList.add('pd-grid-on');
                board.style.setProperty('--pd-grid', gridSize() + 'px');
                var overlay = document.createElement('div');
                overlay.className = 'pd-grid-overlay';
                overlay.setAttribute('aria-hidden', 'true');
                board.insertBefore(overlay, board.firstChild);
            }
            if (board && !previewMode) {
                board.insertAdjacentHTML('beforeend',
                    '<i class="pd-board-resize" data-board-resize="e" title="Ширина холста"></i>'
                    + '<i class="pd-board-resize" data-board-resize="s" title="Высота холста"></i>'
                    + '<i class="pd-board-resize" data-board-resize="se" title="Размер холста"></i>');
            }
            if (!previewMode) {
                var layers = host.querySelectorAll('.pf-layer');
                var i;
                for (i = 0; i < layers.length; i++) {
                    var id = layers[i].getAttribute('data-el-id');
                    var layerEl = findEl(id);
                    layers[i].classList.add('pd-selectable');
                    if (layerEl && layerEl.locked) {
                        layers[i].classList.add('is-locked');
                    }
                    if (id === selectedId) {
                        layers[i].classList.add('is-selected');
                        if (!(layerEl && layerEl.locked)) {
                            layers[i].innerHTML += ''
                                + '<div class="pd-handles" data-handles="' + esc(id) + '">'
                                +   '<i data-handle="nw"></i><i data-handle="ne"></i>'
                                +   '<i data-handle="sw"></i><i data-handle="se"></i>'
                                + '</div>';
                        }
                    }
                }
            }
            updateHistoryButtons();
            // Never refit mid-drag — board rect changes make layers jump under the cursor.
            if (!drag) {
                setTimeout(function () {
                    if (!drag) fitBoardToContent();
                }, 0);
                setTimeout(function () {
                    if (!drag) fitBoardToContent();
                }, 50);
                scheduleLivePortal(false);
            }
        }

        function markLayerSelected(id) {
            var host = document.getElementById('pd-canvas');
            if (!host) {
                return;
            }
            var layers = host.querySelectorAll('.pf-layer');
            var i;
            for (i = 0; i < layers.length; i++) {
                var lid = layers[i].getAttribute('data-el-id');
                var handles = layers[i].querySelector('.pd-handles');
                if (handles) {
                    handles.parentNode.removeChild(handles);
                }
                layers[i].classList.toggle('is-selected', lid === id);
                if (lid === id) {
                    var layerEl = findEl(id);
                    if (layerEl && !layerEl.locked) {
                        layers[i].insertAdjacentHTML('beforeend', ''
                            + '<div class="pd-handles" data-handles="' + esc(id) + '">'
                            +   '<i data-handle="nw"></i><i data-handle="ne"></i>'
                            +   '<i data-handle="sw"></i><i data-handle="se"></i>'
                            + '</div>');
                    }
                }
            }
        }

        function fitBoardToContent() {
            if (drag) return;
            if (layout.autoBoardHeight === false) return;
            var canvas = document.getElementById('pd-canvas');
            if (window.PortalForm && window.PortalForm.ensureFreeformAutoFit) {
                window.PortalForm.ensureFreeformAutoFit(canvas || document);
            } else if (window.PortalForm && window.PortalForm.fitFreeformBoard) {
                window.PortalForm.fitFreeformBoard(canvas || document);
            }
            var board = document.querySelector('#pd-canvas .pf-free-board');
            if (!board) return;
            var need = parseInt(board.style.minHeight, 10) || 0;
            var els = elements();
            var i;
            for (i = 0; i < els.length; i++) {
                if (els[i].props && els[i].props.isBoard) {
                    els[i].h = need;
                    els[i].w = Number(layout.artboardWidth || 960);
                }
            }
        }

        function bindCanvas() {
            var wrap = document.getElementById('pd-canvas-wrap');
            if (window.PointerEvent) {
                wrap.addEventListener('pointerdown', onPointerDown);
            wrap.addEventListener('dblclick', onCanvasTextDblClick);
                window.addEventListener('pointermove', onPointerMove);
                window.addEventListener('pointerup', onPointerUp);
                window.addEventListener('pointercancel', onPointerUp);
            } else {
                wrap.addEventListener('mousedown', onPointerDown);
                wrap.addEventListener('dblclick', onCanvasTextDblClick);
                window.addEventListener('mousemove', onPointerMove);
                window.addEventListener('mouseup', onPointerUp);
            }
            window.addEventListener('blur', function () {
                if (drag) {
                    onPointerUp();
                }
            });
            window.addEventListener('keydown', function (evt) {
                var key = evt.key || '';
                var tag = (evt.target && evt.target.tagName || '').toLowerCase();
                var typing = tag === 'input' || tag === 'textarea' || tag === 'select'
                    || (evt.target && evt.target.isContentEditable);
                var mod = evt.metaKey || evt.ctrlKey;
                if (key === 'Escape') {
                    var openMenu = root.querySelector('.pd-more-menu:not([hidden]), .pd-add-menu:not([hidden])');
                    if (openMenu) {
                        evt.preventDefault();
                        closeDesignerMenus();
                        return;
                    }
                }
                if (key === 'Escape' && previewMode) {
                    evt.preventDefault();
                    togglePreviewMode();
                    return;
                }
                if (!typing && mod && (key === 'z' || key === 'Z')) {
                    evt.preventDefault();
                    if (evt.shiftKey) {
                        redoChange();
                    } else {
                        undoChange();
                    }
                    return;
                }
                if (!typing && mod && (key === 'y' || key === 'Y')) {
                    evt.preventDefault();
                    redoChange();
                    return;
                }
                if (previewMode) {
                    return;
                }
                if (key !== 'Delete' && key !== 'Backspace') {
                    return;
                }
                if (typing) {
                    return;
                }
                if (!selectedId) {
                    return;
                }
                evt.preventDefault();
                deleteElement(selectedId);
            });
        }

        function boardPoint(evt) {
            var board = document.querySelector('#pd-canvas .pf-free-board');
            if (!board) {
                return { x: 0, y: 0 };
            }
            var rect = board.getBoundingClientRect();
            return {
                x: (evt.clientX - rect.left) * (board.offsetWidth / Math.max(rect.width, 1)),
                y: (evt.clientY - rect.top) * (board.offsetHeight / Math.max(rect.height, 1))
            };
        }

        function canvasEditNode(target) {
            if (!target || !target.closest) {
                return null;
            }
            return target.closest('[data-pd-edit], [data-psla-copy]');
        }

        function commitCanvasText(node, cancelled) {
            if (!node || node.getAttribute('data-editing') !== '1') {
                return;
            }
            node.removeAttribute('data-editing');
            var text = String(node.value != null && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA')
                ? node.value : (node.textContent || '')).replace(/^\s+|\s+$/g, '');
            if (!cancelled) {
                var slaKey = node.getAttribute('data-psla-copy');
                var propKey = node.getAttribute('data-pd-edit');
                beforeChange();
                if (slaKey) {
                    var block = ensureSlaLayoutObj();
                    if (slaKey === 'title') {
                        block.title = text || 'SLA';
                    } else if (slaKey === 'subtitle') {
                        block.subtitle = text;
                    } else {
                        block.bannerCopy = block.bannerCopy || {};
                        if (text) block.bannerCopy[slaKey] = text;
                        else if (block.bannerCopy[slaKey]) delete block.bannerCopy[slaKey];
                    }
                    slaUi.dirty = true;
                } else if (propKey) {
                    var layer = node.closest ? node.closest('.pf-layer') : null;
                    var el = layer ? findEl(layer.getAttribute('data-el-id')) : null;
                    if (el) {
                        el.props = el.props || {};
                        if (propKey === 'buttonText') {
                            el.props.buttonText = text || 'Отправить';
                        } else if (propKey === 'logoText' || propKey === 'logoAccent') {
                            el.props[propKey] = text;
                            if (propKey === 'logoText') {
                                portal.logoText = text;
                                var portalLogo = document.getElementById('pf-logo-text');
                                if (portalLogo) portalLogo.value = text;
                            }
                            if (propKey === 'logoAccent') {
                                portal.logoAccent = text;
                                var portalAccent = document.getElementById('pf-logo-accent');
                                if (portalAccent) portalAccent.value = text;
                            }
                        } else {
                            el.props[propKey] = text;
                        }
                        if (propKey === 'text' && el.type === 'heading' && pageId === 'home') {
                            portal.homeTitle = text;
                        }
                        if (propKey === 'text' && el.type === 'text' && pageId === 'home') {
                            portal.homeSubtitle = text;
                        }
                        if (propKey === 'text' && el.type === 'navButton' && el.props.navKey === 'home') {
                            portal.navProjects = text;
                        }
                        if (propKey === 'text' && el.type === 'navButton' && el.props.navKey === 'requests') {
                            portal.navRequests = text;
                        }
                        var mirror = document.getElementById(propKey === 'text' ? 'el-text'
                            : (propKey === 'logoText' ? 'el-logo-text'
                                : (propKey === 'logoAccent' ? 'el-logo-accent' : '')));
                        if (mirror && selectedId === el.id) mirror.value = el.props[propKey] || '';
                    }
                }
                dirty = true;
                setStatus('Текст изменён. Сохраните макет.');
                endHistoryBatch();
            }
            renderCanvas();
        }

        function onCanvasTextDblClick(evt) {
            if (previewMode) {
                return;
            }
            var node = canvasEditNode(evt.target);
            var wrap = document.getElementById('pd-canvas-wrap');
            if (!node || !wrap || !wrap.contains(node) || node.getAttribute('data-editing') === '1') {
                return;
            }
            evt.preventDefault();
            evt.stopPropagation();
            drag = null;
            node.setAttribute('data-editing', '1');
            var field = node.tagName === 'INPUT' || node.tagName === 'TEXTAREA';
            if (field) {
                node.disabled = false;
                node.readOnly = false;
                if (!node.value && node.getAttribute('placeholder')) {
                    node.value = node.getAttribute('placeholder');
                }
            } else {
                node.setAttribute('contenteditable', 'true');
                if (node.className.indexOf('is-editing') < 0) {
                    node.className += (node.className ? ' ' : '') + 'is-editing';
                }
            }
            node.focus();
            if (!field && window.getSelection && document.createRange) {
                var range = document.createRange();
                range.selectNodeContents(node);
                var sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
            } else if (field && node.select) {
                node.select();
            }
            node.addEventListener('blur', function () {
                commitCanvasText(node, false);
            });
            node.addEventListener('keydown', function (keyEvt) {
                var key = keyEvt.key || '';
                if (key === 'Enter' && node.tagName !== 'TEXTAREA') {
                    keyEvt.preventDefault();
                    node.blur();
                } else if (key === 'Escape') {
                    keyEvt.preventDefault();
                    commitCanvasText(node, true);
                }
            });
        }

        function onPointerDown(evt) {
            if (previewMode) {
                return;
            }
            var editing = evt.target && evt.target.closest
                ? evt.target.closest('[data-editing="1"]') : null;
            if (editing) {
                return;
            }
            // Ignore non-primary buttons.
            if (evt.button != null && evt.button !== 0) {
                return;
            }
            var boardGrip = evt.target.closest ? evt.target.closest('[data-board-resize]') : null;
            if (boardGrip) {
                evt.preventDefault();
                beforeChange();
                dragMoved = false;
                drag = {
                    mode: 'board',
                    handle: boardGrip.getAttribute('data-board-resize') || 'se',
                    startX: evt.clientX,
                    startY: evt.clientY,
                    origW: Number(layout.artboardWidth) || 960,
                    origH: Number(layout.artboardHeight) || 900,
                    pointerId: evt.pointerId
                };
                if (boardGrip.setPointerCapture && evt.pointerId != null) {
                    try {
                        boardGrip.setPointerCapture(evt.pointerId);
                    } catch (capErr) {}
                }
                return;
            }
            var handle = evt.target.getAttribute && evt.target.getAttribute('data-handle');
            if (!handle && evt.target.closest) {
                var handleHost = evt.target.closest('[data-handle]');
                if (handleHost) {
                    handle = handleHost.getAttribute('data-handle');
                }
            }
            var layer = evt.target.closest ? evt.target.closest('.pf-layer') : null;
            if (!layer) {
                selectElement(null);
                return;
            }
            var id = layer.getAttribute('data-el-id');
            var el = findEl(id);
            if (!el) {
                return;
            }
            var copyHit = canvasEditNode(evt.target);
            if (copyHit && layer.contains(copyHit)) {
                selectedId = id;
                propsMode = 'block';
                inspOpen.content = true;
                markLayerSelected(id);
                renderInspector();
                renderSide();
                return;
            }
            evt.preventDefault();
            selectedId = id;
            propsMode = 'block';
            inspOpen.content = true;
            inspOpen.look = false;
            inspOpen.type = true;
            if (el.type === 'slaBlock' && !slaUi.layout && !slaUi.loading) {
                loadSlaConfig();
            }
            // Locked layers can still be selected (and deleted) — just not dragged.
            dragMoved = false;
            // Do NOT rebuild the canvas here: destroying the board mid-gesture
            // changes getBoundingClientRect and makes the layer jump / stick.
            markLayerSelected(id);
            renderInspector();
            renderSide();
            if (!el.locked) {
                beforeChange();
                var pt = boardPoint(evt);
                drag = {
                    id: id,
                    mode: handle ? 'resize' : 'move',
                    handle: handle || '',
                    startX: pt.x,
                    startY: pt.y,
                    origX: Number(el.x) || 0,
                    origY: Number(el.y) || 0,
                    origW: Number(el.w) || 40,
                    origH: Number(el.h) || 40,
                    pointerId: evt.pointerId
                };
                if (evt.target && evt.target.setPointerCapture && evt.pointerId != null) {
                    try {
                        evt.target.setPointerCapture(evt.pointerId);
                    } catch (capErr) {}
                }
            } else {
                drag = null;
            }
        }

        function onPointerMove(evt) {
            if (!drag) {
                return;
            }
            // Lost mouseup (left window / another button): stop sticking to the cursor.
            if (evt.buttons != null && (evt.buttons & 1) === 0) {
                onPointerUp(evt);
                return;
            }
            if (drag.mode === 'board') {
                if (Math.abs(evt.clientX - drag.startX) > 1 || Math.abs(evt.clientY - drag.startY) > 1) {
                    dragMoved = true;
                }
                var handleKey = drag.handle || '';
                if (handleKey.indexOf('e') >= 0) {
                    layout.artboardWidth = Math.max(480, Math.min(2400,
                        snapValue(drag.origW + (evt.clientX - drag.startX))));
                }
                if (handleKey.indexOf('s') >= 0) {
                    layout.artboardHeight = Math.max(400, Math.min(5000,
                        snapValue(drag.origH + (evt.clientY - drag.startY))));
                    layout.autoBoardHeight = false;
                }
                var boardNode = document.querySelector('#pd-canvas .pf-free-board');
                if (boardNode) {
                    boardNode.style.width = layout.artboardWidth + 'px';
                    boardNode.style.maxWidth = layout.artboardWidth + 'px';
                    if (handleKey.indexOf('s') >= 0) {
                        boardNode.style.minHeight = layout.artboardHeight + 'px';
                    }
                }
                syncBoardSizeInputs();
                setStatus('Холст ' + layout.artboardWidth + ' × ' + layout.artboardHeight + ' px');
                return;
            }
            var el = findEl(drag.id);
            if (!el) {
                drag = null;
                return;
            }
            var pt = boardPoint(evt);
            var dx = pt.x - drag.startX;
            var dy = pt.y - drag.startY;
            if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
                dragMoved = true;
            }
            var boardLimit = Number(layout.artboardWidth || 960) || 960;
            var limitScale = layout.uiScale != null ? Number(layout.uiScale) : 1;
            if (!isNaN(limitScale) && limitScale > 0 && limitScale < 0.999) {
                if (limitScale < 0.5) limitScale = 0.5;
                boardLimit = Math.round(boardLimit / limitScale);
            }
            var contentScale = 1;
            if (el.props && el.props.contentScale != null && el.props.contentScale !== '') {
                contentScale = Number(el.props.contentScale);
            }
            if (isNaN(contentScale) || contentScale <= 0 || contentScale > 1) {
                contentScale = 1;
            }
            if (contentScale < 0.4) {
                contentScale = 0.4;
            }
            if (drag.mode === 'move') {
                var movedW = Number(el.w) || 40;
                var visualMoved = movedW * contentScale;
                if (visualMoved > boardLimit) {
                    movedW = Math.max(40, boardLimit / contentScale);
                    visualMoved = movedW * contentScale;
                }
                el.x = Math.max(0, Math.min(Math.max(0, boardLimit - visualMoved), snapValue(drag.origX + dx)));
                el.y = Math.max(0, snapValue(drag.origY + dy));
                el.w = movedW;
            } else {
                var rdx = dx / contentScale;
                var rdy = dy / contentScale;
                var w = drag.origW;
                var h = drag.origH;
                var x = drag.origX;
                var y = drag.origY;
                if (drag.handle.indexOf('e') >= 0) {
                    w = Math.max(40, snapValue(drag.origW + rdx));
                }
                if (drag.handle.indexOf('s') >= 0) {
                    h = Math.max(24, snapValue(drag.origH + rdy));
                }
                if (drag.handle.indexOf('w') >= 0) {
                    w = Math.max(40, snapValue(drag.origW - rdx));
                    x = drag.origX + (drag.origW - w);
                }
                if (drag.handle.indexOf('n') >= 0) {
                    h = Math.max(24, snapValue(drag.origH - rdy));
                    y = drag.origY + (drag.origH - h);
                }
                el.x = Math.max(0, snapValue(x));
                el.y = Math.max(0, snapValue(y));
                el.w = snapValue(w);
                el.h = snapValue(h);
                var visualW = el.w * contentScale;
                if (visualW > boardLimit) {
                    el.w = Math.max(40, boardLimit / contentScale);
                    visualW = el.w * contentScale;
                }
                if (el.x + visualW > boardLimit) el.x = Math.max(0, boardLimit - visualW);
            }
            dirty = true;
            var node = document.querySelector('.pf-layer[data-el-id="' + drag.id + '"]');
            if (node) {
                node.style.left = el.x + 'px';
                node.style.top = el.y + 'px';
                node.style.width = el.w + 'px';
                if (node.getAttribute('data-auto-height') === '1' && drag.mode === 'move') {
                    // Keep auto-height layers from collapsing under an inline height.
                    node.style.height = 'auto';
                    node.style.minHeight = el.h + 'px';
                } else {
                    node.style.height = el.h + 'px';
                }
            }
            var ix = document.getElementById('el-x');
            if (ix) {
                document.getElementById('el-x').value = el.x;
                document.getElementById('el-y').value = el.y;
                document.getElementById('el-w').value = el.w;
                document.getElementById('el-h').value = el.h;
            }
        }

        function onPointerUp(evt) {
            if (drag) {
                var wasBoard = drag.mode === 'board';
                if (evt && evt.target && evt.target.releasePointerCapture && drag.pointerId != null) {
                    try {
                        if (evt.target.hasPointerCapture
                                && evt.target.hasPointerCapture(drag.pointerId)) {
                            evt.target.releasePointerCapture(drag.pointerId);
                        }
                    } catch (relErr) {}
                }
                if (!dragMoved && undoStack.length) {
                    // Click-select without move — drop unused history snapshot.
                    undoStack.pop();
                    historyBatch = false;
                    updateHistoryButtons();
                } else {
                    setStatus('Есть несохранённые изменения');
                    endHistoryBatch();
                }
                drag = null;
                dragMoved = false;
                if (wasBoard) {
                    if (window.PortalForm && window.PortalForm.clampLayoutToArtboard) {
                        window.PortalForm.clampLayoutToArtboard(layout);
                    }
                    hydrateBoardSettings();
                    syncBoardSizeInputs();
                    renderCanvas();
                    renderInspector();
                    return;
                }
                fitBoardToContent();
                renderInspector();
                return;
            }
            drag = null;
            dragMoved = false;
        }



        function sectionTabsHtml(items, current, attr) {
            var html = '<div class="pd-section-tabs">';
            var i;
            for (i = 0; i < items.length; i++) {
                html += '<button type="button" data-' + attr + '="' + esc(items[i].id) + '"'
                    + (items[i].id === current ? ' class="is-on"' : '') + '>'
                    + esc(items[i].label) + '</button>';
            }
            return html + '</div>';
        }

        function sectionPanel(id, current, body) {
            return '<div class="pd-section" data-section-panel="' + esc(id) + '"'
                + (id === current ? '' : ' hidden') + '>' + body + '</div>';
        }

        function propsTabsHtml() {
            var hasBlock = !!selectedId;
            return ''
                + '<div class="pd-props-tabs">'
                +   '<button type="button" data-props-mode="portal"'
                +     (propsMode === 'portal' ? ' class="is-on"' : '') + '>Портал</button>'
                +   '<button type="button" data-props-mode="block"'
                +     (propsMode === 'block' ? ' class="is-on"' : '')
                +     (hasBlock ? '' : ' disabled') + '>Блок</button>'
                + '</div>';
        }

        function renderPortalInspector(host) {
            var portalSections = [
                { id: 'canvas', label: 'Холст' },
                { id: 'brand', label: 'Тема' },
                { id: 'sla', label: 'SLA' },
                { id: 'portals', label: 'Порталы' }
            ];
            host.innerHTML = ''
                + propsTabsHtml()
                + '<div class="pd-insp-head">'
                +   '<div class="pd-insp-type">Страница</div>'
                +   '<div class="pd-insp-title">Портал</div>'
                + '</div>'
                + sectionTabsHtml(portalSections, portalSection, 'portal-section')
                + '<div class="pd-props-scroll">'
                +   sectionPanel('brand', portalSection, buildBrandPropsHtml())
                +   sectionPanel('canvas', portalSection, buildCanvasPropsHtml())
                +   sectionPanel('sla', portalSection, buildSlaSideHtml())
                +   sectionPanel('portals', portalSection, buildPortalsOrderHtml())
                + '</div>';
            host.onclick = function (evt) {
                var modeBtn = evt.target.closest ? evt.target.closest('[data-props-mode]') : null;
                if (modeBtn && !modeBtn.disabled) {
                    propsMode = modeBtn.getAttribute('data-props-mode') || 'portal';
                    renderInspector();
                    return;
                }
                var portalTab = evt.target.closest ? evt.target.closest('[data-portal-section]') : null;
                if (portalTab) {
                    portalSection = portalTab.getAttribute('data-portal-section') || 'brand';
                    renderInspector();
                    return;
                }
                var tog = evt.target.closest ? evt.target.closest('[data-acc-toggle]') : null;
                if (tog) {
                    var aid = tog.getAttribute('data-acc-toggle');
                    portalOpen[aid] = !portalOpen[aid];
                    renderInspector();
                    return;
                }
                var moveBtn = evt.target.closest ? evt.target.closest('[data-portal-move]') : null;
                if (moveBtn) {
                    evt.preventDefault();
                    movePortalOrder(moveBtn.getAttribute('data-portal-id'),
                        Number(moveBtn.getAttribute('data-portal-move')) || 0);
                }
            };
            bindPortalPropControls(host);
        }

        function renderInspector() {
            var host = document.getElementById('pd-inspector');
            if (previewMode) {
                host.innerHTML = '<div class="pd-empty-insp" style="padding:0.85rem">'
                    + 'Превью: свойства скрыты. Смотрите страницу как на портале.</div>';
                return;
            }
            if (!selectedId) {
                propsMode = 'portal';
            }
            if (propsMode !== 'block' || !selectedId) {
                renderPortalInspector(host);
                return;
            }
            var el = findEl(selectedId);
            if (!el) {
                propsMode = 'portal';
                renderPortalInspector(host);
                return;
            }
            var p = el.props || (el.props = {});
            var isList = el.type === 'projectList' || el.type === 'typeList';
            var isReqTable = el.type === 'requestList';
            var isReqCtrl = el.type === 'reqFilterStatus' || el.type === 'reqFilterScope'
                || el.type === 'reqFilterType' || el.type === 'reqSearch' || el.type === 'homeSearch';
            var isBtn = el.type === 'button' || el.type === 'navButton';
            var isPart = window.PortalForm && window.PortalForm.isRequestPart
                && window.PortalForm.isRequestPart(el.type);
            var isPagePart = window.PortalForm && window.PortalForm.isPagePart
                && window.PortalForm.isPagePart(el.type);
            var isTextual = el.type === 'heading' || el.type === 'text' || isBtn || el.type === 'panel'
                || el.type === 'reqSearch' || el.type === 'homeSearch'
                || (isPart && el.type !== 'reqCommentSend' && el.type !== 'reqCommentAttach')
                || (isPagePart && el.type !== 'profileAvatar' && el.type !== 'createSubmit');
            var showMedia = el.type === 'image' || el.type === 'brand' || el.type === 'button';
            var typeLabels = {
                button: 'Кнопка', navButton: 'Кнопка меню', heading: 'Заголовок', text: 'Текст',
                panel: 'Панель', brand: 'Бренд', image: 'Картинка', projectList: 'Список порталов',
                typeList: 'Типы запросов', requestList: 'Таблица заявок', createForm: 'Форма',
                profileCard: 'Профиль', requestBody: 'Детали заявки',
                requestComments: 'Комментарии', homeSearch: 'Поиск проектов',
                slaBlock: 'SLA',
                reqDescription: 'Описание', reqAssignee: 'Исполнитель',
                reqParticipants: 'Участники', reqAttachments: 'Вложения',
                reqFields: 'Поля заявки', reqAssets: 'Активы',
                reqCommentList: 'Комментарий', reqCommentCompose: 'Добавление комментария',
                reqCommentInput: 'Поле комментария', reqCommentSend: 'Кнопка отправки',
                reqCommentAttach: 'Скрепка',
                profileAvatar: 'Аватар', profileName: 'Имя', profileEmail: 'Почта',
                profileLogin: 'Логин', createSubmit: 'Кнопка заявки', createCancel: 'Отмена',
                reqFilterStatus: 'Фильтр статуса', reqFilterScope: 'Фильтр связи',
                reqFilterType: 'Фильтр типа', reqSearch: 'Поиск заявок'
            };

            var contentBody = ''
                + field('Название', '<input class="pd-input" id="el-name" value="' + esc(el.name || '') + '"/>')
                + '<p class="pd-hint">Положение и размер — на холсте (перетащить / уголки).</p>'
                + '<input type="hidden" id="el-x" value="' + esc(el.x) + '"/>'
                + '<input type="hidden" id="el-y" value="' + esc(el.y) + '"/>'
                + '<input type="hidden" id="el-w" value="' + esc(el.w) + '"/>'
                + '<input type="hidden" id="el-h" value="' + esc(el.h) + '"/>';

            var fs = p.fontSize != null ? p.fontSize : 16;
            var fw = p.fontWeight != null ? p.fontWeight : 700;
            if (isTextual || el.type === 'navButton') {
                contentBody += '<p class="pd-hint">Текст меняется двойным кликом по надписи на холсте.</p>'
                    + '<input type="hidden" id="el-text" value="' + esc(p.text || '') + '"/>'
                    + visualNumber('Размер текста', 'el-fs', 10, 48, fs, 'px', [
                        { v: 12, label: 'Мелкий' },
                        { v: 14, label: 'Обычный' },
                        { v: 18, label: 'Крупный' },
                        { v: 28, label: 'Заголовок' }
                    ])
                    + segField('Начертание', 'el-fw', [
                        { v: 400, label: 'Обычный' },
                        { v: 500, label: 'Средний' },
                        { v: 600, label: 'Полужирный' },
                        { v: 700, label: 'Жирный' }
                    ], fw)
                    + field('Шрифт', '<select class="pd-input" id="el-ff">'
                        + opt('Montserrat', p.fontFamily || portal.fontFamily || 'Montserrat', 'Montserrat')
                        + opt('Manrope', p.fontFamily, 'Manrope')
                        + opt('PT Sans', p.fontFamily, 'PT Sans')
                        + opt('Georgia', p.fontFamily, 'Georgia')
                        + '</select>')
                    + colorField('Цвет текста', 'el-color', p.color || '#0f172a', '#0f172a')
                    + segField('Выравнивание', 'el-align', [
                        { v: 'left', label: 'Слева' },
                        { v: 'center', label: 'Центр' },
                        { v: 'right', label: 'Справа' }
                    ], p.align || 'left');
            } else {
                contentBody += '<input type="hidden" id="el-text" value="' + esc(p.text || '') + '"/>'
                    + '<input type="hidden" id="el-fs" value="' + esc(fs) + '"/>'
                    + '<input type="hidden" id="el-fw" value="' + esc(fw) + '"/>'
                    + '<input type="hidden" id="el-ff" value="'
                    + esc(p.fontFamily || portal.fontFamily || 'Montserrat') + '"/>'
                    + '<input type="hidden" id="el-color" value="' + esc(p.color || '#0f172a') + '"/>'
                    + '<input type="hidden" id="el-align" value="' + esc(p.align || 'left') + '"/>';
            }

            if (el.type === 'brand') {
                var brandText = Object.prototype.hasOwnProperty.call(p, 'logoText')
                    ? p.logoText
                    : (portal.logoText || '');
                var brandAccent = Object.prototype.hasOwnProperty.call(p, 'logoAccent')
                    ? p.logoAccent
                    : (portal.logoAccent || '');
                var brandColor = p.color || '#0f172a';
                var brandAccentColor = p.accentColor || p.accentFrom || portal.accentFrom || '#0047BB';
                var brandAccentTo = p.accentTo || portal.accentTo || brandAccentColor;
                var brandFs = p.fontSize != null ? p.fontSize : 18;
                contentBody += ''
                    + '<p class="pd-hint">Название и акцент — двойной клик по тексту бренда на холсте.</p>'
                    + '<input type="hidden" id="el-logo-text" value="' + esc(brandText) + '"/>'
                    + '<input type="hidden" id="el-logo-accent" value="' + esc(brandAccent) + '"/>'
                    + colorField('Цвет текста', 'el-brand-color', brandColor, '#0f172a')
                    + '<div class="pd-row pd-row-2">'
                    +   colorField('Цвет акцента', 'el-brand-accent', brandAccentColor, '#0047BB')
                    +   colorField('Акцент до', 'el-brand-accent-to', brandAccentTo, '#0097D2')
                    + '</div>'
                    + visualNumber('Размер текста', 'el-brand-fs', 12, 36, brandFs, 'px', [
                        { v: 14, label: 'Мелкий' },
                        { v: 18, label: 'Обычный' },
                        { v: 22, label: 'Крупный' },
                        { v: 28, label: 'Заголовок' }
                    ])
                    + '<p class="pd-hint">Логотип-картинку можно загрузить ниже или во вкладке «Портал» → «Бренд и тема».</p>';
            }

            if (el.type === 'slaBlock') {
                contentBody += '<p class="pd-hint">Размер и место — на холсте. Вид SLA — на вкладке «SLA».</p>';
            }

            var radiusDefault = defaultRadiusFor(el);
            var radiusVal = p.borderRadius != null ? p.borderRadius : radiusDefault;
            var padVal = p.padding != null ? p.padding : (isBtn || el.type === 'panel' ? 8 : 0);
            var borderParts = parseBorderParts(p);
            var bgVal = p.background || '';
            var bgColorVal = /^#[0-9a-fA-F]{6}$/.test(bgVal) ? bgVal : '#ffffff';
            var opacityPct = 100;
            if (p.opacity != null && p.opacity !== '') {
                var opN = Number(p.opacity);
                if (!isNaN(opN)) {
                    opacityPct = opN > 1 ? Math.round(opN) : Math.round(opN * 100);
                }
            }
            if (opacityPct < 0) opacityPct = 0;
            if (opacityPct > 100) opacityPct = 100;
            var bgAlphaPct = p.bgAlpha != null && p.bgAlpha !== '' ? Number(p.bgAlpha) : 100;
            if (isNaN(bgAlphaPct)) bgAlphaPct = 100;
            if (bgAlphaPct < 0) bgAlphaPct = 0;
            if (bgAlphaPct > 100) bgAlphaPct = 100;
            var contentScalePct = 100;
            if (p.contentScale != null && p.contentScale !== '') {
                contentScalePct = Math.round(Number(p.contentScale) * 100);
            }
            if (isNaN(contentScalePct)) contentScalePct = 100;
            if (contentScalePct < 40) contentScalePct = 40;
            if (contentScalePct > 100) contentScalePct = 100;
            var contentScaleControl = visualNumber('Масштаб блока', 'el-content-scale', 40, 100, contentScalePct, '%', [
                { v: 100, label: '100%' },
                { v: 80, label: '80%' },
                { v: 70, label: '70%' },
                { v: 50, label: '50%' }
            ]);
            var radiusControl = visualNumber(isBtn ? 'Скругление кнопки' : 'Скругление блока', 'el-radius', 0, 48, radiusVal, 'px', [
                        { v: 0, label: 'Прямой', range: 0 },
                        { v: 8, label: 'Мягкий', range: 8 },
                        { v: 16, label: 'Круглый', range: 16 },
                        { v: 28, label: 'Сильнее', range: 28 },
                        { v: 999, label: 'Капсула', range: 48 }
                    ]);
            var shapeBody = ''
                + sliderField('Отступ внутри', 'el-pad', 0, 40, padVal, 'px')
                + field('Стекло',
                    presetRow('el-glass', [
                        { v: 'off', label: 'Выкл' },
                        { v: 'soft', label: 'Мягкое' },
                        { v: 'strong', label: 'Сильное' }
                    ], p.glassPreset || 'off')
                    + '<input type="hidden" id="el-glass" value="' + esc(p.glassPreset || 'off') + '"/>'
                    + '<input type="hidden" id="el-blur" value="' + esc(p.blur != null ? p.blur : 0) + '"/>');
            var fillBody = ''
                + colorField('Фон', 'el-bg', bgVal || bgColorVal, bgColorVal)
                + '<input type="hidden" id="el-bg-color" value="' + esc(bgColorVal) + '"/>'
                + sliderField('Прозрачность фона', 'el-bg-alpha', 0, 100, bgAlphaPct, '%')
                + sliderField('Прозрачность блока', 'el-opacity', 0, 100, opacityPct, '%')
                + '<label class="pd-check"><input type="checkbox" id="el-grad"'
                    + (p.useGradient ? ' checked' : '') + '/> Градиент</label>'
                + '<div class="pd-row pd-row-2">'
                +   colorField('От', 'el-gfrom', p.gradientFrom || portal.accentFrom || '#0047BB', '#0047BB')
                +   colorField('До', 'el-gto', p.gradientTo || portal.accentTo || '#0097D2', '#0097D2')
                + '</div>'
                + sliderField('Угол', 'el-gangle', 0, 360,
                    p.gradientAngle != null ? p.gradientAngle : 135, '°');
            var lineBody = ''
                + visualNumber('Обводка', 'el-bw', 0, 8, borderParts.width, 'px', [
                    { v: 0, label: 'Нет' },
                    { v: 1, label: 'Тонкая' },
                    { v: 2, label: 'Обычная' },
                    { v: 4, label: 'Толстая' }
                ])
                + colorField('Цвет обводки', 'el-bc', borderParts.color || '#e2e8f0', '#e2e8f0')
                + '<input type="hidden" id="el-bs" value="' + esc(borderParts.style || 'solid') + '"/>'
                + field('Тень',
                    presetRow('el-shadow', [
                        { v: '', label: 'Нет' },
                        { v: '0 4px 12px rgba(15,23,42,.08)', label: 'Лёгкая' },
                        { v: '0 8px 16px rgba(15,23,42,.12)', label: 'Средняя' },
                        { v: '0 12px 24px rgba(15,23,42,.16)', label: 'Сильная' }
                    ], p.boxShadow || '')
                    + '<input type="hidden" id="el-shadow" value="' + esc(p.boxShadow || '') + '"/>');

            var extraBody = '';
            var linkable = isBtn || el.type === 'navButton' || el.type === 'brand'
                || el.type === 'image' || el.type === 'heading' || el.type === 'text'
                || el.type === 'panel';
            if (linkable) {
                contentBody += field('Ссылка',
                    '<input class="pd-input" id="el-href" placeholder="#/requests" value="'
                    + esc(p.href || (el.type === 'brand' ? '#/' : '')) + '"/>');
            } else {
                contentBody += '<input type="hidden" id="el-href" value="' + esc(p.href || '') + '"/>';
            }
            if (el.type === 'navButton') {
                extraBody += ''
                    + field('Пункт меню', '<select class="pd-input" id="el-navkey">'
                        + '<option value="home"' + sel(p.navKey, 'home') + '>Проекты</option>'
                        + '<option value="requests"' + sel(p.navKey, 'requests') + '>Мои заявки</option>'
                        + '<option value="profile"' + sel(p.navKey, 'profile') + '>Профиль</option>'
                        + '</select>')
                    + (p.navKey === 'profile'
                        ? '<label class="pd-check"><input type="checkbox" id="el-show-label"'
                            + (p.showLabel === true ? ' checked' : '') + '/> ФИО рядом с аватаром</label>'
                        : '<input type="hidden" id="el-show-label" value=""/>')
                    + colorField('Цвет в покое', 'el-inact-bg', p.inactiveBackground || '#eef2f7', '#eef2f7')
                    + colorField('Текст в покое', 'el-inact-color', p.inactiveColor || '#334155', '#334155')
                    + '<label class="pd-check"><input type="checkbox" id="el-act-grad"'
                        + (p.activeUseGradient !== false ? ' checked' : '') + '/> Подсветка градиентом</label>'
                    + colorField('Цвет подсветки', 'el-act-bg', p.activeBackground || '', '#0047BB')
                    + colorField('Текст подсветки', 'el-act-color', p.activeColor || '#ffffff', '#ffffff');
            }
            if (showMedia || el.type === 'image') {
                extraBody += field('Картинка', '<input class="pd-input pd-file" type="file" id="el-file" accept="image/*"/>')
                    + '<input type="hidden" id="el-src" value="' + esc(p.src || '') + '"/>';
            } else {
                extraBody += '<input type="hidden" id="el-src" value="' + esc(p.src || '') + '"/>'
                    + '<input type="file" id="el-file" accept="image/*" style="display:none"/>';
            }
            if (el.type === 'projectList') {
                var map = p.iconMap || {};
                var portals = sampleProjects();
                var iconRows = '';
                var pi;
                for (pi = 0; pi < portals.length; pi++) {
                    var pr = portals[pi] || {};
                    var pid = String(pr.id);
                    var key = 'desk:' + pid;
                    var cur = map[key] || map[pid] || '';
                    var title = pr.projectName || pr.name || ('Проект ' + pid);
                    iconRows += '<div class="pd-icon-row" data-desk-id="' + esc(pid) + '">'
                        + '<div class="pd-icon-row-head">'
                        +   (cur ? '<img class="pd-icon-preview" src="' + esc(cur) + '" alt=""/>'
                            : '<span class="pd-icon-preview pd-icon-empty">?</span>')
                        +   '<div class="pd-icon-row-meta"><strong>' + esc(title) + '</strong>'
                        +   '<span>' + esc(pr.projectKey || pid) + '</span></div>'
                        + '</div>'
                        + '<div class="pd-icon-row-actions">'
                        +   '<label class="aui-button pd-file-btn">Загрузить'
                        +     '<input type="file" class="pd-desk-icon-file" data-desk-id="'
                        +     esc(pid) + '" accept="image/*" hidden/></label>'
                        +   (cur ? '<button type="button" class="aui-button pd-desk-icon-clear" data-desk-id="'
                            + esc(pid) + '">Сбросить</button>' : '')
                        + '</div></div>';
                }
                extraBody += '<div class="pd-icon-map">'
                    + '<p class="pd-hint">Свои иконки проектов перекрывают логотип портала JSM.</p>'
                    + iconRows + '</div>';
            }
            if (el.type === 'typeList') {
                extraBody += ''
                    + segField('Вкладки групп', 'el-group-tabs', [
                        { v: 'side', label: 'Сбоку' },
                        { v: 'top', label: 'Сверху' },
                        { v: 'pills', label: 'Пилюли' },
                        { v: 'underline', label: 'Линия' },
                        { v: 'hidden', label: 'Скрыть' }
                    ], p.groupTabs || 'side')
                    + sliderField('Отступ вкладок', 'el-group-gap', 0, 24,
                        p.groupTabGap != null ? p.groupTabGap : 6, 'px')
                    + visualNumber('Скругление вкладок', 'el-group-radius', 0, 40,
                        p.groupTabRadius != null ? p.groupTabRadius
                            : ((p.groupTabs || 'side') === 'pills' ? 999 : 6), 'px', [
                            { v: 0, label: 'Прямой' },
                            { v: 8, label: 'Мягкий' },
                            { v: 16, label: 'Круглый' },
                            { v: 999, label: 'Капсула', range: 40 }
                        ])
                    + sliderField('Размер текста вкладки', 'el-group-fs', 10, 24,
                        p.groupTabFontSize != null ? p.groupTabFontSize : 14, 'px')
                    + colorField('Текст вкладки', 'el-group-color', p.groupTabColor || '#0052cc', '#0052cc')
                    + colorField('Фон вкладки', 'el-group-bg', p.groupTabBg || '', '#f4f5f7')
                    + colorField('Текст активной', 'el-group-act-color',
                        p.groupTabActiveColor || '#172b4d', '#172b4d')
                    + colorField('Фон активной', 'el-group-act-bg',
                        p.groupTabActiveBg || '', '#deebff')
                    + '<label class="pd-check"><input type="checkbox" id="el-group-act-grad"'
                        + (p.groupTabActiveUseGradient ? ' checked' : '')
                        + '/> Активная вкладка градиентом</label>'
                    + '<div class="pd-row pd-row-2">'
                    +   colorField('Градиент от', 'el-group-gfrom',
                        p.groupTabActiveGradientFrom || portal.accentFrom || '#0047BB', '#0047BB')
                    +   colorField('до', 'el-group-gto',
                        p.groupTabActiveGradientTo || portal.accentTo || '#0097D2', '#0097D2')
                    + '</div>';
            }
            if (isReqTable) {
                var colDefs = (window.PortalForm && window.PortalForm.REQ_COLUMN_DEFS)
                    || [
                        { id: 'type', label: 'Тип' },
                        { id: 'key', label: 'Ссылка' },
                        { id: 'summary', label: 'Сводка' },
                        { id: 'desk', label: 'Проект службы поддержки' },
                        { id: 'status', label: 'Статус' },
                        { id: 'reporter', label: 'Инициатор запроса' }
                    ];
                var activeCols = (window.PortalForm && window.PortalForm.resolveReqColumns)
                    ? window.PortalForm.resolveReqColumns(p)
                    : (p.columns && p.columns.length ? p.columns : ['type', 'key', 'summary', 'desk', 'status', 'reporter']);
                var activeMap = {};
                var aci;
                for (aci = 0; aci < activeCols.length; aci++) {
                    activeMap[activeCols[aci]] = true;
                }
                var colRows = '';
                for (aci = 0; aci < activeCols.length; aci++) {
                    var colId = activeCols[aci];
                    var defLabel = colId;
                    var di;
                    for (di = 0; di < colDefs.length; di++) {
                        if (colDefs[di].id === colId) {
                            defLabel = colDefs[di].label;
                            break;
                        }
                    }
                    var customLabel = (p.columnLabels && p.columnLabels[colId]) || '';
                    colRows += '<div class="pd-chrome-row" data-req-col="' + esc(colId) + '">'
                        + '<span>' + esc(defLabel) + '</span>'
                        + '<span class="pd-chrome-btns">'
                        +   '<button type="button" class="aui-button" data-req-col-move="-1" data-req-col="'
                        +     esc(colId) + '" title="Выше">↑</button>'
                        +   '<button type="button" class="aui-button" data-req-col-move="1" data-req-col="'
                        +     esc(colId) + '" title="Ниже">↓</button>'
                        +   '<button type="button" class="aui-button" data-req-col-hide="'
                        +     esc(colId) + '" title="Скрыть">×</button>'
                        + '</span></div>'
                        + '<div class="pd-field" style="margin:0 0 0.55rem">'
                        +   '<label>Подпись: ' + esc(defLabel) + '</label>'
                        +   '<input class="pd-input" data-req-col-label="' + esc(colId)
                        +     '" value="' + esc(customLabel) + '" placeholder="' + esc(defLabel) + '"/>'
                        + '</div>';
                }
                var hiddenOpts = '';
                for (di = 0; di < colDefs.length; di++) {
                    if (!activeMap[colDefs[di].id]) {
                        hiddenOpts += '<button type="button" class="aui-button" data-req-col-show="'
                            + esc(colDefs[di].id) + '" style="margin:0 0.25rem 0.25rem 0">+ '
                            + esc(colDefs[di].label) + '</button>';
                    }
                }
                extraBody += ''
                    + '<p class="pd-hint">Колонки таблицы «Мои заявки»: порядок, подписи, видимость.</p>'
                    + '<div class="pd-chrome-order" id="pd-req-cols">' + colRows + '</div>'
                    + (hiddenOpts
                        ? '<div style="margin:0.4rem 0 0.75rem">' + hiddenOpts + '</div>'
                        : '')
                    + segField('Плотность', 'el-req-density', [
                        { v: 'normal', label: 'Обычная' },
                        { v: 'compact', label: 'Компактная' }
                    ], p.density || 'normal')
                    + segField('Статус', 'el-req-status-style', [
                        { v: 'pill', label: 'Плашка' },
                        { v: 'text', label: 'Текст' }
                    ], p.statusStyle || 'pill')
                    + '<label class="pd-check"><input type="checkbox" id="el-req-footer"'
                        + (p.showFooter === false ? '' : ' checked') + '/> Показывать «1–N из N»</label>'
                    + colorField('Фон заголовка', 'el-req-th-bg', p.headerBg || '#ffffff', '#ffffff')
                    + colorField('Текст заголовка', 'el-req-th-color', p.headerColor || '#6b778c', '#6b778c')
                    + colorField('Наведение на строку', 'el-req-hover', p.rowHoverBg || '#f4f5f7', '#f4f5f7')
                    + colorField('Цвет текста строк', 'el-req-td-color', p.rowColor || '#172b4d', '#172b4d')
                    + colorField('Линии таблицы', 'el-req-border', p.borderColor || '#ebecf0', '#ebecf0')
                    + colorField('Цвет ссылки', 'el-req-link', p.linkColor || '#0052cc', '#0052cc')
                    + colorField('Фон плашки статуса', 'el-req-status-bg', p.statusBg || '#deebff', '#deebff')
                    + colorField('Текст плашки статуса', 'el-req-status-color',
                        p.statusColor || '#0747a6', '#0747a6')
                    + '<label class="pd-check"><input type="checkbox" id="el-auto"'
                        + (p.autoHeight === false ? '' : ' checked') + '/> Подстраивать высоту</label>'
                    + '<input type="hidden" id="el-layout" value="list"/>'
                    + '<input type="hidden" id="el-cols" value="2"/>'
                    + '<input type="hidden" id="el-gap" value="8"/>'
                    + '<input type="hidden" id="el-tile-radius" value="0"/>'
                    + '<input type="hidden" id="el-tile-bg" value=""/>'
                    + '<input type="hidden" id="el-tile-border" value=""/>';
            } else if (isList) {
                extraBody += ''
                    + segField('Вид списка', 'el-layout', [
                        { v: 'list', label: 'Список' },
                        { v: 'grid', label: 'Сетка' },
                        { v: 'cards', label: 'Карточки' }
                    ], p.layout || 'list')
                    + segField('Колонки', 'el-cols', [
                        { v: 1, label: '1' }, { v: 2, label: '2' }, { v: 3, label: '3' }, { v: 4, label: '4' }
                    ], p.columns || 2)
                    + sliderField('Расстояние между плитками', 'el-gap', 0, 32, p.tileGap != null ? p.tileGap : 10, 'px')
                    + visualNumber('Скругление плиток', 'el-tile-radius', 0, 40,
                        p.tileRadius != null ? p.tileRadius : 16, 'px', [
                            { v: 0, label: 'Прямой' },
                            { v: 8, label: 'Мягкий' },
                            { v: 16, label: 'Круглый' },
                            { v: 24, label: 'Очень круглый' }
                        ])
                    + colorField('Фон плитки', 'el-tile-bg', p.tileBg || '#ffffff', '#ffffff')
                    + sliderField('Прозрачность плитки', 'el-tile-bg-alpha', 0, 100,
                        p.tileBgAlpha != null ? p.tileBgAlpha : 100, '%')
                    + '<input type="hidden" id="el-tile-border" value="'
                    + esc(p.tileBorder || '1px solid #e2e8f0') + '"/>'
                    + '<label class="pd-check"><input type="checkbox" id="el-auto"'
                        + (p.autoHeight === false ? '' : ' checked') + '/> Подстраивать высоту</label>';
            } else if (el.type === 'requestBody') {
                extraBody += ''
                    + segField('Макет деталей', 'el-details-layout', [
                        { v: 'stack', label: 'Список' },
                        { v: 'columns', label: '3 колонки' }
                    ], p.detailsLayout === 'columns' ? 'columns' : 'stack')
                    + segField('Исполнитель', 'el-assignee-place', [
                        { v: 'details', label: 'В деталях' },
                        { v: 'block', label: 'Отдельный блок' }
                    ], layout.assigneePlace === 'details' ? 'details' : 'block')
                    + '<p class="pd-hint">Один вид за раз: строка в деталях или карточка на холсте.</p>'
                    + '<label class="pd-check"><input type="checkbox" id="el-show-people"'
                    + (p.showPeople === false ? '' : ' checked') + '/> Колонка участников</label>'
                    + '<label class="pd-check"><input type="checkbox" id="el-show-attachments"'
                    + (p.showAttachments === false ? '' : ' checked') + '/> Вложения под описанием</label>'
                    + '<label class="pd-check"><input type="checkbox" id="el-show-meta"'
                    + (p.showMeta === false ? '' : ' checked') + '/> Мета-поля (статус, тип…)</label>'
                    + '<p class="pd-hint">Заголовки колонок и роль — двойной клик по тексту на холсте.</p>'
                    + '<input type="hidden" id="el-desc-title" value="' + esc(p.descTitle || 'Описание') + '"/>'
                    + '<input type="hidden" id="el-assignee-title" value="' + esc(p.assigneeTitle || 'Исполнитель') + '"/>'
                    + '<input type="hidden" id="el-people-title" value="' + esc(p.peopleTitle || 'Участники') + '"/>'
                    + '<input type="hidden" id="el-assignee-role" value="' + esc(p.assigneeRole || '') + '"/>'
                    + colorField('Цвет разделителей', 'el-divider-color',
                        p.dividerColor || '#e2e8f0', '#e2e8f0')
                    + colorField('Цвет заголовков колонок', 'el-col-title-color',
                        p.columnTitleColor || '#0f172a', '#0f172a')
                    + '<label class="pd-check"><input type="checkbox" id="el-auto"'
                    + (p.autoHeight === false ? '' : ' checked') + '/> Подстраивать высоту</label>'
                    + '<input type="hidden" id="el-layout" value="list"/>'
                    + '<input type="hidden" id="el-cols" value="2"/>'
                    + '<input type="hidden" id="el-gap" value="8"/>'
                    + '<input type="hidden" id="el-tile-radius" value="0"/>'
                    + '<input type="hidden" id="el-tile-bg" value=""/>'
                    + '<input type="hidden" id="el-tile-bg-alpha" value="100"/>'
                    + '<input type="hidden" id="el-tile-border" value=""/>';
            } else if (el.type === 'createForm' || el.type === 'requestComments'
                    || el.type === 'reqCommentCompose') {
                var isComments = el.type === 'requestComments' || el.type === 'reqCommentCompose';
                extraBody += ''
                    + (isComments
                        ? (sliderField('Скругление пузыря', 'el-comment-radius', 0, 28,
                            p.commentRadius != null ? p.commentRadius : 14, 'px')
                            + colorField('Фон пузыря', 'el-comment-bg',
                                p.commentBg || '#f3f7f8', '#f3f7f8')
                            + sliderField('Отступ пузыря по X', 'el-comment-pad-x', 0, 28,
                                p.commentPadX != null ? p.commentPadX : 16, 'px')
                            + sliderField('Отступ пузыря по Y', 'el-comment-pad-y', 0, 28,
                                p.commentPadY != null ? p.commentPadY : 14, 'px'))
                        : (sliderField('Отступ между полями', 'el-field-gap', 4, 40,
                            p.fieldGap != null ? p.fieldGap : 16, 'px')
                            + colorField('Цвет подписи', 'el-label-color', p.labelColor || '#475569', '#475569')
                            + sliderField('Размер подписи', 'el-label-size', 11, 20,
                                p.labelSize != null ? p.labelSize : 13, 'px')))
                    + sliderField(isComments ? 'Скругление поля ввода' : 'Скругление полей',
                        'el-input-radius', 0, 28,
                        p.inputRadius != null ? p.inputRadius : 14, 'px')
                    + colorField(isComments ? 'Фон поля ввода' : 'Фон поля',
                        'el-input-bg', p.inputBg || '#f8fafc', '#f8fafc')
                    + colorField(isComments ? 'Обводка поля ввода' : 'Обводка поля',
                        'el-input-border', p.inputBorder || '#e2e8f0', '#e2e8f0')
                    + sliderField('Скругление кнопки', 'el-btn-radius', 0, 28,
                        p.buttonRadius != null ? p.buttonRadius : 14, 'px')
                    + colorField('Цвет кнопки', 'el-btn-bg',
                        p.buttonBg || portal.accentFrom || '#0047BB', portal.accentFrom || '#0047BB')
                    + colorField('Текст кнопки', 'el-btn-color', p.buttonColor || '#ffffff', '#ffffff')
                    + (isComments
                        ? (segField('Вложения', 'el-attach-style', [
                            { v: 'toolbar', label: 'Скрепка' },
                            { v: 'dropzone', label: 'Зона' }
                        ], p.attachStyle === 'dropzone' ? 'dropzone' : 'toolbar')
                            + segField('Кнопка отправки', 'el-btn-mode', [
                                { v: 'text', label: 'Текст' },
                                { v: 'icon', label: 'Иконка' },
                                { v: 'both', label: 'Оба' }
                            ], p.buttonMode || 'both')
                            + '<input type="hidden" id="el-btn-text" value="'
                                + esc(p.buttonText || 'Отправить') + '"/>'
                            + '<label class="pd-check"><input type="checkbox" id="el-btn-split"'
                            + (p.buttonSplit === false ? '' : ' checked')
                            + '/> Кнопка со стрелкой (split)</label>'
                            + (el.type === 'reqCommentCompose'
                                ? '<button type="button" class="pd-tool" id="el-compose-full">На ширину холста</button>'
                                : ''))
                        : '')
                    + '<label class="pd-check"><input type="checkbox" id="el-auto"'
                        + (p.autoHeight === false ? '' : ' checked') + '/> Подстраивать высоту</label>'
                    + '<input type="hidden" id="el-layout" value="list"/>'
                    + '<input type="hidden" id="el-cols" value="2"/>'
                    + '<input type="hidden" id="el-gap" value="8"/>'
                    + '<input type="hidden" id="el-tile-radius" value="0"/>'
                    + '<input type="hidden" id="el-tile-bg" value=""/>'
                    + '<input type="hidden" id="el-tile-bg-alpha" value="100"/>'
                    + '<input type="hidden" id="el-tile-border" value=""/>';
            } else if (el.type === 'slaBlock') {
                extraBody += buildSlaSideHtml()
                    + sliderField('Скругление карточек', 'el-sla-card-radius', 0, 48,
                        p.borderRadius != null ? p.borderRadius : (p.cardRadius != null ? p.cardRadius : 10), 'px')
                    + colorField('Фон карточки', 'el-sla-card-bg', p.cardBg || '#ffffff', '#ffffff')
                    + colorField('Обводка карточки', 'el-sla-card-border', p.cardBorder || '#DFE1E6', '#DFE1E6')
                    + colorField('В срок · обводка', 'el-sla-ok-border', p.okBorder || 'rgba(54,179,126,0.45)', '#36B37E')
                    + colorField('В срок · фон', 'el-sla-ok-bg', p.okBg || '#F4FFF9', '#F4FFF9')
                    + colorField('Просрочено · обводка', 'el-sla-bad-border', p.badBorder || 'rgba(255,86,48,0.45)', '#FF5630')
                    + colorField('Просрочено · фон', 'el-sla-bad-bg', p.badBg || '#FFF8F7', '#FFF8F7')
                    + '<input type="hidden" id="el-layout" value="list"/>'
                    + '<input type="hidden" id="el-cols" value="2"/>'
                    + '<input type="hidden" id="el-gap" value="8"/>'
                    + '<input type="hidden" id="el-tile-radius" value="0"/>'
                    + '<input type="hidden" id="el-tile-bg" value=""/>'
                    + '<input type="hidden" id="el-tile-bg-alpha" value="100"/>'
                    + '<input type="hidden" id="el-tile-border" value=""/>'
                    + '<input type="hidden" id="el-auto" value="1"/>';
            } else if (isPart || el.type === 'createSubmit') {
                if (isPart) {
                    extraBody += '<p class="pd-hint">Данные приходят из заявки. Здесь — как их показать.</p>';
                }
                if (el.type === 'reqAssignee') {
                    extraBody += segField('Где показывать', 'el-assignee-place', [
                        { v: 'details', label: 'В деталях' },
                        { v: 'block', label: 'Отдельный блок' }
                    ], layout.assigneePlace === 'details' ? 'details' : 'block')
                        + '<label class="pd-check"><input type="checkbox" id="el-show-email"'
                        + (p.showEmail === false ? '' : ' checked') + '/> Показывать почту</label>';
                }
                if (el.type === 'reqAssets') {
                    extraBody += segField('Вид карточки', 'el-asset-layout', [
                        { v: 'auto', label: 'Как в проекте' },
                        { v: 'fold', label: 'Сложенная' },
                        { v: 'row', label: 'Строка' },
                        { v: 'horizontal', label: 'Фото сверху' },
                        { v: 'side', label: 'Фото сбоку' },
                        { v: 'tile', label: 'Плитка' }
                    ], p.assetLayout || 'auto')
                        + '<p class="pd-hint">Пять видов из AssetsHub. «Как в проекте» берёт настройку портала проекта.</p>';
                }
                if (el.type === 'reqParticipants' || el.type === 'reqCommentInput') {
                    extraBody += '<input type="hidden" id="el-placeholder" value="'
                        + esc(p.placeholder || '') + '"/>';
                }
                if (el.type === 'reqFields') {
                    extraBody += '<label class="pd-check"><input type="checkbox" id="el-show-status"'
                        + (p.showStatus === false ? '' : ' checked') + '/> Статус</label>'
                        + '<label class="pd-check"><input type="checkbox" id="el-show-type"'
                        + (p.showType === false ? '' : ' checked') + '/> Тип</label>'
                        + '<label class="pd-check"><input type="checkbox" id="el-show-reporter"'
                        + (p.showReporter === false ? '' : ' checked') + '/> Автор</label>'
                        + '<label class="pd-check"><input type="checkbox" id="el-show-created"'
                        + (p.showCreated === false ? '' : ' checked') + '/> Дата</label>'
                        + '<label class="pd-check"><input type="checkbox" id="el-show-custom"'
                        + (p.showCustom === false ? '' : ' checked') + '/> Остальные поля</label>';
                }
                if (el.type === 'reqCommentList') {
                    extraBody += sliderField('Скругление комментария', 'el-comment-radius', 0, 28,
                        p.commentRadius != null ? p.commentRadius : 14, 'px')
                        + colorField('Фон комментария', 'el-comment-bg', p.commentBg || '#f3f7f8', '#f3f7f8');
                }
                if (el.type === 'reqCommentInput') {
                    extraBody += sliderField('Скругление поля', 'el-input-radius', 0, 28,
                        p.inputRadius != null ? p.inputRadius : 10, 'px')
                        + colorField('Фон поля', 'el-input-bg', p.inputBg || '#ffffff', '#ffffff')
                        + colorField('Обводка поля', 'el-input-border', p.inputBorder || '#e5e7eb', '#e5e7eb');
                }
                if (el.type === 'reqCommentSend' || el.type === 'createSubmit') {
                    extraBody += sliderField('Скругление кнопки', 'el-btn-radius', 0, 28,
                        p.buttonRadius != null ? p.buttonRadius : 8, 'px')
                        + colorField('Цвет кнопки', 'el-btn-bg',
                            p.buttonBg || portal.accentFrom || '#0047BB', portal.accentFrom || '#0047BB')
                        + colorField('Текст кнопки', 'el-btn-color', p.buttonColor || '#ffffff', '#ffffff')
                        + segField('Вид', 'el-btn-mode', [
                            { v: 'text', label: 'Текст' },
                            { v: 'icon', label: 'Иконка' },
                            { v: 'both', label: 'Оба' }
                        ], p.buttonMode || 'text')
                        + '<input type="hidden" id="el-btn-text" value="'
                            + esc(p.buttonText || p.text || 'Отправить') + '"/>';
                }
                extraBody += '<input type="hidden" id="el-layout" value="list"/>'
                    + '<input type="hidden" id="el-cols" value="2"/>'
                    + '<input type="hidden" id="el-gap" value="8"/>'
                    + '<input type="hidden" id="el-tile-radius" value="0"/>'
                    + '<input type="hidden" id="el-tile-bg" value=""/>'
                    + '<input type="hidden" id="el-tile-bg-alpha" value="100"/>'
                    + '<input type="hidden" id="el-tile-border" value=""/>'
                    + '<input type="hidden" id="el-auto" value="'
                    + (p.autoHeight === false ? '0' : '1') + '"/>';
            } else {
                extraBody += '<input type="hidden" id="el-layout" value="' + esc(p.layout || 'list') + '"/>'
                    + '<input type="hidden" id="el-cols" value="' + esc(p.columns || 2) + '"/>'
                    + '<input type="hidden" id="el-gap" value="' + esc(p.tileGap != null ? p.tileGap : 10) + '"/>'
                    + '<input type="hidden" id="el-tile-radius" value="' + esc(p.tileRadius != null ? p.tileRadius : 16) + '"/>'
                    + '<input type="hidden" id="el-tile-bg" value="' + esc(p.tileBg || '#ffffff') + '"/>'
                    + '<input type="hidden" id="el-tile-bg-alpha" value="'
                    + esc(p.tileBgAlpha != null ? p.tileBgAlpha : 100) + '"/>'
                    + '<input type="hidden" id="el-tile-border" value="' + esc(p.tileBorder || '') + '"/>'
                    + '<input type="hidden" id="el-auto" value="1"/>';
            }

            var typeTitle = isReqTable ? 'Таблица'
                : (isList ? 'Список'
                    : (el.type === 'createForm' ? 'Форма'
                        : (el.type === 'requestComments' ? 'Комментарии'
                            : (el.type === 'requestBody' ? 'Детали заявки'
                                : (el.type === 'navButton' ? 'Меню'
                                    : (el.type === 'typeList' ? 'Типы'
                                        : (el.type === 'slaBlock' ? 'SLA' : 'Тип блока')))))));
            var hasTypeExtras = !!(extraBody && (
                extraBody.indexOf('pd-field') >= 0
                || extraBody.indexOf('pd-seg') >= 0
                || extraBody.indexOf('pd-check') >= 0
                || extraBody.indexOf('pd-icon') >= 0
                || extraBody.indexOf('pd-chrome') >= 0
                || extraBody.indexOf('pd-presets') >= 0
                || extraBody.indexOf('pd-range') >= 0
                || extraBody.indexOf('type="file"') >= 0
            ));

            var sections = [
                { id: 'content', label: 'Текст' }
            ];
            if (hasTypeExtras) {
                sections.push({
                    id: 'type',
                    label: (el.type === 'requestComments' || el.type === 'reqCommentSend'
                        || el.type === 'reqCommentCompose' || el.type === 'createSubmit') ? 'Кнопка'
                        : (isPart ? 'Данные' : typeTitle)
                });
            }
            sections.push({ id: 'fill', label: 'Фон' });
            sections.push({ id: 'shape', label: 'Скругление' });
            sections.push({ id: 'line', label: 'Рамка' });
            var sectionOk = false;
            var si;
            for (si = 0; si < sections.length; si++) {
                if (sections[si].id === inspSection) sectionOk = true;
            }
            if (!sectionOk) inspSection = 'content';
            host.innerHTML = ''
                + propsTabsHtml()
                + '<div class="pd-insp-head">'
                +   '<div class="pd-insp-type">' + esc(typeLabels[el.type] || el.type) + '</div>'
                +   '<div class="pd-insp-title">' + esc(el.name || typeLabels[el.type] || el.type) + '</div>'
                + '</div>'
                + '<div class="pd-block-radius">' + contentScaleControl
                + '<p class="pd-hint">Уменьшает саму карточку: текст, актив и SLA. Края по-прежнему меняют рамку.</p>'
                + radiusControl + '</div>'
                + sectionTabsHtml(sections, inspSection, 'insp-section')
                + '<div class="pd-props-scroll">'
                +   sectionPanel('content', inspSection, contentBody)
                +   (hasTypeExtras ? sectionPanel('type', inspSection, extraBody) : extraBody)
                +   sectionPanel('fill', inspSection, fillBody)
                +   sectionPanel('shape', inspSection, shapeBody)
                +   sectionPanel('line', inspSection, lineBody)
                + '</div>'
                + '<div class="pd-insp-actions">'
                +   '<div class="pd-insp-row">'
                +     '<button type="button" class="pd-btn" id="el-front">Наверх</button>'
                +     '<button type="button" class="pd-btn" id="el-z-up">Выше</button>'
                +     '<button type="button" class="pd-btn" id="el-z-down">Ниже</button>'
                +   '</div>'
                +   '<div class="pd-insp-row">'
                +     '<button type="button" class="pd-btn" id="el-lock">'
                +       (el.locked ? 'Разблокировать' : 'Заблокировать') + '</button>'
                +     '<button type="button" class="pd-btn" id="el-hide">'
                +       (el.hidden ? 'Показать' : 'Скрыть') + '</button>'
                +   '</div>'
                +   '<button type="button" class="pd-btn pd-btn-danger" id="el-del">Удалить блок</button>'
                + '</div>';

            host.onclick = function (evt) {
                var modeBtn = evt.target.closest ? evt.target.closest('[data-props-mode]') : null;
                if (modeBtn && !modeBtn.disabled) {
                    propsMode = modeBtn.getAttribute('data-props-mode') || 'block';
                    renderInspector();
                    return;
                }
                var sectionBtn = evt.target.closest ? evt.target.closest('[data-insp-section]') : null;
                if (sectionBtn) {
                    inspSection = sectionBtn.getAttribute('data-insp-section') || 'content';
                    renderInspector();
                    return;
                }
                var stretchCompose = evt.target.closest ? evt.target.closest('#el-compose-full') : null;
                if (stretchCompose) {
                    evt.preventDefault();
                    stretchBlockToBoard(el);
                    return;
                }
                var openSla = evt.target.closest ? evt.target.closest('#el-open-sla') : null;
                if (openSla) {
                    evt.preventDefault();
                    focusSlaSettings();
                    renderInspector();
                    return;
                }
                var tog = evt.target.closest ? evt.target.closest('[data-acc-toggle]') : null;
                if (tog) {
                    var aid = tog.getAttribute('data-acc-toggle');
                    inspOpen[aid] = !inspOpen[aid];
                    renderInspector();
                    return;
                }
                if (el.type !== 'requestList') {
                    return;
                }
                var moveCol = evt.target.closest ? evt.target.closest('[data-req-col-move]') : null;
                if (moveCol) {
                    evt.preventDefault();
                    moveReqColumn(el, moveCol.getAttribute('data-req-col'),
                        Number(moveCol.getAttribute('data-req-col-move')) || 0);
                    return;
                }
                var hideCol = evt.target.closest ? evt.target.closest('[data-req-col-hide]') : null;
                if (hideCol) {
                    evt.preventDefault();
                    setReqColumnVisible(el, hideCol.getAttribute('data-req-col-hide'), false);
                    return;
                }
                var showCol = evt.target.closest ? evt.target.closest('[data-req-col-show]') : null;
                if (showCol) {
                    evt.preventDefault();
                    setReqColumnVisible(el, showCol.getAttribute('data-req-col-show'), true);
                }
            };

            bindVisualControls(host, function () {
                applyInspector();
                if (el.type === 'slaBlock') {
                    onSlaEdit();
                }
            });
            if (el.type === 'slaBlock') {
                bindSlaSideControls(host);
            }

            var nodes = host.querySelectorAll('input, textarea, select');
            var ni;
            for (ni = 0; ni < nodes.length; ni++) {
                if (nodes[ni].type === 'file' || nodes[ni].type === 'range' || nodes[ni].type === 'color') continue;
                if (String(nodes[ni].id || '').indexOf('pd-sla-') === 0) {
                    continue;
                }
                nodes[ni].addEventListener('input', applyInspector);
                nodes[ni].addEventListener('change', applyInspector);
            }
            var deskIconFiles = host.querySelectorAll('.pd-desk-icon-file');
            var dif;
            for (dif = 0; dif < deskIconFiles.length; dif++) {
                (function (input) {
                    input.addEventListener('change', function () {
                        var deskId = input.getAttribute('data-desk-id');
                        if (!deskId) return;
                        readImageFile(input.files && input.files[0], function (dataUrl) {
                            el.props = el.props || {};
                            el.props.iconMap = el.props.iconMap || {};
                            el.props.iconMap['desk:' + deskId] = dataUrl;
                            dirty = true;
                            setStatus('Есть несохранённые изменения');
                            renderInspector();
                            renderCanvas();
                        });
                    });
                })(deskIconFiles[dif]);
            }
            var clearBtns = host.querySelectorAll('.pd-desk-icon-clear');
            for (dif = 0; dif < clearBtns.length; dif++) {
                (function (btn) {
                    btn.addEventListener('click', function () {
                        var deskId = btn.getAttribute('data-desk-id');
                        if (!deskId || !el.props || !el.props.iconMap) return;
                        delete el.props.iconMap['desk:' + deskId];
                        delete el.props.iconMap[deskId];
                        dirty = true;
                        setStatus('Есть несохранённые изменения');
                        renderInspector();
                        renderCanvas();
                    });
                })(clearBtns[dif]);
            }

            var file = document.getElementById('el-file');
            if (file) {
                file.addEventListener('change', function () {
                    readImageFile(file.files && file.files[0], function (dataUrl) {
                        el.props = el.props || {};
                        el.props.src = dataUrl;
                        if (el.type === 'brand') portal.logoUrl = dataUrl;
                        var src = document.getElementById('el-src');
                        if (src) src.value = dataUrl;
                        dirty = true;
                        setStatus('Изображение загружено. Сохраните.');
                        renderCanvas();
                    });
                });
            }
            document.getElementById('el-front').onclick = function () {
                bringLayerFront(el.id);
            };
            document.getElementById('el-z-up').onclick = function () {
                moveLayerZ(el.id, 1);
            };
            document.getElementById('el-z-down').onclick = function () {
                moveLayerZ(el.id, -1);
            };
            document.getElementById('el-lock').onclick = function () {
                toggleLayerLocked(el.id);
            };
            document.getElementById('el-hide').onclick = function () {
                toggleLayerHidden(el.id);
            };
            document.getElementById('el-del').onclick = function () {
                deleteElement(el.id);
            };
        }

        function deleteElement(id) {
            if (!id) {
                return;
            }
            var el = findEl(id);
            if (!el) {
                return;
            }
            var label = el.name || el.type || id;
            if (window.PortalForm && window.PortalForm.isRequestPart
                    && window.PortalForm.isRequestPart(el.type)) {
                var showEmailEl = document.getElementById('el-show-email');
                if (showEmailEl) el.props.showEmail = showEmailEl.checked;
                var placeholderEl = document.getElementById('el-placeholder');
                if (placeholderEl) el.props.placeholder = placeholderEl.value || '';
                var showStatusEl = document.getElementById('el-show-status');
                if (showStatusEl) el.props.showStatus = showStatusEl.checked;
                var showTypeEl = document.getElementById('el-show-type');
                if (showTypeEl) el.props.showType = showTypeEl.checked;
                var showReporterEl = document.getElementById('el-show-reporter');
                if (showReporterEl) el.props.showReporter = showReporterEl.checked;
                var showCreatedEl = document.getElementById('el-show-created');
                if (showCreatedEl) el.props.showCreated = showCreatedEl.checked;
                var showCustomEl = document.getElementById('el-show-custom');
                if (showCustomEl) el.props.showCustom = showCustomEl.checked;
            }
            if (el.type === 'requestBody' || el.type === 'requestComments' || el.type === 'createForm') {
                setStatus('Блок «' + label + '» обязателен: без него страница будет пустой. Удаление отменено.');
                return;
            }
            var chromeNote = isChromeType(el.type)
                ? ' Блок из общей шапки — исчезнет на всех страницах.'
                : '';
            if (!window.confirm('Удалить блок «' + label + '»?' + chromeNote)) {
                return;
            }
            beforeChange();
            removeElById(id);
            // Keep page body clean of chrome duplicates.
            layout.pages[pageId].elements = pageBodyOnly();
            if (selectedId === id) {
                selectedId = null;
            }
            dirty = true;
            setStatus('Блок удалён. Сохраните изменения.');
            endHistoryBatch();
            renderSide();
            renderCanvas();
            renderInspector();
            fitBoardToContent();
            updateHistoryButtons();
        }

        function opt(val, current, label) {
            return '<option value="' + val + '"' + (String(current) === String(val) ? ' selected' : '') + '>'
                + label + '</option>';
        }
        function sel(current, val) {
            return String(current) === String(val) ? ' selected' : '';
        }
        function colorOr(value, fallback) {
            var v = value || fallback || '#000000';
            return v.indexOf('#') === 0 ? v : fallback;
        }

        function maxZ() {
            var els = elements();
            var z = 1;
            var i;
            for (i = 0; i < els.length; i++) {
                z = Math.max(z, Number(els[i].z || 0));
            }
            return z;
        }

        /** Highest z first (front of stack = top of layers list). */
        function layersByZ() {
            return elements().slice().sort(function (a, b) {
                var dz = Number(b.z || 0) - Number(a.z || 0);
                if (dz) {
                    return dz;
                }
                return String(a.id || '').localeCompare(String(b.id || ''));
            });
        }

        function toggleLayerHidden(id) {
            var el = findEl(id);
            if (!el) {
                return;
            }
            beforeChange();
            el.hidden = !el.hidden;
            dirty = true;
            setStatus(el.hidden ? 'Слой скрыт на портале.' : 'Слой снова виден.');
            endHistoryBatch();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }

        function toggleLayerLocked(id) {
            var el = findEl(id);
            if (!el) {
                return;
            }
            beforeChange();
            el.locked = !el.locked;
            dirty = true;
            setStatus(el.locked ? 'Слой заблокирован (нельзя двигать).' : 'Слой разблокирован.');
            endHistoryBatch();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }

        /** dir +1 = выше по Z (вперёд), -1 = ниже. */
        function moveLayerZ(id, dir) {
            var el = findEl(id);
            if (!el || !dir) {
                return;
            }
            var sorted = layersByZ();
            var idx = -1;
            var i;
            for (i = 0; i < sorted.length; i++) {
                if (sorted[i].id === id) {
                    idx = i;
                    break;
                }
            }
            if (idx < 0) {
                return;
            }
            // List is highest-z first: forward (+1) → smaller index.
            var target = idx - (dir > 0 ? 1 : -1);
            if (target < 0 || target >= sorted.length) {
                return;
            }
            beforeChange();
            var other = sorted[target];
            var zA = Number(el.z || 0);
            var zB = Number(other.z || 0);
            if (zA === zB) {
                el.z = zA + (dir > 0 ? 1 : -1);
            } else {
                el.z = zB;
                other.z = zA;
            }
            dirty = true;
            setStatus('Порядок слоёв изменён.');
            endHistoryBatch();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }

        function bringLayerFront(id) {
            var el = findEl(id);
            if (!el) {
                return;
            }
            beforeChange();
            el.z = maxZ() + 1;
            dirty = true;
            endHistoryBatch();
            renderSide();
            renderCanvas();
            renderInspector();
            updateHistoryButtons();
        }

        function reqColumnsOf(el) {
            el.props = el.props || {};
            if (window.PortalForm && window.PortalForm.resolveReqColumns) {
                return window.PortalForm.resolveReqColumns(el.props).slice();
            }
            if (el.props.columns && el.props.columns.length && typeof el.props.columns[0] === 'string') {
                return el.props.columns.slice();
            }
            return ['type', 'key', 'summary', 'desk', 'status', 'reporter'];
        }

        function moveReqColumn(el, colId, dir) {
            if (!el || !colId || !dir) {
                return;
            }
            var cols = reqColumnsOf(el);
            var idx = -1;
            var i;
            for (i = 0; i < cols.length; i++) {
                if (cols[i] === colId) {
                    idx = i;
                    break;
                }
            }
            if (idx < 0) {
                return;
            }
            var next = idx + (dir < 0 ? -1 : 1);
            if (next < 0 || next >= cols.length) {
                return;
            }
            var tmp = cols[idx];
            cols[idx] = cols[next];
            cols[next] = tmp;
            el.props.columns = cols;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            renderInspector();
            renderCanvas();
        }

        function setReqColumnVisible(el, colId, visible) {
            if (!el || !colId) {
                return;
            }
            var cols = reqColumnsOf(el);
            var idx = -1;
            var i;
            for (i = 0; i < cols.length; i++) {
                if (cols[i] === colId) {
                    idx = i;
                    break;
                }
            }
            if (visible) {
                if (idx >= 0) {
                    return;
                }
                cols.push(colId);
            } else {
                if (idx < 0 || cols.length <= 1) {
                    setStatus('Нужна хотя бы одна колонка.');
                    return;
                }
                cols.splice(idx, 1);
            }
            el.props.columns = cols;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            renderInspector();
            renderCanvas();
        }

        function applyReqTableInspector(el) {
            var density = document.getElementById('el-req-density');
            if (density) el.props.density = density.value || 'normal';
            var statusStyle = document.getElementById('el-req-status-style');
            if (statusStyle) el.props.statusStyle = statusStyle.value || 'pill';
            var footer = document.getElementById('el-req-footer');
            if (footer && footer.type === 'checkbox') {
                el.props.showFooter = footer.checked;
            }
            var thBg = document.getElementById('el-req-th-bg');
            if (thBg) el.props.headerBg = thBg.value || '';
            var thColor = document.getElementById('el-req-th-color');
            if (thColor) el.props.headerColor = thColor.value || '';
            var hover = document.getElementById('el-req-hover');
            if (hover) el.props.rowHoverBg = hover.value || '';
            var tdColor = document.getElementById('el-req-td-color');
            if (tdColor) el.props.rowColor = tdColor.value || '';
            var border = document.getElementById('el-req-border');
            if (border) el.props.borderColor = border.value || '';
            var link = document.getElementById('el-req-link');
            if (link) el.props.linkColor = link.value || '';
            var statusBg = document.getElementById('el-req-status-bg');
            if (statusBg) el.props.statusBg = statusBg.value || '';
            var statusColor = document.getElementById('el-req-status-color');
            if (statusColor) el.props.statusColor = statusColor.value || '';
            el.props.columns = reqColumnsOf(el);
            el.props.columnLabels = el.props.columnLabels || {};
            var labelInputs = document.querySelectorAll('[data-req-col-label]');
            var li;
            for (li = 0; li < labelInputs.length; li++) {
                var cid = labelInputs[li].getAttribute('data-req-col-label');
                var val = String(labelInputs[li].value || '').replace(/^\s+|\s+$/g, '');
                if (!cid) continue;
                if (val) {
                    el.props.columnLabels[cid] = val;
                } else {
                    delete el.props.columnLabels[cid];
                }
            }
        }

        function applyInspector() {
            var el = findEl(selectedId);
            if (!el) return;
            beforeChange();
            el.name = document.getElementById('el-name').value;
            el.x = Math.max(0, snapValue(Number(document.getElementById('el-x').value) || 0));
            el.y = Math.max(0, snapValue(Number(document.getElementById('el-y').value) || 0));
            el.w = Math.max(24, snapValue(Number(document.getElementById('el-w').value) || 40));
            el.h = Math.max(16, snapValue(Number(document.getElementById('el-h').value) || 24));
            el.props = el.props || {};
            el.props.text = document.getElementById('el-text').value;
            el.props.fontSize = Number(document.getElementById('el-fs').value) || 16;
            el.props.fontWeight = Number(document.getElementById('el-fw').value) || 500;
            el.props.fontFamily = document.getElementById('el-ff').value;
            el.props.color = document.getElementById('el-color').value;
            el.props.align = document.getElementById('el-align').value;
            el.props.borderRadius = Number(document.getElementById('el-radius').value);
            if (isNaN(el.props.borderRadius)) el.props.borderRadius = 0;
            var contentScaleEl = document.getElementById('el-content-scale');
            if (contentScaleEl) {
                var contentPct = Number(contentScaleEl.value);
                if (isNaN(contentPct)) contentPct = 100;
                contentPct = Math.max(40, Math.min(100, contentPct));
                el.props.contentScale = contentPct / 100;
            }
            var padEl = document.getElementById('el-pad');
            if (padEl) {
                el.props.padding = Number(padEl.value);
                if (isNaN(el.props.padding)) el.props.padding = 0;
            }
            el.props.background = document.getElementById('el-bg').value;
            var bgAlphaEl = document.getElementById('el-bg-alpha');
            if (bgAlphaEl) {
                var bgAlpha = Number(bgAlphaEl.value);
                el.props.bgAlpha = isNaN(bgAlpha) ? 100 : Math.max(0, Math.min(100, bgAlpha));
            }
            var opacityEl = document.getElementById('el-opacity');
            if (opacityEl) {
                var opacityPctVal = Number(opacityEl.value);
                if (isNaN(opacityPctVal)) opacityPctVal = 100;
                opacityPctVal = Math.max(0, Math.min(100, opacityPctVal));
                el.props.opacity = Math.round(opacityPctVal) / 100;
            }
            var blurEl = document.getElementById('el-blur');
            if (blurEl) {
                var blurVal = Number(blurEl.value);
                el.props.blur = isNaN(blurVal) ? 0 : Math.max(0, Math.min(40, blurVal));
            }
            var glassEl = document.getElementById('el-glass');
            if (glassEl) {
                el.props.glassPreset = glassEl.value || 'off';
                if (el.props.glassPreset === 'soft') {
                    el.props.bgAlpha = 55;
                    el.props.blur = Math.max(Number(el.props.blur) || 0, 10);
                    if (!el.props.background || el.props.background === 'transparent') {
                        el.props.background = '#ffffff';
                    }
                } else if (el.props.glassPreset === 'strong') {
                    el.props.bgAlpha = 35;
                    el.props.blur = Math.max(Number(el.props.blur) || 0, 18);
                    if (!el.props.background || el.props.background === 'transparent') {
                        el.props.background = '#ffffff';
                    }
                }
            }
            var bw = document.getElementById('el-bw');
            var bs = document.getElementById('el-bs');
            var bc = document.getElementById('el-bc');
            if (bw && bs && bc) {
                el.props.borderWidth = Number(bw.value);
                if (isNaN(el.props.borderWidth)) el.props.borderWidth = 0;
                el.props.borderStyle = bs.value || 'solid';
                el.props.borderColor = bc.value || '#e2e8f0';
                if (el.props.borderWidth > 0 && el.props.borderStyle !== 'none') {
                    el.props.border = el.props.borderWidth + 'px ' + el.props.borderStyle + ' ' + el.props.borderColor;
                } else {
                    el.props.border = '';
                }
            }
            var shadowEl = document.getElementById('el-shadow');
            if (shadowEl) {
                el.props.boxShadow = shadowEl.value || '';
            }
            el.props.useGradient = document.getElementById('el-grad').checked;
            el.props.gradientFrom = document.getElementById('el-gfrom').value;
            el.props.gradientTo = document.getElementById('el-gto').value;
            el.props.gradientAngle = Number(document.getElementById('el-gangle').value) || 135;
            el.props.href = document.getElementById('el-href').value;
            var srcEl = document.getElementById('el-src');
            if (srcEl && srcEl.value.indexOf('…') < 0) {
                el.props.src = srcEl.value;
            }
            var navKey = document.getElementById('el-navkey');
            if (navKey) el.props.navKey = navKey.value;
            var showLabelEl = document.getElementById('el-show-label');
            if (showLabelEl && showLabelEl.type === 'checkbox') {
                el.props.showLabel = showLabelEl.checked;
            }
            var inactBg = document.getElementById('el-inact-bg');
            if (inactBg) el.props.inactiveBackground = inactBg.value;
            var inactColor = document.getElementById('el-inact-color');
            if (inactColor) el.props.inactiveColor = inactColor.value;
            var actGrad = document.getElementById('el-act-grad');
            if (actGrad && actGrad.type === 'checkbox') {
                el.props.activeUseGradient = actGrad.checked;
            }
            var actBg = document.getElementById('el-act-bg');
            if (actBg) el.props.activeBackground = actBg.value;
            var actColor = document.getElementById('el-act-color');
            if (actColor) el.props.activeColor = actColor.value;
            var layoutEl = document.getElementById('el-layout');
            if (layoutEl && el.type !== 'requestList') {
                el.props.layout = layoutEl.value || 'list';
            }
            var cols = document.getElementById('el-cols');
            if (cols && el.type !== 'requestList') {
                el.props.columns = Number(cols.value) || 2;
            }
            var gap = document.getElementById('el-gap');
            if (gap && el.type !== 'requestList') {
                el.props.tileGap = Number(gap.value) || 0;
            }
            var tr = document.getElementById('el-tile-radius');
            if (tr && el.type !== 'requestList') {
                el.props.tileRadius = Number(tr.value) || 0;
            }
            var tb = document.getElementById('el-tile-bg');
            if (tb && el.type !== 'requestList') {
                el.props.tileBg = tb.value;
            }
            var tba = document.getElementById('el-tile-bg-alpha');
            if (tba && el.type !== 'requestList') {
                var tileAlpha = Number(tba.value);
                el.props.tileBgAlpha = isNaN(tileAlpha) ? 100 : Math.max(0, Math.min(100, tileAlpha));
            }
            var tborder = document.getElementById('el-tile-border');
            if (tborder && el.type !== 'requestList') {
                el.props.tileBorder = tborder.value;
            }
            var auto = document.getElementById('el-auto');
            if (auto && auto.type === 'checkbox') {
                el.props.autoHeight = auto.checked;
            }
            if (el.type === 'requestList') {
                applyReqTableInspector(el);
            }
            if (el.type === 'typeList') {
                var groupTabs = document.getElementById('el-group-tabs');
                if (groupTabs) el.props.groupTabs = groupTabs.value || 'side';
                var groupGap = document.getElementById('el-group-gap');
                if (groupGap) {
                    el.props.groupTabGap = Number(groupGap.value);
                    if (isNaN(el.props.groupTabGap)) el.props.groupTabGap = 6;
                }
                var groupRadius = document.getElementById('el-group-radius');
                if (groupRadius) {
                    el.props.groupTabRadius = Number(groupRadius.value);
                    if (isNaN(el.props.groupTabRadius)) el.props.groupTabRadius = 6;
                }
                var groupFs = document.getElementById('el-group-fs');
                if (groupFs) {
                    el.props.groupTabFontSize = Number(groupFs.value);
                    if (isNaN(el.props.groupTabFontSize)) el.props.groupTabFontSize = 14;
                }
                var groupColor = document.getElementById('el-group-color');
                if (groupColor) el.props.groupTabColor = groupColor.value;
                var groupBg = document.getElementById('el-group-bg');
                if (groupBg) el.props.groupTabBg = groupBg.value;
                var groupActColor = document.getElementById('el-group-act-color');
                if (groupActColor) el.props.groupTabActiveColor = groupActColor.value;
                var groupActBg = document.getElementById('el-group-act-bg');
                if (groupActBg) el.props.groupTabActiveBg = groupActBg.value;
                var groupActGrad = document.getElementById('el-group-act-grad');
                if (groupActGrad && groupActGrad.type === 'checkbox') {
                    el.props.groupTabActiveUseGradient = groupActGrad.checked;
                }
                var groupGfrom = document.getElementById('el-group-gfrom');
                if (groupGfrom) el.props.groupTabActiveGradientFrom = groupGfrom.value;
                var groupGto = document.getElementById('el-group-gto');
                if (groupGto) el.props.groupTabActiveGradientTo = groupGto.value;
            }
            if (window.PortalForm && window.PortalForm.isRequestPart
                    && window.PortalForm.isRequestPart(el.type)) {
                var showEmailEl = document.getElementById('el-show-email');
                if (showEmailEl) el.props.showEmail = showEmailEl.checked;
                var placeholderEl = document.getElementById('el-placeholder');
                if (placeholderEl) el.props.placeholder = placeholderEl.value || '';
                var assetLayoutEl = document.getElementById('el-asset-layout');
                if (assetLayoutEl) el.props.assetLayout = assetLayoutEl.value || 'auto';
            }
            var placeEl = document.getElementById('el-assignee-place');
            if (placeEl && (el.type === 'requestBody' || el.type === 'reqAssignee')) {
                layout.assigneePlace = placeEl.value === 'details' ? 'details' : 'block';
            }
            if (el.type === 'requestBody') {
                var detailsLayoutEl = document.getElementById('el-details-layout');
                if (detailsLayoutEl) {
                    el.props.detailsLayout = detailsLayoutEl.value === 'columns' ? 'columns' : 'stack';
                }
                var showAssigneeEl = document.getElementById('el-show-assignee');
                if (showAssigneeEl && showAssigneeEl.type === 'checkbox') {
                    el.props.showAssignee = showAssigneeEl.checked;
                }
                var showPeopleEl = document.getElementById('el-show-people');
                if (showPeopleEl && showPeopleEl.type === 'checkbox') {
                    el.props.showPeople = showPeopleEl.checked;
                }
                var showAttachmentsEl = document.getElementById('el-show-attachments');
                if (showAttachmentsEl && showAttachmentsEl.type === 'checkbox') {
                    el.props.showAttachments = showAttachmentsEl.checked;
                }
                var showMetaEl = document.getElementById('el-show-meta');
                if (showMetaEl && showMetaEl.type === 'checkbox') {
                    el.props.showMeta = showMetaEl.checked;
                }
                var descTitleEl = document.getElementById('el-desc-title');
                if (descTitleEl) el.props.descTitle = descTitleEl.value || 'Описание';
                var assigneeTitleEl = document.getElementById('el-assignee-title');
                if (assigneeTitleEl) el.props.assigneeTitle = assigneeTitleEl.value || 'Исполнитель';
                var peopleTitleEl = document.getElementById('el-people-title');
                if (peopleTitleEl) el.props.peopleTitle = peopleTitleEl.value || 'Участники';
                var assigneeRoleEl = document.getElementById('el-assignee-role');
                if (assigneeRoleEl) el.props.assigneeRole = assigneeRoleEl.value || '';
                var dividerColorEl = document.getElementById('el-divider-color');
                if (dividerColorEl) el.props.dividerColor = dividerColorEl.value;
                var colTitleColorEl = document.getElementById('el-col-title-color');
                if (colTitleColorEl) el.props.columnTitleColor = colTitleColorEl.value;
            }
            if (el.type === 'createForm' || el.type === 'requestComments' || el.type === 'reqCommentSend'
                    || el.type === 'reqCommentInput' || el.type === 'reqCommentCompose'
                    || el.type === 'reqCommentList' || el.type === 'createSubmit') {
                var fieldGap = document.getElementById('el-field-gap');
                if (fieldGap) {
                    el.props.fieldGap = Number(fieldGap.value);
                    if (isNaN(el.props.fieldGap)) el.props.fieldGap = 16;
                }
                var labelColor = document.getElementById('el-label-color');
                if (labelColor) el.props.labelColor = labelColor.value;
                var labelSize = document.getElementById('el-label-size');
                if (labelSize) {
                    el.props.labelSize = Number(labelSize.value);
                    if (isNaN(el.props.labelSize)) el.props.labelSize = 13;
                }
                var commentRadius = document.getElementById('el-comment-radius');
                if (commentRadius) {
                    el.props.commentRadius = Number(commentRadius.value);
                    if (isNaN(el.props.commentRadius)) el.props.commentRadius = 14;
                }
                var commentBg = document.getElementById('el-comment-bg');
                if (commentBg) el.props.commentBg = commentBg.value;
                var commentPadX = document.getElementById('el-comment-pad-x');
                if (commentPadX) {
                    el.props.commentPadX = Number(commentPadX.value);
                    if (isNaN(el.props.commentPadX)) el.props.commentPadX = 16;
                }
                var commentPadY = document.getElementById('el-comment-pad-y');
                if (commentPadY) {
                    el.props.commentPadY = Number(commentPadY.value);
                    if (isNaN(el.props.commentPadY)) el.props.commentPadY = 14;
                }
                var inputRadius = document.getElementById('el-input-radius');
                if (inputRadius) {
                    el.props.inputRadius = Number(inputRadius.value);
                    if (isNaN(el.props.inputRadius)) el.props.inputRadius = 14;
                }
                var inputBg = document.getElementById('el-input-bg');
                if (inputBg) el.props.inputBg = inputBg.value;
                var inputBorder = document.getElementById('el-input-border');
                if (inputBorder) el.props.inputBorder = inputBorder.value;
                var btnRadius = document.getElementById('el-btn-radius');
                if (btnRadius) {
                    el.props.buttonRadius = Number(btnRadius.value);
                    if (isNaN(el.props.buttonRadius)) el.props.buttonRadius = 14;
                }
                var btnBg = document.getElementById('el-btn-bg');
                if (btnBg) el.props.buttonBg = btnBg.value;
                var btnColor = document.getElementById('el-btn-color');
                if (btnColor) el.props.buttonColor = btnColor.value;
                var btnMode = document.getElementById('el-btn-mode');
                if (btnMode) el.props.buttonMode = btnMode.value || 'text';
                var btnText = document.getElementById('el-btn-text');
                if (btnText) el.props.buttonText = btnText.value || 'Отправить';
                var attachStyleEl = document.getElementById('el-attach-style');
                if (attachStyleEl) {
                    el.props.attachStyle = attachStyleEl.value === 'dropzone' ? 'dropzone' : 'toolbar';
                }
                var btnSplit = document.getElementById('el-btn-split');
                if (btnSplit && btnSplit.type === 'checkbox') {
                    el.props.buttonSplit = btnSplit.checked;
                }
            }
            if (el.type === 'slaBlock') {
                var slaCardRadius = document.getElementById('el-sla-card-radius');
                var editingCard = slaCardRadius && document.activeElement
                    && (document.activeElement === slaCardRadius
                        || document.activeElement.id === 'el-sla-card-radius-range');
                if (editingCard) {
                    el.props.cardRadius = Number(slaCardRadius.value);
                    if (isNaN(el.props.cardRadius)) el.props.cardRadius = 10;
                    el.props.borderRadius = el.props.cardRadius;
                    var blockRadius = document.getElementById('el-radius');
                    if (blockRadius) blockRadius.value = String(el.props.cardRadius);
                } else if (slaCardRadius) {
                    el.props.cardRadius = el.props.borderRadius;
                    slaCardRadius.value = String(el.props.borderRadius);
                }
                var slaCardBg = document.getElementById('el-sla-card-bg');
                if (slaCardBg) el.props.cardBg = slaCardBg.value;
                var slaCardBorder = document.getElementById('el-sla-card-border');
                if (slaCardBorder) el.props.cardBorder = slaCardBorder.value;
                var slaOkBorder = document.getElementById('el-sla-ok-border');
                if (slaOkBorder) el.props.okBorder = slaOkBorder.value;
                var slaOkBg = document.getElementById('el-sla-ok-bg');
                if (slaOkBg) el.props.okBg = slaOkBg.value;
                var slaBadBorder = document.getElementById('el-sla-bad-border');
                if (slaBadBorder) el.props.badBorder = slaBadBorder.value;
                var slaBadBg = document.getElementById('el-sla-bad-bg');
                if (slaBadBg) el.props.badBg = slaBadBg.value;
            }
            if (el.type === 'brand') {
                var logoTextInp = document.getElementById('el-logo-text');
                var logoAccentInp = document.getElementById('el-logo-accent');
                var brandColorInp = document.getElementById('el-brand-color');
                var brandAccentInp = document.getElementById('el-brand-accent');
                var brandAccentToInp = document.getElementById('el-brand-accent-to');
                var brandFsInp = document.getElementById('el-brand-fs');
                if (logoTextInp) {
                    el.props.logoText = logoTextInp.value;
                    portal.logoText = logoTextInp.value;
                }
                if (logoAccentInp) {
                    el.props.logoAccent = logoAccentInp.value;
                    portal.logoAccent = logoAccentInp.value;
                }
                if (brandColorInp) {
                    el.props.color = brandColorInp.value;
                    var colorHidden = document.getElementById('el-color');
                    if (colorHidden) colorHidden.value = brandColorInp.value;
                }
                if (brandAccentInp) {
                    el.props.accentColor = brandAccentInp.value;
                    el.props.accentFrom = brandAccentInp.value;
                }
                if (brandAccentToInp) {
                    el.props.accentTo = brandAccentToInp.value;
                }
                if (brandFsInp) {
                    el.props.fontSize = Number(brandFsInp.value);
                    if (isNaN(el.props.fontSize)) el.props.fontSize = 18;
                    var fsHidden = document.getElementById('el-fs');
                    if (fsHidden) fsHidden.value = String(el.props.fontSize);
                }
            }
            if (el.type === 'heading' && pageId === 'home') portal.homeTitle = el.props.text;
            if (el.type === 'text' && pageId === 'home') portal.homeSubtitle = el.props.text;
            if (el.type === 'navButton' && el.props.navKey === 'home') portal.navProjects = el.props.text;
            if (el.type === 'navButton' && el.props.navKey === 'requests') portal.navRequests = el.props.text;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            scheduleEndHistoryBatch();
            renderCanvas();
        }

        function saveAll() {
            if (saving) {
                return;
            }
            saving = true;
            setStatus('Сохранение…');
            hydrateBoardSettings();
            layout.portal = portal;
            layout.freeform = true;
            layout.mode = 'html-portal';
            layout.version = 5;

            branding.brandName = (portal.logoText || '')
                + (portal.logoAccent ? ' ' + portal.logoAccent : '');
            branding.tagline = portal.homeSubtitle || branding.tagline;
            branding.logoUrl = portal.logoUrl || '';
            branding.accentColor = portal.accentFrom || branding.accentColor;
            branding.pageBackground = portal.pageBg || branding.pageBackground;
            branding.fontBody = (portal.fontFamily || 'montserrat').toLowerCase();
            branding.fontDisplay = branding.fontBody;
            branding.portalLayout = 'html-portal';
            branding.customCss = portal.customCss || '';

            var includeSla = !!(slaUi.ready && slaUi.layout);
            var pending = includeSla ? 3 : 2;
            var okLayout = false;
            var okBrand = false;
            var okSla = !includeSla;
            var errMsg = '';
            var savedWidth = layout.artboardWidth;
            function doneOne() {
                pending -= 1;
                if (pending > 0) {
                    return;
                }
                saving = false;
                if (okLayout && okBrand && okSla) {
                    dirty = false;
                    setStatus('Сохранено (холст ' + savedWidth + 'px). Откройте портал (F5).');
                } else if (okLayout) {
                    dirty = false;
                    setStatus('Макет сохранён. ' + (errMsg || 'Часть настроек не записалась.'));
                } else {
                    setStatus(errMsg || 'Ошибка сохранения');
                }
            }
            if (includeSla) {
                saveSlaConfig(function (ok, message) {
                    okSla = !!ok;
                    if (!ok && message) {
                        errMsg = (errMsg ? errMsg + '; ' : '') + message;
                    }
                    doneOne();
                });
            }
            sendJson('PUT', api('/rest/dynamic-fields/1.0/portal-layout'), layout, function (text) {
                var saved = parseJson(text, null);
                if (saved && saved.artboardWidth != null
                        && Number(saved.artboardWidth) !== Number(savedWidth)) {
                    errMsg = 'Макет сохранился, но ширина холста не совпала ('
                        + saved.artboardWidth + ' вместо ' + savedWidth + '). '
                        + 'Уберите тяжёлые картинки фона и сохраните снова.';
                    okLayout = false;
                    doneOne();
                    return;
                }
                okLayout = true;
                doneOne();
            }, function (code, text) {
                var body = parseJson(text, {});
                errMsg = 'Макет: ' + ((body && body.message) || ('HTTP ' + code))
                    + (text && !body.message ? ' — ' + String(text).slice(0, 120) : '');
                doneOne();
            });
            sendJson('PUT', api('/rest/dynamic-fields/1.0/portal-branding'), branding, function () {
                okBrand = true;
                doneOne();
            }, function (code, text) {
                errMsg = (errMsg ? errMsg + '; ' : '') + 'Бренд HTTP ' + code;
                doneOne();
            });
        }

        function loadJsmData() {
            setStatus('Загрузка JSM…');
            var pending = 3;
            function tick() {
                pending -= 1;
                if (pending > 0) {
                    return;
                }
                setStatus('JSM: проектов ' + desks.length + ', типов ' + types.length
                    + ', групп ' + typeGroups.length + ', заявок ' + requests.length);
                if (!previewIssueKey && requests.length && requests[0].issueKey) {
                    previewIssueKey = requests[0].issueKey;
                }
                renderTools();
                renderCanvas();
                if (previewIssueKey) {
                    loadPreviewIssue(previewIssueKey);
                }
            }
            getJson(api('/rest/servicedeskapi/servicedesk?limit=50'), function (text) {
                desks = pageValues(parseJson(text, {}));
                if (!desks.length) {
                    types = [];
                    typeGroups = [];
                    tick();
                    return;
                }
                var deskId = desks[0].id;
                var left = 2;
                function deskTick() {
                    left -= 1;
                    if (left <= 0) {
                        tick();
                    }
                }
                getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(deskId)
                        + '/requesttype?limit=100'),
                    function (typeText) {
                        types = pageValues(parseJson(typeText, {}));
                        deskTick();
                    }, function () {
                        types = [];
                        deskTick();
                    });
                getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(deskId)
                        + '/requesttypegroup?limit=100'),
                    function (groupText) {
                        typeGroups = pageValues(parseJson(groupText, {}));
                        deskTick();
                    }, function () {
                        typeGroups = [];
                        deskTick();
                    });
            }, function () {
                desks = [];
                types = [];
                typeGroups = [];
                tick();
            });
            getJson(api('/rest/servicedeskapi/request?limit=20'), function (text) {
                requests = pageValues(parseJson(text, {}));
                tick();
            }, function () {
                requests = [];
                tick();
            });
            getJson(api('/rest/api/2/myself'), function (text) {
                me = parseJson(text, me) || me;
                tick();
            }, function () {
                tick();
            });
        }

        function boot() {
            branding = readBootJson('pd-branding-json') || {};
            var embedded = readBootJson('pd-layout-json');
            var embeddedOk = applyStoredLayout(embedded);
            if (!embeddedOk) {
                ensurePages();
                hydrateBoardSettings();
            }
            layout.freeform = true;
            remigratePages();
            buildUi();
            loadJsmData();
            loadSlaProjects();
            setStatus(embeddedOk
                ? ('Загрузка макета… холст ' + layout.artboardWidth + 'px')
                : 'Новый макет — сохраните после правок');
            // Prefer REST: the HTML embed can truncate large layouts (data-URL images).
            getJson(api('/rest/dynamic-fields/1.0/portal-layout'), function (text) {
                var remote = parseJson(text, null);
                if (!remote || !(remote.portal || remote.form || remote.pages)) {
                    if (!embeddedOk) {
                        setStatus('Сохранённый макет не найден — показаны значения по умолчанию.');
                    } else {
                        dirty = false;
                        setStatus('Готово к редактированию · холст ' + layout.artboardWidth + 'px');
                    }
                    return;
                }
                var prevWidth = layout.artboardWidth;
                if (applyStoredLayout(remote)) {
                    remigratePages();
                    dirty = false;
                    selectedId = null;
                    refreshDesignerChrome();
                    setStatus('Загружен сохранённый макет · холст ' + layout.artboardWidth + 'px'
                        + (prevWidth && Number(prevWidth) !== Number(layout.artboardWidth)
                            ? ' (было ' + prevWidth + ' в черновике страницы)'
                            : ''));
                }
            }, function () {
                if (embeddedOk) {
                    dirty = false;
                    setStatus('Готово к редактированию · холст ' + layout.artboardWidth + 'px'
                        + ' (сервер недоступен, взят встроенный снимок)');
                } else {
                    setStatus('Не удалось загрузить макет с сервера.');
                }
            });
        }

        boot();
    }
})();
