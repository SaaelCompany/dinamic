/**
 * WYSIWYG portal designer — canvas, layers, inspector, drag/resize.
 * ES5 + AJS.$ when available.
 */
(function () {
    'use strict';

    var root = null;
    var contextPath = '';
    var portalPath = '';
    var branding = {};
    var doc = null;
    var pageId = 'home';
    var selectedId = null;
    var zoom = 0.85;
    var tool = 'select';
    var drag = null;
    var history = [];
    var historyIndex = -1;
    var dirty = false;

    var PAGE_LABELS = {
        home: 'Главная',
        desk: 'Портал',
        create: 'Создание',
        requests: 'Мои заявки',
        request: 'Заявка'
    };

    var TYPE_LABELS = {
        nav: 'Навигация',
        hero: 'Hero',
        text: 'Текст',
        image: 'Изображение',
        rect: 'Прямоугольник',
        button: 'Кнопка',
        portalGrid: 'Сетка порталов',
        requestTypeGrid: 'Типы запросов',
        createForm: 'Форма заявки',
        requestList: 'Список заявок',
        requestDetail: 'Карточка заявки'
    };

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
                    block('nav', 40, 24, 1120, 64, 10, {}),
                    block('hero', 40, 108, 1120, 340, 20, {
                        useBrand: true,
                        borderRadius: 28,
                        padding: 36,
                        color: '#F7FBFC',
                        background: 'linear-gradient(160deg,#163A45,#0E5F5A 60%,#1FA7A0)'
                    }),
                    block('portalGrid', 40, 472, 1120, 460, 30, {
                        title: 'Куда обратиться',
                        lead: 'Те же проекты и типы запросов Jira Service Management.'
                    })
                ] },
                desk: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {}),
                    block('text', 40, 108, 1120, 48, 20, { text: 'Типы запросов', fontSize: 28, fontWeight: 700, color: '#102A33' }),
                    block('requestTypeGrid', 40, 172, 1120, 720, 30, { title: 'Выберите тип запроса' })
                ] },
                create: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {}),
                    block('text', 40, 108, 720, 48, 20, { text: 'Новая заявка', fontSize: 28, fontWeight: 700, color: '#102A33' }),
                    block('createForm', 40, 172, 760, 720, 30, {})
                ] },
                requests: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {}),
                    block('text', 40, 108, 1120, 48, 20, { text: 'Мои заявки', fontSize: 28, fontWeight: 700, color: '#102A33' }),
                    block('requestList', 40, 172, 1120, 720, 30, {})
                ] },
                request: { elements: [
                    block('nav', 40, 24, 1120, 64, 10, {}),
                    block('requestDetail', 40, 108, 1120, 800, 20, {})
                ] }
            }
        };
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

    function shell() {
        root.innerHTML = ''
            + '<div class="pd-top">'
            +   '<div class="pd-brand">Конструктор портала</div>'
            +   '<div class="pd-tools" id="pd-tools"></div>'
            +   '<div class="pd-actions">'
            +     '<span class="pd-status" id="pd-status"></span>'
            +     '<button type="button" class="pd-btn" id="pd-undo">↩</button>'
            +     '<button type="button" class="pd-btn" id="pd-redo">↪</button>'
            +     '<button type="button" class="pd-btn" id="pd-zoom-out">−</button>'
            +     '<button type="button" class="pd-btn" id="pd-zoom-in">+</button>'
            +     '<button type="button" class="pd-btn" id="pd-reset">Шаблон портала</button>'
            +     '<a class="pd-btn" href="' + portalPath + '" target="_blank" rel="noopener">Открыть портал</a>'
            +     '<button type="button" class="pd-btn pd-btn-primary" id="pd-save">Сохранить</button>'
            +   '</div>'
            + '</div>'
            + '<div class="pd-pages" id="pd-pages"></div>'
            + '<aside class="pd-layers"><div class="pd-panel-title">Слои</div><div id="pd-layer-list"></div></aside>'
            + '<div class="pd-canvas-wrap"><div class="pd-canvas-stage" id="pd-stage">'
            +   '<div class="pd-artboard" id="pd-artboard"></div>'
            + '</div></div>'
            + '<aside class="pd-props"><div class="pd-panel-title">Свойства</div><div id="pd-inspector"></div></aside>';
    }

    function toolButtons() {
        var host = document.getElementById('pd-tools');
        var tools = [
            ['select', 'Выбор'],
            ['text', 'Текст'],
            ['hero', 'Hero'],
            ['rect', 'Rect'],
            ['image', 'Image'],
            ['button', 'Кнопка'],
            ['nav', 'Nav'],
            ['portalGrid', 'Порталы'],
            ['requestTypeGrid', 'Типы'],
            ['createForm', 'Форма'],
            ['requestList', 'Заявки'],
            ['requestDetail', 'Карточка']
        ];
        var html = '';
        var i;
        for (i = 0; i < tools.length; i++) {
            html += '<button type="button" class="pd-btn' + (tool === tools[i][0] ? ' pd-active' : '')
                + '" data-tool="' + tools[i][0] + '">' + tools[i][1] + '</button>';
        }
        host.innerHTML = html;
    }

    function pageTabs() {
        var host = document.getElementById('pd-pages');
        var ids = ['home', 'desk', 'create', 'requests', 'request'];
        var html = '';
        var i;
        for (i = 0; i < ids.length; i++) {
            html += '<button type="button" class="' + (pageId === ids[i] ? 'pd-active' : '')
                + '" data-page="' + ids[i] + '">' + PAGE_LABELS[ids[i]] + '</button>';
        }
        host.innerHTML = html;
    }

    function propsOf(el) {
        return el.props || (el.props = {});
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

    function fillPreview(node, el) {
        var p = propsOf(el);
        if (el.type === 'nav') {
            node.innerHTML = '<strong>' + esc(branding.brandName || 'Brand') + '</strong><span>Порталы · Мои заявки</span>';
            return;
        }
        if (el.type === 'hero') {
            var title = p.useBrand !== false ? (branding.brandName || 'Brand') : (p.title || 'Hero');
            var sub = p.useBrand !== false ? (branding.tagline || '') : (p.subtitle || '');
            node.style.background = p.background || '';
            node.style.color = p.color || '#fff';
            node.style.borderRadius = (p.borderRadius || 0) + 'px';
            node.style.padding = (p.padding || 24) + 'px';
            node.innerHTML = '<h1>' + esc(title) + '</h1><p>' + esc(sub) + '</p>';
            return;
        }
        if (el.type === 'text') {
            node.style.color = p.color || '#102A33';
            node.style.fontSize = (p.fontSize || 16) + 'px';
            node.style.fontWeight = p.fontWeight || 400;
            node.style.fontFamily = p.fontFamily || 'Manrope, sans-serif';
            node.style.textAlign = p.align || 'left';
            node.style.background = p.background || 'transparent';
            node.style.borderRadius = (p.borderRadius || 0) + 'px';
            node.style.padding = (p.padding || 0) + 'px';
            node.textContent = p.text || 'Текст';
            return;
        }
        if (el.type === 'image') {
            if (p.src) {
                node.style.backgroundImage = 'url("' + String(p.src).replace(/"/g, '') + '")';
            }
            node.style.borderRadius = (p.borderRadius || 12) + 'px';
            if (!p.src) {
                node.textContent = 'Image';
                node.style.display = 'grid';
                node.style.placeItems = 'center';
            }
            return;
        }
        if (el.type === 'rect') {
            node.style.background = p.background || 'rgba(255,255,255,0.7)';
            node.style.borderRadius = (p.borderRadius || 12) + 'px';
            return;
        }
        if (el.type === 'button') {
            node.style.display = 'grid';
            node.style.placeItems = 'center';
            node.style.background = p.background || (branding.accentColor || '#1FA7A0');
            node.style.color = p.color || '#fff';
            node.style.borderRadius = (p.borderRadius || 999) + 'px';
            node.style.fontWeight = 700;
            node.textContent = p.text || 'Кнопка';
            return;
        }
        node.className += ' pd-el-widget';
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
        board.style.width = (doc.artboardWidth || 1200) + 'px';
        board.style.height = (doc.artboardHeight || 900) + 'px';
        board.style.transform = 'scale(' + zoom + ')';
        board.innerHTML = '';
        var list = sorted();
        var i;
        for (i = 0; i < list.length; i++) {
            board.appendChild(renderElement(list[i]));
        }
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
                + '<span>' + esc(el.name || TYPE_LABELS[el.type] || el.type) + '</span>'
                + '</div>';
        }
        host.innerHTML = html || '<div class="pd-status">Нет слоёв. Добавьте объект с панели инструментов.</div>';
    }

    function field(label, html) {
        return '<label>' + esc(label) + '</label>' + html;
    }

    function renderInspector() {
        var host = document.getElementById('pd-inspector');
        var html = '';
        html += '<div class="pd-panel-title">Сайт</div>';
        html += field('Название', '<input type="text" id="pd-brand" value="' + esc(branding.brandName || '') + '"/>');
        html += field('Подзаголовок', '<input type="text" id="pd-tagline" value="' + esc(branding.tagline || '') + '"/>');
        html += '<div class="pd-row">'
            + field('Акцент', '<input type="text" id="pd-accent" value="' + esc(branding.accentColor || '') + '"/>')
            + field('Текст', '<input type="text" id="pd-ink" value="' + esc(branding.inkColor || '') + '"/>')
            + '</div>';
        html += field('Логотип URL', '<input type="text" id="pd-logo" value="' + esc(branding.logoUrl || '') + '"/>');
        html += field('Свой CSS', '<textarea id="pd-css">' + esc(branding.customCss || '') + '</textarea>');
        html += '<label><input type="checkbox" id="pd-redirect"' + (branding.redirectStockPortal ? ' checked' : '') + '/> '
            + 'Редирект /servicedesk/customer → кастомный портал</label>';
        html += field('Ширина артборда', '<input type="number" id="pd-aw" value="' + (doc.artboardWidth || 1200) + '"/>');
        html += field('Высота артборда', '<input type="number" id="pd-ah" value="' + (doc.artboardHeight || 900) + '"/>');

        var el = selectedId ? find(selectedId) : null;
        if (!el) {
            html += '<p class="pd-status" style="margin-top:1rem">Выберите объект на холсте.</p>';
            host.innerHTML = html;
            wireSiteFields();
            return;
        }
        var p = propsOf(el);
        html += '<div class="pd-panel-title" style="margin-top:1rem">Объект · ' + esc(TYPE_LABELS[el.type] || el.type) + '</div>';
        html += field('Имя слоя', '<input type="text" id="pd-name" value="' + esc(el.name || '') + '"/>');
        html += '<div class="pd-row">'
            + field('X', '<input type="number" id="pd-x" value="' + (el.x || 0) + '"/>')
            + field('Y', '<input type="number" id="pd-y" value="' + (el.y || 0) + '"/>')
            + '</div><div class="pd-row">'
            + field('W', '<input type="number" id="pd-w" value="' + (el.w || 0) + '"/>')
            + field('H', '<input type="number" id="pd-h" value="' + (el.h || 0) + '"/>')
            + '</div>';
        html += field('Z-index', '<input type="number" id="pd-z" value="' + (el.z || 1) + '"/>');
        if (el.type === 'text' || el.type === 'button') {
            html += field('Текст', '<textarea id="pd-text">' + esc(p.text || '') + '</textarea>');
        }
        if (el.type === 'hero') {
            html += '<label><input type="checkbox" id="pd-use-brand"' + (p.useBrand !== false ? ' checked' : '') + '/> Брать название/слоган из бренда</label>';
            html += field('Заголовок', '<input type="text" id="pd-title" value="' + esc(p.title || '') + '"/>');
            html += field('Подзаголовок', '<input type="text" id="pd-subtitle" value="' + esc(p.subtitle || '') + '"/>');
        }
        if (el.type === 'image') {
            html += field('URL картинки', '<input type="text" id="pd-src" value="' + esc(p.src || '') + '"/>');
        }
        if (el.type === 'portalGrid' || el.type === 'requestTypeGrid') {
            html += field('Заголовок секции', '<input type="text" id="pd-title" value="' + esc(p.title || '') + '"/>');
            html += field('Описание', '<input type="text" id="pd-lead" value="' + esc(p.lead || '') + '"/>');
        }
        html += '<div class="pd-row">'
            + field('Цвет', '<input type="text" id="pd-color" value="' + esc(p.color || '') + '"/>')
            + field('Фон', '<input type="text" id="pd-bg" value="' + esc(p.background || '') + '"/>')
            + '</div>';
        html += '<div class="pd-row">'
            + field('Шрифт px', '<input type="number" id="pd-fs" value="' + (p.fontSize || 16) + '"/>')
            + field('Радиус', '<input type="number" id="pd-radius" value="' + (p.borderRadius || 0) + '"/>')
            + '</div>';
        html += field('Прозрачность', '<input type="number" id="pd-opacity" min="0" max="1" step="0.05" value="' + (p.opacity == null ? 1 : p.opacity) + '"/>');
        html += '<div style="margin-top:0.85rem;display:flex;gap:0.4rem;flex-wrap:wrap">'
            + '<button type="button" class="pd-btn" id="pd-front">Наверх</button>'
            + '<button type="button" class="pd-btn" id="pd-back">Вниз</button>'
            + '<button type="button" class="pd-btn" id="pd-delete">Удалить</button>'
            + '</div>';
        host.innerHTML = html;
        wireSiteFields();
        wireObjectFields(el);
    }

    function readBrandingFromForm() {
        branding.brandName = val('pd-brand');
        branding.tagline = val('pd-tagline');
        branding.accentColor = val('pd-accent');
        branding.inkColor = val('pd-ink');
        branding.logoUrl = val('pd-logo');
        branding.customCss = val('pd-css');
        var box = document.getElementById('pd-redirect');
        branding.redirectStockPortal = !!(box && box.checked);
    }

    function val(id) {
        var node = document.getElementById(id);
        return node ? node.value : '';
    }

    function wireSiteFields() {
        function onSite() {
            readBrandingFromForm();
            doc.artboardWidth = parseInt(val('pd-aw'), 10) || 1200;
            doc.artboardHeight = parseInt(val('pd-ah'), 10) || 900;
            dirty = true;
            renderCanvas();
        }
        ['pd-brand', 'pd-tagline', 'pd-accent', 'pd-ink', 'pd-logo', 'pd-css', 'pd-aw', 'pd-ah'].forEach(function (id) {
            var node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', onSite);
                node.addEventListener('input', onSite);
            }
        });
        var redirect = document.getElementById('pd-redirect');
        if (redirect) {
            redirect.addEventListener('change', function () {
                readBrandingFromForm();
                dirty = true;
                setStatus(redirect.checked ? 'Редирект будет включён после сохранения' : 'Редирект будет выключен после сохранения');
            });
        }
    }

    function wireObjectFields(el) {
        function apply() {
            pushHistory();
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
            if (document.getElementById('pd-title')) {
                p.title = val('pd-title');
            }
            if (document.getElementById('pd-subtitle')) {
                p.subtitle = val('pd-subtitle');
            }
            if (document.getElementById('pd-lead')) {
                p.lead = val('pd-lead');
            }
            if (document.getElementById('pd-src')) {
                p.src = val('pd-src');
            }
            if (document.getElementById('pd-use-brand')) {
                p.useBrand = document.getElementById('pd-use-brand').checked;
            }
            p.color = val('pd-color');
            p.background = val('pd-bg');
            p.fontSize = parseInt(val('pd-fs'), 10) || 16;
            p.borderRadius = parseInt(val('pd-radius'), 10) || 0;
            p.opacity = parseFloat(val('pd-opacity'));
            if (isNaN(p.opacity)) {
                p.opacity = 1;
            }
            renderCanvas();
            renderLayers();
        }
        var ids = ['pd-name', 'pd-x', 'pd-y', 'pd-w', 'pd-h', 'pd-z', 'pd-text', 'pd-title', 'pd-subtitle',
            'pd-lead', 'pd-src', 'pd-color', 'pd-bg', 'pd-fs', 'pd-radius', 'pd-opacity', 'pd-use-brand'];
        ids.forEach(function (id) {
            var node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', apply);
            }
        });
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
            text: { w: 360, h: 48, props: { text: 'Новый текст', fontSize: 28, fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, color: '#102A33' } },
            hero: { w: 1120, h: 320, props: { useBrand: true, borderRadius: 28, padding: 36, color: '#F7FBFC', background: 'linear-gradient(160deg,#163A45,#0E5F5A 60%,#1FA7A0)' } },
            rect: { w: 240, h: 160, props: { background: 'rgba(255,255,255,0.8)', borderRadius: 16 } },
            image: { w: 320, h: 200, props: { src: '', borderRadius: 12 } },
            button: { w: 160, h: 44, props: { text: 'Действие', borderRadius: 999, background: branding.accentColor || '#1FA7A0', color: '#fff' } },
            nav: { w: 1120, h: 56, props: {} },
            portalGrid: { w: 1120, h: 280, props: { title: 'Куда обратиться', lead: '' } },
            requestTypeGrid: { w: 1120, h: 360, props: { title: 'Типы запросов' } },
            createForm: { w: 720, h: 560, props: {} },
            requestList: { w: 1120, h: 480, props: {} },
            requestDetail: { w: 1120, h: 640, props: {} }
        };
        var conf = defaults[type] || { w: 200, h: 80, props: {} };
        var maxZ = 1;
        elements().forEach(function (item) {
            maxZ = Math.max(maxZ, item.z || 1);
        });
        return {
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
            props: conf.props
        };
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
        var board = document.getElementById('pd-artboard');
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

    function saveAll() {
        readBrandingFromForm();
        setStatus('Сохранение…');
        putJson(api('/rest/dynamic-fields/1.0/portal-branding'), branding, function () {
            putJson(api('/rest/dynamic-fields/1.0/portal-layout'), doc, function (text) {
                doc = safeParse(text, doc);
                dirty = false;
                setStatus('Сохранено');
            }, function (status) {
                setStatus('Макет не сохранён (' + status + ')');
            });
        }, function (status) {
            setStatus('Брендинг не сохранён (' + status + ')');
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
        document.getElementById('pd-artboard').addEventListener('mousedown', onBoardMouseDown);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
        document.getElementById('pd-save').addEventListener('click', saveAll);
        document.getElementById('pd-reset').addEventListener('click', function () {
            pushHistory();
            doc = starterTemplate();
            selectedId = null;
            pageId = 'home';
            dirty = true;
            renderAll();
            setStatus('Подставлен текущий вид портала. Нажмите «Сохранить».');
        });
        document.getElementById('pd-undo').addEventListener('click', undo);
        document.getElementById('pd-redo').addEventListener('click', redo);
        document.getElementById('pd-zoom-in').addEventListener('click', function () {
            zoom = Math.min(1.5, zoom + 0.1);
            renderCanvas();
        });
        document.getElementById('pd-zoom-out').addEventListener('click', function () {
            zoom = Math.max(0.4, zoom - 0.1);
            renderCanvas();
        });
        window.addEventListener('keydown', function (evt) {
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
        shell();
        bind();
        pushHistory();
        dirty = false;
        renderAll();
        setStatus('Открыт текущий вид портала');
    }

    if (window.AJS && AJS.$) {
        AJS.$(boot);
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
