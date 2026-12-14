/**
 * Shared HTML-form portal template (mockup-based).
 * Used by live custom-portal and the form constructor preview.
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

    function defaultForm() {
        return {
            logoUrl: '',
            logoText: 'Клиника',
            logoAccent: '«Будь Здоров»',
            title: 'Техническая поддержка',
            subtitle: 'Заполните форму – заявка будет создана в Jira',
            accentFrom: '#0047BB',
            accentTo: '#0097D2',
            emailDomain: '@bzklinika.ru',
            submitLabel: 'Отправить заявку',
            footnote: '* — поля обязательны для заполнения',
            serviceDeskId: '',
            requestTypeId: '',
            showLogin: true,
            showSubject: true,
            showRoom: true,
            showPhone: true,
            showMessage: true,
            showBranch: true,
            branches: ['Москва', 'Санкт-Петербург', 'Уфа', 'Усть-Лабинск', 'Казань', 'Нижний Новгород']
        };
    }

    function mergeForm(raw) {
        var base = defaultForm();
        var src = raw || {};
        var key;
        for (key in base) {
            if (!base.hasOwnProperty(key)) {
                continue;
            }
            if (src[key] != null && src[key] !== '') {
                base[key] = src[key];
            } else if (typeof src[key] === 'boolean') {
                base[key] = src[key];
            } else if (Object.prototype.toString.call(src[key]) === '[object Array]') {
                base[key] = src[key];
            }
        }
        // booleans: respect explicit false
        ['showLogin', 'showSubject', 'showRoom', 'showPhone', 'showMessage', 'showBranch'].forEach(function (k) {
            if (typeof src[k] === 'boolean') {
                base[k] = src[k];
            }
        });
        if (src.logoUrl != null) {
            base.logoUrl = src.logoUrl;
        }
        if (src.serviceDeskId != null) {
            base.serviceDeskId = String(src.serviceDeskId);
        }
        if (src.requestTypeId != null) {
            base.requestTypeId = String(src.requestTypeId);
        }
        if (!base.branches || !base.branches.length) {
            base.branches = defaultForm().branches;
        }
        return base;
    }

    function icon(kind) {
        var map = {
            user: '👤',
            tag: '🏷',
            door: '🚪',
            phone: '☎',
            pen: '✎',
            pin: '📍',
            send: '➤'
        };
        return map[kind] || '•';
    }

    function fieldGroup(id, label, required, iconKind, controlHtml, hint, errorId) {
        return ''
            + '<div class="pf-group">'
            +   '<label for="' + esc(id) + '">' + esc(label)
            +     (required ? ' <span class="pf-required">*</span>' : '')
            +   '</label>'
            +   '<div class="pf-input-wrap"' + (iconKind === 'pen' ? ' style="align-items:flex-start"' : '') + '>'
            +     '<span class="pf-input-icon"' + (iconKind === 'pen' ? ' style="padding-top:14px"' : '') + '>'
            +       icon(iconKind)
            +     '</span>'
            +     controlHtml
            +   '</div>'
            +   (hint ? '<div class="pf-hint">' + hint + '</div>' : '')
            +   (errorId ? '<div id="' + esc(errorId) + '" class="pf-error"></div>' : '')
            + '</div>';
    }

    function render(config, opts) {
        opts = opts || {};
        var f = mergeForm(config);
        var preview = !!opts.preview;
        var formId = opts.formId || 'pf-ticket-form';
        var branchOpts = '<option value="">-- Выберите --</option>';
        var i;
        for (i = 0; i < f.branches.length; i++) {
            branchOpts += '<option value="' + esc(f.branches[i]) + '">' + esc(f.branches[i]) + '</option>';
        }
        var logo = f.logoUrl
            ? '<img class="pf-logo-img" src="' + esc(f.logoUrl) + '" alt=""/>'
            : '<div class="pf-logo-mark" aria-hidden="true">'
                + esc((f.logoAccent || f.logoText || 'N').replace(/[«»]/g, '').charAt(0) || 'N')
                + '</div>';
        var style = '--pf-accent-from:' + esc(f.accentFrom) + ';--pf-accent-to:' + esc(f.accentTo);
        var body = '';
        body += '<div class="pf-logo">' + logo
            + '<div class="pf-logo-text">' + esc(f.logoText || '')
            + (f.logoAccent ? ' <span>' + esc(f.logoAccent) + '</span>' : '')
            + '</div></div>';
        body += '<h1 class="pf-title">' + esc(f.title) + '</h1>';
        body += '<p class="pf-subtitle">' + esc(f.subtitle) + '</p>';
        body += '<div id="pf-alert" class="pf-alert" role="status"></div>';
        body += '<form id="' + esc(formId) + '" class="pf-form" novalidate'
            + (preview ? ' onsubmit="return false"' : '') + '>';

        if (f.showLogin !== false) {
            body += fieldGroup('pf-login', 'Ваш логин (часть email)', true, 'user',
                '<input type="text" id="pf-login" name="login" placeholder="ivan.petrov" '
                    + (preview ? '' : 'required') + '/>',
                'Введите только логин, домен <strong>' + esc(f.emailDomain) + '</strong> добавится автоматически',
                'pf-login-error');
            body += '<div id="pf-email-preview" class="pf-email-preview">Будет отправлено с: '
                + '<strong id="pf-full-email"></strong></div>';
        }
        if (f.showSubject !== false) {
            body += fieldGroup('pf-subject', 'Тема заявки', true, 'tag',
                '<input type="text" id="pf-subject" name="subject" placeholder="Например: Не работает VPN" '
                    + (preview ? '' : 'required') + '/>');
        }
        if (f.showRoom !== false) {
            body += fieldGroup('pf-room', 'Номер кабинета', false, 'door',
                '<input type="text" id="pf-room" name="room" placeholder="Например: 405"/>',
                'Необязательное поле, если проблема привязана к конкретному месту');
        }
        if (f.showPhone !== false) {
            body += fieldGroup('pf-phone', 'Телефон (для связи)', false, 'phone',
                '<input type="tel" id="pf-phone" name="phone" placeholder="+7 (999) 123-45-67"/>');
        }
        if (f.showMessage !== false) {
            body += fieldGroup('pf-message', 'Описание проблемы', true, 'pen',
                '<textarea id="pf-message" name="message" placeholder="Опишите суть обращения..." '
                    + (preview ? '' : 'required') + '></textarea>');
        }
        if (f.showBranch !== false) {
            body += fieldGroup('pf-branch', 'Филиал', true, 'pin',
                '<select id="pf-branch" name="branch" ' + (preview ? '' : 'required') + '>'
                    + branchOpts + '</select>');
        }

        body += '<button type="submit" class="pf-submit" id="pf-submit">'
            + '<span aria-hidden="true">' + icon('send') + '</span> '
            + esc(f.submitLabel || 'Отправить заявку')
            + '</button>';
        body += '</form>';
        body += '<div class="pf-footnote">' + esc(f.footnote || '') + '</div>';
        if (!preview && opts.linksHtml) {
            body += '<div class="pf-links">' + opts.linksHtml + '</div>';
        }

        return ''
            + '<div class="pf-stage" style="' + style + '">'
            +   '<div class="pf-container">' + body + '</div>'
            + '</div>';
    }

    function readFormValues(root) {
        root = root || document;
        function v(id) {
            var el = root.querySelector('#' + id) || document.getElementById(id);
            return el ? String(el.value || '').replace(/^\s+|\s+$/g, '') : '';
        }
        return {
            login: v('pf-login'),
            subject: v('pf-subject'),
            room: v('pf-room'),
            phone: v('pf-phone'),
            message: v('pf-message'),
            branch: v('pf-branch')
        };
    }

    function buildDescription(values, form) {
        var f = mergeForm(form);
        var lines = [];
        if (values.login) {
            lines.push('Email: ' + values.login + (f.emailDomain || ''));
        }
        if (values.room) {
            lines.push('Кабинет: ' + values.room);
        }
        if (values.phone) {
            lines.push('Телефон: ' + values.phone);
        }
        if (values.branch) {
            lines.push('Филиал: ' + values.branch);
        }
        if (lines.length) {
            lines.push('');
        }
        lines.push(values.message || '');
        return lines.join('\n');
    }

    function wire(root, formConfig, handlers) {
        handlers = handlers || {};
        var f = mergeForm(formConfig);
        var form = (root || document).querySelector('.pf-form') || document.getElementById('pf-ticket-form');
        if (!form) {
            return;
        }
        var login = form.querySelector('#pf-login');
        var preview = (root || document).querySelector('#pf-email-preview');
        var fullEmail = (root || document).querySelector('#pf-full-email');
        var loginError = (root || document).querySelector('#pf-login-error');
        var alertBox = (root || document).querySelector('#pf-alert');
        var submitBtn = form.querySelector('#pf-submit');

        function showAlert(ok, text) {
            if (!alertBox) {
                return;
            }
            alertBox.className = 'pf-alert is-on ' + (ok ? 'pf-alert-ok' : 'pf-alert-err');
            alertBox.textContent = text || '';
        }

        if (login && preview && fullEmail) {
            login.addEventListener('input', function () {
                var val = login.value.replace(/^\s+|\s+$/g, '');
                if (val.length) {
                    fullEmail.textContent = val + (f.emailDomain || '');
                    preview.className = 'pf-email-preview is-on';
                    var valid = /^[a-zA-Z0-9._-]+$/.test(val);
                    if (loginError) {
                        loginError.className = 'pf-error' + (valid ? '' : ' is-on');
                        loginError.textContent = valid ? '' : 'Логин: только буквы, цифры, точка, дефис или подчёркивание';
                    }
                } else {
                    preview.className = 'pf-email-preview';
                    if (loginError) {
                        loginError.className = 'pf-error';
                    }
                }
            });
        }

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            if (handlers.previewOnly) {
                return;
            }
            var values = readFormValues(root || document);
            if (f.showLogin !== false) {
                if (!values.login || !/^[a-zA-Z0-9._-]+$/.test(values.login)) {
                    if (loginError) {
                        loginError.className = 'pf-error is-on';
                        loginError.textContent = 'Укажите корректный логин';
                    }
                    if (login) {
                        login.focus();
                    }
                    return;
                }
            }
            if (f.showSubject !== false && !values.subject) {
                showAlert(false, 'Укажите тему заявки');
                return;
            }
            if (f.showMessage !== false && !values.message) {
                showAlert(false, 'Опишите проблему');
                return;
            }
            if (f.showBranch !== false && !values.branch) {
                showAlert(false, 'Выберите филиал');
                return;
            }
            if (!f.serviceDeskId || !f.requestTypeId) {
                showAlert(false, 'В конструкторе не выбран проект / тип запроса JSM');
                return;
            }
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Отправка…';
            }
            if (handlers.onSubmit) {
                handlers.onSubmit({
                    values: values,
                    form: f,
                    summary: values.subject || 'Заявка с портала',
                    description: buildDescription(values, f),
                    done: function (err, issueKey) {
                        if (submitBtn) {
                            submitBtn.disabled = false;
                            submitBtn.innerHTML = '<span aria-hidden="true">' + icon('send')
                                + '</span> ' + esc(f.submitLabel || 'Отправить заявку');
                        }
                        if (err) {
                            showAlert(false, err);
                            return;
                        }
                        showAlert(true, issueKey
                            ? ('Заявка ' + issueKey + ' создана')
                            : 'Заявка успешно отправлена!');
                        form.reset();
                        if (preview) {
                            preview.className = 'pf-email-preview';
                        }
                        if (handlers.onCreated) {
                            handlers.onCreated(issueKey);
                        }
                    }
                });
            }
        });
    }

    window.PortalForm = {
        defaultForm: defaultForm,
        mergeForm: mergeForm,
        render: render,
        wire: wire,
        readFormValues: readFormValues,
        buildDescription: buildDescription
    };
})(window);
