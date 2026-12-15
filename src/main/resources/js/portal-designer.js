/**
 * Constructor for the full parallel HTML portal.
 * Left: brand + page texts. Right: live preview of the same PortalForm pages
 * the portal renders (projects, types, create, requests, profile) with JSM data.
 *
 * Must wait for DOM: WRM often injects this script in <head> before #pd-app exists.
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
        var contextPath = root.getAttribute('data-context-path') || '';
        var portalPath = root.getAttribute('data-portal-path')
            || (contextPath + '/plugins/servlet/custom-portal');
        var branding = {};
        var portal = {};
        var previewPage = 'home';
        var desks = [];
        var types = [];
        var requests = [];
        var me = { displayName: 'Администратор', emailAddress: '', name: '' };
        var dirty = false;
        var saving = false;

        if (!window.PortalForm || !window.PortalForm.defaultPortal) {
            root.innerHTML = ''
                + '<div class="pd-form-status" style="padding:1rem;color:#de350b">'
                + 'Не загружен PortalForm (portal-form.js). Обновите плагин / сбросьте кэш браузера.'
                + '</div>';
            return;
        }

        portal = window.PortalForm.defaultPortal();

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

        function val(id) {
            var el = document.getElementById(id);
            return el ? el.value : '';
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

        function field(label, control) {
            return '<div class="pd-field"><label>' + esc(label) + '</label>' + control + '</div>';
        }

        function buildUi() {
            root.innerHTML = ''
                + '<div class="pd-form-app">'
                +   '<header class="pd-form-top">'
                +     '<div>'
                +       '<strong>Конструктор портала</strong>'
                +       '<div class="pd-form-hint">HTML-оболочка портала + данные из JSM API. '
                +         'Стили, компоновка хрома, тексты страниц и CSS — слева; живое превью — справа.</div>'
                +     '</div>'
                +     '<div class="pd-form-actions">'
                +       '<a class="aui-button" href="' + esc(portalPath) + '" target="_blank" rel="noopener">Открыть портал</a>'
                +       '<button type="button" class="aui-button aui-button-primary" id="pd-save">Сохранить</button>'
                +     '</div>'
                +   '</header>'
                +   '<div id="pd-status" class="pd-form-status"></div>'
                +   '<div class="pd-preview-tabs" id="pd-tabs"></div>'
                +   '<div class="pd-form-grid">'
                +     '<aside class="pd-form-side" id="pd-side"></aside>'
                +     '<main class="pd-form-preview" id="pd-preview"></main>'
                +   '</div>'
                + '</div>';
            renderTabs();
            renderSide();
            renderPreview();
            document.getElementById('pd-save').addEventListener('click', saveAll);
        }

        function renderTabs() {
            var host = document.getElementById('pd-tabs');
            if (!host) {
                return;
            }
            var pages = [
                { id: 'home', label: 'Проекты' },
                { id: 'desk', label: 'Типы' },
                { id: 'create', label: 'Создание' },
                { id: 'requests', label: 'Заявки' },
                { id: 'profile', label: 'Профиль' }
            ];
            var html = '';
            var i;
            for (i = 0; i < pages.length; i++) {
                html += '<button type="button" class="pd-tab'
                    + (previewPage === pages[i].id ? ' is-active' : '')
                    + '" data-page="' + esc(pages[i].id) + '">' + esc(pages[i].label) + '</button>';
            }
            host.innerHTML = html;
            host.onclick = function (evt) {
                var btn = evt.target;
                if (!btn || !btn.getAttribute) {
                    return;
                }
                var page = btn.getAttribute('data-page');
                if (!page) {
                    return;
                }
                previewPage = page;
                renderTabs();
                renderSide();
                renderPreview();
            };
        }

        function selectOpts(id, options, current) {
            var html = '<select class="pd-input" id="' + esc(id) + '">';
            var i;
            for (i = 0; i < options.length; i++) {
                html += '<option value="' + esc(options[i][0]) + '"'
                    + (String(current) === String(options[i][0]) ? ' selected' : '') + '>'
                    + esc(options[i][1]) + '</option>';
            }
            return html + '</select>';
        }

        function chromeOrderEditor() {
            var order = String(portal.chromeOrder || 'brand,nav,body').split(',');
            var labels = { brand: 'Логотип / бренд', nav: 'Навигация', body: 'Контент страницы' };
            var html = '<div class="pd-chrome-order" id="pf-chrome-order">';
            var i;
            for (i = 0; i < order.length; i++) {
                var key = String(order[i] || '').replace(/^\s+|\s+$/g, '');
                if (!labels[key]) {
                    continue;
                }
                html += '<div class="pd-chrome-row" data-chrome="' + esc(key) + '">'
                    + '<span>' + esc(labels[key]) + '</span>'
                    + '<span class="pd-chrome-btns">'
                    + '<button type="button" class="aui-button pd-chrome-up" title="Выше">↑</button>'
                    + '<button type="button" class="aui-button pd-chrome-down" title="Ниже">↓</button>'
                    + '</span></div>';
            }
            return html + '</div>';
        }

        function syncChromeOrderFromDom() {
            var rows = document.querySelectorAll('#pf-chrome-order .pd-chrome-row');
            if (!rows.length) {
                return;
            }
            var keys = [];
            var i;
            for (i = 0; i < rows.length; i++) {
                keys.push(rows[i].getAttribute('data-chrome'));
            }
            portal.chromeOrder = keys.join(',');
        }

        function renderSide() {
            var host = document.getElementById('pd-side');
            if (!host) {
                return;
            }
            host.innerHTML = ''
                + '<h3>Бренд</h3>'
                + field('Текст логотипа', '<input class="pd-input" id="pf-logo-text" value="'
                    + esc(portal.logoText || '') + '"/>')
                + field('Акцент в логотипе', '<input class="pd-input" id="pf-logo-accent" value="'
                    + esc(portal.logoAccent || '') + '"/>')
                + field('URL логотипа', '<input class="pd-input" id="pf-logo-url" value="'
                    + esc(portal.logoUrl || '') + '"/>')
                + field('Показать бренд', selectOpts('pf-show-brand',
                    [['1', 'Да'], ['0', 'Нет']], portal.showBrand || '1'))
                + field('Показать навигацию', selectOpts('pf-show-nav',
                    [['1', 'Да'], ['0', 'Нет']], portal.showNav || '1'))
                + '<h3>Внешний вид</h3>'
                + field('Цвет 1', '<input class="pd-input" type="color" id="pf-accent-from" value="'
                    + esc(portal.accentFrom || '#0047BB') + '"/>')
                + field('Цвет 2', '<input class="pd-input" type="color" id="pf-accent-to" value="'
                    + esc(portal.accentTo || '#0097D2') + '"/>')
                + field('Фон страницы (CSS)', '<input class="pd-input" id="pf-page-bg" value="'
                    + esc(portal.pageBg || '') + '"/>')
                + field('Фон карточки', '<input class="pd-input" type="color" id="pf-card-bg" value="'
                    + esc((portal.cardBg || '#ffffff').indexOf('#') === 0 ? portal.cardBg : '#ffffff') + '"/>')
                + field('Ширина карточки (px)', '<input class="pd-input" id="pf-card-max" type="number" min="420" max="1200" value="'
                    + esc(portal.cardMaxWidth || '720') + '"/>')
                + field('Скругление (px)', '<input class="pd-input" id="pf-card-radius" type="number" min="0" max="48" value="'
                    + esc(portal.cardRadius || '28') + '"/>')
                + field('Внутренний отступ (px)', '<input class="pd-input" id="pf-card-pad" type="number" min="12" max="64" value="'
                    + esc(portal.cardPadding || '40') + '"/>')
                + field('Шрифт', selectOpts('pf-font-family',
                    [['Montserrat', 'Montserrat'], ['Manrope', 'Manrope'], ['Georgia', 'Georgia'],
                        ['system-ui', 'System']], portal.fontFamily || 'Montserrat'))
                + field('Размер шрифта (px)', '<input class="pd-input" id="pf-font-size" type="number" min="12" max="22" value="'
                    + esc(portal.fontSize || '16') + '"/>')
                + field('Плитки проектов/типов', selectOpts('pf-tile-layout',
                    [['list', 'Список'], ['grid', 'Сетка']], portal.tileLayout || 'list'))
                + field('Стиль навигации', selectOpts('pf-nav-style',
                    [['pills', 'Пилюли'], ['underline', 'Подчёркивание']], portal.navStyle || 'pills'))
                + '<h3>Порядок блоков</h3>'
                + '<p class="pd-form-hint">Поднимайте/опускайте бренд, навигацию и контент.</p>'
                + chromeOrderEditor()
                + '<h3>Свой CSS</h3>'
                + field('CSS портала', '<textarea class="pd-input pd-textarea" id="pf-custom-css" rows="8">'
                    + esc(portal.customCss || '') + '</textarea>')
                + '<h3>Подписи навигации</h3>'
                + field('Проекты', '<input class="pd-input" id="pf-nav-projects" value="'
                    + esc(portal.navProjects || '') + '"/>')
                + field('Мои заявки', '<input class="pd-input" id="pf-nav-requests" value="'
                    + esc(portal.navRequests || '') + '"/>')
                + field('Профиль (fallback)', '<input class="pd-input" id="pf-nav-profile" value="'
                    + esc(portal.navProfile || '') + '"/>')
                + field('Кнопка отправки', '<input class="pd-input" id="pf-submit-label" value="'
                    + esc(portal.submitLabel || '') + '"/>')
                + '<h3>Страница: проекты</h3>'
                + field('Заголовок', '<input class="pd-input" id="pf-home-title" value="'
                    + esc(portal.homeTitle || '') + '"/>')
                + field('Подзаголовок', '<input class="pd-input" id="pf-home-subtitle" value="'
                    + esc(portal.homeSubtitle || '') + '"/>')
                + field('Пустой список', '<input class="pd-input" id="pf-empty-projects" value="'
                    + esc(portal.emptyProjects || '') + '"/>')
                + '<h3>Страница: типы</h3>'
                + field('Подзаголовок', '<input class="pd-input" id="pf-desk-subtitle" value="'
                    + esc(portal.deskSubtitle || '') + '"/>')
                + field('Пустой список', '<input class="pd-input" id="pf-empty-types" value="'
                    + esc(portal.emptyTypes || '') + '"/>')
                + '<h3>Страница: создание</h3>'
                + field('Подзаголовок', '<input class="pd-input" id="pf-create-subtitle" value="'
                    + esc(portal.createSubtitle || '') + '"/>')
                + '<h3>Страница: заявки</h3>'
                + field('Заголовок', '<input class="pd-input" id="pf-requests-title" value="'
                    + esc(portal.requestsTitle || '') + '"/>')
                + field('Подзаголовок', '<input class="pd-input" id="pf-requests-subtitle" value="'
                    + esc(portal.requestsSubtitle || '') + '"/>')
                + field('Пустой список', '<input class="pd-input" id="pf-empty-requests" value="'
                    + esc(portal.emptyRequests || '') + '"/>')
                + '<h3>Страница: профиль</h3>'
                + field('Заголовок', '<input class="pd-input" id="pf-profile-title" value="'
                    + esc(portal.profileTitle || '') + '"/>')
                + field('Подзаголовок', '<input class="pd-input" id="pf-profile-subtitle" value="'
                    + esc(portal.profileSubtitle || '') + '"/>')
                + '<h3>Данные JSM</h3>'
                + '<p class="pd-form-hint">Превью: <code>/servicedesk</code>, <code>/requesttype</code>, '
                + '<code>/request</code>, <code>/myself</code>.</p>'
                + '<p class="pd-form-hint">Проектов: <strong>' + desks.length
                + '</strong> · Типов: <strong>' + types.length
                + '</strong> · Заявок: <strong>' + requests.length + '</strong></p>'
                + '<button type="button" class="aui-button" id="pf-refresh-jsm">Обновить из JSM</button>';

            var nodes = host.querySelectorAll('input, textarea, select');
            var ni;
            for (ni = 0; ni < nodes.length; ni++) {
                nodes[ni].addEventListener('input', onEdit);
                nodes[ni].addEventListener('change', onEdit);
            }
            var refresh = document.getElementById('pf-refresh-jsm');
            if (refresh) {
                refresh.addEventListener('click', function () {
                    loadJsmData();
                });
            }
            var orderHost = document.getElementById('pf-chrome-order');
            if (orderHost) {
                orderHost.addEventListener('click', function (evt) {
                    var btn = evt.target;
                    if (!btn || !btn.className) {
                        return;
                    }
                    var row = btn.parentNode && btn.parentNode.parentNode;
                    if (!row || !row.getAttribute) {
                        return;
                    }
                    if ((' ' + btn.className + ' ').indexOf(' pd-chrome-up ') >= 0 && row.previousSibling) {
                        orderHost.insertBefore(row, row.previousSibling);
                    }
                    if ((' ' + btn.className + ' ').indexOf(' pd-chrome-down ') >= 0 && row.nextSibling) {
                        orderHost.insertBefore(row.nextSibling, row);
                    }
                    syncChromeOrderFromDom();
                    dirty = true;
                    renderPreview();
                    setStatus('Есть несохранённые изменения');
                });
            }
        }

        function collectPortal() {
            portal.logoText = val('pf-logo-text');
            portal.logoAccent = val('pf-logo-accent');
            portal.logoUrl = val('pf-logo-url');
            portal.showBrand = val('pf-show-brand') || '1';
            portal.showNav = val('pf-show-nav') || '1';
            portal.accentFrom = val('pf-accent-from') || '#0047BB';
            portal.accentTo = val('pf-accent-to') || '#0097D2';
            portal.pageBg = val('pf-page-bg') || portal.pageBg;
            portal.cardBg = val('pf-card-bg') || '#ffffff';
            portal.cardMaxWidth = val('pf-card-max') || '720';
            portal.cardRadius = val('pf-card-radius') || '28';
            portal.cardPadding = val('pf-card-pad') || '40';
            portal.fontFamily = val('pf-font-family') || 'Montserrat';
            portal.fontSize = val('pf-font-size') || '16';
            portal.tileLayout = val('pf-tile-layout') || 'list';
            portal.navStyle = val('pf-nav-style') || 'pills';
            portal.customCss = val('pf-custom-css');
            portal.navProjects = val('pf-nav-projects');
            portal.navRequests = val('pf-nav-requests');
            portal.navProfile = val('pf-nav-profile');
            portal.submitLabel = val('pf-submit-label');
            portal.homeTitle = val('pf-home-title');
            portal.homeSubtitle = val('pf-home-subtitle');
            portal.emptyProjects = val('pf-empty-projects');
            portal.deskSubtitle = val('pf-desk-subtitle');
            portal.emptyTypes = val('pf-empty-types');
            portal.createSubtitle = val('pf-create-subtitle');
            portal.requestsTitle = val('pf-requests-title');
            portal.requestsSubtitle = val('pf-requests-subtitle');
            portal.emptyRequests = val('pf-empty-requests');
            portal.profileTitle = val('pf-profile-title');
            portal.profileSubtitle = val('pf-profile-subtitle');
            syncChromeOrderFromDom();
            return portal;
        }

        function onEdit() {
            collectPortal();
            dirty = true;
            renderPreview();
            setStatus('Есть несохранённые изменения');
        }

        function sampleProjects() {
            if (desks.length) {
                return desks;
            }
            return [
                { id: '1', projectName: 'IT Support', projectKey: 'IT', description: 'Пример проекта' },
                { id: '2', projectName: 'HR Helpdesk', projectKey: 'HR', description: 'Пример проекта' }
            ];
        }

        function sampleTypes() {
            if (types.length) {
                return types;
            }
            return [
                { id: '10', name: 'Инцидент', description: 'Что-то сломалось' },
                { id: '11', name: 'Запрос услуги', description: 'Нужна помощь' }
            ];
        }

        function sampleRequests() {
            if (requests.length) {
                return requests;
            }
            return [
                { issueKey: 'IT-101', summary: 'Не работает принтер', currentStatus: { status: 'В работе' } },
                { issueKey: 'IT-102', summary: 'Доступ к VPN', currentStatus: { status: 'Открыто' } }
            ];
        }

        function renderPreview() {
            var host = document.getElementById('pd-preview');
            if (!host || !window.PortalForm) {
                return;
            }
            var p = window.PortalForm.mergePortal(portal);
            var userName = me.displayName || 'Пользователь';
            var html = '';
            var projects = sampleProjects();
            var typeList = sampleTypes();
            var desk = projects[0] || { id: '1', projectName: 'Проект' };
            var deskId = String(desk.id || '1');
            var deskTitle = desk.projectName || desk.name || 'Проект';
            var type = typeList[0] || { id: '10', name: 'Заявка' };

            if (previewPage === 'desk') {
                html = window.PortalForm.renderDesk({
                    portal: p,
                    userName: userName,
                    deskId: deskId,
                    deskTitle: deskTitle,
                    types: typeList
                });
            } else if (previewPage === 'create') {
                html = window.PortalForm.renderCreate({
                    portal: p,
                    userName: userName,
                    deskId: deskId,
                    deskTitle: deskTitle,
                    typeTitle: type.name || 'Заявка',
                    fieldsHtml: ''
                        + '<form class="cp-form pf-form" onsubmit="return false">'
                        +   '<div class="cp-field" data-field-kind="text"><label>Строка (Тема)</label>'
                        +     '<div class="pf-input-wrap"><input value="Пример заявки" disabled/></div></div>'
                        +   '<div class="cp-field" data-field-kind="textarea"><label>Текст (Описание)</label>'
                        +     '<div class="pf-input-wrap"><textarea rows="3" disabled>Многострочный текст</textarea></div></div>'
                        +   '<div class="cp-field" data-field-kind="select"><label>Список (select)</label>'
                        +     '<div class="pf-input-wrap"><select disabled><option>Вариант A</option><option>Вариант B</option></select></div></div>'
                        +   '<div class="cp-field" data-field-kind="radio"><div class="cp-field-label">Радиокнопки</div>'
                        +     '<div class="cp-choices"><label class="cp-choice"><input type="radio" disabled checked/><span>Один</span></label>'
                        +     '<label class="cp-choice"><input type="radio" disabled/><span>Два</span></label></div></div>'
                        +   '<div class="cp-field" data-field-kind="multi"><div class="cp-field-label">Флажки / multi</div>'
                        +     '<div class="cp-choices"><label class="cp-choice"><input type="checkbox" disabled checked/><span>Jira</span></label>'
                        +     '<label class="cp-choice"><input type="checkbox" disabled/><span>Сайт</span></label></div></div>'
                        +   '<div class="cp-field" data-field-kind="cascade"><div class="cp-field-label">Каскадный список</div>'
                        +     '<div class="cp-cascade"><div class="pf-input-wrap"><select disabled><option>Родитель</option></select></div>'
                        +     '<div class="pf-input-wrap"><select disabled><option>Дочерний</option></select></div></div></div>'
                        +   '<div class="cp-field" data-field-kind="date"><label>Дата</label>'
                        +     '<div class="pf-input-wrap"><input type="date" disabled/></div></div>'
                        +   '<div class="cp-field" data-field-kind="number"><label>Число</label>'
                        +     '<div class="pf-input-wrap"><input type="number" value="1" disabled/></div></div>'
                        +   '<div class="cp-field" data-field-kind="url"><label>URL</label>'
                        +     '<div class="pf-input-wrap"><input type="url" value="https://example.com" disabled/></div></div>'
                        +   '<div class="cp-field" data-field-kind="labels"><label>Метки</label>'
                        +     '<div class="pf-input-wrap"><input value="a, b" disabled/></div></div>'
                        +   '<div class="cp-field" data-field-kind="user"><div class="cp-field-label">Пользователь</div>'
                        +     '<div class="pf-input-wrap"><input placeholder="поиск пользователя…" disabled/></div></div>'
                        +   '<div class="cp-actions pf-actions">'
                        +     '<button type="button" class="cp-btn cp-btn-primary" disabled>'
                        +       esc(p.submitLabel || 'Отправить заявку') + '</button>'
                        +   '</div>'
                        + '</form>'
                });
            } else if (previewPage === 'requests') {
                html = window.PortalForm.renderRequests({
                    portal: p,
                    userName: userName,
                    items: sampleRequests()
                });
            } else if (previewPage === 'profile') {
                html = window.PortalForm.renderProfile({
                    portal: p,
                    userName: userName,
                    name: me.displayName || userName,
                    email: me.emailAddress || '',
                    key: me.name || me.key || '',
                    avatarUrl: ''
                });
            } else {
                html = window.PortalForm.renderHome({
                    portal: p,
                    userName: userName,
                    projects: projects
                });
            }
            host.innerHTML = html;
        }

        function saveAll() {
            if (saving) {
                return;
            }
            collectPortal();
            saving = true;
            setStatus('Сохранение…');

            branding.brandName = (portal.logoText || '')
                + (portal.logoAccent ? ' ' + portal.logoAccent : '');
            branding.tagline = portal.homeSubtitle || branding.tagline;
            branding.logoUrl = portal.logoUrl || branding.logoUrl;
            branding.accentColor = portal.accentFrom || branding.accentColor;
            branding.pageBackground = portal.pageBg || branding.pageBackground
                || 'linear-gradient(145deg, #f0f5fc 0%, #ffffff 100%)';
            branding.fontBody = (portal.fontFamily || 'montserrat').toLowerCase();
            branding.fontDisplay = branding.fontBody;
            branding.portalLayout = 'html-portal';
            branding.customCss = portal.customCss || branding.customCss || '';

            var layoutDoc = {
                version: 4,
                mode: 'html-portal',
                portal: portal
            };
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
                    setStatus(okBrand
                        ? 'Сохранено. Откройте портал (F5).'
                        : 'Портал сохранён; бренд: ' + (errMsg || 'ошибка'));
                } else {
                    setStatus(errMsg || 'Ошибка сохранения');
                }
            }

            sendJson('PUT', api('/rest/dynamic-fields/1.0/portal-layout'), layoutDoc, function () {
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
                errMsg = (errMsg ? errMsg + '; ' : '') + 'Бренд: HTTP ' + code
                    + (text ? ' — ' + String(text).slice(0, 80) : '');
                doneOne();
            });
        }

        function loadJsmData() {
            setStatus('Загрузка данных JSM…');
            var pending = 3;
            function tick() {
                pending -= 1;
                if (pending > 0) {
                    return;
                }
                setStatus('JSM: проектов ' + desks.length
                    + ', типов ' + types.length
                    + ', заявок ' + requests.length);
                renderSide();
                renderPreview();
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
                    },
                    function () {
                        types = [];
                        tick();
                    });
            }, function (code) {
                desks = [];
                types = [];
                setStatus('Service Desk: HTTP ' + code);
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
            try {
                branding = readBootJson('pd-branding-json') || {};
                var layout = readBootJson('pd-layout-json') || {};
                if ((layout.mode === 'html-portal' || layout.mode === 'html-form')
                        && (layout.portal || layout.form)) {
                    portal = window.PortalForm.mergePortal(layout.portal || layout.form);
                } else {
                    portal = window.PortalForm.defaultPortal();
                    if (branding.brandName) {
                        portal.logoText = branding.brandName;
                        portal.logoAccent = '';
                    }
                    if (branding.tagline) {
                        portal.homeSubtitle = branding.tagline;
                    }
                    if (branding.logoUrl) {
                        portal.logoUrl = branding.logoUrl;
                    }
                    if (branding.accentColor) {
                        portal.accentFrom = branding.accentColor;
                    }
                    dirty = true;
                    setStatus('Новый HTML-портал. Настройте тексты и сохраните.');
                }
                buildUi();
                loadJsmData();
            } catch (err) {
                root.innerHTML = ''
                    + '<div class="pd-form-status" style="padding:1rem;color:#de350b">'
                    + 'Ошибка конструктора: ' + esc(err && err.message ? err.message : String(err))
                    + '</div>';
            }
        }

        boot();
    }
})();
