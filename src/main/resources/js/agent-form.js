/* global AJS */
(function () {
    'use strict';

    var configCache = null;
    var loading = false;
    var waiters = [];
    var scheduled = false;

    function trim(value) {
        return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
    }

    function hasClass(el, name) {
        return !!el && (' ' + el.className + ' ').indexOf(' ' + name + ' ') !== -1;
    }

    function addClass(el, name) {
        if (el && !hasClass(el, name)) {
            el.className += (el.className ? ' ' : '') + name;
        }
    }

    function removeClass(el, name) {
        if (!el || !el.className) {
            return;
        }
        el.className = trim((' ' + el.className + ' ').replace(' ' + name + ' ', ' '));
    }

    function issueForms() {
        var all = document.getElementsByTagName('form');
        var out = [];
        var i;
        for (i = 0; i < all.length; i++) {
            var id = all[i].id || '';
            var action = all[i].getAttribute('action') || '';
            if (id === 'issue-create' || id === 'issue-edit' || action.indexOf('CreateIssue') >= 0 || action.indexOf('EditIssue') >= 0) {
                out.push(all[i]);
            }
        }
        return out;
    }

    function load(done) {
        if (configCache) {
            done(configCache);
            return;
        }
        waiters.push(done);
        if (loading) {
            return;
        }
        loading = true;
        var path = '';
        if (window.AJS && AJS.contextPath) {
            path = AJS.contextPath();
        }
        var xhr = new XMLHttpRequest();
        xhr.open('GET', path + '/rest/dynamic-fields/1.0/form', true);
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) {
                return;
            }
            loading = false;
            var parsed = null;
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    parsed = JSON.parse(xhr.responseText);
                } catch (err) {
                    parsed = null;
                }
            }
            configCache = parsed || {blocks: []};
            var pending = waiters;
            waiters = [];
            var i;
            for (i = 0; i < pending.length; i++) {
                pending[i](configCache);
            }
        };
        xhr.send(null);
    }

    function questionsOf(config) {
        var byMarker = {};
        var byJira = {};
        var list = [];
        var blocks = config && config.blocks ? config.blocks : [];
        var b;
        var i;
        for (b = 0; b < blocks.length; b++) {
            var block = blocks[b];
            var fields = block && block.fields ? block.fields : [];
            for (i = 0; i < fields.length; i++) {
                var field = fields[i];
                if (!field || !field.id) {
                    continue;
                }
                var item = {field: field, block: block, marker: 'sdf:' + block.id + ':' + field.id};
                byMarker[item.marker] = item;
                if (field.jiraFieldId) {
                    byJira[field.jiraFieldId] = item;
                }
                list.push(item);
            }
        }
        return {byMarker: byMarker, byJira: byJira, list: list};
    }

    function markerText(group) {
        var nodes = group.querySelectorAll('.description, .aui-field-description');
        var i;
        for (i = 0; i < nodes.length; i++) {
            var text = trim(nodes[i].textContent || nodes[i].innerText || '');
            if (text.indexOf('sdf:') === 0) {
                addClass(nodes[i], 'sdf-agent-marker');
                return text;
            }
        }
        return '';
    }

    function fieldToken(name) {
        if (!name) {
            return '';
        }
        var colon = name.indexOf(':');
        return colon > 0 ? name.substring(0, colon) : name;
    }

    function systemField(name) {
        return name === 'summary' || name === 'description' || name === 'priority'
            || name === 'labels' || name === 'components' || name === 'versions'
            || name === 'fixVersions' || name === 'assignee' || name === 'reporter'
            || name === 'duedate' || name === 'environment' || name === 'issuetype';
    }

    function jiraIdOf(group) {
        var nodes = group.querySelectorAll('textarea, input, select');
        var i;
        for (i = 0; i < nodes.length; i++) {
            if (hasClass(nodes[i], 'sdf-agent-control')) {
                continue;
            }
            var name = fieldToken(nodes[i].getAttribute('name') || '');
            if (!name) {
                name = fieldToken(nodes[i].id || '');
            }
            if (name.indexOf('customfield_') === 0 || systemField(name)) {
                return name;
            }
        }
        return '';
    }

    function fieldGroups(form) {
        var nodes = form.querySelectorAll('.field-group');
        var out = [];
        var i;
        for (i = 0; i < nodes.length; i++) {
            out.push(nodes[i]);
        }
        return out;
    }

    function natives(group) {
        var nodes = group.querySelectorAll('textarea, input, select');
        var out = [];
        var i;
        for (i = 0; i < nodes.length; i++) {
            if (hasClass(nodes[i], 'sdf-agent-control')) {
                continue;
            }
            var type = (nodes[i].type || '').toLowerCase();
            if (type === 'hidden' || type === 'button' || type === 'submit') {
                continue;
            }
            out.push(nodes[i]);
        }
        return out;
    }

    function hideNative(node) {
        addClass(node, 'sdf-agent-native');
        var box = node.parentNode;
        if (box && box !== node && (hasClass(box, 'checkbox') || hasClass(box, 'radio'))) {
            addClass(box, 'sdf-agent-native');
        }
    }

    function optionText(node) {
        if (!node) {
            return '';
        }
        var id = node.id;
        if (id) {
            var label = document.querySelector('label[for="' + id + '"]');
            if (label) {
                return trim(label.textContent || label.innerText || '');
            }
        }
        return trim(node.value || '');
    }

    function safeHref(raw) {
        var text = trim(raw);
        if (!text) {
            return '';
        }
        var lower = text.toLowerCase();
        if (lower.indexOf('javascript:') === 0 || lower.indexOf('data:') === 0 || lower.indexOf('vbscript:') === 0) {
            return '';
        }
        if (lower.indexOf('http://') === 0 || lower.indexOf('https://') === 0 || lower.indexOf('mailto:') === 0) {
            return text;
        }
        if (text.indexOf(' ') >= 0 || text.indexOf('\\') >= 0 || text.indexOf('<') >= 0 || text.indexOf('"') >= 0) {
            return '';
        }
        if (text.indexOf('.') < 0) {
            return '';
        }
        return 'https://' + text;
    }

    function linkRows(field) {
        var out = [];
        var links = field && field.links ? field.links : [];
        var i;
        for (i = 0; i < links.length; i++) {
            var item = links[i] || {};
            var href = safeHref(item.href);
            if (!href) {
                continue;
            }
            out.push({text: trim(item.text) || href, href: href});
        }
        return out;
    }

    function appendAgentLinks(widget, field) {
        var rows = linkRows(field);
        if (!rows.length) {
            return false;
        }
        var list = document.createElement('div');
        list.className = 'sdf-links';
        var i;
        for (i = 0; i < rows.length; i++) {
            var link = document.createElement('a');
            link.className = 'sdf-link';
            link.href = rows[i].href;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.appendChild(document.createTextNode(rows[i].text));
            list.appendChild(link);
        }
        widget.appendChild(list);
        return true;
    }

    function buildWidget(item, nativeNodes) {
        var field = item.field;
        var widget = document.createElement('div');
        widget.className = 'sdf-agent';
        var type = field.type || 'text';
        var options = field.options || [];
        var i;
        if (type === 'checkbox' || type === 'radio') {
            for (i = 0; i < options.length; i++) {
                if (!trim(options[i])) {
                    continue;
                }
                var line = document.createElement('div');
                line.className = type;
                var input = document.createElement('input');
                input.className = type + ' sdf-agent-control';
                input.type = type;
                input.value = options[i];
                input.id = 'sdf-agent-' + item.block.id + '-' + field.id + '-' + i;
                input.setAttribute('form', 'sdf-unattached');
                if (type === 'radio') {
                    input.name = 'sdf-agent-' + item.block.id + '-' + field.id;
                }
                var caption = document.createElement('label');
                caption.setAttribute('for', input.id);
                caption.appendChild(document.createTextNode(options[i]));
                line.appendChild(input);
                line.appendChild(document.createTextNode(' '));
                line.appendChild(caption);
                widget.appendChild(line);
            }
        } else if (type === 'select' || type === 'multiselect') {
            var select = document.createElement('select');
            select.className = 'select sdf-agent-control';
            select.setAttribute('form', 'sdf-unattached');
            if (type === 'multiselect') {
                select.multiple = true;
                select.size = options.length > 6 ? 6 : Math.max(options.length, 2);
            } else {
                var empty = document.createElement('option');
                empty.value = '';
                var blank = field.blankLabel && trim(field.blankLabel) ? trim(field.blankLabel) : '';
                if (!blank && window.AJS && AJS.I18n) {
                    blank = AJS.I18n.getText('ru.saael.dynamicfields.portal.blank');
                }
                if (!blank || blank === 'ru.saael.dynamicfields.portal.blank') {
                    blank = '\u041d\u0435 \u0432\u044b\u0431\u0440\u0430\u043d\u043e';
                }
                empty.appendChild(document.createTextNode(blank));
                select.appendChild(empty);
            }
            for (i = 0; i < options.length; i++) {
                if (!trim(options[i])) {
                    continue;
                }
                var option = document.createElement('option');
                option.value = options[i];
                option.appendChild(document.createTextNode(options[i]));
                select.appendChild(option);
            }
            widget.appendChild(select);
        } else if (type === 'textarea') {
            var area = document.createElement('textarea');
            area.className = 'textarea sdf-agent-control';
            area.rows = 3;
            area.setAttribute('form', 'sdf-unattached');
            widget.appendChild(area);
        } else if (type === 'url' && appendAgentLinks(widget, field)) {
            // The question shows the configured links and does not write them into the Jira URL field.
        } else {
            var text = document.createElement('input');
            text.type = type === 'number' || type === 'date' || type === 'time' ? type : 'text';
            if (type === 'datetime') {
                text.type = 'datetime-local';
            }
            if (type === 'url') {
                text.setAttribute('placeholder', 'https://');
            }
            text.className = 'text long-field sdf-agent-control';
            text.setAttribute('form', 'sdf-unattached');
            widget.appendChild(text);
            if (window.SaaelJiraPicker && (type === 'date' || type === 'time' || type === 'datetime')) {
                window.SaaelJiraPicker.attach(text, type);
            }
        }
        if (trim(field.help || '')) {
            var help = document.createElement('div');
            help.className = 'description sdf-agent-help';
            help.appendChild(document.createTextNode(trim(field.help)));
            widget.appendChild(help);
        }
        rememberNative(widget, field, nativeNodes);
        return widget;
    }

    function rememberNative(widget, field, nativeNodes) {
        var type = field.type || 'text';
        var current = [];
        var i;
        if (type === 'checkbox' || type === 'radio') {
            for (i = 0; i < nativeNodes.length; i++) {
                if (nativeNodes[i].checked) {
                    current.push(optionText(nativeNodes[i]) || nativeNodes[i].value);
                }
            }
        } else if (nativeNodes[0] && nativeNodes[0].value) {
            current = String(nativeNodes[0].value).split(',');
        }
        var controls = widget.querySelectorAll('.sdf-agent-control');
        for (i = 0; i < controls.length; i++) {
            var control = controls[i];
            if (control.tagName && control.tagName.toLowerCase() === 'select') {
                var n;
                for (n = 0; n < control.options.length; n++) {
                    var picked = false;
                    var c;
                    for (c = 0; c < current.length; c++) {
                        if (trim(current[c]) === control.options[n].value) {
                            picked = true;
                        }
                    }
                    control.options[n].selected = picked;
                }
            } else if (control.type === 'checkbox' || control.type === 'radio') {
                var on = false;
                var v;
                for (v = 0; v < current.length; v++) {
                    if (trim(current[v]) === control.value) {
                        on = true;
                    }
                }
                control.checked = on;
            } else {
                control.value = current.length ? trim(current.join(', ')) : '';
                if (window.SaaelJiraPicker && control.getAttribute('data-sdf-picker') === '1') {
                    window.SaaelJiraPicker.sync(control);
                }
            }
        }
    }

    function widgetValues(group) {
        var widget = group.querySelector('.sdf-agent');
        var values = [];
        if (!widget) {
            return values;
        }
        var controls = widget.querySelectorAll('.sdf-agent-control');
        var i;
        for (i = 0; i < controls.length; i++) {
            var control = controls[i];
            if (control.tagName && control.tagName.toLowerCase() === 'select') {
                var n;
                for (n = 0; n < control.options.length; n++) {
                    if (control.options[n].selected && control.options[n].value) {
                        values.push(control.options[n].value);
                    }
                }
            } else if ((control.type === 'checkbox' || control.type === 'radio') && control.checked) {
                values.push(control.value);
            } else if (control.getAttribute('data-sdf-iso') !== null) {
                var stored = trim(control.getAttribute('data-sdf-iso'));
                if (stored) {
                    values.push(stored);
                }
            } else if (control.type !== 'checkbox' && control.type !== 'radio' && trim(control.value)) {
                values.push(trim(control.value));
            }
        }
        return values;
    }

    function writeNative(group, values) {
        var nodes = natives(group);
        if (!nodes.length) {
            return;
        }
        var checks = true;
        var i;
        for (i = 0; i < nodes.length; i++) {
            var type = (nodes[i].type || '').toLowerCase();
            if (type !== 'checkbox' && type !== 'radio') {
                checks = false;
            }
        }
        if (checks && nodes.length && (nodes[0].type === 'checkbox' || nodes[0].type === 'radio')) {
            for (i = 0; i < nodes.length; i++) {
                var label = optionText(nodes[i]);
                var on = false;
                var v;
                for (v = 0; v < values.length; v++) {
                    if (values[v] === label || values[v] === nodes[i].value) {
                        on = true;
                    }
                }
                nodes[i].checked = on;
            }
            return;
        }
        var text = [];
        for (i = 0; i < values.length; i++) {
            if (trim(values[i])) {
                text.push(trim(values[i]));
            }
        }
        var joined = text.join(', ');
        if (group.getAttribute('data-sdf-type') === 'url' && joined) {
            joined = safeHref(joined);
        }
        nodes[0].value = joined;
    }

    function syncGroup(group) {
        writeNative(group, widgetValues(group));
    }

    function decorate(form, index) {
        var groups = fieldGroups(form);
        var i;
        for (i = 0; i < groups.length; i++) {
            var group = groups[i];
            var marker = markerText(group);
            var jiraId = jiraIdOf(group);
            var item = (jiraId && index.byJira[jiraId]) || (marker && index.byMarker[marker]) || null;
            if (!item) {
                continue;
            }
            group.setAttribute('data-sdf-question', item.field.id);
            group.setAttribute('data-sdf-block', item.block.id);
            group.setAttribute('data-sdf-type', item.field.type || 'text');
            var linked = item.field.type === 'url' && linkRows(item.field).length;
            if (item.field.required && !linked) {
                group.setAttribute('data-sdf-required', '1');
            } else {
                group.removeAttribute('data-sdf-required');
            }
            if (group.querySelector('.sdf-agent')) {
                continue;
            }
            var nativeNodes = natives(group);
            var n;
            for (n = 0; n < nativeNodes.length; n++) {
                hideNative(nativeNodes[n]);
            }
            var widget = buildWidget(item, nativeNodes);
            group.appendChild(widget);
            if (widget.querySelector('.sdf-agent-control')) {
                widget.addEventListener('change', onWidget);
                widget.addEventListener('input', onWidget);
                syncGroup(group);
            }
        }
        tagPortal(form, index);
        watchAgent(form);
        placeAmong(form, index.list);
        applyVisibility(form, index.list);
    }

    function sameLabel(group, label) {
        var wanted = trim(label).toLowerCase();
        if (!wanted || !group || !group.querySelector) {
            return false;
        }
        var node = group.querySelector('label');
        if (!node) {
            return false;
        }
        var text = trim(node.textContent || '').toLowerCase().replace(/\s*\*\s*$/, '');
        return text === wanted;
    }

    function tagPortal(form, index) {
        var list = index && index.list ? index.list : [];
        var groups = fieldGroups(form);
        var i;
        for (i = 0; i < list.length; i++) {
            var field = list[i].field;
            var portalId = field && field.portalFieldId ? trim(field.portalFieldId) : '';
            if (!portalId || (list[i].block && list[i].block.customFieldId === portalId)) {
                continue;
            }
            var g;
            for (g = 0; g < groups.length; g++) {
                var foundId = jiraIdOf(groups[g]);
                if (foundId !== portalId && !sameLabel(groups[g], field.label)) {
                    continue;
                }
                if (groups[g].querySelector && groups[g].querySelector('.sdf-agent')) {
                    continue;
                }
                groups[g].setAttribute('data-sdf-question', field.id);
                groups[g].setAttribute('data-sdf-portal', portalId);
                groups[g].setAttribute('data-sdf-block', list[i].block.id);
            }
        }
    }

    function watchAgent(form) {
        if (!form || form.getAttribute('data-sdf-listen') === '1') {
            return;
        }
        form.setAttribute('data-sdf-listen', '1');
        function onNative() {
            if (configCache) {
                applyVisibility(form, questionsOf(configCache).list);
            }
        }
        form.addEventListener('change', onNative);
        form.addEventListener('input', onNative);
    }

    function relaxAgentGroup(group, hide) {
        if (!group) {
            return;
        }
        if (hide) {
            if (hasClass(group, 'required')) {
                group.setAttribute('data-sdf-keep-required', '1');
                removeClass(group, 'required');
            }
        } else if (group.getAttribute('data-sdf-keep-required') === '1') {
            addClass(group, 'required');
            group.removeAttribute('data-sdf-keep-required');
        }
        var nodes = group.querySelectorAll('input, select, textarea');
        var i;
        for (i = 0; i < nodes.length; i++) {
            var node = nodes[i];
            if (hasClass(node, 'sdf-agent-control')) {
                continue;
            }
            if (hide) {
                if (node.getAttribute('aria-required') === 'true') {
                    node.setAttribute('data-sdf-aria', '1');
                    node.removeAttribute('aria-required');
                }
                if (node.required) {
                    node.setAttribute('data-sdf-required-input', '1');
                    node.required = false;
                }
            } else {
                if (node.getAttribute('data-sdf-aria') === '1') {
                    node.setAttribute('aria-required', 'true');
                    node.removeAttribute('data-sdf-aria');
                }
                if (node.getAttribute('data-sdf-required-input') === '1') {
                    node.required = true;
                    node.removeAttribute('data-sdf-required-input');
                }
            }
        }
    }

    function onWidget(e) {
        var group = e.target;
        while (group && group !== document.body) {
            if (hasClass(group, 'field-group')) {
                break;
            }
            group = group.parentNode;
        }
        if (!group || !hasClass(group, 'field-group')) {
            return;
        }
        syncGroup(group);
        clearAgentError(group);
        var form = group;
        while (form && form.tagName && form.tagName.toLowerCase() !== 'form') {
            form = form.parentNode;
        }
        if (form && configCache) {
            applyVisibility(form, questionsOf(configCache).list);
        }
    }

    function placeAmong(form, list) {
        var tail = {};
        var i;
        for (i = 0; i < list.length; i++) {
            var field = list[i].field;
            var group = form.querySelector('.field-group[data-sdf-question="' + field.id + '"]');
            if (!group) {
                continue;
            }
            if (!field.among || !field.among.fieldId) {
                removeClass(group, 'sdf-agent-among');
                tail[field.id] = group;
                continue;
            }
            var host = form.querySelector('.field-group[data-sdf-question="' + field.among.fieldId + '"]');
            var after = host && tail[field.among.fieldId] ? tail[field.among.fieldId] : host;
            if (after && after.parentNode) {
                if (after.nextSibling !== group) {
                    after.parentNode.insertBefore(group, after.nextSibling);
                }
                addClass(group, 'sdf-agent-among');
                tail[field.among.fieldId] = group;
            }
        }
    }

    function valuesOf(form, list) {
        var values = {};
        var i;
        for (i = 0; i < list.length; i++) {
            var group = form.querySelector('.field-group[data-sdf-question="' + list[i].field.id + '"]');
            values[list[i].field.id] = group ? widgetValues(group) : [];
        }
        var nodes = form.querySelectorAll('textarea, input, select');
        for (i = 0; i < nodes.length; i++) {
            if (hasClass(nodes[i], 'sdf-agent-control') || hasClass(nodes[i], 'sdf-agent-native')) {
                continue;
            }
            var name = nodes[i].getAttribute('name') || nodes[i].id || '';
            if (name.indexOf('customfield_') !== 0) {
                continue;
            }
            if (!values[name]) {
                values[name] = [];
            }
            var type = (nodes[i].type || '').toLowerCase();
            if ((type === 'checkbox' || type === 'radio') && !nodes[i].checked) {
                continue;
            }
            if (nodes[i].tagName && nodes[i].tagName.toLowerCase() === 'select') {
                var n;
                for (n = 0; n < nodes[i].options.length; n++) {
                    if (nodes[i].options[n].selected && nodes[i].options[n].value) {
                        values[name].push(nodes[i].options[n].text || nodes[i].options[n].value);
                    }
                }
            } else if (trim(nodes[i].value)) {
                values[name].push(trim(nodes[i].value));
            }
        }
        return values;
    }

    function conditionMatches(when, visible, values) {
        if (!when || !when.fieldId) {
            return true;
        }
        var portal = when.source === 'portal';
        if (!portal && !visible[when.fieldId]) {
            return false;
        }
        var current = values[when.fieldId] || [];
        var expected = when.values || [];
        var match = false;
        var i;
        var a;
        var b;
        if (!expected.length) {
            for (i = 0; i < current.length; i++) {
                if (trim(current[i])) {
                    match = true;
                }
            }
        } else {
            for (a = 0; a < current.length; a++) {
                for (b = 0; b < expected.length; b++) {
                    if (trim(current[a]) && trim(current[a]) === trim(expected[b])) {
                        match = true;
                    }
                }
            }
        }
        return when.negate ? !match : match;
    }

    function shown(field, visible, values) {
        if (field.after && field.after.fieldId && trim(field.after.option || '')) {
            if (!visible[field.after.fieldId]) {
                return false;
            }
            var current = values[field.after.fieldId] || [];
            var hit = false;
            var i;
            for (i = 0; i < current.length; i++) {
                if (String(current[i]) === trim(field.after.option)) {
                    hit = true;
                }
            }
            if (!hit) {
                return false;
            }
        }
        var when = field.when;
        if (!when || !when.fieldId) {
            return true;
        }
        var also = when.also || [];
        if (when.join === 'or') {
            if (conditionMatches(when, visible, values)) {
                return true;
            }
            for (i = 0; i < also.length; i++) {
                if (also[i] && also[i].fieldId && conditionMatches(also[i], visible, values)) {
                    return true;
                }
            }
            return false;
        }
        if (!conditionMatches(when, visible, values)) {
            return false;
        }
        for (i = 0; i < also.length; i++) {
            if (also[i] && also[i].fieldId && !conditionMatches(also[i], visible, values)) {
                return false;
            }
        }
        return true;
    }

    function applyVisibility(form, list) {
        var values = valuesOf(form, list);
        var visible = {};
        var byBlock = {};
        var i;
        for (i = 0; i < list.length; i++) {
            var blockId = list[i].block.id;
            if (!byBlock[blockId]) {
                byBlock[blockId] = [];
            }
            byBlock[blockId].push(list[i].field);
        }
        var blockId;
        for (blockId in byBlock) {
            if (!byBlock.hasOwnProperty(blockId)) {
                continue;
            }
            var fields = byBlock[blockId];
            for (i = 0; i < fields.length; i++) {
                visible[fields[i].id] = shown(fields[i], visible, values);
            }
        }
        var groups = form.querySelectorAll('.field-group[data-sdf-question]');
        for (i = 0; i < groups.length; i++) {
            var id = groups[i].getAttribute('data-sdf-question');
            if (visible[id]) {
                removeClass(groups[i], 'sdf-agent-off');
                if (groups[i].getAttribute('data-sdf-portal')) {
                    relaxAgentGroup(groups[i], false);
                }
            } else {
                addClass(groups[i], 'sdf-agent-off');
                if (groups[i].getAttribute('data-sdf-portal')) {
                    relaxAgentGroup(groups[i], true);
                }
            }
        }
    }

    var answerRows = null;
    var answerKey = '';
    var answersLoading = false;

    function contextPath() {
        if (window.AJS && AJS.contextPath) {
            return AJS.contextPath();
        }
        return '';
    }

    function issueKey() {
        var meta = '';
        var node;
        var match;
        if (window.AJS && AJS.Meta && AJS.Meta.get) {
            meta = AJS.Meta.get('issue-key') || '';
        }
        if (meta) {
            return String(meta);
        }
        node = document.getElementById('key-val');
        if (node && trim(node.textContent || node.innerText || '')) {
            return trim(node.textContent || node.innerText || '');
        }
        match = String(window.location && window.location.pathname || '').match(/\/browse\/([A-Z][A-Z0-9]+-\d+)/);
        return match ? match[1] : '';
    }

    function detailsModule() {
        return document.getElementById('details-module');
    }

    function detailsList() {
        var module = detailsModule();
        if (!module || !module.querySelector) {
            return null;
        }
        return module.querySelector('ul.property-list');
    }

    function fieldRow(jiraId) {
        if (!jiraId) {
            return null;
        }
        return document.getElementById('rowFor' + jiraId);
    }

    function shownInDetails(jiraId) {
        var row = fieldRow(jiraId);
        var module = detailsModule();
        var value;
        if (!row || !module || !module.contains(row)) {
            return false;
        }
        value = row.querySelector ? row.querySelector('.value') : null;
        return !!(value && trim(value.textContent || value.innerText || ''));
    }

    function answerFieldId(config, row) {
        var blocks = config && config.blocks ? config.blocks : [];
        var b;
        var f;
        var fields;
        var field;
        if (!row || !row.fieldId) {
            return '';
        }
        for (b = 0; b < blocks.length; b++) {
            if (!blocks[b]) {
                continue;
            }
            if (row.owner && blocks[b].customFieldId && row.owner !== blocks[b].customFieldId) {
                continue;
            }
            fields = blocks[b].fields || [];
            for (f = 0; f < fields.length; f++) {
                field = fields[f];
                if (field && field.id === row.fieldId && field.jiraFieldId) {
                    return field.jiraFieldId;
                }
            }
        }
        return '';
    }

    function answerSignature(rows) {
        var parts = [];
        var i;
        for (i = 0; i < rows.length; i++) {
            parts.push((rows[i].fieldId || '') + '=' + (rows[i].label || '') + '=' + (rows[i].value || ''));
        }
        return parts.join('\n');
    }

    function clearAgentAnswers(list) {
        var stale = list.querySelectorAll('.sdf-agent-answer');
        var i;
        for (i = stale.length - 1; i >= 0; i--) {
            if (stale[i].parentNode) {
                stale[i].parentNode.removeChild(stale[i]);
            }
        }
    }

    function answerItem(row) {
        var item = document.createElement('li');
        var wrap = document.createElement('div');
        var name = document.createElement('strong');
        var value = document.createElement('span');
        item.className = 'item sdf-agent-answer';
        wrap.className = 'wrap';
        name.className = 'name';
        value.className = 'value';
        name.appendChild(document.createTextNode(trim(row.label || row.fieldId || '')));
        value.appendChild(document.createTextNode(row.value || ''));
        wrap.appendChild(name);
        wrap.appendChild(value);
        item.appendChild(wrap);
        return item;
    }

    function insertAnswer(list, anchor, item) {
        if (anchor && anchor.parentNode === list) {
            if (anchor.nextSibling) {
                list.insertBefore(item, anchor.nextSibling);
            } else {
                list.appendChild(item);
            }
            return item;
        }
        list.appendChild(item);
        return item;
    }

    function renderIssueAnswers(config, rows) {
        var list = detailsList();
        var signature;
        var missing = [];
        var i;
        var jiraId;
        var anchor;
        var item;
        if (!list || !rows) {
            return;
        }
        for (i = 0; i < rows.length; i++) {
            if (!rows[i] || !trim(rows[i].value || '')) {
                continue;
            }
            jiraId = answerFieldId(config, rows[i]);
            if (shownInDetails(jiraId)) {
                continue;
            }
            missing.push(rows[i]);
        }
        signature = answerSignature(missing);
        if (list.getAttribute('data-sdf-answers') === signature && list.querySelector('.sdf-agent-answer')) {
            return;
        }
        if (!missing.length) {
            clearAgentAnswers(list);
            list.removeAttribute('data-sdf-answers');
            return;
        }
        clearAgentAnswers(list);
        anchor = null;
        for (i = 0; i < missing.length; i++) {
            item = answerItem(missing[i]);
            if (!anchor) {
                anchor = fieldRow(missing[i].owner);
            }
            anchor = insertAnswer(list, anchor, item);
        }
        list.setAttribute('data-sdf-answers', signature);
    }

    function loadAnswers(key, done) {
        var xhr;
        if (answerKey === key && answerRows) {
            done(answerRows);
            return;
        }
        if (answersLoading) {
            return;
        }
        answersLoading = true;
        xhr = new XMLHttpRequest();
        xhr.open('GET', contextPath() + '/rest/dynamic-fields/1.0/answers/' + encodeURIComponent(key), true);
        xhr.onreadystatechange = function () {
            var parsed = null;
            if (xhr.readyState !== 4) {
                return;
            }
            answersLoading = false;
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    parsed = JSON.parse(xhr.responseText);
                } catch (err) {
                    parsed = null;
                }
            }
            answerKey = key;
            answerRows = parsed && parsed.rows ? parsed.rows : [];
            done(answerRows);
        };
        xhr.send(null);
    }

    function paintIssueAnswers() {
        var key = issueKey();
        if (!key || issueForms().length || !detailsList()) {
            return;
        }
        load(function (config) {
            loadAnswers(key, function (rows) {
                renderIssueAnswers(config, rows);
            });
        });
    }

    function run() {
        paintIssueAnswers();
        var forms = issueForms();
        if (!forms.length) {
            return;
        }
        load(function (config) {
            var index = questionsOf(config);
            var i;
            for (i = 0; i < forms.length; i++) {
                if (!document.body || !document.body.contains(forms[i])) {
                    continue;
                }
                decorate(forms[i], index);
            }
        });
    }

    function schedule() {
        if (scheduled) {
            return;
        }
        scheduled = true;
        setTimeout(function () {
            scheduled = false;
            run();
        }, 60);
    }

    function clearAgentError(group) {
        if (!group || !group.querySelectorAll) {
            return;
        }
        var notes = group.querySelectorAll('.sdf-agent-error');
        var i;
        for (i = notes.length - 1; i >= 0; i--) {
            if (notes[i].parentNode) {
                notes[i].parentNode.removeChild(notes[i]);
            }
        }
    }

    function showAgentError(group) {
        clearAgentError(group);
        var note = document.createElement('div');
        note.className = 'error sdf-agent-error';
        var text = 'Fill in this question before sending the request.';
        if (window.AJS && AJS.I18n) {
            text = AJS.I18n.getText('ru.saael.dynamicfields.portal.required');
        }
        note.appendChild(document.createTextNode(text));
        group.appendChild(note);
    }

    function isAgentSubmit(node) {
        if (!node || !node.tagName) {
            return false;
        }
        var id = node.id || '';
        if (id === 'issue-create-submit' || id === 'issue-edit-submit' || id === 'edit-issue-submit') {
            return true;
        }
        var tag = node.tagName.toLowerCase();
        if (tag === 'input' && String(node.type || '').toLowerCase() === 'submit') {
            return true;
        }
        if (tag === 'button' && (node.getAttribute('type') || 'submit').toLowerCase() === 'submit') {
            return true;
        }
        return false;
    }

    function blockAgentRequired(form) {
        if (!form || !configCache || !form.querySelector || !form.querySelector('[data-sdf-question]')) {
            return false;
        }
        var list = questionsOf(configCache).list;
        applyVisibility(form, list);
        var groups = form.querySelectorAll('.field-group[data-sdf-required="1"]');
        var missing = [];
        var i;
        for (i = 0; i < groups.length; i++) {
            clearAgentError(groups[i]);
            if (hasClass(groups[i], 'sdf-agent-off')) {
                continue;
            }
            if (!widgetValues(groups[i]).length) {
                missing.push(groups[i]);
            }
        }
        if (!missing.length) {
            return false;
        }
        for (i = 0; i < missing.length; i++) {
            showAgentError(missing[i]);
        }
        if (missing[0].scrollIntoView) {
            missing[0].scrollIntoView(true);
        }
        return true;
    }

    function onAgentSubmit(target, e) {
        var node = target;
        if (node && node.nodeType !== 1) {
            node = node.parentNode;
        }
        var control = node;
        while (control && control !== document) {
            if (isAgentSubmit(control)) {
                break;
            }
            control = control.parentNode;
        }
        if (!control || control === document) {
            return;
        }
        var form = control;
        while (form && form !== document) {
            if (form.tagName && form.tagName.toLowerCase() === 'form') {
                break;
            }
            form = form.parentNode;
        }
        if (!form || form === document) {
            return;
        }
        if (blockAgentRequired(form) && e) {
            if (e.preventDefault) {
                e.preventDefault();
            }
            if (e.stopPropagation) {
                e.stopPropagation();
            }
        }
    }

    function boot() {
        document.addEventListener('click', function (e) {
            onAgentSubmit(e.target, e);
        }, true);
        document.addEventListener('submit', function (e) {
            if (blockAgentRequired(e.target) && e) {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                if (e.stopPropagation) {
                    e.stopPropagation();
                }
            }
        }, true);
        schedule();
        if (window.AJS && AJS.$) {
            AJS.$(document).bind('dialogContentReady', function () {
                configCache = null;
                schedule();
            });
        }
        if (window.MutationObserver && document.body) {
            var observer = new MutationObserver(function () {
                if (issueForms().length || detailsList()) {
                    schedule();
                }
            });
            observer.observe(document.body, {childList: true, subtree: true});
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
