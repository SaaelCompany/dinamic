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
            artboardWidth: 720,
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
                }
            }
            layout.freeform = true;
            layout.mode = 'html-portal';
            layout.portal = portal;
            if (!layout.artboardWidth) {
                layout.artboardWidth = Number(portal.cardMaxWidth || 720) || 720;
            }
            if (!layout.artboardHeight) {
                layout.artboardHeight = 900;
            }
        }

        function elements() {
            ensurePages();
            return layout.pages[pageId].elements;
        }

        function findEl(id) {
            var els = elements();
            var i;
            for (i = 0; i < els.length; i++) {
                if (els[i].id === id) {
                    return els[i];
                }
            }
            return null;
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
                +       '<div class="pd-form-hint">Тот же HTML-портал. Перетаскивайте блоки, меняйте размер, '
                +         'текст, шрифт, цвет и выравнивание — как на макете.</div>'
                +     '</div>'
                +     '<div class="pd-form-actions">'
                +       '<a class="aui-button" href="' + esc(portalPath) + '" target="_blank" rel="noopener">Открыть портал</a>'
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
            bindCanvas();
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
                { t: 'panel', label: 'Панель' },
                { t: 'brand', label: 'Бренд' },
                { t: 'nav', label: 'Навигация' }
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
                w: type === 'image' ? 240 : 320,
                h: type === 'heading' ? 48 : (type === 'nav' ? 44 : 80),
                z: 100 + els.length,
                locked: false,
                hidden: false,
                name: type,
                props: {
                    text: type === 'heading' ? 'Новый заголовок'
                        : (type === 'text' ? 'Новый текст' : (type === 'button' ? 'Кнопка' : '')),
                    fontSize: type === 'heading' ? 28 : 16,
                    fontWeight: type === 'heading' ? 700 : 500,
                    color: '#0f172a',
                    align: 'left',
                    background: type === 'panel' ? '#ffffff' : 'transparent',
                    borderRadius: type === 'button' ? 999 : 12,
                    padding: 8,
                    src: '',
                    href: '#/'
                }
            };
            els.push(el);
            selectedId = el.id;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            renderCanvas();
            renderInspector();
        }

        function field(label, control) {
            return '<div class="pd-field"><label>' + esc(label) + '</label>' + control + '</div>';
        }

        function renderSide() {
            var host = document.getElementById('pd-side');
            var els = elements();
            var layers = '';
            var i;
            for (i = els.length - 1; i >= 0; i--) {
                layers += '<button type="button" class="pd-layer-row'
                    + (els[i].id === selectedId ? ' is-active' : '')
                    + '" data-select="' + esc(els[i].id) + '">'
                    + esc(els[i].name || els[i].type) + '</button>';
            }
            host.innerHTML = ''
                + '<h3>Бренд / тема</h3>'
                + field('Текст логотипа', '<input class="pd-input" id="pf-logo-text" value="'
                    + esc(portal.logoText || '') + '"/>')
                + field('Акцент', '<input class="pd-input" id="pf-logo-accent" value="'
                    + esc(portal.logoAccent || '') + '"/>')
                + field('URL логотипа', '<input class="pd-input" id="pf-logo-url" value="'
                    + esc(portal.logoUrl || '') + '"/>')
                + field('Цвет 1', '<input class="pd-input" type="color" id="pf-accent-from" value="'
                    + esc(portal.accentFrom || '#0047BB') + '"/>')
                + field('Цвет 2', '<input class="pd-input" type="color" id="pf-accent-to" value="'
                    + esc(portal.accentTo || '#0097D2') + '"/>')
                + field('Фон страницы', '<input class="pd-input" id="pf-page-bg" value="'
                    + esc(portal.pageBg || '') + '"/>')
                + field('Ширина холста', '<input class="pd-input" type="number" id="pf-board-w" value="'
                    + esc(layout.artboardWidth || 720) + '"/>')
                + field('Высота холста', '<input class="pd-input" type="number" id="pf-board-h" value="'
                    + esc(layout.artboardHeight || 900) + '"/>')
                + field('Шрифт темы', '<input class="pd-input" id="pf-font-family" value="'
                    + esc(portal.fontFamily || 'Montserrat') + '"/>')
                + field('Свой CSS', '<textarea class="pd-input pd-textarea" id="pf-custom-css" rows="5">'
                    + esc(portal.customCss || '') + '</textarea>')
                + '<h3>Слои страницы</h3>'
                + '<div class="pd-layer-list">' + layers + '</div>'
                + '<button type="button" class="aui-button" id="pf-refresh-jsm">Обновить данные JSM</button>';

            var nodes = host.querySelectorAll('input, textarea');
            for (i = 0; i < nodes.length; i++) {
                nodes[i].addEventListener('input', onThemeEdit);
                nodes[i].addEventListener('change', onThemeEdit);
            }
            host.onclick = function (evt) {
                var btn = evt.target.closest ? evt.target.closest('[data-select]') : null;
                if (btn) {
                    selectedId = btn.getAttribute('data-select');
                    renderSide();
                    renderCanvas();
                    renderInspector();
                }
            };
            var refresh = document.getElementById('pf-refresh-jsm');
            if (refresh) {
                refresh.addEventListener('click', loadJsmData);
            }
        }

        function onThemeEdit() {
            portal.logoText = document.getElementById('pf-logo-text').value;
            portal.logoAccent = document.getElementById('pf-logo-accent').value;
            portal.logoUrl = document.getElementById('pf-logo-url').value;
            portal.accentFrom = document.getElementById('pf-accent-from').value;
            portal.accentTo = document.getElementById('pf-accent-to').value;
            portal.pageBg = document.getElementById('pf-page-bg').value;
            portal.fontFamily = document.getElementById('pf-font-family').value;
            portal.customCss = document.getElementById('pf-custom-css').value;
            layout.artboardWidth = Number(document.getElementById('pf-board-w').value) || 720;
            layout.artboardHeight = Number(document.getElementById('pf-board-h').value) || 900;
            portal.cardMaxWidth = String(layout.artboardWidth);
            layout.portal = portal;
            dirty = true;
            setStatus('Есть несохранённые изменения');
            renderCanvas();
        }

        function sampleProjects() {
            if (desks.length) {
                return desks.map(function (d) {
                    return {
                        id: d.id,
                        name: d.name,
                        projectName: d.projectName || d.name,
                        projectKey: d.projectKey,
                        description: d.description,
                        iconUrl: ''
                    };
                });
            }
            return [{
                id: '1',
                projectName: 'Служба технической поддержки',
                projectKey: 'STP',
                description: 'STP'
            }];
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
                { issueKey: 'STP-1', summary: 'Пример', currentStatus: { status: 'Открыто' } }
            ];
        }

        function previewHtml() {
            var p = window.PortalForm.mergePortal(portal);
            var userName = me.displayName || 'admin';
            var projects = sampleProjects();
            var typeList = sampleTypes();
            var desk = projects[0] || { id: '1', projectName: 'Проект' };
            layout.portal = p;
            layout.freeform = true;
            if (pageId === 'desk') {
                return window.PortalForm.renderDesk({
                    portal: p, layout: layout, userName: userName,
                    deskId: String(desk.id), deskTitle: desk.projectName || desk.name,
                    types: typeList
                });
            }
            if (pageId === 'create') {
                return window.PortalForm.renderCreate({
                    portal: p, layout: layout, userName: userName,
                    deskId: String(desk.id), deskTitle: desk.projectName || 'Проект',
                    typeTitle: (typeList[0] && typeList[0].name) || 'Заявка',
                    fieldsHtml: '<div class="cp-field"><label>Тема</label><div class="pf-input-wrap">'
                        + '<input value="Пример" disabled/></div></div>'
                });
            }
            if (pageId === 'requests') {
                return window.PortalForm.renderRequests({
                    portal: p, layout: layout, userName: userName, items: sampleRequests()
                });
            }
            if (pageId === 'profile') {
                return window.PortalForm.renderProfile({
                    portal: p, layout: layout, userName: userName,
                    name: me.displayName || userName,
                    email: me.emailAddress || '',
                    key: me.name || '',
                    avatarUrl: ''
                });
            }
            if (pageId === 'request') {
                return window.PortalForm.renderRequest({
                    portal: p, layout: layout, userName: userName,
                    issueKey: 'STP-1', summary: 'Пример заявки',
                    bodyHtml: '<div class="pf-panel"><dl><dt>Статус</dt><dd>Открыто</dd></dl></div>'
                });
            }
            return window.PortalForm.renderHome({
                portal: p, layout: layout, userName: userName, projects: projects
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
        }

        function bindCanvas() {
            var wrap = document.getElementById('pd-canvas-wrap');
            wrap.addEventListener('mousedown', onPointerDown);
            window.addEventListener('mousemove', onPointerMove);
            window.addEventListener('mouseup', onPointerUp);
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
            if (!el || el.locked) {
                return;
            }
            evt.preventDefault();
            selectedId = id;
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
                renderInspector();
            }
            drag = null;
        }

        function renderInspector() {
            var host = document.getElementById('pd-inspector');
            var el = selectedId ? findEl(selectedId) : null;
            if (!el) {
                host.innerHTML = '<div class="pd-form-hint">Выберите блок на холсте или в списке слоёв.</div>';
                return;
            }
            var p = el.props || (el.props = {});
            host.innerHTML = ''
                + '<h3>' + esc(el.name || el.type) + '</h3>'
                + field('Имя слоя', '<input class="pd-input" id="el-name" value="' + esc(el.name || '') + '"/>')
                + field('X', '<input class="pd-input" type="number" id="el-x" value="' + esc(el.x) + '"/>')
                + field('Y', '<input class="pd-input" type="number" id="el-y" value="' + esc(el.y) + '"/>')
                + field('Ширина', '<input class="pd-input" type="number" id="el-w" value="' + esc(el.w) + '"/>')
                + field('Высота', '<input class="pd-input" type="number" id="el-h" value="' + esc(el.h) + '"/>')
                + field('Текст', '<textarea class="pd-input pd-textarea" id="el-text" rows="3">'
                    + esc(p.text || '') + '</textarea>')
                + field('Размер шрифта', '<input class="pd-input" type="number" id="el-fs" value="'
                    + esc(p.fontSize != null ? p.fontSize : 16) + '"/>')
                + field('Начертание', '<select class="pd-input" id="el-fw">'
                    + '<option value="400"' + (String(p.fontWeight) === '400' ? ' selected' : '') + '>Regular</option>'
                    + '<option value="500"' + (String(p.fontWeight) === '500' ? ' selected' : '') + '>Medium</option>'
                    + '<option value="600"' + (String(p.fontWeight) === '600' ? ' selected' : '') + '>Semibold</option>'
                    + '<option value="700"' + (String(p.fontWeight || 700) === '700' ? ' selected' : '') + '>Bold</option>'
                    + '</select>')
                + field('Шрифт', '<input class="pd-input" id="el-ff" value="'
                    + esc(p.fontFamily || portal.fontFamily || 'Montserrat') + '"/>')
                + field('Цвет текста', '<input class="pd-input" type="color" id="el-color" value="'
                    + esc((p.color || '#0f172a').indexOf('#') === 0 ? p.color : '#0f172a') + '"/>')
                + field('Выравнивание', '<select class="pd-input" id="el-align">'
                    + '<option value="left"' + (p.align === 'left' ? ' selected' : '') + '>Слева</option>'
                    + '<option value="center"' + (p.align === 'center' ? ' selected' : '') + '>По центру</option>'
                    + '<option value="right"' + (p.align === 'right' ? ' selected' : '') + '>Справа</option>'
                    + '</select>')
                + field('Фон', '<input class="pd-input" id="el-bg" value="' + esc(p.background || '') + '"/>')
                + field('Скругление', '<input class="pd-input" type="number" id="el-radius" value="'
                    + esc(p.borderRadius != null ? p.borderRadius : 0) + '"/>')
                + field('URL картинки', '<input class="pd-input" id="el-src" value="' + esc(p.src || '') + '"/>')
                + field('Ссылка кнопки', '<input class="pd-input" id="el-href" value="' + esc(p.href || '') + '"/>')
                + '<div class="pd-insp-actions">'
                +   '<button type="button" class="aui-button" id="el-front">На передний план</button>'
                +   '<button type="button" class="aui-button" id="el-hide">'
                +     (el.hidden ? 'Показать' : 'Скрыть') + '</button>'
                +   '<button type="button" class="aui-button" id="el-del">Удалить</button>'
                + '</div>';

            var nodes = host.querySelectorAll('input, textarea, select');
            var i;
            for (i = 0; i < nodes.length; i++) {
                nodes[i].addEventListener('input', applyInspector);
                nodes[i].addEventListener('change', applyInspector);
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
                var els = elements();
                layout.pages[pageId].elements = els.filter(function (item) {
                    return item.id !== el.id;
                });
                selectedId = null;
                dirty = true;
                renderSide();
                renderCanvas();
                renderInspector();
            };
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
            if (!el) {
                return;
            }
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
            el.props.background = document.getElementById('el-bg').value;
            el.props.borderRadius = Number(document.getElementById('el-radius').value) || 0;
            el.props.src = document.getElementById('el-src').value;
            el.props.href = document.getElementById('el-href').value;
            // sync portal text fields from key layers
            if (el.type === 'heading' && pageId === 'home') {
                portal.homeTitle = el.props.text;
            }
            if (el.type === 'text' && pageId === 'home') {
                portal.homeSubtitle = el.props.text;
            }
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
            // enable freeform by default for constructor
            layout.freeform = true;
            buildUi();
            loadJsmData();
            setStatus(dirty ? 'Новый макет — сохраните после правок' : 'Готово к редактированию');
        }

        boot();
    }
})();
