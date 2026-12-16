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
        var requests = [];
        var me = { displayName: 'admin', emailAddress: '', name: 'admin' };
        var drag = null;
        var sideOpen = { canvas: true, brand: false, portals: true, layers: true };
        var inspOpen = { box: true, text: true, fill: true, extra: false };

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
            }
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
            layout.freeform = true;
            layout.mode = 'html-portal';
            layout.portal = portal;
            if (!layout.artboardWidth) {
                layout.artboardWidth = Number(portal.cardMaxWidth || 960) || 960;
            }
            if (!layout.artboardHeight) {
                layout.artboardHeight = 900;
            }
            if (layout.autoBoardHeight == null) layout.autoBoardHeight = true;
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

        function buildUi() {
            root.innerHTML = ''
                + '<div class="pd-form-app pd-viz">'
                +   '<header class="pd-form-top">'
                +     '<div>'
                +       '<strong>Конструктор портала</strong>'
                +       '<div class="pd-form-hint">Шапка общая для всех страниц. У каждого блока — скругление, фон, обводка. '
                +         'Макет можно экспортировать/импортировать JSON-файлом или сбросить к умолчанию.</div>'
                +     '</div>'
                +     '<div class="pd-form-actions">'
                +       '<a class="aui-button" href="' + esc(portalPath) + '" target="_blank" rel="noopener">Открыть портал</a>'
                +       '<button type="button" class="aui-button" id="pd-export" title="Скачать JSON макета">Экспорт</button>'
                +       '<button type="button" class="aui-button" id="pd-import" title="Загрузить JSON макета">Импорт</button>'
                +       '<input type="file" id="pd-import-file" accept="application/json,.json" style="display:none"/>'
                +       '<button type="button" class="aui-button" id="pd-reset" title="Вернуть макет по умолчанию">Сброс</button>'
                +       '<button type="button" class="aui-button aui-button-primary" id="pd-save">Сохранить</button>'
                +     '</div>'
                +   '</header>'
                +   '<div id="pd-status" class="pd-form-status"></div>'
                +   '<div class="pd-preview-tabs" id="pd-tabs"></div>'
                +   '<div class="pd-tools" id="pd-tools"></div>'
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
            document.getElementById('pd-export').addEventListener('click', exportLayoutFile);
            document.getElementById('pd-import').addEventListener('click', function () {
                document.getElementById('pd-import-file').click();
            });
            document.getElementById('pd-import-file').addEventListener('change', onImportFile);
            document.getElementById('pd-reset').addEventListener('click', resetLayoutToDefault);
            bindCanvas();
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
                applyImportedLayout(data);
            };
            reader.onerror = function () {
                setStatus('Импорт: не удалось прочитать файл.');
            };
            reader.readAsText(file);
        }

        function applyImportedLayout(data) {
            layout = data;
            layout.pages = layout.pages || {};
            layout.freeform = true;
            layout.mode = 'html-portal';
            layout.version = Math.max(5, Number(layout.version || 5));
            if (!layout.artboardWidth) {
                layout.artboardWidth = 960;
            }
            if (!layout.artboardHeight) {
                layout.artboardHeight = 900;
            }
            portal = window.PortalForm.mergePortal(layout.portal || layout.form || portal);
            layout.portal = portal;
            ensurePages();
            selectedId = null;
            pageId = layout.pages.home ? 'home' : pageId;
            dirty = true;
            setStatus('Макет импортирован. Проверьте страницы и сохраните.');
            renderTabs();
            renderSide();
            renderCanvas();
            renderInspector();
        }

        function resetLayoutToDefault() {
            if (!window.confirm('Сбросить макет к виду по умолчанию?\n'
                + 'Текущие правки на холсте будут заменены. Чтобы применить на портале — нажмите «Сохранить».')) {
                return;
            }
            portal = window.PortalForm.defaultPortal();
            // Keep logo/accent from branding admin if present.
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
            renderTabs();
            renderSide();
            renderCanvas();
            renderInspector();
        }

        function defaultRadiusFor(el) {
            if (!el) {
                return 0;
            }
            if (el.type === 'button' || el.type === 'navButton') {
                return 999;
            }
            if (el.type === 'panel' || el.type === 'profileCard'
                    || el.type === 'createForm' || el.type === 'requestBody') {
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
                renderTabs();
                renderCanvas();
                renderInspector();
            };
        }

        function renderTools() {
            var host = document.getElementById('pd-tools');
            var tools = [
                { t: 'heading', label: 'Заголовок' },
                { t: 'text', label: 'Текст' },
                { t: 'image', label: 'Картинка' },
                { t: 'button', label: 'Кнопка' },
                { t: 'navButton', label: 'Кнопка меню' },
                { t: 'panel', label: 'Панель / подложка' },
                { t: 'brand', label: 'Бренд' }
            ];
            var html = '';
            var i;
            for (i = 0; i < tools.length; i++) {
                html += '<button type="button" class="aui-button pd-tool" data-add="'
                    + esc(tools[i].t) + '">+ ' + esc(tools[i].label) + '</button>';
            }
            host.innerHTML = html;
            host.onclick = function (evt) {
                var btn = evt.target.closest ? evt.target.closest('[data-add]') : null;
                if (!btn) {
                    return;
                }
                addElement(btn.getAttribute('data-add'));
            };
        }

        function addElement(type) {
            var els = elements();
            var el = {
                id: uid(type),
                type: type,
                x: 80,
                y: 80 + els.length * 12,
                h: type === 'heading' ? 48 : (type === 'navButton' || type === 'button' ? 40 : 80),
                w: type === 'image' ? 240 : (type === 'navButton' ? 140 : (type === 'button' ? 180 : 320)),
                z: 100 + els.length,
                locked: false,
                hidden: false,
                name: type === 'brand' ? 'Бренд' : (type === 'navButton' ? 'Кнопка меню' : type),
                props: {
                    text: type === 'heading' ? 'Новый заголовок'
                        : (type === 'text' ? 'Новый текст'
                            : (type === 'button' || type === 'navButton' ? 'Кнопка' : '')),
                    fontSize: type === 'heading' ? 28 : 14,
                    fontWeight: type === 'heading' ? 700 : 600,
                    color: type === 'navButton' || type === 'button' ? '#ffffff' : '#0f172a',
                    align: type === 'navButton' || type === 'button' ? 'center' : 'left',
                    background: type === 'panel' ? '#ffffff' : (type === 'navButton' ? '#0047BB' : 'transparent'),
                    useGradient: type === 'button' || type === 'navButton',
                    gradientFrom: portal.accentFrom || '#0047BB',
                    gradientTo: portal.accentTo || '#0097D2',
                    gradientAngle: 90,
                    borderRadius: (type === 'button' || type === 'navButton') ? 999 : 12,
                    padding: 8,
                    src: '',
                    href: '#/',
                    navKey: type === 'navButton' ? 'home' : '',
                    layout: 'list',
                    autoHeight: true,
                    tileRadius: 16,
                    tileGap: 10,
                    tileBg: '#ffffff',
                    tileBorder: '1px solid #e2e8f0',
                    columns: 2
                }
            };
            if (isChromeType(type)) {
                chromeElements().push(el);
            } else {
                layout.pages[pageId].elements = pageBodyOnly();
                layout.pages[pageId].elements.push(el);
            }
            selectedId = el.id;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            renderCanvas();
            renderInspector();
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

        function bindAcc(host, openMap, redraw) {
            host.addEventListener('click', function (evt) {
                var btn = evt.target.closest ? evt.target.closest('[data-acc-toggle]') : null;
                if (!btn) return;
                var id = btn.getAttribute('data-acc-toggle');
                openMap[id] = !openMap[id];
                if (redraw) redraw();
            });
        }

        function colorField(id, value) {
            return '<div class="pd-inline-color">'
                + '<input class="pd-input" type="color" id="' + esc(id) + '" value="' + esc(value) + '"/>'
                + '<input class="pd-input" id="' + esc(id) + '-hex" value="' + esc(value) + '"/>'
                + '</div>';
        }

        function syncColorPair(colorId) {
            var c = document.getElementById(colorId);
            var h = document.getElementById(colorId + '-hex');
            if (!c || !h) return;
            c.addEventListener('input', function () {
                h.value = c.value;
            });
            h.addEventListener('input', function () {
                if (/^#[0-9a-fA-F]{6}$/.test(h.value)) c.value = h.value;
            });
            h.addEventListener('change', function () {
                if (/^#[0-9a-fA-F]{6}$/.test(h.value)) c.value = h.value;
            });
        }

        function renderSide() {
            var host = document.getElementById('pd-side');
            var els = elements();
            var layers = '';
            var i;
            for (i = els.length - 1; i >= 0; i--) {
                var layerLabel = els[i].name || els[i].type;
                if (isChromeType(els[i].type)) {
                    layerLabel = 'Шапка · ' + layerLabel;
                }
                layers += '<div class="pd-layer-row'
                    + (els[i].id === selectedId ? ' is-active' : '')
                    + (isChromeType(els[i].type) ? ' is-chrome' : '')
                    + '" data-select="' + esc(els[i].id) + '">'
                    + '<button type="button" class="pd-layer-pick" data-select="'
                    + esc(els[i].id) + '">' + esc(layerLabel) + '</button>'
                    + '<button type="button" class="pd-layer-del" data-del="'
                    + esc(els[i].id) + '" title="Удалить">×</button>'
                    + '</div>';
            }

            var canvasBody = ''
                + '<div class="pd-presets" id="pf-presets">'
                +   '<button type="button" class="aui-button" data-w="720">720</button>'
                +   '<button type="button" class="aui-button" data-w="960">960</button>'
                +   '<button type="button" class="aui-button" data-w="1200">1200</button>'
                +   '<button type="button" class="aui-button" data-w="1440">1440</button>'
                + '</div>'
                + '<div class="pd-row pd-row-2">'
                +   cell('Ширина', '<input class="pd-input" type="number" id="pf-board-w" min="420" max="2000" value="'
                    + esc(layout.artboardWidth || 720) + '"/>')
                +   cell('Мин. высота', '<input class="pd-input" type="number" id="pf-board-h" min="400" max="4000" value="'
                    + esc(layout.artboardHeight || 900) + '"/>')
                + '</div>'
                + '<label class="pd-check"><input type="checkbox" id="pf-auto-h"'
                    + (layout.autoBoardHeight === false ? '' : ' checked') + '/> Авто-высота</label>'
                + '<div class="pd-row pd-row-2">'
                +   cell('Скругление', '<input class="pd-input" type="number" id="pf-board-radius" value="'
                    + esc(layout.boardRadius != null ? layout.boardRadius : 28) + '"/>')
                +   cell('Фон', '<input class="pd-input" id="pf-board-bg" value="'
                    + esc(layout.boardBackground || portal.cardBg || '#ffffff') + '"/>')
                + '</div>'
                + '<label class="pd-check"><input type="checkbox" id="pf-board-grad"'
                    + (layout.boardUseGradient ? ' checked' : '') + '/> Градиент</label>'
                + '<div class="pd-row pd-row-3">'
                +   cell('От', '<input class="pd-input" type="color" id="pf-board-gfrom" value="'
                    + esc(layout.boardGradientFrom || '#ffffff') + '"/>')
                +   cell('До', '<input class="pd-input" type="color" id="pf-board-gto" value="'
                    + esc(layout.boardGradientTo || '#f0f5fc') + '"/>')
                +   cell('Угол', '<input class="pd-input" type="number" id="pf-board-gangle" value="'
                    + esc(layout.boardGradientAngle != null ? layout.boardGradientAngle : 160) + '"/>')
                + '</div>';

            var brandBody = ''
                + '<div class="pd-row pd-row-2">'
                +   cell('Логотип', '<input class="pd-input" id="pf-logo-text" value="' + esc(portal.logoText || '') + '"/>')
                +   cell('Акцент', '<input class="pd-input" id="pf-logo-accent" value="' + esc(portal.logoAccent || '') + '"/>')
                + '</div>'
                + field('Файл логотипа', '<input class="pd-input pd-file" type="file" id="pf-logo-file" accept="image/*"/>')
                + '<input type="hidden" id="pf-logo-url" value="' + esc(portal.logoUrl || '') + '"/>'
                + '<div class="pd-row pd-row-2">'
                +   cell('Цвет 1', '<input class="pd-input" type="color" id="pf-accent-from" value="'
                    + esc(portal.accentFrom || '#0047BB') + '"/>')
                +   cell('Цвет 2', '<input class="pd-input" type="color" id="pf-accent-to" value="'
                    + esc(portal.accentTo || '#0097D2') + '"/>')
                + '</div>'
                + field('Фон страницы', '<input class="pd-input" id="pf-page-bg" value="' + esc(portal.pageBg || '') + '"/>')
                + field('Шрифт', '<input class="pd-input" id="pf-font-family" value="'
                    + esc(portal.fontFamily || 'Montserrat') + '"/>')
                + field('CSS', '<textarea class="pd-input pd-textarea" id="pf-custom-css" rows="3">'
                    + esc(portal.customCss || '') + '</textarea>');

            var layersBody = ''
                + '<div class="pd-layer-list">' + layers + '</div>'
                + '<button type="button" class="aui-button" id="pf-refresh-jsm" style="width:100%;margin-top:0.4rem;font-size:11px">'
                + 'Обновить JSM</button>';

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
            var portalsBody = ''
                + '<p class="pd-hint" style="margin:0 0 0.5rem;font-size:11px;color:#64748b">'
                + 'Порядок списка на главной. Сохраните макет после правок.</p>'
                + '<div class="pd-chrome-order" id="pd-portal-order">'
                + (portalRows || '<p class="pd-hint">Нет порталов — нажмите «Обновить JSM»</p>')
                + '</div>';

            host.innerHTML = ''
                + acc('canvas', 'Холст', sideOpen, canvasBody)
                + acc('brand', 'Бренд / тема', sideOpen, brandBody)
                + acc('portals', 'Порядок порталов', sideOpen, portalsBody)
                + acc('layers', 'Слои', sideOpen, layersBody);

            var nodes = host.querySelectorAll('input, textarea');
            for (i = 0; i < nodes.length; i++) {
                if (nodes[i].type === 'file') continue;
                nodes[i].addEventListener('input', onThemeEdit);
                nodes[i].addEventListener('change', onThemeEdit);
            }
            host.onclick = function (evt) {
                var tog = evt.target.closest ? evt.target.closest('[data-acc-toggle]') : null;
                if (tog) {
                    var aid = tog.getAttribute('data-acc-toggle');
                    sideOpen[aid] = !sideOpen[aid];
                    renderSide();
                    return;
                }
                var moveBtn = evt.target.closest ? evt.target.closest('[data-portal-move]') : null;
                if (moveBtn) {
                    evt.preventDefault();
                    evt.stopPropagation();
                    movePortalOrder(moveBtn.getAttribute('data-portal-id'),
                        Number(moveBtn.getAttribute('data-portal-move')) || 0);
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
                selectedId = btn.getAttribute('data-select');
                inspOpen.box = true;
                inspOpen.text = true;
                inspOpen.fill = true;
                renderSide();
                renderCanvas();
                renderInspector();
            };
            var refresh = document.getElementById('pf-refresh-jsm');
            if (refresh) refresh.addEventListener('click', loadJsmData);
            var presets = document.getElementById('pf-presets');
            if (presets) {
                presets.onclick = function (evt) {
                    var b = evt.target.closest ? evt.target.closest('[data-w]') : null;
                    if (!b) return;
                    document.getElementById('pf-board-w').value = b.getAttribute('data-w');
                    onThemeEdit();
                };
            }
            var logoFile = document.getElementById('pf-logo-file');
            if (logoFile) {
                logoFile.addEventListener('change', function () {
                    readImageFile(logoFile.files && logoFile.files[0], function (dataUrl) {
                        portal.logoUrl = dataUrl;
                        document.getElementById('pf-logo-url').value = dataUrl;
                        dirty = true;
                        setStatus('Логотип загружен. Сохраните.');
                        renderCanvas();
                    });
                });
            }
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

        function onThemeEdit() {
            portal.logoText = document.getElementById('pf-logo-text').value;
            portal.logoAccent = document.getElementById('pf-logo-accent').value;
            var logoUrlVal = document.getElementById('pf-logo-url').value;
            if (logoUrlVal && logoUrlVal.indexOf('…') < 0) {
                portal.logoUrl = logoUrlVal;
            }
            portal.accentFrom = document.getElementById('pf-accent-from').value;
            portal.accentTo = document.getElementById('pf-accent-to').value;
            portal.pageBg = document.getElementById('pf-page-bg').value;
            portal.fontFamily = document.getElementById('pf-font-family').value;
            portal.customCss = document.getElementById('pf-custom-css').value;
            layout.artboardWidth = Number(document.getElementById('pf-board-w').value) || 720;
            layout.artboardHeight = Number(document.getElementById('pf-board-h').value) || 900;
            layout.autoBoardHeight = document.getElementById('pf-auto-h').checked;
            layout.boardRadius = Number(document.getElementById('pf-board-radius').value);
            layout.boardBackground = document.getElementById('pf-board-bg').value;
            layout.boardUseGradient = document.getElementById('pf-board-grad').checked;
            layout.boardGradientFrom = document.getElementById('pf-board-gfrom').value;
            layout.boardGradientTo = document.getElementById('pf-board-gto').value;
            layout.boardGradientAngle = Number(document.getElementById('pf-board-gangle').value) || 160;
            portal.cardMaxWidth = String(layout.artboardWidth);
            portal.cardRadius = String(layout.boardRadius);
            portal.cardBg = layout.boardBackground || portal.cardBg;
            layout.portal = portal;
            dirty = true;
            setStatus('Есть несохранённые изменения');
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
                { id: '10', name: 'Инцидент', description: 'Что-то сломалось' },
                { id: '11', name: 'Запрос', description: 'Нужна помощь' }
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
                    summary: 'Что я просматриваю?',
                    currentStatus: { status: 'В процессе', statusCategory: 'INDETERMINATE' },
                    requestType: { id: '10', name: 'Инцидент' },
                    serviceDeskName: 'Служба технической поддержки',
                    reporter: { displayName: 'admin' }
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
                    types: typeList
                });
            }
            if (pageId === 'create') {
                return window.PortalForm.renderCreate({
                    portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                    deskId: String(desk.id), deskTitle: desk.projectName || 'Проект',
                    typeTitle: (typeList[0] && typeList[0].name) || 'Заявка',
                    fieldsHtml: '<div class="cp-field"><label>Тема</label><div class="pf-input-wrap">'
                        + '<input value="Пример" disabled/></div></div>'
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
                return window.PortalForm.renderRequest({
                    portal: p, layout: layout, userName: userName, userAvatarUrl: userAvatarUrl,
                    issueKey: 'STP-1', summary: 'Пример заявки',
                    bodyHtml: '<div class="pf-panel"><dl><dt>Статус</dt><dd>Открыто</dd></dl></div>'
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
            var layers = host.querySelectorAll('.pf-layer');
            var i;
            for (i = 0; i < layers.length; i++) {
                var id = layers[i].getAttribute('data-el-id');
                layers[i].classList.add('pd-selectable');
                if (id === selectedId) {
                    layers[i].classList.add('is-selected');
                    layers[i].innerHTML += ''
                        + '<div class="pd-handles" data-handles="' + esc(id) + '">'
                        +   '<i data-handle="nw"></i><i data-handle="ne"></i>'
                        +   '<i data-handle="sw"></i><i data-handle="se"></i>'
                        + '</div>';
                }
            }
            setTimeout(fitBoardToContent, 0);
            setTimeout(fitBoardToContent, 50);
        }

        function fitBoardToContent() {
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
                    els[i].w = Number(layout.artboardWidth || 720);
                }
            }
        }

        function bindCanvas() {
            var wrap = document.getElementById('pd-canvas-wrap');
            wrap.addEventListener('mousedown', onPointerDown);
            window.addEventListener('mousemove', onPointerMove);
            window.addEventListener('mouseup', onPointerUp);
            window.addEventListener('keydown', function (evt) {
                var key = evt.key || '';
                if (key !== 'Delete' && key !== 'Backspace') {
                    return;
                }
                var tag = (evt.target && evt.target.tagName || '').toLowerCase();
                if (tag === 'input' || tag === 'textarea' || tag === 'select'
                        || (evt.target && evt.target.isContentEditable)) {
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

        function onPointerDown(evt) {
            var handle = evt.target.getAttribute && evt.target.getAttribute('data-handle');
            var layer = evt.target.closest ? evt.target.closest('.pf-layer') : null;
            if (!layer) {
                selectedId = null;
                renderCanvas();
                renderInspector();
                renderSide();
                return;
            }
            var id = layer.getAttribute('data-el-id');
            var el = findEl(id);
            if (!el) {
                return;
            }
            evt.preventDefault();
            selectedId = id;
            inspOpen.box = true;
            inspOpen.fill = true;
            // Locked layers can still be selected (and deleted) — just not dragged.
            if (!el.locked) {
                var pt = boardPoint(evt);
                drag = {
                    id: id,
                    mode: handle ? 'resize' : 'move',
                    handle: handle || '',
                    startX: pt.x,
                    startY: pt.y,
                    origX: el.x,
                    origY: el.y,
                    origW: el.w,
                    origH: el.h
                };
            } else {
                drag = null;
            }
            renderCanvas();
            renderInspector();
            renderSide();
        }

        function onPointerMove(evt) {
            if (!drag) {
                return;
            }
            var el = findEl(drag.id);
            if (!el) {
                return;
            }
            var pt = boardPoint(evt);
            var dx = pt.x - drag.startX;
            var dy = pt.y - drag.startY;
            if (drag.mode === 'move') {
                el.x = Math.round(Math.max(0, drag.origX + dx));
                el.y = Math.round(Math.max(0, drag.origY + dy));
            } else {
                var w = drag.origW;
                var h = drag.origH;
                var x = drag.origX;
                var y = drag.origY;
                if (drag.handle.indexOf('e') >= 0) {
                    w = Math.max(40, drag.origW + dx);
                }
                if (drag.handle.indexOf('s') >= 0) {
                    h = Math.max(24, drag.origH + dy);
                }
                if (drag.handle.indexOf('w') >= 0) {
                    w = Math.max(40, drag.origW - dx);
                    x = drag.origX + (drag.origW - w);
                }
                if (drag.handle.indexOf('n') >= 0) {
                    h = Math.max(24, drag.origH - dy);
                    y = drag.origY + (drag.origH - h);
                }
                el.x = Math.round(Math.max(0, x));
                el.y = Math.round(Math.max(0, y));
                el.w = Math.round(w);
                el.h = Math.round(h);
            }
            dirty = true;
            var node = document.querySelector('.pf-layer[data-el-id="' + drag.id + '"]');
            if (node) {
                node.style.left = el.x + 'px';
                node.style.top = el.y + 'px';
                node.style.width = el.w + 'px';
                node.style.height = el.h + 'px';
            }
            var ix = document.getElementById('el-x');
            if (ix) {
                document.getElementById('el-x').value = el.x;
                document.getElementById('el-y').value = el.y;
                document.getElementById('el-w').value = el.w;
                document.getElementById('el-h').value = el.h;
            }
        }

        function onPointerUp() {
            if (drag) {
                setStatus('Есть несохранённые изменения');
                fitBoardToContent();
                renderInspector();
            }
            drag = null;
        }



        function renderInspector() {
            var host = document.getElementById('pd-inspector');
            var el = selectedId ? findEl(selectedId) : null;
            if (!el) {
                host.innerHTML = '<div class="pd-empty-insp">Выберите блок на холсте или в списке слоёв. '
                    + 'Удалить: кнопка × в списке слоёв, «Удалить» справа или клавиша Delete.</div>';
                return;
            }
            var p = el.props || (el.props = {});
            var isList = el.type === 'projectList' || el.type === 'typeList' || el.type === 'requestList';
            var isBtn = el.type === 'button' || el.type === 'navButton';
            var isTextual = el.type === 'heading' || el.type === 'text' || isBtn || el.type === 'panel';
            var showMedia = el.type === 'image' || el.type === 'brand' || el.type === 'button';

            var boxBody = ''
                + field('Имя', '<input class="pd-input" id="el-name" value="' + esc(el.name || '') + '"/>')
                + '<div class="pd-row pd-row-4">'
                +   cell('X', '<input class="pd-input" type="number" id="el-x" value="' + esc(el.x) + '"/>')
                +   cell('Y', '<input class="pd-input" type="number" id="el-y" value="' + esc(el.y) + '"/>')
                +   cell('W', '<input class="pd-input" type="number" id="el-w" value="' + esc(el.w) + '"/>')
                +   cell('H', '<input class="pd-input" type="number" id="el-h" value="' + esc(el.h) + '"/>')
                + '</div>';

            var textBody = ''
                + (isTextual || el.type === 'navButton'
                    ? field('Текст', '<textarea class="pd-input pd-textarea" id="el-text" rows="2">' + esc(p.text || '') + '</textarea>')
                    : '<input type="hidden" id="el-text" value="' + esc(p.text || '') + '"/>')
                + '<div class="pd-row pd-row-2">'
                +   cell('Размер', '<input class="pd-input" type="number" id="el-fs" value="'
                    + esc(p.fontSize != null ? p.fontSize : 16) + '"/>')
                +   cell('Вес', '<select class="pd-input" id="el-fw">'
                    + opt(400, p.fontWeight, '400') + opt(500, p.fontWeight, '500')
                    + opt(600, p.fontWeight, '600') + opt(700, p.fontWeight || 700, '700')
                    + '</select>')
                + '</div>'
                + field('Шрифт', '<input class="pd-input" id="el-ff" value="'
                    + esc(p.fontFamily || portal.fontFamily || 'Montserrat') + '"/>')
                + '<div class="pd-row pd-row-2">'
                +   cell('Цвет', '<input class="pd-input" type="color" id="el-color" value="'
                    + esc(colorOr(p.color, '#0f172a')) + '"/>')
                +   cell('Выравнивание', '<select class="pd-input" id="el-align">'
                    + '<option value="left"' + sel(p.align, 'left') + '>Слева</option>'
                    + '<option value="center"' + sel(p.align, 'center') + '>Центр</option>'
                    + '<option value="right"' + sel(p.align, 'right') + '>Справа</option>'
                    + '</select>')
                + '</div>';

            var radiusDefault = defaultRadiusFor(el);
            var radiusVal = p.borderRadius != null ? p.borderRadius : radiusDefault;
            var borderParts = parseBorderParts(p);
            var bgVal = p.background || '';
            var bgColorVal = /^#[0-9a-fA-F]{6}$/.test(bgVal) ? bgVal : '#ffffff';
            var radiusLabel = isBtn ? 'Скругление кнопки' : 'Скругление';
            var radiusQuick = isBtn
                ? ('<div class="pd-radius-quick">'
                    + '<label class="pd-field" style="margin:0 0 0.45rem"><span>' + radiusLabel
                    + ' (0–999)</span>'
                    + '<div class="pd-row pd-row-2" style="align-items:center">'
                    +   '<input class="pd-input" type="range" id="el-radius-range" min="0" max="40" value="'
                    +     esc(Math.min(40, Number(radiusVal) || 0)) + '"/>'
                    +   '<input class="pd-input" type="number" id="el-radius" min="0" max="999" value="'
                    +     esc(radiusVal) + '"/>'
                    + '</div></label>'
                    + '<div class="pd-radius-presets">'
                    +   '<button type="button" class="aui-button" data-radius-set="0">0</button>'
                    +   '<button type="button" class="aui-button" data-radius-set="8">8</button>'
                    +   '<button type="button" class="aui-button" data-radius-set="16">16</button>'
                    +   '<button type="button" class="aui-button" data-radius-set="999">pill</button>'
                    + '</div></div>')
                : '';
            var fillBody = ''
                + (isBtn ? '' : ('<div class="pd-row pd-row-2">'
                    +   cell(radiusLabel, '<input class="pd-input" type="number" id="el-radius" min="0" max="999" value="'
                        + esc(radiusVal) + '"/>')
                    +   cell('Отступ', '<input class="pd-input" type="number" id="el-pad" min="0" max="120" value="'
                        + esc(p.padding != null ? p.padding : (el.type === 'panel' ? 8 : 0)) + '"/>')
                    + '</div>'))
                + (isBtn
                    ? cell('Отступ', '<input class="pd-input" type="number" id="el-pad" min="0" max="120" value="'
                        + esc(p.padding != null ? p.padding : 8) + '"/>')
                    : '')
                + field('Фон / подложка',
                    '<div class="pd-inline-color">'
                    +   '<input class="pd-input" type="color" id="el-bg-color" value="' + esc(bgColorVal) + '"/>'
                    +   '<input class="pd-input" id="el-bg" placeholder="#ffffff или transparent" value="'
                    +     esc(bgVal) + '"/>'
                    + '</div>')
                + '<div class="pd-row pd-row-3">'
                +   cell('Обводка, px', '<input class="pd-input" type="number" id="el-bw" min="0" max="20" value="'
                    + esc(borderParts.width) + '"/>')
                +   cell('Стиль', '<select class="pd-input" id="el-bs">'
                    + '<option value="solid"' + sel(borderParts.style, 'solid') + '>solid</option>'
                    + '<option value="dashed"' + sel(borderParts.style, 'dashed') + '>dashed</option>'
                    + '<option value="dotted"' + sel(borderParts.style, 'dotted') + '>dotted</option>'
                    + '<option value="none"' + sel(borderParts.style, 'none') + '>none</option>'
                    + '</select>')
                +   cell('Цвет обводки', '<input class="pd-input" type="color" id="el-bc" value="'
                    + esc(colorOr(borderParts.color, '#e2e8f0')) + '"/>')
                + '</div>'
                + field('Тень', '<input class="pd-input" id="el-shadow" placeholder="0 8px 24px rgba(15,23,42,.12)" value="'
                    + esc(p.boxShadow || '') + '"/>')
                + '<label class="pd-check"><input type="checkbox" id="el-grad"'
                    + (p.useGradient ? ' checked' : '') + '/> Градиент фона</label>'
                + '<div class="pd-row pd-row-3">'
                +   cell('От', '<input class="pd-input" type="color" id="el-gfrom" value="'
                    + esc(colorOr(p.gradientFrom, portal.accentFrom || '#0047BB')) + '"/>')
                +   cell('До', '<input class="pd-input" type="color" id="el-gto" value="'
                    + esc(colorOr(p.gradientTo, portal.accentTo || '#0097D2')) + '"/>')
                +   cell('Угол', '<input class="pd-input" type="number" id="el-gangle" value="'
                    + esc(p.gradientAngle != null ? p.gradientAngle : 135) + '"/>')
                + '</div>';

            var extraBody = '';
            var linkable = isBtn || el.type === 'navButton' || el.type === 'brand'
                || el.type === 'image' || el.type === 'heading' || el.type === 'text'
                || el.type === 'panel';
            if (linkable) {
                extraBody += field('Ссылка / триггер',
                    '<input class="pd-input" id="el-href" placeholder="#/ или https://…" value="'
                    + esc(p.href || (el.type === 'brand' ? '#/' : '')) + '"/>');
            } else {
                extraBody += '<input type="hidden" id="el-href" value="' + esc(p.href || '') + '"/>';
            }
            if (el.type === 'navButton') {
                extraBody += ''
                    + field('Ключ', '<select class="pd-input" id="el-navkey">'
                        + '<option value="home"' + sel(p.navKey, 'home') + '>home</option>'
                        + '<option value="requests"' + sel(p.navKey, 'requests') + '>requests</option>'
                        + '<option value="profile"' + sel(p.navKey, 'profile') + '>profile</option>'
                        + '</select>')
                    + (p.navKey === 'profile'
                        ? '<label class="pd-check"><input type="checkbox" id="el-show-label"'
                            + (p.showLabel === true ? ' checked' : '') + '/> Показывать ФИО</label>'
                        : '<input type="hidden" id="el-show-label" value=""/>')
                    + '<div class="pd-row pd-row-2">'
                    +   cell('Неактив. фон', '<input class="pd-input" id="el-inact-bg" value="'
                        + esc(p.inactiveBackground || '#eef2f7') + '"/>')
                    +   cell('Неактив. цвет', '<input class="pd-input" type="color" id="el-inact-color" value="'
                        + esc(colorOr(p.inactiveColor, '#334155')) + '"/>')
                    + '</div>'
                    + '<label class="pd-check"><input type="checkbox" id="el-act-grad"'
                        + (p.activeUseGradient !== false ? ' checked' : '') + '/> Актив: градиент</label>'
                    + '<div class="pd-row pd-row-2">'
                    +   cell('Актив. фон', '<input class="pd-input" id="el-act-bg" value="'
                        + esc(p.activeBackground || '') + '"/>')
                    +   cell('Актив. цвет', '<input class="pd-input" type="color" id="el-act-color" value="'
                        + esc(colorOr(p.activeColor, '#ffffff')) + '"/>')
                    + '</div>';
                inspOpen.extra = true;
            }
            if (showMedia || el.type === 'image') {
                extraBody += field('Картинка', '<input class="pd-input pd-file" type="file" id="el-file" accept="image/*"/>')
                    + '<input type="hidden" id="el-src" value="' + esc(p.src || '') + '"/>';
            } else {
                extraBody += '<input type="hidden" id="el-src" value="' + esc(p.src || '') + '"/>'
                    + '<input type="file" id="el-file" accept="image/*" style="display:none"/>';
            }
            if (isList) {
                extraBody += ''
                    + field('Вид', '<select class="pd-input" id="el-layout">'
                        + '<option value="list"' + sel(p.layout || 'list', 'list') + '>Список</option>'
                        + '<option value="grid"' + sel(p.layout, 'grid') + '>Сетка</option>'
                        + '<option value="cards"' + sel(p.layout, 'cards') + '>Карточки</option>'
                        + '</select>')
                    + '<div class="pd-row pd-row-3">'
                    +   cell('Колонки', '<input class="pd-input" type="number" id="el-cols" min="1" max="4" value="'
                        + esc(p.columns || 2) + '"/>')
                    +   cell('Зазор', '<input class="pd-input" type="number" id="el-gap" value="'
                        + esc(p.tileGap != null ? p.tileGap : 10) + '"/>')
                    +   cell('Радиус', '<input class="pd-input" type="number" id="el-tile-radius" value="'
                        + esc(p.tileRadius != null ? p.tileRadius : 16) + '"/>')
                    + '</div>'
                    + '<div class="pd-row pd-row-2">'
                    +   cell('Фон плитки', '<input class="pd-input" id="el-tile-bg" value="'
                        + esc(p.tileBg || '#ffffff') + '"/>')
                    +   cell('Рамка', '<input class="pd-input" id="el-tile-border" value="'
                        + esc(p.tileBorder || '1px solid #e2e8f0') + '"/>')
                    + '</div>'
                    + '<label class="pd-check"><input type="checkbox" id="el-auto"'
                        + (p.autoHeight === false ? '' : ' checked') + '/> Авто-высота</label>';
                inspOpen.extra = true;
            } else {
                extraBody += '<input type="hidden" id="el-layout" value="' + esc(p.layout || 'list') + '"/>'
                    + '<input type="hidden" id="el-cols" value="' + esc(p.columns || 2) + '"/>'
                    + '<input type="hidden" id="el-gap" value="' + esc(p.tileGap != null ? p.tileGap : 10) + '"/>'
                    + '<input type="hidden" id="el-tile-radius" value="' + esc(p.tileRadius != null ? p.tileRadius : 16) + '"/>'
                    + '<input type="hidden" id="el-tile-bg" value="' + esc(p.tileBg || '#ffffff') + '"/>'
                    + '<input type="hidden" id="el-tile-border" value="' + esc(p.tileBorder || '') + '"/>'
                    + '<input type="hidden" id="el-auto" value="1"/>';
            }

            if (isBtn) {
                inspOpen.fill = true;
            }

            host.innerHTML = ''
                + '<div class="pd-insp-head">'
                +   '<div class="pd-insp-type">' + esc(el.type) + '</div>'
                +   '<div class="pd-insp-title">' + esc(el.name || el.type) + '</div>'
                + '</div>'
                + radiusQuick
                + acc('box', 'Позиция', inspOpen, boxBody)
                + acc('text', 'Текст и цвет', inspOpen, textBody)
                + acc('fill', 'Оформление', inspOpen, fillBody)
                + (extraBody ? acc('extra', isList ? 'Список' : (el.type === 'navButton' ? 'Навигация' : 'Ещё'), inspOpen, extraBody) : '')
                + '<div class="pd-insp-actions">'
                +   '<button type="button" class="aui-button" id="el-front">Вперёд</button>'
                +   '<button type="button" class="aui-button" id="el-hide">' + (el.hidden ? 'Показать' : 'Скрыть') + '</button>'
                +   '<button type="button" class="aui-button pd-danger" id="el-del">Удалить</button>'
                + '</div>';

            host.onclick = function (evt) {
                var radiusSet = evt.target.closest ? evt.target.closest('[data-radius-set]') : null;
                if (radiusSet) {
                    evt.preventDefault();
                    var radiusInput = document.getElementById('el-radius');
                    var radiusRange = document.getElementById('el-radius-range');
                    var nextRadius = Number(radiusSet.getAttribute('data-radius-set'));
                    if (radiusInput) radiusInput.value = String(nextRadius);
                    if (radiusRange) radiusRange.value = String(Math.min(40, nextRadius));
                    applyInspector();
                    return;
                }
                var tog = evt.target.closest ? evt.target.closest('[data-acc-toggle]') : null;
                if (!tog) return;
                var aid = tog.getAttribute('data-acc-toggle');
                inspOpen[aid] = !inspOpen[aid];
                renderInspector();
            };

            var radiusRangeEl = document.getElementById('el-radius-range');
            var radiusNumEl = document.getElementById('el-radius');
            if (radiusRangeEl && radiusNumEl) {
                radiusRangeEl.addEventListener('input', function () {
                    radiusNumEl.value = radiusRangeEl.value;
                    applyInspector();
                });
                radiusNumEl.addEventListener('input', function () {
                    var n = Number(radiusNumEl.value);
                    if (!isNaN(n)) {
                        radiusRangeEl.value = String(Math.min(40, Math.max(0, n)));
                    }
                });
            }

            var bgColor = document.getElementById('el-bg-color');
            var bgText = document.getElementById('el-bg');
            if (bgColor && bgText) {
                bgColor.addEventListener('input', function () {
                    bgText.value = bgColor.value;
                    applyInspector();
                });
            }

            var nodes = host.querySelectorAll('input, textarea, select');
            var ni;
            for (ni = 0; ni < nodes.length; ni++) {
                if (nodes[ni].type === 'file') continue;
                if (nodes[ni].id === 'el-bg-color') continue;
                nodes[ni].addEventListener('input', applyInspector);
                nodes[ni].addEventListener('change', applyInspector);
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
                el.z = maxZ() + 1;
                dirty = true;
                renderCanvas();
            };
            document.getElementById('el-hide').onclick = function () {
                el.hidden = !el.hidden;
                dirty = true;
                renderCanvas();
                renderInspector();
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
            var chromeNote = isChromeType(el.type)
                ? ' Блок из общей шапки — исчезнет на всех страницах.'
                : '';
            if (!window.confirm('Удалить блок «' + label + '»?' + chromeNote)) {
                return;
            }
            removeElById(id);
            // Keep page body clean of chrome duplicates.
            layout.pages[pageId].elements = pageBodyOnly();
            if (selectedId === id) {
                selectedId = null;
            }
            dirty = true;
            setStatus('Блок удалён. Сохраните изменения.');
            renderSide();
            renderCanvas();
            renderInspector();
            fitBoardToContent();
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


        function applyInspector() {
            var el = findEl(selectedId);
            if (!el) return;
            el.name = document.getElementById('el-name').value;
            el.x = Number(document.getElementById('el-x').value) || 0;
            el.y = Number(document.getElementById('el-y').value) || 0;
            el.w = Math.max(24, Number(document.getElementById('el-w').value) || 40);
            el.h = Math.max(16, Number(document.getElementById('el-h').value) || 24);
            el.props = el.props || {};
            el.props.text = document.getElementById('el-text').value;
            el.props.fontSize = Number(document.getElementById('el-fs').value) || 16;
            el.props.fontWeight = Number(document.getElementById('el-fw').value) || 500;
            el.props.fontFamily = document.getElementById('el-ff').value;
            el.props.color = document.getElementById('el-color').value;
            el.props.align = document.getElementById('el-align').value;
            el.props.borderRadius = Number(document.getElementById('el-radius').value);
            if (isNaN(el.props.borderRadius)) el.props.borderRadius = 0;
            var padEl = document.getElementById('el-pad');
            if (padEl) {
                el.props.padding = Number(padEl.value);
                if (isNaN(el.props.padding)) el.props.padding = 0;
            }
            el.props.background = document.getElementById('el-bg').value;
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
            if (layoutEl) el.props.layout = layoutEl.value || 'list';
            var cols = document.getElementById('el-cols');
            if (cols) el.props.columns = Number(cols.value) || 2;
            var gap = document.getElementById('el-gap');
            if (gap) el.props.tileGap = Number(gap.value) || 0;
            var tr = document.getElementById('el-tile-radius');
            if (tr) el.props.tileRadius = Number(tr.value) || 0;
            var tb = document.getElementById('el-tile-bg');
            if (tb) el.props.tileBg = tb.value;
            var tborder = document.getElementById('el-tile-border');
            if (tborder) el.props.tileBorder = tborder.value;
            var auto = document.getElementById('el-auto');
            if (auto && auto.type === 'checkbox') {
                el.props.autoHeight = auto.checked;
            }
            if (el.type === 'heading' && pageId === 'home') portal.homeTitle = el.props.text;
            if (el.type === 'text' && pageId === 'home') portal.homeSubtitle = el.props.text;
            if (el.type === 'navButton' && el.props.navKey === 'home') portal.navProjects = el.props.text;
            if (el.type === 'navButton' && el.props.navKey === 'requests') portal.navRequests = el.props.text;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            renderCanvas();
        }

        function saveAll() {
            if (saving) {
                return;
            }
            saving = true;
            setStatus('Сохранение…');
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

            var pending = 2;
            var okLayout = false;
            var okBrand = false;
            var errMsg = '';
            function doneOne() {
                pending -= 1;
                if (pending > 0) {
                    return;
                }
                saving = false;
                if (okLayout) {
                    dirty = false;
                    setStatus(okBrand ? 'Сохранено. Откройте портал (F5).'
                        : 'Макет сохранён; бренд: ' + (errMsg || 'ошибка'));
                } else {
                    setStatus(errMsg || 'Ошибка сохранения');
                }
            }
            sendJson('PUT', api('/rest/dynamic-fields/1.0/portal-layout'), layout, function () {
                okLayout = true;
                doneOne();
            }, function (code, text) {
                errMsg = 'Макет: HTTP ' + code + (text ? ' — ' + String(text).slice(0, 160) : '');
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
                    + ', заявок ' + requests.length);
                renderCanvas();
            }
            getJson(api('/rest/servicedeskapi/servicedesk?limit=50'), function (text) {
                desks = pageValues(parseJson(text, {}));
                if (!desks.length) {
                    types = [];
                    tick();
                    return;
                }
                getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(desks[0].id)
                        + '/requesttype?limit=100'),
                    function (typeText) {
                        types = pageValues(parseJson(typeText, {}));
                        tick();
                    }, function () {
                        types = [];
                        tick();
                    });
            }, function () {
                desks = [];
                types = [];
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
            var stored = readBootJson('pd-layout-json') || {};
            if (stored && (stored.portal || stored.form || stored.pages)) {
                layout = stored;
                portal = window.PortalForm.mergePortal(stored.portal || stored.form || portal);
                layout.portal = portal;
                if (stored.freeform || (stored.pages && stored.pages.home
                        && stored.pages.home.elements && stored.pages.home.elements.length)) {
                    layout.freeform = true;
                }
            }
            ensurePages();
            layout.freeform = true;
            if (layout.autoBoardHeight == null) layout.autoBoardHeight = true;
            if (layout.boardRadius == null) layout.boardRadius = 28;
            // migrate legacy single nav → separate buttons
            var pn;
            for (pn in layout.pages) {
                if (!layout.pages.hasOwnProperty(pn)) continue;
                layout.pages[pn].elements = window.PortalForm.migrateNavElements(
                    layout.pages[pn].elements || [], pn, portal);
            }
            buildUi();
            loadJsmData();
            setStatus(dirty ? 'Новый макет — сохраните после правок' : 'Готово к редактированию');
        }

        boot();
    }
})();
