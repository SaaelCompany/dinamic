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

    function renderPortalTile(opts) {
        opts = opts || {};
        var title = opts.title || 'Портал';
        var lead = opts.lead || '';
        var href = opts.href || '#';
        var iconUrl = opts.iconUrl || '';
        var compact = !!opts.compact;
        var list = !!opts.list;
        var icon = iconUrl
            ? '<img class="cp-tile-icon" src="' + esc(iconUrl) + '" alt=""/>'
            : '<div class="cp-tile-icon cp-tile-icon-fallback" aria-hidden="true">'
                + esc(String(title || '?').charAt(0)) + '</div>';
        var cls = 'cp-tile'
            + (list ? ' cp-tile-list' : '')
            + (compact ? ' cp-tile-compact' : '');
        var styleAttr = opts.styleAttr || '';
        var titleStyle = opts.titleColor ? ' style="color:' + esc(opts.titleColor) + '"' : '';
        return '<a class="' + cls + '" href="' + esc(href) + '"' + styleAttr + '>'
            + icon
            + '<div class="cp-tile-copy">'
            +   '<h3' + titleStyle + '>' + esc(title) + '</h3>'
            +   (compact ? '' : '<p>' + esc(lead) + '</p>')
            + '</div>'
            + '</a>';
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
        // Same markup as live home/desk grids — no extra cp-widget-body chrome.
        // omitGrid: section title/lead only (tiles live as separate portalTile objects).
        return ''
            + '<section class="cp-section" style="margin:0">'
            +   '<h2>' + esc(opts.title || 'Сетка') + '</h2>'
            +   (opts.lead ? '<p class="cp-lead">' + esc(opts.lead) + '</p>' : '')
            +   (opts.omitGrid ? '' : '<div class="' + esc(opts.gridClass || 'cp-grid') + '">' + tiles + '</div>')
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

    function requestFixtureData(opts) {
        return (opts && opts.data) || (opts && opts.preview ? FIXTURES.request : {}) || {};
    }

    function defaultRequestDetails(data) {
        var issueKey = data.issueKey || 'DEMO-123';
        return ''
            + '<dt>Ключ</dt><dd>' + esc(issueKey) + '</dd>'
            + '<dt>Статус</dt><dd>' + esc(data.status || '—') + '</dd>'
            + (data.typeName ? '<dt>Тип</dt><dd>' + esc(data.typeName) + '</dd>' : '')
            + (data.reporter ? '<dt>Автор</dt><dd class="cp-person">'
                + avatarFallback(data.reporter, 'cp-avatar-inline')
                + '<span>' + esc(data.reporter) + '</span></dd>' : '')
            + (data.created ? '<dt>Создано</dt><dd>' + esc(data.created) + '</dd>' : '');
    }

    function defaultRequestComments(opts) {
        if (opts && opts.commentsHtml != null) {
            return opts.commentsHtml;
        }
        if (opts && opts.preview) {
            return ''
                + '<div class="cp-comment">'
                +   '<div class="cp-comment-head">'
                +     avatarFallback('Агент', 'cp-avatar-comment')
                +     '<div class="cp-comment-meta">Агент поддержки · только что</div>'
                +   '</div>'
                +   '<div class="cp-comment-body">Проверяем драйвер принтера.</div>'
                + '</div>';
        }
        return '<p class="cp-empty">Комментариев пока нет.</p>';
    }

    function defaultRequestForm(opts) {
        if (opts && opts.formHtml != null) {
            return opts.formHtml;
        }
        var accent = (opts && opts.accent) || '#0052CC';
        var preview = !!(opts && opts.preview);
        return ''
            + '<form class="cp-form" style="margin-top:1rem"'
            +   (preview ? ' onsubmit="return false;"' : '') + '>'
            +   '<div class="cp-field"><label>Новый комментарий</label>'
            +   '<textarea rows="3"' + (preview ? ' disabled placeholder="Новый комментарий…"' : '')
            +   '></textarea></div>'
            +   '<div class="cp-field"><label>Вложения</label>'
            +     '<div class="cp-dropzone' + (preview ? ' cp-dropzone-preview' : '') + '">'
            +       '<div class="cp-dropzone-body">'
            +         '<div class="cp-dropzone-icon" aria-hidden="true">⇪</div>'
            +         '<div class="cp-dropzone-title">Перетащите файлы сюда или нажмите, чтобы выбрать</div>'
            +         '<div class="cp-dropzone-names">Файл не выбран</div>'
            +       '</div></div></div>'
            +   '<div class="cp-actions"><button type="submit" class="cp-btn cp-btn-primary"'
            +     (preview ? ' disabled' : '')
            +     ' style="background:' + esc(accent) + '">Отправить</button></div>'
            + '</form>';
    }

    function requestHeaderInner(opts) {
        opts = opts || {};
        var data = requestFixtureData(opts);
        var issueKey = data.issueKey || 'DEMO-123';
        var title = opts.title || data.summary || issueKey;
        return ''
            + '<div class="cp-request-region cp-request-header">'
            +   '<div class="cp-crumb"><a href="' + (opts.preview ? '#' : '#/requests') + '">Мои заявки</a>'
            +     '<span>/</span><span>' + esc(issueKey) + '</span></div>'
            +   '<h2>' + esc(title) + '</h2>'
            +   '<p class="cp-request-key">' + esc(issueKey) + '</p>'
            +   (opts.afterTitleHtml || '')
            + '</div>';
    }

    function requestFieldsInner(opts) {
        opts = opts || {};
        var data = requestFixtureData(opts);
        var details = opts.detailsHtml || defaultRequestDetails(data);
        var description = data.description
            ? '<div class="cp-request-body">' + multilines(data.description) + '</div>'
            : '';
        var heading = opts.title ? '<h2 class="cp-subhead" style="margin-top:0">' + esc(opts.title) + '</h2>' : '';
        return ''
            + '<div class="cp-request-region cp-request-fields">'
            +   heading
            +   '<div class="cp-detail cp-detail-flat">'
            +     description
            +     '<dl>' + details + '</dl>'
            +     (opts.inDetailsHtml || '')
            +   '</div>'
            +   (opts.afterDetailsHtml || '')
            + '</div>';
    }

    function requestCommentsInner(opts) {
        opts = opts || {};
        var comments = defaultRequestComments(opts);
        var form = defaultRequestForm(opts);
        var heading = opts.title || 'Комментарии';
        return ''
            + '<div class="cp-request-region cp-request-comments">'
            +   (opts.beforeCommentsHtml || '')
            +   '<h2 class="cp-subhead" style="margin-top:0">' + esc(heading) + '</h2>'
            +   '<div class="cp-comments">' + comments + '</div>'
            +   (opts.afterCommentsHtml || '')
            +   form
            + '</div>';
    }

    /** Artboard region: crumb + title + key. */
    function renderRequestHeader(opts) {
        return '<div class="cp-widget-body">' + requestHeaderInner(opts) + '</div>';
    }

    /** Artboard region: description + field list. */
    function renderRequestFields(opts) {
        return '<div class="cp-widget-body">' + requestFieldsInner(opts) + '</div>';
    }

    /** Artboard region: comments thread + reply form. */
    function renderRequestComments(opts) {
        return '<div class="cp-widget-body">' + requestCommentsInner(opts) + '</div>';
    }

    function renderRequestDetail(opts) {
        opts = opts || {};
        // Monolithic card = three regions stacked (legacy layouts / full-card tool).
        return ''
            + '<div class="cp-widget-body cp-request-widget">'
            +   requestHeaderInner(opts)
            +   requestFieldsInner(opts)
            +   requestCommentsInner(opts)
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

    function renderNav(opts) {
        opts = opts || {};
        var radius = opts.borderRadius != null ? opts.borderRadius : 16;
        var btnRadius = opts.buttonRadius != null ? opts.buttonRadius : 999;
        var btnBg = opts.buttonBackground || opts.accent || '#0052CC';
        var btnColor = opts.buttonColor || '#FFFFFF';
        var brandName = opts.brandName || 'Portal';
        var showName = opts.showBrandName !== false;
        var active = opts.active || 'home';
        var radiusCss = 'border-radius:' + btnRadius + 'px';
        var activeStyle = radiusCss + ';background:' + esc(btnBg) + ';color:' + esc(btnColor);
        var idleStyle = radiusCss + ';background:rgba(16,42,51,0.06);color:inherit';
        var logo = opts.logoUrl
            ? '<img class="cp-logo" src="' + esc(opts.logoUrl) + '" alt=""/>'
            : '<div class="cp-logo-mark" aria-hidden="true">' + esc(brandName.charAt(0)) + '</div>';
        var brandText = showName
            ? '<span class="cp-brand-name">' + esc(brandName) + '</span>'
            : '';
        function pill(key, href, label, extra) {
            var on = active === key;
            return '<a href="' + esc(href) + '" class="' + (on ? 'cp-active' : '')
                + (extra || '') + '" style="' + (on ? activeStyle : idleStyle) + '">'
                + label + '</a>';
        }
        var userLabel = opts.userName
            ? (avatarFallback(opts.userName, 'cp-avatar-nav') + '<span>' + esc(opts.userName) + '</span>')
            : 'Профиль';
        var links = {
            portals: pill('home', opts.preview ? '#' : '#/', 'Порталы'),
            requests: pill('requests', opts.preview ? '#' : '#/requests', 'Мои заявки'),
            profile: pill('profile', opts.preview ? '#' : '#/profile', userLabel, ' cp-user')
        };
        var order = String(opts.navOrder || 'portals,requests,profile').split(',');
        var navHtml = '';
        var seen = {};
        var i;
        for (i = 0; i < order.length; i++) {
            var key = String(order[i] || '').trim().toLowerCase();
            if (links[key] && !seen[key]) {
                seen[key] = true;
                navHtml += links[key];
            }
        }
        ['portals', 'requests', 'profile'].forEach(function (k) {
            if (!seen[k]) {
                navHtml += links[k];
            }
        });
        var style = 'border-radius:' + radius + 'px;height:100%;box-sizing:border-box';
        if (opts.background) {
            style += ';background:' + esc(opts.background);
        }
        if (opts.color) {
            style += ';color:' + esc(opts.color);
        }
        if (opts.border) {
            style += ';border:' + esc(opts.border);
        }
        return ''
            + '<header class="cp-top cp-app-header cp-artboard-nav" style="' + style + '">'
            +   '<a class="cp-brand-lockup" href="' + (opts.preview ? '#' : '#/') + '" title="' + esc(brandName) + '">'
            +     logo + brandText
            +   '</a>'
            +   '<nav class="cp-nav" aria-label="Основная навигация">' + navHtml + '</nav>'
            + '</header>';
    }

    function renderSlaBlock(opts) {
        opts = opts || {};
        var title = opts.title || 'SLA';
        var metrics = opts.metrics || (opts.preview ? [
            { name: 'Время до первого отклика', time: '1 д.', state: 'paused', due: '14 декабря, 20:00' },
            { name: 'Время до решения', time: '4 ч.', state: 'paused', due: '14 декабря, 16:00' }
        ] : []);
        var body = '';
        if (opts.hostOnly) {
            body = '<div class="cp-sla-canvas" data-cp-sla-slot="canvas" aria-live="polite"></div>';
        } else if (!metrics.length) {
            body = '<p class="psla-empty">Нет данных по сроку</p>';
        } else {
            var i;
            body = '<div class="psla-portal-list">';
            for (i = 0; i < metrics.length; i++) {
                var m = metrics[i];
                body += ''
                    + '<div class="psla-portal-item psla-state-' + esc(m.state || 'paused') + '">'
                    +   '<div class="psla-portal-top">'
                    +     '<div class="psla-portal-name">' + esc(m.name) + '</div>'
                    +     '<div class="psla-portal-timewrap"><span class="psla-time">' + esc(m.time) + '</span></div>'
                    +   '</div>'
                    +   '<div class="psla-portal-foot">'
                    +     '<span class="psla-badge psla-state-' + esc(m.state || 'paused') + '">'
                    +       (m.state === 'paused' ? 'На паузе' : (m.state || ''))
                    +     '</span>'
                    +     (m.due ? '<span class="psla-portal-due">' + esc(m.due) + '</span>' : '')
                    +   '</div>'
                    + '</div>';
            }
            body += '</div>';
        }
        var label = (opts.hostOnly || opts.hideLabel)
            ? ''
            : '<div class="psla-embed-label">' + esc(title) + '</div>';
        return ''
            + '<div class="cp-widget-body cp-sla-widget">'
            +   label
            +   body
            + '</div>';
    }

    window.PortalWidgets = {
        escapeHtml: esc,
        fixtures: FIXTURES,
        renderPortalTile: renderPortalTile,
        renderGrid: renderGrid,
        renderRequestList: renderRequestList,
        renderRequestDetail: renderRequestDetail,
        renderRequestHeader: renderRequestHeader,
        renderRequestFields: renderRequestFields,
        renderRequestComments: renderRequestComments,
        renderCreateForm: renderCreateForm,
        renderProfileCard: renderProfileCard,
        renderHero: renderHero,
        renderNav: renderNav,
        renderSlaBlock: renderSlaBlock
    };
})(window);
