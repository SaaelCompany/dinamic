/**
 * Shared portal widget HTML — used by the WYSIWYG designer (fixtures)
 * and the live custom portal (real data). Same cp-* markup in both places.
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

    function multilines(text) {
        return esc(text).replace(/\r?\n/g, '<br/>');
    }

    var FIXTURES = {
        requests: [
            { issueKey: 'DEMO-101', summary: 'Не печатает принтер', status: 'В работе', reporter: 'Иван Петров' },
            { issueKey: 'DEMO-98', summary: 'Доступ к VPN', status: 'Ожидает', reporter: 'Мария К.' },
            { issueKey: 'DEMO-77', summary: 'Новый ноутбук', status: 'Решено', reporter: 'Алексей' }
        ],
        request: {
            issueKey: 'DEMO-123',
            summary: 'Не печатает принтер',
            status: 'В работе',
            typeName: 'Инцидент',
            created: 'сегодня',
            reporter: 'Иван Петров',
            description: 'При печати появляется ошибка драйвера. Нужна помощь.'
        },
        create: {
            typeTitle: 'Техническая поддержка',
            lead: 'Заполните поля и отправьте заявку.'
        },
        profile: {
            name: 'Иван Петров',
            email: 'user@example.com',
            username: 'ivan.petrov'
        },
        portals: [
            { title: 'IT Support', lead: 'STP · инфраструктура', letter: 'I' },
            { title: 'HR Help', lead: 'HR · доступы', letter: 'H' },
            { title: 'Facilities', lead: 'Офис', letter: 'F' }
        ],
        types: [
            { title: 'Инцидент', lead: 'Что-то сломалось', letter: 'И' },
            { title: 'Запрос услуги', lead: 'Нужен доступ', letter: 'З' },
            { title: 'Вопрос', lead: 'Консультация', letter: 'В' }
        ]
    };

    function avatarFallback(name, extraClass) {
        var letter = String(name || '?').charAt(0).toUpperCase();
        return '<span class="cp-avatar cp-avatar-fallback'
            + (extraClass ? ' ' + extraClass : '') + '" aria-hidden="true">'
            + esc(letter) + '</span>';
    }

    function renderGrid(opts) {
        opts = opts || {};
        var tiles = opts.tilesHtml || '';
        if (!tiles && opts.fixtures) {
            var items = opts.fixtures;
            var i;
            for (i = 0; i < items.length; i++) {
                tiles += ''
                    + '<a class="cp-tile" href="#">'
                    +   '<div class="cp-tile-icon cp-tile-icon-fallback" aria-hidden="true">'
                    +     esc(items[i].letter || items[i].title || '?')
                    +   '</div>'
                    +   '<div class="cp-tile-copy">'
                    +     '<h3>' + esc(items[i].title || 'Плитка') + '</h3>'
                    +     '<p>' + esc(items[i].lead || '') + '</p>'
                    +   '</div>'
                    + '</a>';
            }
        }
        return ''
            + '<section class="cp-section cp-widget-body" style="margin:0">'
            +   '<h2>' + esc(opts.title || 'Сетка') + '</h2>'
            +   (opts.lead ? '<p class="cp-lead">' + esc(opts.lead) + '</p>' : '')
            +   '<div class="cp-grid">' + tiles + '</div>'
            + '</section>';
    }

    function renderRequestList(opts) {
        opts = opts || {};
        var rows = opts.rowsHtml;
        if (rows == null) {
            var items = opts.items || (opts.preview ? FIXTURES.requests : []);
            rows = '';
            var i;
            for (i = 0; i < items.length; i++) {
                var item = items[i];
                var key = item.issueKey || item.key || '';
                var href = opts.preview ? '#' : ('#/request/' + encodeURIComponent(key));
                var reporter = item.reporter || item.reporterName || '';
                rows += ''
                    + '<a class="cp-request-row" href="' + esc(href) + '">'
                    +   avatarFallback(reporter, 'cp-avatar-request')
                    +   '<span class="cp-request-row-body">'
                    +     '<strong>' + esc(key) + '</strong> — '
                    +     esc(item.summary || item.title || 'Заявка')
                    +     '<div class="cp-meta">'
                    +       esc(item.status || '')
                    +       (reporter ? ' · ' + esc(reporter) : '')
                    +     '</div>'
                    +   '</span>'
                    + '</a>';
            }
        }
        if (!rows) {
            rows = '<p class="cp-empty">Заявок пока нет.</p>';
        }
        return ''
            + '<section class="cp-section cp-widget-body" style="margin:0">'
            +   '<h2>' + esc(opts.title || 'Мои заявки') + '</h2>'
            +   '<p class="cp-lead">' + esc(opts.lead
                || 'Заявки, созданные через JSM — в том числе с этого портала.') + '</p>'
            +   '<div class="cp-list">' + rows + '</div>'
            + '</section>';
    }

    function renderRequestDetail(opts) {
        opts = opts || {};
        var data = opts.data || (opts.preview ? FIXTURES.request : {});
        var issueKey = data.issueKey || 'DEMO-123';
        var title = opts.title || data.summary || issueKey;
        var accent = opts.accent || '#0052CC';
        var details = opts.detailsHtml;
        if (!details) {
            details = ''
                + '<dt>Ключ</dt><dd>' + esc(issueKey) + '</dd>'
                + '<dt>Статус</dt><dd>' + esc(data.status || '—') + '</dd>'
                + (data.typeName ? '<dt>Тип</dt><dd>' + esc(data.typeName) + '</dd>' : '')
                + (data.reporter ? '<dt>Автор</dt><dd class="cp-person">'
                    + avatarFallback(data.reporter, 'cp-avatar-inline')
                    + '<span>' + esc(data.reporter) + '</span></dd>' : '')
                + (data.created ? '<dt>Создано</dt><dd>' + esc(data.created) + '</dd>' : '');
        }
        var description = data.description
            ? '<div class="cp-request-body">' + multilines(data.description) + '</div>'
            : '';
        var comments = opts.commentsHtml;
        if (comments == null) {
            if (opts.preview) {
                comments = ''
                    + '<div class="cp-comment">'
                    +   '<div class="cp-comment-head">'
                    +     avatarFallback('Агент', 'cp-avatar-comment')
                    +     '<div class="cp-comment-meta">Агент поддержки · только что</div>'
                    +   '</div>'
                    +   '<div class="cp-comment-body">Проверяем драйвер принтера.</div>'
                    + '</div>';
            } else {
                comments = '<p class="cp-empty">Комментариев пока нет.</p>';
            }
        }
        var form = opts.formHtml;
        if (form == null) {
            form = ''
                + '<form class="cp-form" style="margin-top:1rem"'
                +   (opts.preview ? ' onsubmit="return false;"' : '') + '>'
                +   '<div class="cp-field"><label>Новый комментарий</label>'
                +   '<textarea rows="3"' + (opts.preview ? ' disabled placeholder="Новый комментарий…"' : '')
                +   '></textarea></div>'
                +   '<div class="cp-actions"><button type="submit" class="cp-btn cp-btn-primary"'
                +     (opts.preview ? ' disabled' : '')
                +     ' style="background:' + esc(accent) + '">Отправить</button></div>'
                + '</form>';
        }
        return ''
            + '<div class="cp-widget-body cp-request-widget">'
            +   '<div class="cp-crumb"><a href="#/requests">Мои заявки</a><span>/</span><span>'
            +     esc(issueKey) + '</span></div>'
            +   '<h2>' + esc(title) + '</h2>'
            +   '<p class="cp-request-key">' + esc(issueKey) + '</p>'
            +   (opts.afterTitleHtml || '')
            +   '<div class="cp-panel cp-detail">'
            +     description
            +     '<dl>' + details + '</dl>'
            +     (opts.inDetailsHtml || '')
            +   '</div>'
            +   (opts.afterDetailsHtml || '')
            +   (opts.beforeCommentsHtml || '')
            +   '<h2 class="cp-subhead">Комментарии</h2>'
            +   '<div class="cp-comments">' + comments + '</div>'
            +   (opts.afterCommentsHtml || '')
            +   form
            + '</div>';
    }

    function renderCreateForm(opts) {
        opts = opts || {};
        var accent = opts.accent || '#0052CC';
        var typeTitle = opts.typeTitle || (opts.preview ? FIXTURES.create.typeTitle : 'Новая заявка');
        var lead = opts.lead || (opts.preview ? FIXTURES.create.lead : 'Заполните поля и отправьте заявку.');
        var letter = String(typeTitle || '?').charAt(0);
        var fields = opts.fieldsHtml;
        if (fields == null) {
            fields = ''
                + '<div class="cp-field"><label>Тема</label>'
                + '<input type="text"' + (opts.preview ? ' disabled value="Не работает принтер"' : '') + '/></div>'
                + '<div class="cp-field"><label>Описание</label>'
                + '<textarea rows="4"' + (opts.preview ? ' disabled' : '') + '>'
                + (opts.preview ? 'Подробности заявки…' : '') + '</textarea></div>'
                + '<div class="cp-field"><label>Вложение</label>'
                + '<div class="cp-dropzone' + (opts.preview ? ' cp-dropzone-preview' : '') + '">'
                +   '<div class="cp-dropzone-body">'
                +     '<div class="cp-dropzone-icon" aria-hidden="true">⇪</div>'
                +     '<div class="cp-dropzone-title">Перетащите файлы сюда или нажмите, чтобы выбрать</div>'
                +     '<div class="cp-dropzone-names">Файл не выбран</div>'
                +   '</div></div></div>';
        }
        return ''
            + '<section class="cp-section cp-create-section cp-widget-body">'
            +   '<div class="cp-create-head">'
            +     '<div class="cp-create-icon cp-tile-icon-fallback" aria-hidden="true">' + esc(letter) + '</div>'
            +     '<div>'
            +       '<h2>' + esc(opts.title || typeTitle) + '</h2>'
            +       '<p class="cp-lead">' + esc(lead) + '</p>'
            +     '</div>'
            +   '</div>'
            +   '<form class="cp-form cp-create-form"'
            +     (opts.preview ? ' onsubmit="return false;"' : '') + '>'
            +     fields
            +     '<div class="cp-actions">'
            +       '<button type="submit" class="cp-btn cp-btn-primary"'
            +         (opts.preview ? ' disabled' : '')
            +         ' style="background:' + esc(accent) + '">Отправить</button>'
            +     '</div>'
            +   '</form>'
            + '</section>';
    }

    function renderProfileCard(opts) {
        opts = opts || {};
        var data = opts.data || (opts.preview ? FIXTURES.profile : {});
        return ''
            + '<section class="cp-section cp-widget-body cp-profile" style="margin:0">'
            +   '<h2>' + esc(opts.title || 'Профиль') + '</h2>'
            +   '<p class="cp-lead">' + esc(opts.lead || 'Данные вашей учётной записи в Jira.') + '</p>'
            +   '<div class="cp-profile-head">'
            +     avatarFallback(data.name || 'U', 'cp-avatar-profile')
            +     '<div>'
            +       '<div class="cp-profile-name">' + esc(data.name || 'Пользователь') + '</div>'
            +       '<div class="cp-meta">' + esc(data.email || '') + '</div>'
            +       '<div class="cp-meta">' + esc(data.username || '') + '</div>'
            +     '</div>'
            +   '</div>'
            + '</section>';
    }

    function renderHero(opts) {
        opts = opts || {};
        return ''
            + '<section class="cp-hero" style="border-radius:' + (opts.borderRadius != null ? opts.borderRadius : 28)
            + 'px;background:' + esc(opts.background || '') + ';color:' + esc(opts.color || '#fff')
            + ';padding:' + (opts.padding != null ? opts.padding : 36) + 'px">'
            +   '<h1 class="cp-hero-brand">' + esc(opts.title || '') + '</h1>'
            +   '<p class="cp-hero-copy">' + esc(opts.subtitle || '') + '</p>'
            + '</section>';
    }

    window.PortalWidgets = {
        escapeHtml: esc,
        fixtures: FIXTURES,
        renderGrid: renderGrid,
        renderRequestList: renderRequestList,
        renderRequestDetail: renderRequestDetail,
        renderCreateForm: renderCreateForm,
        renderProfileCard: renderProfileCard,
        renderHero: renderHero
    };
})(window);
