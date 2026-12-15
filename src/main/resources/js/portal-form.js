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
        var tiles = buildTilesHtml(projects);
        if (!tiles) {
            tiles = '<p class="pf-empty">' + esc(p.emptyProjects) + '</p>';
        }
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'home',
                active: 'home',
                userName: opts.userName,
                heading: p.homeTitle,
                tilesHtml: tiles
            });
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
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'desk',
                active: 'home',
                userName: opts.userName,
                heading: deskTitle,
                tilesHtml: tiles
            });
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
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'requests',
                active: 'requests',
                userName: opts.userName,
                heading: p.requestsTitle,
                listHtml: rows
            });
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
        var profileHtml = ''
            + avatar
            + '<div>'
            +   '<div class="pf-profile-name">' + esc(name) + '</div>'
            +   (email ? '<div class="pf-meta">' + esc(email) + '</div>' : '')
            +   (key ? '<div class="pf-meta">' + esc(String(key)) + '</div>' : '')
            + '</div>';
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'profile',
                active: 'profile',
                userName: opts.userName || name,
                heading: p.profileTitle,
                profileHtml: profileHtml
            });
        }
        return shell({
            portal: p,
            active: 'profile',
            userName: opts.userName || name,
            bodyHtml: heading(p.profileTitle, p.profileSubtitle)
                + '<div class="pf-profile">' + profileHtml + '</div>'
        });
    }

    function renderCreate(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var deskTitle = opts.deskTitle || 'Проект';
        var typeTitle = opts.typeTitle || 'Заявка';
        var deskId = opts.deskId || '';
        var fieldsHtml = opts.fieldsHtml || '<p class="pf-empty">Загрузка полей…</p>';
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'create',
                active: 'home',
                userName: opts.userName,
                heading: typeTitle,
                fieldsHtml: fieldsHtml
            });
        }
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
        if (hasFreeform(opts.layout)) {
            return freeformShell({
                portal: p,
                layout: opts.layout,
                pageName: 'request',
                active: 'requests',
                userName: opts.userName,
                heading: key,
                bodyHtml: body
            });
        }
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


    function styleFromProps(props, extra) {
        props = props || {};
        var parts = [];
        if (props.fontSize != null) parts.push('font-size:' + Number(props.fontSize) + 'px');
        if (props.fontWeight != null) parts.push('font-weight:' + props.fontWeight);
        if (props.fontFamily) parts.push('font-family:' + props.fontFamily);
        if (props.color) parts.push('color:' + props.color);
        if (props.align) parts.push('text-align:' + props.align);
        if (props.background) parts.push('background:' + props.background);
        if (props.borderRadius != null) parts.push('border-radius:' + Number(props.borderRadius) + 'px');
        if (props.padding != null) parts.push('padding:' + Number(props.padding) + 'px');
        if (props.opacity != null && props.opacity !== 1) parts.push('opacity:' + props.opacity);
        if (props.lineHeight) parts.push('line-height:' + props.lineHeight);
        if (extra) parts.push(extra);
        return parts.join(';');
    }

    function defaultPageElements(pageName, p) {
        p = mergePortal(p);
        var W = 640;
        var x = 40;
        if (pageName === 'home') {
            return [
                { id: 'home-brand', type: 'brand', x: x, y: 36, w: W, h: 52, z: 10, locked: false, hidden: false, name: 'Бренд',
                    props: { fontSize: 18, fontWeight: 700, color: '#0f172a', align: 'left' } },
                { id: 'home-nav', type: 'nav', x: x, y: 100, w: W, h: 44, z: 20, locked: false, hidden: false, name: 'Навигация',
                    props: {} },
                { id: 'home-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: p.homeTitle, fontSize: 30, fontWeight: 700, color: '#0f172a', align: 'left' } },
                { id: 'home-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                    props: { text: p.homeSubtitle, fontSize: 15, fontWeight: 500, color: '#475569', align: 'left',
                        background: 'transparent', accentBar: true } },
                { id: 'home-tiles', type: 'projectList', x: x, y: 280, w: W, h: 280, z: 50, locked: false, hidden: false, name: 'Список проектов',
                    props: { background: '#ffffff', borderRadius: 18, padding: 8 } }
            ];
        }
        if (pageName === 'desk') {
            return [
                { id: 'desk-brand', type: 'brand', x: x, y: 36, w: W, h: 52, z: 10, locked: false, hidden: false, name: 'Бренд', props: {} },
                { id: 'desk-nav', type: 'nav', x: x, y: 100, w: W, h: 44, z: 20, locked: false, hidden: false, name: 'Навигация', props: {} },
                { id: 'desk-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: '', fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left' } },
                { id: 'desk-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                    props: { text: p.deskSubtitle, fontSize: 15, color: '#475569', align: 'left', accentBar: true } },
                { id: 'desk-tiles', type: 'typeList', x: x, y: 280, w: W, h: 320, z: 50, locked: false, hidden: false, name: 'Типы запросов',
                    props: { background: '#ffffff', borderRadius: 18, padding: 8 } }
            ];
        }
        if (pageName === 'create') {
            return [
                { id: 'create-brand', type: 'brand', x: x, y: 36, w: W, h: 52, z: 10, locked: false, hidden: false, name: 'Бренд', props: {} },
                { id: 'create-nav', type: 'nav', x: x, y: 100, w: W, h: 44, z: 20, locked: false, hidden: false, name: 'Навигация', props: {} },
                { id: 'create-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: '', fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left' } },
                { id: 'create-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                    props: { text: p.createSubtitle, fontSize: 15, color: '#475569', align: 'left', accentBar: true } },
                { id: 'create-form', type: 'createForm', x: x, y: 280, w: W, h: 480, z: 50, locked: false, hidden: false, name: 'Форма',
                    props: { background: '#ffffff', borderRadius: 18, padding: 16 } }
            ];
        }
        if (pageName === 'requests') {
            return [
                { id: 'req-brand', type: 'brand', x: x, y: 36, w: W, h: 52, z: 10, locked: false, hidden: false, name: 'Бренд', props: {} },
                { id: 'req-nav', type: 'nav', x: x, y: 100, w: W, h: 44, z: 20, locked: false, hidden: false, name: 'Навигация', props: {} },
                { id: 'req-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: p.requestsTitle, fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left' } },
                { id: 'req-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                    props: { text: p.requestsSubtitle, fontSize: 15, color: '#475569', align: 'left', accentBar: true } },
                { id: 'req-list', type: 'requestList', x: x, y: 280, w: W, h: 360, z: 50, locked: false, hidden: false, name: 'Список заявок',
                    props: { background: '#ffffff', borderRadius: 18, padding: 8 } }
            ];
        }
        if (pageName === 'request') {
            return [
                { id: 'rq-brand', type: 'brand', x: x, y: 36, w: W, h: 52, z: 10, locked: false, hidden: false, name: 'Бренд', props: {} },
                { id: 'rq-nav', type: 'nav', x: x, y: 100, w: W, h: 44, z: 20, locked: false, hidden: false, name: 'Навигация', props: {} },
                { id: 'rq-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                    props: { text: '', fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left' } },
                { id: 'rq-body', type: 'requestBody', x: x, y: 230, w: W, h: 420, z: 50, locked: false, hidden: false, name: 'Тело заявки',
                    props: { background: '#ffffff', borderRadius: 18, padding: 16 } }
            ];
        }
        return [
            { id: 'prof-brand', type: 'brand', x: x, y: 36, w: W, h: 52, z: 10, locked: false, hidden: false, name: 'Бренд', props: {} },
            { id: 'prof-nav', type: 'nav', x: x, y: 100, w: W, h: 44, z: 20, locked: false, hidden: false, name: 'Навигация', props: {} },
            { id: 'prof-title', type: 'heading', x: x, y: 168, w: W, h: 44, z: 30, locked: false, hidden: false, name: 'Заголовок',
                props: { text: p.profileTitle, fontSize: 28, fontWeight: 700, color: '#0f172a', align: 'left' } },
            { id: 'prof-sub', type: 'text', x: x, y: 220, w: W, h: 36, z: 40, locked: false, hidden: false, name: 'Подзаголовок',
                props: { text: p.profileSubtitle, fontSize: 15, color: '#475569', align: 'left', accentBar: true } },
            { id: 'prof-card', type: 'profileCard', x: x, y: 280, w: W, h: 160, z: 50, locked: false, hidden: false, name: 'Карточка профиля',
                props: { background: '#ffffff', borderRadius: 18, padding: 16 } }
        ];
    }

    function pageElements(layout, pageName, p) {
        if (layout && layout.pages && layout.pages[pageName]
                && layout.pages[pageName].elements && layout.pages[pageName].elements.length) {
            return layout.pages[pageName].elements;
        }
        return defaultPageElements(pageName, p);
    }

    function hasFreeform(layout) {
        return !!(layout && layout.freeform);
    }

    function renderElement(el, ctx) {
        if (!el || el.hidden) {
            return '';
        }
        var p = ctx.portal;
        var props = el.props || {};
        var inner = '';
        var type = el.type;
        if (type === 'brand') {
            inner = brandRow(p);
        } else if (type === 'nav') {
            inner = nav(ctx.active || 'home', ctx.userName, p);
        } else if (type === 'heading') {
            var title = props.text != null && props.text !== '' ? props.text : (ctx.heading || '');
            inner = '<h1 class="pf-title pf-free-heading" style="' + styleFromProps(props) + '">' + esc(title) + '</h1>';
        } else if (type === 'text') {
            var t = props.text != null ? props.text : '';
            var bar = props.accentBar ? ' pf-free-accent' : '';
            inner = '<p class="pf-subtitle pf-free-text' + bar + '" style="' + styleFromProps(props) + '">' + esc(t) + '</p>';
        } else if (type === 'image') {
            if (props.src) {
                inner = '<img class="pf-free-image" src="' + esc(props.src) + '" alt="' + esc(props.alt || '') + '"'
                    + ' style="width:100%;height:100%;object-fit:' + esc(props.objectFit || 'contain') + ';border-radius:'
                    + Number(props.borderRadius || 0) + 'px"/>';
            } else {
                inner = '<div class="pf-free-image-ph">Картинка</div>';
            }
        } else if (type === 'button') {
            inner = '<a class="pf-free-btn" href="' + esc(props.href || '#/') + '" style="'
                + styleFromProps(props, 'display:inline-flex;align-items:center;justify-content:center;'
                    + 'text-decoration:none;background:linear-gradient(135deg,var(--pf-accent-from),var(--pf-accent-to));'
                    + 'color:#fff;border-radius:' + Number(props.borderRadius != null ? props.borderRadius : 999) + 'px;'
                    + 'padding:10px 18px;font-weight:600') + '">'
                + esc(props.text || 'Кнопка') + '</a>';
        } else if (type === 'panel') {
            inner = '<div class="pf-free-panel" style="' + styleFromProps(props, 'width:100%;height:100%;box-sizing:border-box;border:1px solid #e2e8f0') + '">'
                + esc(props.text || '') + '</div>';
        } else if (type === 'projectList') {
            inner = '<div class="pf-tile-grid pf-free-host" style="' + styleFromProps(props, 'width:100%;height:100%;box-sizing:border-box;overflow:auto;border:1px solid #e2e8f0') + '">'
                + (ctx.tilesHtml || '<p class="pf-empty">' + esc(p.emptyProjects) + '</p>') + '</div>';
        } else if (type === 'typeList') {
            inner = '<div class="pf-tile-grid pf-free-host" style="' + styleFromProps(props, 'width:100%;height:100%;box-sizing:border-box;overflow:auto;border:1px solid #e2e8f0') + '">'
                + (ctx.tilesHtml || '<p class="pf-empty">' + esc(p.emptyTypes) + '</p>') + '</div>';
        } else if (type === 'requestList') {
            inner = '<div class="pf-list pf-free-host" style="' + styleFromProps(props, 'width:100%;height:100%;box-sizing:border-box;overflow:auto;border:1px solid #e2e8f0') + '">'
                + (ctx.listHtml || '<p class="pf-empty">' + esc(p.emptyRequests) + '</p>') + '</div>';
        } else if (type === 'createForm') {
            inner = '<div class="pf-create-host pf-free-host" style="' + styleFromProps(props, 'width:100%;height:100%;box-sizing:border-box;overflow:auto;border:1px solid #e2e8f0') + '">'
                + (ctx.fieldsHtml || '') + '</div>';
        } else if (type === 'profileCard') {
            inner = '<div class="pf-profile pf-free-host" style="' + styleFromProps(props, 'width:100%;height:100%;box-sizing:border-box;border:1px solid #e2e8f0') + '">'
                + (ctx.profileHtml || '') + '</div>';
        } else if (type === 'requestBody') {
            inner = '<div class="pf-request-host pf-free-host" style="' + styleFromProps(props, 'width:100%;height:100%;box-sizing:border-box;overflow:auto;border:1px solid #e2e8f0') + '">'
                + (ctx.bodyHtml || '') + '</div>';
        } else {
            inner = '<div style="' + styleFromProps(props) + '">' + esc(props.text || el.name || type) + '</div>';
        }
        var box = 'position:absolute;left:' + Number(el.x || 0) + 'px;top:' + Number(el.y || 0)
            + 'px;width:' + Number(el.w || 100) + 'px;height:' + Number(el.h || 40)
            + 'px;z-index:' + Number(el.z || 1) + ';box-sizing:border-box;';
        return '<div class="pf-layer" data-el-id="' + esc(el.id) + '" data-el-type="' + esc(type)
            + '" style="' + box + '">' + inner + '</div>';
    }

    function freeformShell(opts) {
        opts = opts || {};
        var p = mergePortal(opts.portal);
        var layout = opts.layout || null;
        var pageName = opts.pageName || 'home';
        var els = pageElements(layout, pageName, p);
        var boardW = (layout && layout.artboardWidth) || Number(p.cardMaxWidth || 720) || 720;
        var boardH = (layout && layout.artboardHeight) || 900;
        ensureCustomCss(p);
        var html = '<div class="pf-stage pf-freeform' + (p.tileLayout === 'grid' ? ' pf-tiles-grid' : ' pf-tiles-list')
            + '" style="' + portalStyleVars(p) + '">'
            + '<div class="pf-container pf-free-board" style="position:relative;width:' + boardW
            + 'px;max-width:100%;min-height:' + boardH + 'px;margin:0 auto;background:var(--pf-card-bg);'
            + 'border-radius:var(--pf-card-radius);box-shadow:0 18px 50px rgba(15,23,42,0.08);'
            + 'overflow:visible;">';
        var i;
        var sorted = els.slice().sort(function (a, b) {
            return Number(a.z || 0) - Number(b.z || 0);
        });
        for (i = 0; i < sorted.length; i++) {
            html += renderElement(sorted[i], opts);
        }
        return html + '</div></div>';
    }

    function buildTilesHtml(projects) {
        var tiles = '';
        var i;
        for (i = 0; i < (projects || []).length; i++) {
            var d = projects[i] || {};
            var title = d.projectName || d.name || ('Проект ' + d.id);
            var lead = d.description || d.projectKey || 'Открыть типы запросов';
            tiles += tile('#/desk/' + encodeURIComponent(d.id), title, lead, d.iconUrl, title);
        }
        return tiles;
    }

    function buildTypeTilesHtml(types, deskId) {
        var tiles = '';
        var i;
        for (i = 0; i < (types || []).length; i++) {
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
        return tiles;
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
        defaultPageElements: defaultPageElements,
        pageElements: pageElements,
        hasFreeform: hasFreeform,
        freeformShell: freeformShell,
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
