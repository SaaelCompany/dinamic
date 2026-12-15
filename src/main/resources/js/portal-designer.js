/**
 * Form constructor for the HTML-mockup portal.
 * Left: settings. Right: live preview of the same PortalForm markup as the portal.
 */
(function () {
    'use strict';

    var root = document.getElementById('pd-app');
    if (!root) {
        return;
    }

    var contextPath = root.getAttribute('data-context-path') || '';
    var portalPath = root.getAttribute('data-portal-path') || (contextPath + '/plugins/servlet/custom-portal');
    var branding = {};
    var form = window.PortalForm ? window.PortalForm.defaultForm() : {};
    var desks = [];
    var types = [];
    var dirty = false;
    var saving = false;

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

    function checked(id) {
        var el = document.getElementById(id);
        return !!(el && el.checked);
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
            +       '<strong>Конструктор формы портала</strong>'
            +       '<div class="pd-form-hint">Тот же HTML-макет, что на портале. Меняете слева — сразу видно справа.</div>'
            +     '</div>'
            +     '<div class="pd-form-actions">'
            +       '<a class="aui-button" href="' + esc(portalPath) + '" target="_blank" rel="noopener">Открыть портал</a>'
            +       '<button type="button" class="aui-button aui-button-primary" id="pd-save">Сохранить</button>'
            +     '</div>'
            +   '</header>'
            +   '<div id="pd-status" class="pd-form-status"></div>'
            +   '<div class="pd-form-grid">'
            +     '<aside class="pd-form-side" id="pd-side"></aside>'
            +     '<main class="pd-form-preview" id="pd-preview"></main>'
            +   '</div>'
            + '</div>';
        renderSide();
        renderPreview();
        document.getElementById('pd-save').addEventListener('click', saveAll);
    }

    function renderSide() {
        var host = document.getElementById('pd-side');
        if (!host) {
            return;
        }
        var deskOpts = '<option value="">— выберите service desk —</option>';
        var i;
        for (i = 0; i < desks.length; i++) {
            var d = desks[i];
            var did = String(d.id);
            deskOpts += '<option value="' + esc(did) + '"'
                + (String(form.serviceDeskId) === did ? ' selected' : '') + '>'
                + esc(d.projectName || d.name || did)
                + (d.projectKey ? ' (' + esc(d.projectKey) + ')' : '')
                + '</option>';
        }
        var typeOpts = '<option value="">— выберите тип запроса —</option>';
        for (i = 0; i < types.length; i++) {
            var t = types[i];
            var tid = String(t.id);
            typeOpts += '<option value="' + esc(tid) + '"'
                + (String(form.requestTypeId) === tid ? ' selected' : '') + '>'
                + esc(t.name || tid) + '</option>';
        }

        host.innerHTML = ''
            + '<h3>Бренд формы</h3>'
            + field('Текст логотипа', '<input class="pd-input" id="pf-logo-text" value="' + esc(form.logoText || '') + '"/>')
            + field('Акцент в логотипе', '<input class="pd-input" id="pf-logo-accent" value="' + esc(form.logoAccent || '') + '"/>')
            + field('URL логотипа', '<input class="pd-input" id="pf-logo-url" value="' + esc(form.logoUrl || '') + '"/>')
            + field('Заголовок', '<input class="pd-input" id="pf-title" value="' + esc(form.title || '') + '"/>')
            + field('Подзаголовок', '<input class="pd-input" id="pf-subtitle" value="' + esc(form.subtitle || '') + '"/>')
            + field('Цвет 1', '<input class="pd-input" type="color" id="pf-accent-from" value="'
                + esc(form.accentFrom || '#0047BB') + '"/>')
            + field('Цвет 2', '<input class="pd-input" type="color" id="pf-accent-to" value="'
                + esc(form.accentTo || '#0097D2') + '"/>')
            + field('Домен email', '<input class="pd-input" id="pf-email-domain" value="'
                + esc(form.emailDomain || '') + '"/>')
            + field('Текст кнопки', '<input class="pd-input" id="pf-submit-label" value="'
                + esc(form.submitLabel || '') + '"/>')
            + field('Сноска', '<input class="pd-input" id="pf-footnote" value="' + esc(form.footnote || '') + '"/>')
            + '<h3>Поля формы</h3>'
            + '<label class="pd-check"><input type="checkbox" id="pf-show-login"'
                + (form.showLogin !== false ? ' checked' : '') + '/> Логин / email</label>'
            + '<label class="pd-check"><input type="checkbox" id="pf-show-subject"'
                + (form.showSubject !== false ? ' checked' : '') + '/> Тема</label>'
            + '<label class="pd-check"><input type="checkbox" id="pf-show-room"'
                + (form.showRoom !== false ? ' checked' : '') + '/> Кабинет</label>'
            + '<label class="pd-check"><input type="checkbox" id="pf-show-phone"'
                + (form.showPhone !== false ? ' checked' : '') + '/> Телефон</label>'
            + '<label class="pd-check"><input type="checkbox" id="pf-show-message"'
                + (form.showMessage !== false ? ' checked' : '') + '/> Описание</label>'
            + '<label class="pd-check"><input type="checkbox" id="pf-show-branch"'
                + (form.showBranch !== false ? ' checked' : '') + '/> Филиал</label>'
            + field('Филиалы (по одному в строке)',
                '<textarea class="pd-input pd-textarea" id="pf-branches" rows="6">'
                + esc((form.branches || []).join('\n')) + '</textarea>')
            + '<h3>Jira / JSM</h3>'
            + field('Service Desk (проект)', '<select class="pd-input" id="pf-desk-id">' + deskOpts + '</select>')
            + field('Тип запроса', '<select class="pd-input" id="pf-type-id">' + typeOpts + '</select>')
            + '<button type="button" class="aui-button" id="pf-refresh-desks" style="margin:0.35rem 0 0.75rem">Обновить список из JSM</button>'
            + '<p class="pd-form-hint">Списки из <code>/rest/servicedeskapi/servicedesk</code> '
            + 'и <code>.../requesttype</code>. Заявка: <code>POST .../request</code>.</p>';

        var nodes = host.querySelectorAll('input, select, textarea');
        var ni;
        for (ni = 0; ni < nodes.length; ni++) {
            nodes[ni].addEventListener('input', onEdit);
            nodes[ni].addEventListener('change', onEdit);
        }
        var deskSel = document.getElementById('pf-desk-id');
        if (deskSel) {
            deskSel.addEventListener('change', function () {
                form.serviceDeskId = val('pf-desk-id');
                form.requestTypeId = '';
                loadTypes(form.serviceDeskId);
            });
        }
        var refreshBtn = document.getElementById('pf-refresh-desks');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', function () {
                loadDesks();
            });
        }
    }

    function collectForm() {
        form.logoText = val('pf-logo-text');
        form.logoAccent = val('pf-logo-accent');
        form.logoUrl = val('pf-logo-url');
        form.title = val('pf-title');
        form.subtitle = val('pf-subtitle');
        form.accentFrom = val('pf-accent-from') || '#0047BB';
        form.accentTo = val('pf-accent-to') || '#0097D2';
        form.emailDomain = val('pf-email-domain') || '@bzklinika.ru';
        form.submitLabel = val('pf-submit-label');
        form.footnote = val('pf-footnote');
        form.showLogin = checked('pf-show-login');
        form.showSubject = checked('pf-show-subject');
        form.showRoom = checked('pf-show-room');
        form.showPhone = checked('pf-show-phone');
        form.showMessage = checked('pf-show-message');
        form.showBranch = checked('pf-show-branch');
        form.branches = val('pf-branches').split(/\n/).map(function (s) {
            return s.replace(/^\s+|\s+$/g, '');
        }).filter(Boolean);
        form.serviceDeskId = val('pf-desk-id');
        form.requestTypeId = val('pf-type-id');
        return form;
    }

    function onEdit() {
        collectForm();
        dirty = true;
        renderPreview();
        setStatus('Есть несохранённые изменения');
    }

    function renderPreview() {
        var host = document.getElementById('pd-preview');
        if (!host || !window.PortalForm) {
            return;
        }
        host.innerHTML = window.PortalForm.render(form, { preview: true, formId: 'pf-preview-form' });
        window.PortalForm.wire(host, form, { previewOnly: true });
    }

    function saveAll() {
        if (saving) {
            return;
        }
        collectForm();
        if (!form.serviceDeskId || !form.requestTypeId) {
            setStatus('Выберите Service Desk и тип запроса — без них портал не создаст заявку.');
            return;
        }
        saving = true;
        setStatus('Сохранение…');
        // Keep branding in sync with form accents / logo for redirects etc.
        branding.brandName = (form.logoText || '') + (form.logoAccent ? ' ' + form.logoAccent : '');
        branding.tagline = form.subtitle || branding.tagline;
        branding.logoUrl = form.logoUrl || branding.logoUrl;
        branding.accentColor = form.accentFrom || branding.accentColor;
        branding.pageBackground = 'linear-gradient(145deg, #f0f5fc 0%, #ffffff 100%)';
        branding.fontBody = 'montserrat';
        branding.fontDisplay = 'montserrat';

        var layoutDoc = { version: 3, mode: 'html-form', form: form };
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
                    : 'Форма сохранена; бренд: ' + (errMsg || 'ошибка') + '. Портал всё равно использует форму.');
            } else {
                setStatus(errMsg || 'Ошибка сохранения');
            }
        }

        sendJson('PUT', api('/rest/dynamic-fields/1.0/portal-layout'), layoutDoc, function () {
            okLayout = true;
            doneOne();
        }, function (code, text) {
            errMsg = 'Макет: HTTP ' + code + (text ? ' — ' + text.slice(0, 160) : '');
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

    function loadTypes(deskId) {
        types = [];
        if (!deskId) {
            renderSide();
            return;
        }
        setStatus('Загрузка типов запросов…');
        getJson(api('/rest/servicedeskapi/servicedesk/' + encodeURIComponent(deskId)
                + '/requesttype?limit=100'),
            function (text) {
                types = pageValues(parseJson(text, {}));
                if (!types.length) {
                    setStatus('У выбранного Service Desk нет типов запросов (или нет доступа).');
                } else {
                    setStatus('Типов запросов: ' + types.length);
                }
                renderSide();
                renderPreview();
            },
            function (code) {
                types = [];
                setStatus('Не удалось загрузить типы запросов (HTTP ' + code + ')');
                renderSide();
            });
    }

    function loadDesks() {
        setStatus('Загрузка проектов JSM…');
        getJson(api('/rest/servicedeskapi/servicedesk?limit=50'), function (text) {
            desks = pageValues(parseJson(text, {}));
            if (!desks.length) {
                setStatus('Service Desk не найдены. Проверьте JSM и права сессии.');
            } else {
                setStatus('Проектов (Service Desk): ' + desks.length
                    + (form.serviceDeskId ? '' : '. Выберите desk и тип запроса.'));
            }
            renderSide();
            if (form.serviceDeskId) {
                loadTypes(form.serviceDeskId);
            }
        }, function (code) {
            desks = [];
            setStatus('Не удалось загрузить Service Desk (HTTP ' + code
                + '). Нужна сессия с доступом к JSM API.');
            renderSide();
        });
    }

    function boot() {
        branding = readBootJson('pd-branding-json') || {};
        var layout = readBootJson('pd-layout-json') || {};
        if (layout.mode === 'html-form' && layout.form) {
            form = window.PortalForm.mergeForm(layout.form);
        } else {
            form = window.PortalForm.defaultForm();
            if (branding.brandName) {
                form.logoText = branding.brandName;
                form.logoAccent = '';
            }
            if (branding.tagline) {
                form.subtitle = branding.tagline;
            }
            if (branding.logoUrl) {
                form.logoUrl = branding.logoUrl;
            }
            if (branding.accentColor) {
                form.accentFrom = branding.accentColor;
            }
            setStatus('Загружен HTML-макет формы (старый артборд больше не используется). Нажмите «Сохранить».');
            dirty = true;
        }
        buildUi();
        loadDesks();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
