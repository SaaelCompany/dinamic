/**
 * Full parallel portal UI based on the HTML mockup design system.
 * Pages: home (projects), desk (types), create, requests, profile.
 * Shared by live portal + constructor preview.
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

    function defaultPortal() {
        return {
            logoUrl: '',
            logoText: 'Клиника',
            logoAccent: '«Будь Здоров»',
            accentFrom: '#0047BB',
            accentTo: '#0097D2',
            homeTitle: 'Техническая поддержка',
            homeSubtitle: 'Выберите проект — заявка будет создана в Jira',
            deskSubtitle: 'Выберите тип запроса',
            createSubtitle: 'Заполните форму — заявка уйдёт в Jira',
            requestsTitle: 'Мои заявки',
            requestsSubtitle: 'Заявки, созданные вами через портал',
            profileTitle: 'Профиль',
            profileSubtitle: 'Данные вашей учётной записи в Jira',
            submitLabel: 'Отправить заявку',
            emptyProjects: 'Нет доступных проектов',
            emptyTypes: 'Нет типов запросов',
            emptyRequests: 'Заявок пока нет'
        };
    }

    function mergePortal(raw) {
        var base = defaultPortal();
        var src = raw || {};
        var key;
        for (key in base) {
            if (!base.hasOwnProperty(key)) {
                continue;
            }
            if (src[key] != null && src[key] !== '') {
                base[key] = src[key];
            }
        }
        if (src.logoUrl != null) {
            base.logoUrl = src.logoUrl;
        }
        // legacy html-form keys
        if (!src.homeTitle && src.title) {
            base.homeTitle = src.title;
        }
        if (!src.homeSubtitle && src.subtitle) {
            base.homeSubtitle = src.subtitle;
        }
        if (src.submitLabel) {
            base.submitLabel = src.submitLabel;
        }
        return base;
    }

    function brandRow(p) {
        var logo = p.logoUrl
            ? '<img class="pf-logo-img" src="' + esc(p.logoUrl) + '" alt=""/>'
            : '<div class="pf-logo-mark" aria-hidden="true">'
                + esc((p.logoAccent || p.logoText || 'N').replace(/[«»"]/g, '').charAt(0) || 'N')
                + '</div>';
        return ''
            + '<div class="pf-logo">'
            +   logo
            +   '<div class="pf-logo-text">' + esc(p.logoText || '')
            +     (p.logoAccent ? ' <span>' + esc(p.logoAccent) + '</span>' : '')
            +   '</div>'
            + '</div>';
    }

    function nav(active, userName) {
        function item(href, key, label) {
            var cls = 'pf-nav-link' + (active === key ? ' is-active' : '');
            return '<a class="' + cls + '" href="' + href + '">' + esc(label) + '</a>';
        }
        return ''
            + '<nav class="pf-nav" aria-label="Навигация портала">'
            +   item('#/', 'home', 'Проекты')
            +   item('#/requests', 'requests', 'Мои заявки')
            +   item('#/profile', 'profile', userName || 'Профиль')
            + '</nav>';
    }

    function cardOpen(p) {
        var style = '--pf-accent-from:' + esc(p.accentFrom) + ';--pf-accent-to:' + esc(p.accentTo);
        return '<div class="pf-stage" style="' + style + '"><div class="pf-container">';
    }

    function cardClose() {
        return '</div></div>';
    }

    function heading(title, subtitle) {
        return ''
            + '<h1 class="pf-title">' + esc(title || '') + '</h1>'
            + (subtitle ? '<p class="pf-subtitle">' + esc(subtitle) + '</p>' : '');
    }

    function crumb(parts) {
        var html = '<div class="pf-crumb">';
        var i;
        for (i = 0; i < parts.length; i++) {
            if (i) {
                html += '<span class="pf-crumb-sep">/</span>';
            }
            if (parts[i].href) {
                html += '<a href="' + esc(parts[i].href) + '">' + esc(parts[i].label) + '</a>';
            } else {
                html += '<span>' + esc(parts[i].label) + '</span>';
            }
        }
        return html + '</div>';
    }

    function tile(href, title, lead, iconUrl, letter) {
        var icon = iconUrl
            ? '<img class="pf-tile-icon" src="' + esc(iconUrl) + '" alt=""/>'
            : '<div class="pf-tile-icon pf-tile-fallback" aria-hidden="true">'
                + esc((letter || title || '?').charAt(0)) + '</div>';
        return ''
            + '<a class="pf-tile" href="' + esc(href) + '">'
            +   icon
            +   '<div class="pf-tile-copy">'
            +     '<strong>' + esc(title || '') + '</strong>'
            +     (lead ? '<span>' + esc(lead) + '</span>' : '')
            +   '</div>'
            + '</a>';
    }

    function listRow(href, title, meta) {
        return ''
            + '<a class="pf-list-row" href="' + esc(href) + '">'
            +   '<strong>' + esc(title || '') + '</strong>'
            +   (meta ? '<span class="pf-meta">' + esc(meta) + '</span>' : '')
            + '</a>';
    }

    function shell(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var body = opts.bodyHtml || '';
        return cardOpen(p)
            + brandRow(p)
            + (opts.showNav !== false ? nav(opts.active || 'home', opts.userName) : '')
            + body
            + cardClose();
    }

    function renderHome(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var projects = opts.projects || [];
        var tiles = '';
        var i;
        for (i = 0; i < projects.length; i++) {
            var d = projects[i] || {};
            var title = d.projectName || d.name || ('Проект ' + d.id);
            var lead = d.description || d.projectKey || 'Открыть типы запросов';
            tiles += tile('#/desk/' + encodeURIComponent(d.id), title, lead, d.iconUrl, title);
        }
        if (!tiles) {
            tiles = '<p class="pf-empty">' + esc(p.emptyProjects) + '</p>';
        }
        return shell({
            portal: p,
            active: 'home',
            userName: opts.userName,
            bodyHtml: heading(p.homeTitle, p.homeSubtitle)
                + '<div class="pf-tile-grid">' + tiles + '</div>'
        });
    }

    function renderDesk(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var types = opts.types || [];
        var deskId = opts.deskId || '';
        var deskTitle = opts.deskTitle || 'Проект';
        var tiles = '';
        var i;
        for (i = 0; i < types.length; i++) {
            var t = types[i] || {};
            var title = t.name || ('Тип ' + t.id);
            var lead = t.description || t.helpText || 'Создать заявку';
            var icon = (t.icon && t.icon._links && t.icon._links.iconUrls
                && (t.icon._links.iconUrls['48x48'] || t.icon._links.iconUrls['32x32'])) || t.iconUrl || '';
            tiles += tile(
                '#/desk/' + encodeURIComponent(deskId) + '/create/' + encodeURIComponent(t.id),
                title, lead, icon, title
            );
        }
        if (!tiles) {
            tiles = '<p class="pf-empty">' + esc(p.emptyTypes) + '</p>';
        }
        return shell({
            portal: p,
            active: 'home',
            userName: opts.userName,
            bodyHtml: crumb([
                    { href: '#/', label: 'Проекты' },
                    { label: deskTitle }
                ])
                + heading(deskTitle, p.deskSubtitle)
                + '<div class="pf-tile-grid">' + tiles + '</div>'
        });
    }

    function renderRequests(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var items = opts.items || [];
        var rows = '';
        var i;
        for (i = 0; i < items.length; i++) {
            var it = items[i] || {};
            var key = it.issueKey || it.key || '';
            var summary = it.summary
                || (it.requestFieldValues && findSummary(it))
                || 'Заявка';
            var status = it.currentStatus && it.currentStatus.status || it.status || '';
            rows += listRow('#/request/' + encodeURIComponent(key), key + ' — ' + summary, status);
        }
        if (!rows) {
            rows = '<p class="pf-empty">' + esc(p.emptyRequests) + '</p>';
        }
        return shell({
            portal: p,
            active: 'requests',
            userName: opts.userName,
            bodyHtml: heading(p.requestsTitle, p.requestsSubtitle)
                + '<div class="pf-list">' + rows + '</div>'
        });
    }

    function findSummary(item) {
        var vals = item.requestFieldValues || [];
        var i;
        for (i = 0; i < vals.length; i++) {
            if (vals[i] && (vals[i].fieldId === 'summary' || vals[i].label === 'Summary')) {
                return vals[i].value || '';
            }
        }
        return '';
    }

    function renderProfile(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var name = opts.name || 'Пользователь';
        var email = opts.email || '';
        var key = opts.key || '';
        var avatar = opts.avatarUrl
            ? '<img class="pf-avatar" src="' + esc(opts.avatarUrl) + '" alt=""/>'
            : '<div class="pf-avatar pf-tile-fallback" aria-hidden="true">'
                + esc(name.charAt(0)) + '</div>';
        return shell({
            portal: p,
            active: 'profile',
            userName: opts.userName || name,
            bodyHtml: heading(p.profileTitle, p.profileSubtitle)
                + '<div class="pf-profile">'
                +   avatar
                +   '<div>'
                +     '<div class="pf-profile-name">' + esc(name) + '</div>'
                +     (email ? '<div class="pf-meta">' + esc(email) + '</div>' : '')
                +     (key ? '<div class="pf-meta">' + esc(String(key)) + '</div>' : '')
                +   '</div>'
                + '</div>'
        });
    }

    function renderCreate(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var deskTitle = opts.deskTitle || 'Проект';
        var typeTitle = opts.typeTitle || 'Заявка';
        var deskId = opts.deskId || '';
        var fieldsHtml = opts.fieldsHtml || '<p class="pf-empty">Загрузка полей…</p>';
        return shell({
            portal: p,
            active: 'home',
            userName: opts.userName,
            bodyHtml: crumb([
                    { href: '#/', label: 'Проекты' },
                    { href: '#/desk/' + encodeURIComponent(deskId), label: deskTitle },
                    { label: typeTitle }
                ])
                + heading(typeTitle, p.createSubtitle)
                + '<div class="pf-create-host">' + fieldsHtml + '</div>'
        });
    }

    function renderRequest(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var key = opts.issueKey || '';
        var body = opts.bodyHtml || '';
        return shell({
            portal: p,
            active: 'requests',
            userName: opts.userName,
            bodyHtml: crumb([
                    { href: '#/requests', label: 'Мои заявки' },
                    { label: key }
                ])
                + heading(key, opts.summary || '')
                + '<div class="pf-request-host">' + body + '</div>'
        });
    }

    // Back-compat alias used by older bits
    function defaultForm() {
        var p = defaultPortal();
        return {
            logoUrl: p.logoUrl,
            logoText: p.logoText,
            logoAccent: p.logoAccent,
            title: p.homeTitle,
            subtitle: p.homeSubtitle,
            accentFrom: p.accentFrom,
            accentTo: p.accentTo,
            submitLabel: p.submitLabel
        };
    }

    window.PortalForm = {
        defaultPortal: defaultPortal,
        mergePortal: mergePortal,
        defaultForm: defaultForm,
        mergeForm: function (raw) {
            return mergePortal(raw);
        },
        shell: shell,
        renderHome: renderHome,
        renderDesk: renderDesk,
        renderRequests: renderRequests,
        renderProfile: renderProfile,
        renderCreate: renderCreate,
        renderRequest: renderRequest,
        // legacy single-form render kept for demos
        render: function (config, opts) {
            opts = opts || {};
            var p = mergePortal(config);
            return renderHome({
                portal: p,
                userName: opts.userName,
                projects: opts.projects || []
            });
        },
        wire: function () { /* create wiring lives in custom-portal */ }
    };
})(window);
