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
            pageBg: 'linear-gradient(145deg, #f0f5fc 0%, #ffffff 100%)',
            cardBg: '#ffffff',
            cardMaxWidth: '720',
            cardRadius: '28',
            cardPadding: '40',
            fontFamily: 'Montserrat',
            fontSize: '16',
            tileLayout: 'list',
            navStyle: 'pills',
            showBrand: '1',
            showNav: '1',
            chromeOrder: 'brand,nav,body',
            customCss: '',
            navProjects: 'Проекты',
            navRequests: 'Мои заявки',
            navProfile: 'Профиль',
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
        if (src.customCss != null) {
            base.customCss = src.customCss;
        }
        if (src.chromeOrder != null && src.chromeOrder !== '') {
            base.chromeOrder = src.chromeOrder;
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

    function nav(active, userName, p) {
        p = p || defaultPortal();
        function item(href, key, label) {
            var cls = 'pf-nav-link' + (active === key ? ' is-active' : '');
            return '<a class="' + cls + '" href="' + href + '">' + esc(label) + '</a>';
        }
        return ''
            + '<nav class="pf-nav pf-nav-' + esc(p.navStyle || 'pills') + '" aria-label="Навигация портала">'
            +   item('#/', 'home', p.navProjects || 'Проекты')
            +   item('#/requests', 'requests', p.navRequests || 'Мои заявки')
            +   item('#/profile', 'profile', userName || p.navProfile || 'Профиль')
            + '</nav>';
    }

    function portalStyleVars(p) {
        return [
            '--pf-accent-from:' + esc(p.accentFrom),
            '--pf-accent-to:' + esc(p.accentTo),
            '--pf-page-bg:' + esc(p.pageBg || 'linear-gradient(145deg, #f0f5fc 0%, #ffffff 100%)'),
            '--pf-card-bg:' + esc(p.cardBg || '#ffffff'),
            '--pf-card-max:' + esc(p.cardMaxWidth || '720') + 'px',
            '--pf-card-radius:' + esc(p.cardRadius || '28') + 'px',
            '--pf-card-pad:' + esc(p.cardPadding || '40') + 'px',
            '--pf-font:' + esc(p.fontFamily || 'Montserrat') + ', "Segoe UI", sans-serif',
            '--pf-font-size:' + esc(p.fontSize || '16') + 'px'
        ].join(';');
    }

    function ensureCustomCss(p) {
        var id = 'pf-portal-custom-css';
        var old = document.getElementById(id);
        var css = p && p.customCss ? String(p.customCss) : '';
        if (!css) {
            if (old && old.parentNode) {
                old.parentNode.removeChild(old);
            }
            return;
        }
        if (!old) {
            old = document.createElement('style');
            old.id = id;
            document.head.appendChild(old);
        }
        old.textContent = css;
    }

    function cardOpen(p) {
        ensureCustomCss(p);
        var stageCls = 'pf-stage'
            + (p.tileLayout === 'grid' ? ' pf-tiles-grid' : ' pf-tiles-list');
        return '<div class="' + stageCls + '" style="' + portalStyleVars(p) + '">'
            + '<div class="pf-container">';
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
        var parts = {
            brand: (p.showBrand === '0' || p.showBrand === false) ? '' : brandRow(p),
            nav: (opts.showNav === false || p.showNav === '0' || p.showNav === false)
                ? ''
                : nav(opts.active || 'home', opts.userName, p),
            body: body
        };
        var order = String(p.chromeOrder || 'brand,nav,body').split(',');
        var html = cardOpen(p);
        var i;
        var seen = {};
        for (i = 0; i < order.length; i++) {
            var key = String(order[i] || '').replace(/^\s+|\s+$/g, '');
            if (!parts.hasOwnProperty(key) || seen[key]) {
                continue;
            }
            seen[key] = true;
            html += parts[key];
        }
        if (!seen.brand) {
            html += parts.brand;
        }
        if (!seen.nav) {
            html += parts.nav;
        }
        if (!seen.body) {
            html += parts.body;
        }
        return html + cardClose();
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
