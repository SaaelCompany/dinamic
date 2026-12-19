/**
 * Form builder. Renders from the JSON already printed into the page.
 * Several blocks, each drawn as a tree. Listeners live on #sdf-app so a re-render cannot drop them.
 */
(function () {
    'use strict';

    function start() {
        var app = document.getElementById('sdf-app');
        if (!app) {
            return;
        }
        var contextPath = app.getAttribute('data-context-path') || '';
        var onlyField = app.getAttribute('data-only-field') || '';
        var host = document.getElementById('sdf-blocks');
        var preview = document.getElementById('sdf-preview');
        var textarea = document.getElementById('sdf-rules');
        var config = parseInitial(textarea.value);
        var requestTypes = null;
        var selectedType = 0;
        var typePicked = false;
        var selectedProject = '';
        var projectChosen = false;
        var selectedField = {blockIndex: -1, index: 0};
        var selectedBlockId = '';
        var pendingLink = null;
        var ignoreLinkClickUntil = 0;
        var ignorePickUntil = 0;
        var ignoreCanvasClickUntil = 0;
        var dragPan = null;
        var canvasZoom = {};
        var dragLink = null;
        var dragMove = null;
        var dragOption = null;
        var NODE_W = 250;
        var NODE_HEAD = 40;
        var NODE_ROW = 32;
        var NODE_COLORS = ['#1d7afc', '#6554c0', '#ff8b00', '#00875a', '#00b8d9', '#e3497a'];
        var portalFields = null;
        var portalFieldsFor = 0;
        var projectFields = null;
        var projectFieldsLoading = false;
        var projectFieldQuery = '';
        var rebuildingWhenOptions = false;

        app.addEventListener('click', onClick);
        app.addEventListener('input', onInput);
        app.addEventListener('change', onChange);
        app.addEventListener('dragstart', onOptionDragStart);
        app.addEventListener('dragover', onOptionDragOver);
        app.addEventListener('drop', onOptionDrop);
        app.addEventListener('dragend', onOptionDragEnd);
        app.addEventListener('mousedown', onPortDown);
        app.addEventListener('mousedown', onQuestionDown);
        app.addEventListener('mousedown', onPanDown);
        app.addEventListener('wheel', onCanvasWheel, {passive: false});
        app.addEventListener('contextmenu', onContextMenu);
        app.addEventListener('scroll', onCanvasScroll, true);

        refresh();
        loadRequestTypes();

        function parseInitial(text) {
            try {
                return fromRaw(JSON.parse(text));
            } catch (e) {
                return emptyConfig();
            }
        }

        function emptyConfig() {
            return {version: 3, blocks: []};
        }

        function fromRaw(raw) {
            if (!raw || typeof raw !== 'object' || Number(raw.version) === 1) {
                return emptyConfig();
            }
            var source = raw;
            if (!source.blocks) {
                source = {
                    version: 3,
                    blocks: [{
                        id: 'main',
                        title: raw.title == null ? '' : raw.title,
                        clearOnHide: raw.clearOnHide,
                        requestTypeIds: raw.requestTypeIds || [],
                        fields: raw.fields || []
                    }]
                };
            }
            var blocks = [];
            var incoming = source.blocks || [];
            var i;
            for (i = 0; i < incoming.length; i++) {
                blocks.push(normalizeBlock(incoming[i] || {}));
            }
            var cfg = {version: 3, blocks: blocks};
            repair(cfg);
            return cfg;
        }

        function normalizeBlock(src) {
            return {
                id: src.id ? String(src.id) : '',
                customFieldId: src.customFieldId ? String(src.customFieldId) : '',
                customFieldName: src.customFieldName ? String(src.customFieldName) : '',
                title: src.title == null ? '' : String(src.title),
                clearOnHide: src.clearOnHide !== false,
                requestTypeIds: [],
                _rawTypeIds: src.requestTypeIds || [],
                place: src.place === 'start' || src.place === 'after' ? src.place : 'end',
                placeAfter: src.placeAfter == null ? '' : String(src.placeAfter),
                anchorFieldId: src.anchorFieldId == null ? '' : String(src.anchorFieldId),
                anchorValues: stringList(src.anchorValues),
                fields: normalizeFields(src.fields || [])
            };
        }

        function stringList(raw) {
            var out = [];
            var list = raw || [];
            var i;
            for (i = 0; i < list.length; i++) {
                if (list[i] != null && String(list[i])) {
                    out.push(String(list[i]));
                }
            }
            return out;
        }

        function normalizeFields(incoming) {
            var fields = [];
            var i;
            for (i = 0; i < incoming.length; i++) {
                var src = incoming[i] || {};
                var options = [];
                var nests = [];
                var rawOptions = src.options || [];
                var rawNests = src.nests || [];
                var o;
                for (o = 0; o < rawOptions.length; o++) {
                    options.push(rawOptions[o] == null ? '' : String(rawOptions[o]));
                    nests.push(rawNests[o] == null ? '' : String(rawNests[o]));
                }
                var when = copyWhen(src.when);
                fields.push({
                    id: src.id ? String(src.id) : '',
                    jiraFieldId: src.jiraFieldId ? String(src.jiraFieldId) : '',
                    issueName: src.issueName == null ? '' : String(src.issueName),
                    label: src.label == null ? '' : String(src.label),
                    help: src.help == null ? '' : String(src.help),
                    type: src.type || 'text',
                    options: options,
                    nests: nests,
                    blankLabel: src.blankLabel == null ? '' : String(src.blankLabel),
                    hideBlank: !!src.hideBlank,
                    required: !!src.required,
                    color: normalizeColor(src.color),
                    defaults: stringList(src.defaults),
                    portalFieldId: src.portalFieldId ? String(src.portalFieldId) : '',
                    links: copyLinks(src.links),
                    when: when,
                    after: copyAfter(src.after),
                    among: copyAmong(src.among),
                    x: canvasCoord(src.x),
                    y: canvasCoord(src.y)
                });
            }
            liftNests(fields);
            return fields;
        }

        function canvasCoord(value) {
            if (value == null || value === '') {
                return null;
            }
            var number = Number(value);
            if (!isFinite(number)) {
                return null;
            }
            return Math.round(number);
        }

        function copyAmong(src) {
            if (!src || !src.fieldId) {
                return null;
            }
            return {
                fieldId: String(src.fieldId),
                option: src.option == null ? '' : trim(src.option),
                before: !!src.before
            };
        }

        function liftNests(fields) {
            var i;
            var o;
            for (i = 0; i < fields.length; i++) {
                var host = fields[i];
                var nests = host.nests || [];
                var options = host.options || [];
                var hadNest = false;
                var previous = '';
                var before = true;
                var kept = [];
                for (o = 0; o < options.length; o++) {
                    var nest = trim(nests[o] || '');
                    var text = trim(options[o] || '');
                    if (nest) {
                        hadNest = true;
                        var child = null;
                        var c;
                        for (c = 0; c < fields.length; c++) {
                            if (fields[c].id === nest) {
                                child = fields[c];
                            }
                        }
                        if (child && !child.among) {
                            child.among = before
                                ? {fieldId: host.id, option: '', before: true}
                                : {fieldId: host.id, option: previous, before: false};
                        }
                    }
                    if (text) {
                        kept.push(options[o]);
                        previous = text;
                        before = false;
                    }
                }
                if (hadNest && (host.type === 'checkbox' || host.type === 'radio')) {
                    host.options = kept.length ? kept : [''];
                    host.nests = [];
                }
            }
        }

        function copyWhen(src) {
            if (!src || !src.fieldId) {
                return null;
            }
            var values = [];
            var rawValues = src.values || [];
            var v;
            for (v = 0; v < rawValues.length; v++) {
                values.push(String(rawValues[v]));
            }
            var when = {
                fieldId: String(src.fieldId),
                fieldName: src.fieldName ? String(src.fieldName) : '',
                source: src.source === 'portal' ? 'portal' : '',
                values: values,
                negate: !!src.negate,
                _mode: values.length ? 'selected' : 'any',
                join: src.join === 'or' ? 'or' : 'and',
                also: []
            };
            var rawAlso = src.also || [];
            var i;
            for (i = 0; i < rawAlso.length; i++) {
                var extra = rawAlso[i];
                if (!extra || !extra.fieldId) {
                    continue;
                }
                var one = copyWhen(extra);
                if (one) {
                    one.also = [];
                    when.also.push(one);
                }
            }
            return when;
        }

        function copyAfter(src) {
            if (!src || !src.fieldId || !trim(src.option)) {
                return null;
            }
            return {fieldId: String(src.fieldId), option: trim(src.option)};
        }

        function repair(cfg) {
            var seenBlocks = {};
            var b;
            for (b = 0; b < cfg.blocks.length; b++) {
                var block = cfg.blocks[b];
                var ids = [];
                var rawIds = block._rawTypeIds || block.requestTypeIds || [];
                var r;
                for (r = 0; r < rawIds.length; r++) {
                    var number = Number(rawIds[r]);
                    if (number > 0) {
                        ids.push(number);
                    }
                }
                block.requestTypeIds = ids.length ? [ids[0]] : [];
                delete block._rawTypeIds;
                if (!block.id || seenBlocks[block.id]) {
                    block.id = freshBlockId(cfg.blocks);
                }
                seenBlocks[block.id] = true;
                repairFields(block.fields);
            }
        }

        function repairFields(fields) {
            var seen = {};
            var i;
            for (i = 0; i < fields.length; i++) {
                var field = fields[i];
                if (!field.id || seen[field.id]) {
                    field.id = nextId(fields);
                }
                if (field.when && field.when.source !== 'portal' && !seen[field.when.fieldId]) {
                    field.when = null;
                } else if (field.when) {
                    if (!field.when._mode) {
                        field.when._mode = (field.when.values && field.when.values.length) ? 'selected' : 'any';
                    }
                    var keptAlso = [];
                    var also = field.when.also || [];
                    var a;
                    for (a = 0; a < also.length; a++) {
                        if (!also[a]) {
                            continue;
                        }
                        if (!also[a].fieldId) {
                            keptAlso.push(also[a]);
                            continue;
                        }
                        if (also[a].source !== 'portal' && !seen[also[a].fieldId]) {
                            continue;
                        }
                        if (!also[a]._mode) {
                            also[a]._mode = (also[a].values && also[a].values.length) ? 'selected' : 'any';
                        }
                        keptAlso.push(also[a]);
                    }
                    field.when.also = keptAlso;
                    if (field.when.join !== 'or') {
                        field.when.join = 'and';
                    }
                }
                field.after = keptAfter(fields, field, seen);
                seen[field.id] = true;
            }
        }

        function keptAfter(fields, field, seen) {
            var after = field.after;
            if (!after || !after.fieldId || !seen[after.fieldId]) {
                return null;
            }
            var option = trim(after.option);
            if (!option) {
                return null;
            }
            var host = null;
            var j;
            for (j = 0; j < fields.length; j++) {
                if (fields[j].id === after.fieldId) {
                    host = fields[j];
                }
            }
            if (!host || (host.type !== 'checkbox' && host.type !== 'radio')) {
                return null;
            }
            if (!contains(host.options || [], option)) {
                return null;
            }
            return {fieldId: host.id, option: option};
        }

        function nextId(fields) {
            var used = {};
            var i;
            for (i = 0; i < fields.length; i++) {
                if (fields[i].id) {
                    used[fields[i].id] = true;
                }
            }
            var n = 1;
            while (used['field' + n]) {
                n++;
            }
            return 'field' + n;
        }

        function freshBlockId(blocks) {
            var used = {};
            var i;
            for (i = 0; i < blocks.length; i++) {
                if (blocks[i].id) {
                    used[blocks[i].id] = true;
                }
            }
            var n = 1;
            while (used['block' + n]) {
                n++;
            }
            return 'block' + n;
        }

        function isChoice(type) {
            return type === 'checkbox' || type === 'radio' || type === 'select' || type === 'multiselect';
        }

        function trim(value) {
            return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
        }

        function normalizeColor(value) {
            var text = trim(value);
            var match = /^#([0-9a-fA-F]{6})$/.exec(text);
            if (match) {
                return '#' + match[1].toLowerCase();
            }
            var short = /^#([0-9a-fA-F]{3})$/.exec(text);
            if (!short) {
                return '';
            }
            var hex = short[1];
            return ('#' + hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2)).toLowerCase();
        }

        function fieldCount() {
            var n = 0;
            var i;
            for (i = 0; i < config.blocks.length; i++) {
                n += config.blocks[i].fields.length;
            }
            return n;
        }

        function blockById(id) {
            var i;
            for (i = 0; i < config.blocks.length; i++) {
                if (config.blocks[i].id === id) {
                    return config.blocks[i];
                }
            }
            return null;
        }

        function exportWhen(when, parent) {
            if (!when || !when.fieldId) {
                return null;
            }
            var portal = when.source === 'portal';
            var values = [];
            var keepValues = portal ? when._mode !== 'any' : (parent && isChoice(parent.type) && when._mode !== 'any');
            if (keepValues) {
                var v;
                for (v = 0; v < (when.values || []).length; v++) {
                    var item = trim(when.values[v]);
                    if (item) {
                        values.push(item);
                    }
                }
            }
            var out = {fieldId: when.fieldId, values: values, negate: false};
            if (portal) {
                out.source = 'portal';
                if (trim(when.fieldName)) {
                    out.fieldName = trim(when.fieldName);
                }
            }
            var also = when.also || [];
            var extra = [];
            var n;
            for (n = 0; n < also.length; n++) {
                if (!also[n] || !also[n].fieldId) {
                    continue;
                }
                var pieceParent = parent;
                if (also[n].source !== 'portal' && also[n]._mode !== 'any' && (also[n].values || []).length) {
                    pieceParent = {type: 'checkbox'};
                }
                var piece = exportWhen(also[n], pieceParent);
                if (piece) {
                    delete piece.also;
                    extra.push(piece);
                }
            }
            if (extra.length) {
                out.also = extra;
                if (when.join === 'or') {
                    out.join = 'or';
                }
            }
            return out;
        }

        function copyLinks(raw) {
            var out = [];
            var list = raw || [];
            var i;
            for (i = 0; i < list.length; i++) {
                var item = list[i] || {};
                out.push({
                    text: item.text == null ? '' : String(item.text),
                    href: item.href == null ? '' : String(item.href)
                });
            }
            return out;
        }

        function exportLinks(raw, keepBlank) {
            var links = [];
            var list = raw || [];
            var i;
            for (i = 0; i < list.length; i++) {
                var item = list[i] || {};
                var hrefRaw = item.href == null ? '' : String(item.href);
                var textRaw = item.text == null ? '' : String(item.text);
                var href = trim(hrefRaw);
                var text = trim(textRaw);
                if (!href && !text) {
                    if (keepBlank) {
                        links.push({text: textRaw, href: hrefRaw});
                    }
                    continue;
                }
                if (!keepBlank && !href) {
                    links.push({text: text, href: ''});
                    continue;
                }
                links.push({
                    text: keepBlank ? textRaw : text,
                    href: keepBlank ? hrefRaw : href
                });
            }
            return links;
        }

        function exportFields(fields, keepBlank) {
            var out = [];
            var i;
            for (i = 0; i < fields.length; i++) {
                var src = fields[i];
                var options = [];
                var nests = [];
                var nested = false;
                if (isChoice(src.type)) {
                    var o;
                    for (o = 0; o < (src.options || []).length; o++) {
                        var nest = trim((src.nests || [])[o] || '');
                        var rawText = src.options[o] == null ? '' : String(src.options[o]);
                        var text = keepBlank ? rawText : trim(rawText);
                        if (nest && (src.type === 'checkbox' || src.type === 'radio')) {
                            options.push(keepBlank ? rawText : '');
                            nests.push(nest);
                            nested = true;
                        } else if (keepBlank || text) {
                            options.push(text);
                            nests.push('');
                        }
                    }
                }
                var defaults = [];
                var d;
                for (d = 0; d < (src.defaults || []).length; d++) {
                    var one = keepBlank ? String(src.defaults[d] == null ? '' : src.defaults[d]) : trim(src.defaults[d]);
                    if (keepBlank || one) {
                        defaults.push(one);
                    }
                }
                var field = {
                    id: src.id,
                    label: keepBlank ? (src.label || '') : trim(src.label),
                    type: src.type || 'text',
                    options: options,
                    blankLabel: src.blankLabel || '',
                    hideBlank: !!src.hideBlank,
                    defaults: defaults
                };
                if (nested) {
                    field.nests = nests;
                }
                var helpRaw = src.help == null ? '' : String(src.help);
                var help = keepBlank ? helpRaw : trim(helpRaw);
                if (help) {
                    field.help = help;
                }
                if (src.required) {
                    field.required = true;
                }
                if (src.type === 'url') {
                    var exportedLinks = exportLinks(src.links, keepBlank);
                    if (exportedLinks.length) {
                        field.links = exportedLinks;
                    }
                }
                var color = normalizeColor(src.color);
                if (color) {
                    field.color = color;
                }
                if (src.jiraFieldId) {
                    field.jiraFieldId = src.jiraFieldId;
                }
                if (src.portalFieldId) {
                    field.portalFieldId = String(src.portalFieldId);
                }
                var issueName = trim(src.issueName || '');
                var automaticName = trim(src.label) || src.id || '';
                if (issueName && issueName !== automaticName) {
                    field.issueName = issueName;
                }
                var parent = null;
                if (src.when && src.when.fieldId) {
                    var p;
                    for (p = 0; p < i; p++) {
                        if (fields[p].id === src.when.fieldId) {
                            parent = fields[p];
                        }
                    }
                    field.when = exportWhen(src.when, parent);
                }
                var placed = copyAfter(src.after);
                if (placed) {
                    var host = null;
                    var h;
                    for (h = 0; h < i; h++) {
                        if (fields[h].id === placed.fieldId) {
                            host = fields[h];
                        }
                    }
                    if (host && (host.type === 'checkbox' || host.type === 'radio') && contains(host.options || [], placed.option)) {
                        field.after = placed;
                    }
                }
                var among = copyAmong(src.among);
                if (among) {
                    var home = null;
                    var a;
                    for (a = 0; a < i; a++) {
                        if (fields[a].id === among.fieldId) {
                            home = fields[a];
                        }
                    }
                    if (home && (home.type === 'checkbox' || home.type === 'radio') && (among.before || contains(home.options || [], among.option))) {
                        field.among = among.before ? {fieldId: among.fieldId, before: true} : {fieldId: among.fieldId, option: among.option};
                    }
                }
                var posX = canvasCoord(src.x);
                var posY = canvasCoord(src.y);
                if (posX != null && posY != null) {
                    field.x = posX;
                    field.y = posY;
                }
                out.push(field);
            }
            return out;
        }

        function editorDocument() {
            var blocks = [];
            var i;
            for (i = 0; i < config.blocks.length; i++) {
                var block = config.blocks[i];
                blocks.push(exportBlock(block, true));
            }
            return {version: 3, blocks: blocks};
        }

        function documentForSave() {
            var blocks = [];
            var i;
            for (i = 0; i < config.blocks.length; i++) {
                var block = config.blocks[i];
                blocks.push(exportBlock(block, false));
            }
            return {version: 3, blocks: blocks};
        }

        function exportBlock(block, keepBlank) {
            return {
                id: block.id,
                customFieldId: block.customFieldId || '',
                customFieldName: block.customFieldName || '',
                title: keepBlank ? (block.title || '') : trim(block.title || ''),
                clearOnHide: block.clearOnHide !== false,
                requestTypeIds: block.requestTypeIds || [],
                place: block.place || 'end',
                placeAfter: block.placeAfter || '',
                anchorFieldId: block.anchorFieldId || '',
                anchorValues: block.place === 'after' ? (block.anchorValues || []) : [],
                fields: exportFields(block.fields, keepBlank)
            };
        }

        function sync() {
            textarea.value = JSON.stringify(editorDocument(), null, 2);
        }

        function el(tag, className, text) {
            var node = document.createElement(tag);
            if (className) {
                node.className = className;
            }
            if (text != null) {
                node.appendChild(document.createTextNode(text));
            }
            return node;
        }

        function hasClass(node, name) {
            return !!node && (' ' + node.className + ' ').indexOf(' ' + name + ' ') !== -1;
        }

        function insideEditor(node) {
            while (node && node !== app) {
                if (hasClass(node, 'sdf-node-editor') || hasClass(node, 'sdf-float')) {
                    return true;
                }
                node = node.parentNode;
            }
            return false;
        }

        function insideFloat(node) {
            while (node && node !== app) {
                if (hasClass(node, 'sdf-float') || hasClass(node, 'sdf-menu') || hasClass(node, 'sdf-picker')) {
                    return true;
                }
                node = node.parentNode;
            }
            return false;
        }

        function insideMenu(node) {
            while (node && node !== app) {
                if (hasClass(node, 'sdf-menu') || hasClass(node, 'sdf-picker')) {
                    return true;
                }
                node = node.parentNode;
            }
            return false;
        }

        function insideCanvas(node) {
            while (node && node !== app) {
                if (hasClass(node, 'sdf-canvas') || hasClass(node, 'sdf-board') || hasClass(node, 'sdf-node')) {
                    return true;
                }
                node = node.parentNode;
            }
            return false;
        }

        function button(role, text, disabled) {
            var node = document.createElement('button');
            node.type = 'button';
            var primary = role === 'add-field' || role === 'add-child' || role === 'add-option' || role === 'add-link' || role === 'open-type';
            node.className = 'aui-button aui-button-compact' + (primary ? '' : ' aui-button-subtle');
            node.setAttribute('data-role', role);
            node.appendChild(document.createTextNode(text));
            if (disabled) {
                node.disabled = true;
            }
            return node;
        }

        function roleOf(node) {
            while (node && node !== app) {
                if (node.getAttribute && node.getAttribute('data-role')) {
                    return node.getAttribute('data-role');
                }
                node = node.parentNode;
            }
            return null;
        }

        function locate(node) {
            var blockIndex = -1;
            var fieldIndex = -1;
            while (node && node !== app) {
                if (node.getAttribute) {
                    if (fieldIndex < 0 && node.getAttribute('data-field-index') != null && (hasClass(node, 'sdf-card') || hasClass(node, 'sdf-node'))) {
                        fieldIndex = parseInt(node.getAttribute('data-field-index'), 10);
                        blockIndex = parseInt(node.getAttribute('data-block-index'), 10);
                    }
                    if (blockIndex < 0 && node.getAttribute('data-block-index') != null && hasClass(node, 'sdf-block-card')) {
                        blockIndex = parseInt(node.getAttribute('data-block-index'), 10);
                    }
                }
                node = node.parentNode;
            }
            return {blockIndex: blockIndex, fieldIndex: fieldIndex};
        }

        function render() {
            ensureType();
            var pageX = window.pageXOffset || document.documentElement.scrollLeft || 0;
            var pageY = window.pageYOffset || document.documentElement.scrollTop || 0;
            var focusSnap = snapshotFocus();
            var canvasScroll = [];
            var oldCanvases = host.querySelectorAll('.sdf-canvas');
            var c;
            for (c = 0; c < oldCanvases.length; c++) {
                var owner = oldCanvases[c];
                while (owner && !hasClass(owner, 'sdf-block-card')) {
                    owner = owner.parentNode;
                }
                canvasScroll.push({
                    block: owner ? owner.getAttribute('data-block-index') : '',
                    top: oldCanvases[c].scrollTop,
                    left: oldCanvases[c].scrollLeft
                });
            }
            var floatScroll = [];
            var oldFloats = host.querySelectorAll('.sdf-float');
            var f;
            for (f = 0; f < oldFloats.length; f++) {
                floatScroll.push({
                    block: oldFloats[f].getAttribute('data-block-index'),
                    field: oldFloats[f].getAttribute('data-field-index'),
                    top: oldFloats[f].scrollTop
                });
            }
            while (host.firstChild) {
                host.removeChild(host.firstChild);
            }
            var visible = visibleBlockIndexes();
            var empty = document.getElementById('sdf-empty');
            empty.style.display = visible.length ? 'none' : 'block';
            var note = empty.querySelector('p');
            if (!config.blocks.length) {
                note.textContent = AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.empty');
            } else if (!Number(selectedType)) {
                note.textContent = AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.unassignedHint');
            } else {
                note.textContent = AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.typeEmpty');
            }
            document.getElementById('sdf-block-count').textContent =
                AJS.I18n.getText('ru.saael.dynamicfields.admin.blocks.count') + ' ' + listedBlockIndexes().length;
            document.getElementById('sdf-count').textContent =
                AJS.I18n.getText('ru.saael.dynamicfields.admin.fields.count') + ' ' + listedFieldCount();
            var i;
            for (i = 0; i < visible.length; i++) {
                host.appendChild(renderBlock(config.blocks[visible[i]], visible[i]));
            }
            var freshCanvases = host.querySelectorAll('.sdf-canvas');
            for (c = 0; c < freshCanvases.length; c++) {
                var freshOwner = freshCanvases[c];
                while (freshOwner && !hasClass(freshOwner, 'sdf-block-card')) {
                    freshOwner = freshOwner.parentNode;
                }
                var freshKey = freshOwner ? freshOwner.getAttribute('data-block-index') : '';
                var s;
                for (s = 0; s < canvasScroll.length; s++) {
                    if (canvasScroll[s].block === freshKey) {
                        freshCanvases[c].scrollTop = canvasScroll[s].top;
                        freshCanvases[c].scrollLeft = canvasScroll[s].left;
                    }
                }
            }
            if (window.scrollTo) {
                window.scrollTo(pageX, pageY);
            }
            placeFloats();
            var freshFloats = host.querySelectorAll('.sdf-float');
            for (f = 0; f < freshFloats.length; f++) {
                var floatBlock = freshFloats[f].getAttribute('data-block-index');
                var floatField = freshFloats[f].getAttribute('data-field-index');
                var fs;
                for (fs = 0; fs < floatScroll.length; fs++) {
                    if (floatScroll[fs].block === floatBlock && floatScroll[fs].field === floatField) {
                        freshFloats[f].scrollTop = floatScroll[fs].top;
                    }
                }
            }
            restoreFocus(focusSnap);
            syncProject();
            renderTypeNav();
            renderPreview();
            loadPortalFields();
            loadProjectFields();
        }

        function renderBlock(block, blockIndex) {
            var card = el('section', 'sdf-block-card');
            card.setAttribute('data-block-index', String(blockIndex));
            var bar = el('div', 'sdf-block-bar');
            bar.appendChild(el('h3', 'sdf-block-name', block.customFieldName || block.customFieldId || block.title || ''));
            var actions = el('div', 'aui-buttons');
            actions.appendChild(button('add-field', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.addField'), false));
            bar.appendChild(actions);
            card.appendChild(bar);
            card.appendChild(renderScope(block));
            card.appendChild(renderCanvas(block, blockIndex));
            var editIndex = editedIndex(block, blockIndex);
            if (editIndex >= 0) {
                card.appendChild(renderFloat(block, blockIndex, editIndex));
            }
            return card;
        }

        function editedIndex(block, blockIndex) {
            if (!block.fields.length) {
                return -1;
            }
            if (selectedField.blockIndex === blockIndex && selectedField.index >= 0 && selectedField.index < block.fields.length) {
                return selectedField.index;
            }
            return -1;
        }

        function renderFloat(block, blockIndex, index) {
            var field = block.fields[index];
            var panel = el('div', 'sdf-float');
            panel.setAttribute('data-block-index', String(blockIndex));
            panel.setAttribute('data-field-index', String(index));
            var head = el('div', 'sdf-float-head');
            var title = el('strong', 'sdf-float-title');
            title.appendChild(document.createTextNode(trim(field.label) || AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.questionOptional')));
            if (field.required) {
                title.appendChild(el('span', 'sdf-req', ' *'));
            }
            head.appendChild(title);
            var close = document.createElement('button');
            close.type = 'button';
            close.className = 'sdf-float-close';
            close.setAttribute('data-role', 'close-field');
            close.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.closeSettings'));
            close.appendChild(document.createTextNode('\u00d7'));
            head.appendChild(close);
            panel.appendChild(head);
            panel.appendChild(renderCard(block, blockIndex, index));
            panel.style.position = 'fixed';
            panel.style.left = '0px';
            panel.style.top = '0px';
            panel.style.visibility = 'hidden';
            return panel;
        }

        function placeFloats() {
            var panels = host.querySelectorAll('.sdf-float');
            var i;
            var viewW = window.innerWidth || document.documentElement.clientWidth || 0;
            var viewH = window.innerHeight || document.documentElement.clientHeight || 0;
            for (i = 0; i < panels.length; i++) {
                var panel = panels[i];
                var card = panel.parentNode;
                var node = null;
                var nodes = card.querySelectorAll('.sdf-node');
                var n;
                for (n = 0; n < nodes.length; n++) {
                    if (nodes[n].getAttribute('data-field-index') === panel.getAttribute('data-field-index')) {
                        node = nodes[n];
                    }
                }
                if (!node) {
                    continue;
                }
                var nodeBox = node.getBoundingClientRect();
                var width = panel.offsetWidth || 480;
                var height = panel.offsetHeight || 320;
                if (height > viewH - 16) {
                    height = viewH - 16;
                }
                var left = nodeBox.right + 18;
                var top = nodeBox.top;
                if (left + width > viewW - 8) {
                    var leftSide = nodeBox.left - width - 18;
                    if (leftSide >= 8) {
                        left = leftSide;
                    } else {
                        left = Math.max(8, viewW - width - 8);
                        top = nodeBox.bottom + 12;
                    }
                }
                if (top + height > viewH - 8) {
                    top = Math.max(8, viewH - height - 8);
                }
                if (top < 8) {
                    top = 8;
                }
                if (left < 8) {
                    left = 8;
                }
                panel.style.position = 'fixed';
                panel.style.left = Math.round(left) + 'px';
                panel.style.top = Math.round(top) + 'px';
                panel.style.visibility = 'visible';
            }
        }

        function onCanvasScroll() {
            placeFloats();
        }

        function closeMenu() {
            var menus = app.querySelectorAll('.sdf-menu');
            var i;
            for (i = 0; i < menus.length; i++) {
                if (menus[i].parentNode) {
                    menus[i].parentNode.removeChild(menus[i]);
                }
            }
        }

        function openMenu(x, y, blockIndex) {
            closeMenu();
            closePicker();
            menuAt = {blockIndex: blockIndex, x: x, y: y};
            var menu = el('div', 'sdf-menu');
            menu.style.left = x + 'px';
            menu.style.top = y + 'px';
            var item = button('context-add-field', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.addField'), false);
            item.setAttribute('data-block-index', String(blockIndex));
            menu.appendChild(item);
            var existing = button('context-open-existing', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingOpen'), false);
            existing.setAttribute('data-block-index', String(blockIndex));
            menu.appendChild(existing);
            app.appendChild(menu);
            var box = menu.getBoundingClientRect();
            if (box.right > window.innerWidth - 8) {
                menu.style.left = Math.max(8, window.innerWidth - box.width - 8) + 'px';
            }
            if (box.bottom > window.innerHeight - 8) {
                menu.style.top = Math.max(8, window.innerHeight - box.height - 8) + 'px';
            }
        }

        var menuAt = null;

        function openExistingPicker(blockIndex) {
            closeMenu();
            closePicker();
            if (selectedField.blockIndex >= 0) {
                selectedField = {blockIndex: -1, index: -1};
                refresh();
            }
            var picker = el('div', 'sdf-float sdf-picker');
            picker.setAttribute('data-block-index', String(blockIndex));
            picker.style.position = 'fixed';
            picker.style.left = '0px';
            picker.style.top = '0px';
            picker.style.visibility = 'hidden';
            var head = el('div', 'sdf-float-head');
            head.appendChild(el('strong', 'sdf-float-title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingFields')));
            var close = document.createElement('button');
            close.type = 'button';
            close.className = 'sdf-float-close';
            close.setAttribute('data-role', 'close-picker');
            close.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingClose'));
            close.appendChild(document.createTextNode('\u00d7'));
            head.appendChild(close);
            picker.appendChild(head);
            var form = el('form', 'aui sdf-card');
            form.onsubmit = function () {
                return false;
            };
            var filter = document.createElement('input');
            filter.type = 'text';
            filter.className = 'text long-field';
            filter.setAttribute('data-role', 'context-field-filter');
            form.appendChild(group(
                AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingFilter'),
                filter,
                AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingPick')
            ));
            form.appendChild(el('div', 'sdf-picker-list'));
            picker.appendChild(form);
            app.appendChild(picker);
            fillExistingList(blockIndex, '');
            placePicker(picker, menuAt);
            document.addEventListener('keydown', onPickerKey);
            if (filter.focus) {
                filter.focus();
            }
        }

        function placePicker(panel, anchor) {
            if (!panel) {
                return;
            }
            var viewW = window.innerWidth || document.documentElement.clientWidth || 0;
            var viewH = window.innerHeight || document.documentElement.clientHeight || 0;
            var width = panel.offsetWidth || 480;
            var height = panel.offsetHeight || 320;
            var limit = viewH - 16;
            if (height > limit && limit > 160) {
                panel.style.maxHeight = limit + 'px';
                height = limit;
            }
            var left = anchor ? anchor.x + 12 : 24;
            var top = anchor ? anchor.y : 24;
            if (left + width > viewW - 8) {
                var leftSide = (anchor ? anchor.x : left) - width - 12;
                if (leftSide >= 8) {
                    left = leftSide;
                } else {
                    left = Math.max(8, viewW - width - 8);
                }
            }
            if (top + height > viewH - 8) {
                top = Math.max(8, viewH - height - 8);
            }
            if (left < 8) {
                left = 8;
            }
            if (top < 8) {
                top = 8;
            }
            panel.style.position = 'fixed';
            panel.style.left = Math.round(left) + 'px';
            panel.style.top = Math.round(top) + 'px';
            panel.style.visibility = 'visible';
        }

        function closePicker() {
            var pickers = app.querySelectorAll('.sdf-picker');
            var i;
            for (i = 0; i < pickers.length; i++) {
                if (pickers[i].parentNode) {
                    pickers[i].parentNode.removeChild(pickers[i]);
                }
            }
            document.removeEventListener('keydown', onPickerKey);
        }

        function onPickerKey(e) {
            var key = e.keyCode || e.which;
            if (key === 27) {
                closePicker();
            }
        }

        function refreshExistingPicker() {
            var picker = app.querySelector('.sdf-picker');
            if (!picker) {
                return;
            }
            var blockIndex = parseInt(picker.getAttribute('data-block-index'), 10) || 0;
            var filter = picker.querySelector('[data-role="context-field-filter"]');
            fillExistingList(blockIndex, filter ? filter.value : '');
            placePicker(picker, menuAt);
        }

        function fillExistingList(blockIndex, query) {
            var picker = app.querySelector('.sdf-picker');
            var list = picker && picker.querySelector('.sdf-picker-list');
            if (!list) {
                return;
            }
            while (list.firstChild) {
                list.removeChild(list.firstChild);
            }
            var block = config.blocks[blockIndex];
            var fields = projectFields;
            if (fields === null) {
                list.appendChild(el('div', 'sdf-picker-note', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingLoading')));
                return;
            }
            if (!fields.length) {
                list.appendChild(el('div', 'sdf-picker-note', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingEmpty')));
                return;
            }
            var needle = trim(query).toLowerCase();
            var shown = 0;
            var i;
            for (i = 0; i < fields.length; i++) {
                var source = fields[i];
                var hay = (source.name + ' ' + source.id + ' ' + (source.project || '')).toLowerCase();
                if (needle && hay.indexOf(needle) < 0) {
                    continue;
                }
                var row = document.createElement('button');
                row.type = 'button';
                row.className = 'sdf-picker-row';
                row.setAttribute('data-role', 'context-add-existing');
                row.setAttribute('data-block-index', String(blockIndex));
                row.setAttribute('data-portal-id', source.id);
                row.appendChild(el('span', 'sdf-picker-name', source.name || source.id));
                if (source.project) {
                    row.appendChild(el('span', 'sdf-picker-project', source.project));
                }
                if (fieldByPortalId(block, source.id) >= 0) {
                    row.appendChild(el('span', 'sdf-picker-here', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingHere')));
                }
                list.appendChild(row);
                shown++;
            }
            if (!shown) {
                list.appendChild(el('div', 'sdf-picker-note', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingNone')));
            }
        }

        function filterContextMenu(query) {
            var picker = app.querySelector('.sdf-picker');
            if (!picker) {
                return;
            }
            fillExistingList(parseInt(picker.getAttribute('data-block-index'), 10) || 0, query);
        }

        function onContextMenu(e) {
            if (insideMenu(e.target)) {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                return;
            }
            if (insideFloat(e.target) || !insideCanvas(e.target)) {
                return;
            }
            if (e.preventDefault) {
                e.preventDefault();
            }
            var card = e.target;
            while (card && card !== app && !hasClass(card, 'sdf-block-card')) {
                card = card.parentNode;
            }
            if (!card || card === app) {
                return;
            }
            openMenu(e.clientX, e.clientY, parseInt(card.getAttribute('data-block-index'), 10) || 0);
        }

        function renderScope(block) {
            var box = el('form', 'aui sdf-scope');
            box.onsubmit = function () {
                return false;
            };
            var title = document.createElement('input');
            title.type = 'text';
            title.className = 'text';
            title.setAttribute('data-role', 'block-title');
            title.value = block.title || '';
            var titleGroup = group(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.blockTitle'), title, null);
            var clearLabel = el('label', 'sdf-inline-check sdf-clear-label');
            var clear = document.createElement('input');
            clear.type = 'checkbox';
            clear.setAttribute('data-role', 'block-clear');
            clear.checked = block.clearOnHide !== false;
            clearLabel.appendChild(clear);
            clearLabel.appendChild(document.createTextNode(' ' + AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.clearGlobal')));
            titleGroup.querySelector('.sdf-field-value').appendChild(clearLabel);
            box.appendChild(titleGroup);
            return box;
        }

        function blockTypeSelect(block) {
            var select = document.createElement('select');
            select.className = 'select';
            select.setAttribute('data-role', 'block-type');
            var current = (block.requestTypeIds && block.requestTypeIds.length) ? Number(block.requestTypeIds[0]) : 0;
            var blank = document.createElement('option');
            blank.value = '';
            blank.appendChild(document.createTextNode(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.typeUnset')));
            if (!current) {
                blank.selected = true;
            }
            select.appendChild(blank);
            var options = typeOptions();
            var groups = [];
            var grouped = {};
            var i;
            for (i = 0; i < options.length; i++) {
                var key = options[i].project || '';
                if (!grouped[key]) {
                    grouped[key] = [];
                    groups.push(key);
                }
                grouped[key].push(options[i]);
            }
            for (i = 0; i < groups.length; i++) {
                var parent = select;
                if (groups[i]) {
                    parent = document.createElement('optgroup');
                    parent.label = groups[i];
                    select.appendChild(parent);
                }
                var list = grouped[groups[i]];
                var j;
                for (j = 0; j < list.length; j++) {
                    var option = document.createElement('option');
                    option.value = String(list[j].id);
                    option.appendChild(document.createTextNode(list[j].name || list[j].label));
                    if (list[j].id === current) {
                        option.selected = true;
                    }
                    parent.appendChild(option);
                }
            }
            return select;
        }

        function typeOptions() {
            var items = [];
            var seen = {};
            var catalog = requestTypes || [];
            var i;
            for (i = 0; i < catalog.length; i++) {
                var id = Number(catalog[i].id);
                if (!id || seen[id]) {
                    continue;
                }
                seen[id] = true;
                items.push({
                    id: id,
                    name: catalog[i].name || String(id),
                    project: catalog[i].project || '',
                    deskId: catalog[i].deskId || '',
                    label: typeCaption(catalog[i])
                });
            }
            for (i = 0; i < config.blocks.length; i++) {
                var ids = config.blocks[i].requestTypeIds || [];
                if (ids.length && !seen[Number(ids[0])]) {
                    var extra = Number(ids[0]);
                    if (extra > 0) {
                        seen[extra] = true;
                        items.push({id: extra, name: String(extra), project: '', deskId: '', label: String(extra)});
                    }
                }
            }
            return items;
        }

        function blockOnType(block, typeId) {
            var ids = (block && block.requestTypeIds) || [];
            if (!Number(typeId)) {
                return !ids.length;
            }
            return ids.length > 0 && Number(ids[0]) === Number(typeId);
        }

        function shownBlock(block) {
            return !onlyField || block.customFieldId === onlyField;
        }

        function shownInBuilder(block) {
            if (!shownBlock(block)) {
                return false;
            }
            if (onlyField) {
                return true;
            }
            var listed = listedBlockIndexes();
            if (listed.length < 2) {
                return true;
            }
            return block.id === selectedBlockId;
        }

        function listedBlockIndexes() {
            var out = [];
            var i;
            for (i = 0; i < config.blocks.length; i++) {
                if (shownBlock(config.blocks[i])) {
                    out.push(i);
                }
            }
            return out;
        }

        function ensureActiveBlock() {
            var listed = listedBlockIndexes();
            if (!listed.length) {
                selectedBlockId = '';
                return;
            }
            var i;
            for (i = 0; i < listed.length; i++) {
                if (config.blocks[listed[i]].id === selectedBlockId) {
                    return;
                }
            }
            selectedBlockId = config.blocks[listed[0]].id;
        }

        function visibleBlockIndexes() {
            ensureActiveBlock();
            var listed = listedBlockIndexes();
            if (onlyField || listed.length < 2) {
                return listed;
            }
            var out = [];
            var i;
            for (i = 0; i < listed.length; i++) {
                if (config.blocks[listed[i]].id === selectedBlockId) {
                    out.push(listed[i]);
                }
            }
            return out.length ? out : listed;
        }

        function listedFieldCount() {
            var n = 0;
            var order = listedBlockIndexes();
            var i;
            for (i = 0; i < order.length; i++) {
                n += config.blocks[order[i]].fields.length;
            }
            return n;
        }

        function blockCaption(block) {
            return block.customFieldName || block.title || block.customFieldId || block.id || '';
        }

        function indexOfNumber(list, value) {
            var i;
            for (i = 0; i < list.length; i++) {
                if (list[i] === value) {
                    return i;
                }
            }
            return -1;
        }

        function countForType(typeId) {
            var n = 0;
            var i;
            for (i = 0; i < config.blocks.length; i++) {
                if (blockOnType(config.blocks[i], typeId)) {
                    n++;
                }
            }
            return n;
        }

        function ensureType() {
            if (typePicked) {
                return;
            }
            var i;
            for (i = 0; i < config.blocks.length; i++) {
                if ((config.blocks[i].requestTypeIds || []).length) {
                    selectedType = Number(config.blocks[i].requestTypeIds[0]);
                    typePicked = true;
                    return;
                }
            }
            if (config.blocks.length) {
                selectedType = 0;
                typePicked = true;
                return;
            }
            if (requestTypes && requestTypes.length) {
                selectedType = Number(requestTypes[0].id);
                typePicked = true;
            }
        }

        function renderTypeNav() {
            var nav = document.getElementById('sdf-type-nav');
            if (!nav) {
                return;
            }
            while (nav.firstChild) {
                nav.removeChild(nav.firstChild);
            }
            var listed = listedBlockIndexes();
            if (onlyField || listed.length < 2) {
                nav.style.display = 'none';
                return;
            }
            nav.style.display = 'block';
            var inner = el('div', 'aui-navgroup-inner');
            var heading = el('div', 'aui-nav-heading');
            var strong = document.createElement('strong');
            strong.appendChild(document.createTextNode(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.fieldsNav')));
            heading.appendChild(strong);
            inner.appendChild(heading);
            var list = el('ul', 'aui-nav');
            var i;
            for (i = 0; i < listed.length; i++) {
                var block = config.blocks[listed[i]];
                list.appendChild(fieldNavItem(block, block.id === selectedBlockId));
            }
            inner.appendChild(list);
            nav.appendChild(inner);
        }

        function fieldNavItem(block, selected) {
            var item = el('li', selected ? 'aui-nav-selected' : null);
            var link = document.createElement('a');
            link.href = '#sdf-app';
            link.setAttribute('data-role', 'pick-block');
            link.setAttribute('data-value', block.id);
            var caption = blockCaption(block);
            link.title = caption;
            link.appendChild(el('span', 'sdf-nav-name', caption));
            link.appendChild(el('span', 'aui-lozenge aui-lozenge-subtle', String((block.fields || []).length)));
            item.appendChild(link);
            return item;
        }

        function typeLink(id, label, count, selected) {
            var item = el('li', selected ? 'aui-nav-selected' : null);
            var link = document.createElement('a');
            link.href = '#sdf-app';
            link.setAttribute('data-role', 'current-type');
            link.setAttribute('data-value', String(id));
            link.appendChild(document.createTextNode(label));
            if (count) {
                link.appendChild(document.createTextNode(' '));
                link.appendChild(el('span', 'aui-lozenge aui-lozenge-subtle', String(count)));
            }
            item.appendChild(link);
            return item;
        }

        function projectNames() {
            var seen = {};
            var out = [];
            var options = typeOptions();
            var i;
            for (i = 0; i < options.length; i++) {
                if (!options[i].project || seen[options[i].project]) {
                    continue;
                }
                seen[options[i].project] = true;
                out.push(options[i].project);
            }
            out.sort();
            return out;
        }

        function typesInProject() {
            var options = typeOptions();
            var out = [];
            var i;
            for (i = 0; i < options.length; i++) {
                if (!options[i].project || options[i].project === selectedProject) {
                    out.push(options[i]);
                }
            }
            return out;
        }

        function projectSelect(projects) {
            var select = document.createElement('select');
            select.className = 'select';
            select.setAttribute('data-role', 'current-project');
            var i;
            for (i = 0; i < projects.length; i++) {
                var option = document.createElement('option');
                option.value = projects[i];
                option.appendChild(document.createTextNode(projects[i]));
                if (projects[i] === selectedProject) {
                    option.selected = true;
                }
                select.appendChild(option);
            }
            return select;
        }

        function syncProject() {
            if (projectChosen || !(selectedType > 0)) {
                return;
            }
            var options = typeOptions();
            var i;
            for (i = 0; i < options.length; i++) {
                if (options[i].id === Number(selectedType) && options[i].project) {
                    selectedProject = options[i].project;
                    projectChosen = true;
                    return;
                }
            }
        }

        function typeRecord(typeId) {
            var options = typeOptions();
            var i;
            for (i = 0; i < options.length; i++) {
                if (options[i].id === Number(typeId)) {
                    return options[i];
                }
            }
            return null;
        }

        function portalFieldById(fieldId) {
            var list = portalFields || [];
            var i;
            for (i = 0; i < list.length; i++) {
                if (list[i].fieldId === fieldId) {
                    return list[i];
                }
            }
            return null;
        }

        function loadPortalFields() {
            if (!(selectedType > 0)) {
                portalFields = [];
                portalFieldsFor = 0;
                return;
            }
            if (portalFieldsFor === selectedType) {
                return;
            }
            var type = typeRecord(selectedType);
            if (!type || !type.deskId) {
                if (requestTypes) {
                    portalFields = [];
                    portalFieldsFor = selectedType;
                }
                return;
            }
            portalFieldsFor = selectedType;
            portalFields = null;
            AJS.$.ajax({
                url: contextPath + '/rest/servicedeskapi/servicedesk/' + encodeURIComponent(type.deskId) + '/requesttype/' + encodeURIComponent(String(type.id)) + '/field',
                type: 'GET',
                dataType: 'json',
                cache: false
            }).done(function (data) {
                if (portalFieldsFor !== Number(type.id)) {
                    return;
                }
                var payload = asJson(data);
                var values = payload.requestTypeFields || payload.values || [];
                var list = [];
                var i;
                for (i = 0; i < values.length; i++) {
                    var item = values[i] || {};
                    var choices = [];
                    var raw = item.validValues || [];
                    var v;
                    for (v = 0; v < raw.length; v++) {
                        var label = raw[v].label || raw[v].value || '';
                        if (label) {
                            choices.push(String(label));
                        }
                    }
                    if (item.fieldId) {
                        list.push({
                            fieldId: String(item.fieldId),
                            name: String(item.name || item.fieldId),
                            values: choices
                        });
                    }
                }
                portalFields = list;
                renderKeepingFocus();
            }).fail(function () {
                if (portalFieldsFor === Number(type.id)) {
                    portalFields = [];
                    renderKeepingFocus();
                }
            });
        }

        function projectFieldById(id) {
            var list = projectFields || [];
            var i;
            for (i = 0; i < list.length; i++) {
                if (list[i].id === id) {
                    return list[i];
                }
            }
            return null;
        }

        function loadProjectFields() {
            if (projectFieldsLoading || projectFields) {
                return;
            }
            projectFieldsLoading = true;
            AJS.$.ajax({
                url: contextPath + '/rest/dynamic-fields/1.0/project-fields',
                type: 'GET',
                dataType: 'json',
                cache: false
            }).done(function (data) {
                var payload = asJson(data);
                var raw = payload.fields || [];
                var list = [];
                var i;
                for (i = 0; i < raw.length; i++) {
                    var item = raw[i] || {};
                    if (!item.id) {
                        continue;
                    }
                    var values = [];
                    var incoming = item.values || [];
                    var v;
                    for (v = 0; v < incoming.length; v++) {
                        if (incoming[v] != null && String(incoming[v])) {
                            values.push(String(incoming[v]));
                        }
                    }
                    list.push({
                        id: String(item.id),
                        name: String(item.name || item.id),
                        project: item.project ? String(item.project) : '',
                        control: item.control || (values.length ? 'select' : 'text'),
                        values: values
                    });
                }
                projectFields = list;
                projectFieldsLoading = false;
                renderKeepingFocus();
                refreshExistingPicker();
            }).fail(function () {
                projectFields = [];
                projectFieldsLoading = false;
                renderKeepingFocus();
                refreshExistingPicker();
            });
        }

        function placeSelect(current) {
            var select = document.createElement('select');
            select.className = 'select';
            select.setAttribute('data-role', 'place');
            var places = [
                ['end', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.place.end')],
                ['start', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.place.start')],
                ['after', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.place.after')]
            ];
            var i;
            for (i = 0; i < places.length; i++) {
                var option = document.createElement('option');
                option.value = places[i][0];
                option.appendChild(document.createTextNode(places[i][1]));
                if (places[i][0] === (current || 'end')) {
                    option.selected = true;
                }
                select.appendChild(option);
            }
            return select;
        }

        function typeCaption(item) {
            if (item.project) {
                return item.project + ' \u2014 ' + item.name;
            }
            return item.name || String(item.id);
        }

        function hasId(list, id) {
            var i;
            for (i = 0; i < (list || []).length; i++) {
                if (Number(list[i]) === Number(id)) {
                    return true;
                }
            }
            return false;
        }

        function loadRequestTypes() {
            AJS.$.ajax({
                url: contextPath + '/rest/servicedeskapi/servicedesk?limit=50',
                type: 'GET',
                dataType: 'json',
                cache: false
            }).done(function (data) {
                var payload = asJson(data);
                var desks = payload.values || [];
                var acc = [];
                var left = desks.length;
                if (!left) {
                    requestTypes = [];
                    renderKeepingFocus();
                    return;
                }
                function finish() {
                    left--;
                    if (left > 0) {
                        return;
                    }
                    acc.sort(function (a, b) {
                        var ap = (a.project || '') + a.name;
                        var bp = (b.project || '') + b.name;
                        return ap < bp ? -1 : (ap > bp ? 1 : 0);
                    });
                    requestTypes = acc;
                    renderKeepingFocus();
                }
                var d;
                for (d = 0; d < desks.length; d++) {
                    (function (desk) {
                        AJS.$.ajax({
                            url: contextPath + '/rest/servicedeskapi/servicedesk/' + encodeURIComponent(desk.id) + '/requesttype?limit=100',
                            type: 'GET',
                            dataType: 'json',
                            cache: false
                        }).done(function (page) {
                            var values = asJson(page).values || [];
                            var j;
                            for (j = 0; j < values.length; j++) {
                                acc.push({
                                    id: Number(values[j].id),
                                    name: values[j].name || '',
                                    project: desk.projectName || desk.projectKey || '',
                                    deskId: String(desk.id)
                                });
                            }
                        }).always(finish);
                    })(desks[d]);
                }
            }).fail(function () {
                requestTypes = [];
                renderKeepingFocus();
            });
        }

        function asJson(data) {
            if (typeof data === 'string') {
                try {
                    return JSON.parse(data);
                } catch (e) {
                    return {};
                }
            }
            return data || {};
        }

        function anchorControl(block) {
            if (portalFields === null) {
                return el('span', 'description', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.fieldsLoading'));
            }
            if (!portalFields.length) {
                var input = document.createElement('input');
                input.type = 'text';
                input.className = 'text';
                input.setAttribute('data-role', 'place-after');
                input.setAttribute('placeholder', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.placeAfter'));
                input.value = block.placeAfter || '';
                return input;
            }
            var select = document.createElement('select');
            select.className = 'select';
            select.setAttribute('data-role', 'anchor-field');
            var blank = document.createElement('option');
            blank.value = '';
            blank.appendChild(document.createTextNode(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.anchorNone')));
            select.appendChild(blank);
            var known = false;
            var i;
            for (i = 0; i < portalFields.length; i++) {
                var field = portalFields[i];
                var option = document.createElement('option');
                option.value = field.fieldId;
                option.appendChild(document.createTextNode(field.name));
                if (block.anchorFieldId === field.fieldId || (!block.anchorFieldId && block.placeAfter === field.name)) {
                    option.selected = true;
                    known = true;
                }
                select.appendChild(option);
            }
            if (!known && block.placeAfter) {
                var extra = document.createElement('option');
                extra.value = 'label:' + block.placeAfter;
                extra.appendChild(document.createTextNode(block.placeAfter));
                extra.selected = true;
                select.appendChild(extra);
            }
            return select;
        }

        function anchorValuesBox(block) {
            var box = el('div', 'sdf-when-values');
            var field = portalFieldById(block.anchorFieldId);
            if (!field || !field.values.length) {
                return box;
            }
            box.appendChild(el('div', 'sdf-label', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.anchorWhen')));
            var i;
            for (i = 0; i < field.values.length; i++) {
                var label = document.createElement('label');
                var check = document.createElement('input');
                check.type = 'checkbox';
                check.setAttribute('data-role', 'anchor-value');
                check.value = field.values[i];
                check.checked = contains(block.anchorValues, field.values[i]);
                label.appendChild(check);
                label.appendChild(document.createTextNode(' ' + field.values[i]));
                box.appendChild(label);
            }
            return box;
        }

        function renderCanvas(block, blockIndex) {
            editedIndex(block, blockIndex);
            var wrap = el('div', 'sdf-canvas-wrap');
            wrap.appendChild(el('p', 'description', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeHint')));
            if (pendingLink && pendingLink.blockIndex === blockIndex) {
                var bannerKey = pendingLink.kind === 'nest'
                    ? 'ru.saael.dynamicfields.admin.builder.nestLinking'
                    : 'ru.saael.dynamicfields.admin.builder.nodeLinking';
                wrap.appendChild(el('p', 'sdf-link-banner', AJS.I18n.getText(bannerKey)));
            }
            var canvas = el('div', 'sdf-canvas');
            var zoom = zoomFor(block);
            canvas.setAttribute('data-zoom', String(zoom));
            var laid = layoutNodes(block, blockIndex);
            if (!laid.length) {
                canvas.appendChild(el('p', 'sdf-block-empty', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.blockEmpty')));
                wrap.appendChild(canvasFrame(canvas, zoom));
                return wrap;
            }
            var maxX = 200;
            var maxY = 80;
            var i;
            for (i = 0; i < laid.length; i++) {
                if (laid[i].x + NODE_W + 40 > maxX) {
                    maxX = laid[i].x + NODE_W + 40;
                }
                if (laid[i].y + laid[i].h + 16 > maxY) {
                    maxY = laid[i].y + laid[i].h + 16;
                }
            }
            if (maxY < 200) {
                maxY = 200;
            }
            var stage = el('div', 'sdf-stage');
            var board = el('div', 'sdf-board');
            stage.appendChild(board);
            canvas.appendChild(stage);
            paintBoardSize(board, maxX, maxY, zoom);
            board.appendChild(edgeSvg(block, blockIndex, laid, maxX, maxY));
            for (i = 0; i < laid.length; i++) {
                board.appendChild(nodeButton(block, blockIndex, laid[i]));
            }
            wrap.appendChild(canvasFrame(canvas, zoom));
            return wrap;
        }

        function canvasFrame(canvas, zoom) {
            var frame = el('div', 'sdf-canvas-frame');
            frame.appendChild(canvas);
            frame.appendChild(zoomBar(zoom));
            return frame;
        }

        function zoomFor(block) {
            var stored = block && canvasZoom[block.id];
            if (!stored) {
                return 1;
            }
            return clampZoom(stored);
        }

        function clampZoom(zoom) {
            if (!zoom || zoom !== zoom) {
                return 1;
            }
            if (zoom < 0.4) {
                return 0.4;
            }
            if (zoom > 2) {
                return 2;
            }
            return Math.round(zoom * 100) / 100;
        }

        function boardZoom(board) {
            var canvas = board;
            while (canvas && canvas !== app && !hasClass(canvas, 'sdf-canvas')) {
                canvas = canvas.parentNode;
            }
            if (!canvas || canvas === app) {
                return 1;
            }
            return clampZoom(parseFloat(canvas.getAttribute('data-zoom')));
        }

        function paintBoardSize(board, maxX, maxY, zoom) {
            if (!board) {
                return;
            }
            if (zoom == null) {
                zoom = boardZoom(board);
            }
            zoom = clampZoom(zoom);
            board.style.width = maxX + 'px';
            board.style.height = maxY + 'px';
            board.style.transform = 'scale(' + zoom + ')';
            var stage = board.parentNode;
            if (stage && hasClass(stage, 'sdf-stage')) {
                stage.style.width = Math.ceil(maxX * zoom) + 'px';
                stage.style.height = Math.ceil(maxY * zoom) + 'px';
            }
        }

        function zoomButton(role, text, title) {
            var node = document.createElement('button');
            node.type = 'button';
            node.className = 'sdf-zoom-btn';
            node.setAttribute('data-role', role);
            node.setAttribute('title', title);
            node.appendChild(document.createTextNode(text));
            return node;
        }

        function zoomBar(zoom) {
            var bar = el('div', 'sdf-zoom');
            bar.appendChild(zoomButton('zoom-out', '\u2212', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.zoomOut')));
            var label = zoomButton('zoom-reset', Math.round(zoom * 100) + '%', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.zoomReset'));
            label.className += ' sdf-zoom-label';
            bar.appendChild(label);
            bar.appendChild(zoomButton('zoom-in', '+', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.zoomIn')));
            return bar;
        }

        function canvasOf(node) {
            while (node && node !== app) {
                if (hasClass(node, 'sdf-canvas')) {
                    return node;
                }
                node = node.parentNode;
            }
            return null;
        }

        function canvasNear(node) {
            var wrap = node;
            while (wrap && wrap !== app && !hasClass(wrap, 'sdf-canvas-wrap')) {
                wrap = wrap.parentNode;
            }
            if (!wrap || wrap === app || !wrap.querySelector) {
                return null;
            }
            return wrap.querySelector('.sdf-canvas');
        }

        function blockIndexOf(node) {
            while (node && node !== app) {
                if (hasClass(node, 'sdf-block-card') && node.getAttribute('data-block-index') != null) {
                    return parseInt(node.getAttribute('data-block-index'), 10) || 0;
                }
                node = node.parentNode;
            }
            return -1;
        }

        function rememberZoom(canvas, zoom) {
            var index = blockIndexOf(canvas);
            if (index < 0 || !config.blocks[index]) {
                return;
            }
            canvasZoom[config.blocks[index].id] = zoom;
        }

        function setCanvasZoom(canvas, zoom, anchorX, anchorY) {
            var board = canvas && canvas.querySelector('.sdf-board');
            if (!canvas || !board) {
                return;
            }
            var old = boardZoom(board);
            zoom = clampZoom(zoom);
            var rect = canvas.getBoundingClientRect();
            var ax = anchorX == null ? rect.left + rect.width / 2 : anchorX;
            var ay = anchorY == null ? rect.top + rect.height / 2 : anchorY;
            var contentX = (ax - rect.left + canvas.scrollLeft) / old;
            var contentY = (ay - rect.top + canvas.scrollTop) / old;
            canvas.setAttribute('data-zoom', String(zoom));
            rememberZoom(canvas, zoom);
            paintBoardSize(board, parseFloat(board.style.width) || 0, parseFloat(board.style.height) || 0, zoom);
            canvas.scrollLeft = contentX * zoom - (ax - rect.left);
            canvas.scrollTop = contentY * zoom - (ay - rect.top);
            var label = canvas.parentNode && canvas.parentNode.querySelector('.sdf-zoom-label');
            if (label) {
                while (label.firstChild) {
                    label.removeChild(label.firstChild);
                }
                label.appendChild(document.createTextNode(Math.round(zoom * 100) + '%'));
            }
            placeFloats();
        }

        function onCanvasWheel(e) {
            var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || tag === 'select') {
                return;
            }
            var canvas = canvasOf(e.target);
            if (!canvas || !canvas.querySelector('.sdf-board')) {
                return;
            }
            if (e.preventDefault) {
                e.preventDefault();
            }
            var delta = e.deltaY || 0;
            if (e.deltaMode === 1) {
                delta = delta * 16;
            }
            if (!delta) {
                return;
            }
            var old = parseFloat(canvas.getAttribute('data-zoom')) || 1;
            setCanvasZoom(canvas, old * (delta > 0 ? 0.9 : 1.1), e.clientX, e.clientY);
        }

        function onPanDown(e) {
            if (e.button !== 0 && e.button !== 1) {
                return;
            }
            if (insideFloat(e.target) || insideMenu(e.target)) {
                return;
            }
            var panRole = roleOf(e.target);
            if (panRole === 'unlink' || panRole === 'unlink-nest' || panRole === 'link-from'
                    || panRole === 'link-among' || panRole === 'link-nest' || panRole === 'zoom-in'
                    || panRole === 'zoom-out' || panRole === 'zoom-reset') {
                return;
            }
            if (e.button === 0 && nodeElOf(e.target)) {
                return;
            }
            var canvas = canvasOf(e.target);
            if (!canvas) {
                return;
            }
            if (e.button === 1 && e.preventDefault) {
                e.preventDefault();
            }
            dragPan = {
                canvas: canvas,
                x0: e.clientX,
                y0: e.clientY,
                left: canvas.scrollLeft,
                top: canvas.scrollTop,
                moved: false
            };
            document.addEventListener('mousemove', onPanMove);
            document.addEventListener('mouseup', onPanUp);
            document.addEventListener('selectstart', preventDragSelect);
        }

        function onPanMove(e) {
            if (!dragPan) {
                return;
            }
            var dx = e.clientX - dragPan.x0;
            var dy = e.clientY - dragPan.y0;
            if (!dragPan.moved && Math.abs(dx) + Math.abs(dy) > 4) {
                dragPan.moved = true;
                if (dragPan.canvas.className.indexOf('sdf-canvas-panning') < 0) {
                    dragPan.canvas.className += ' sdf-canvas-panning';
                }
                clearDragSelection();
            }
            if (!dragPan.moved) {
                return;
            }
            dragPan.canvas.scrollLeft = dragPan.left - dx;
            dragPan.canvas.scrollTop = dragPan.top - dy;
            if (e.preventDefault) {
                e.preventDefault();
            }
        }

        function onPanUp() {
            document.removeEventListener('mousemove', onPanMove);
            document.removeEventListener('mouseup', onPanUp);
            document.removeEventListener('selectstart', preventDragSelect);
            if (!dragPan) {
                return;
            }
            var info = dragPan;
            dragPan = null;
            if (info.canvas) {
                info.canvas.className = info.canvas.className.replace(' sdf-canvas-panning', '');
            }
            if (info.moved) {
                ignoreCanvasClickUntil = new Date().getTime() + 400;
            }
        }

        function boardPoint(board, clientX, clientY) {
            var box = board.getBoundingClientRect();
            var zoom = boardZoom(board);
            return {
                x: (clientX - box.left) / zoom,
                y: (clientY - box.top) / zoom
            };
        }

        function filledOptions(field) {
            var out = [];
            var i;
            for (i = 0; i < (field.options || []).length; i++) {
                if (trim(field.options[i])) {
                    out.push(field.options[i]);
                }
            }
            return out;
        }

        function nodeExtra(field) {
            return field.when && field.when.fieldId ? 22 : 0;
        }

        function nestedTitle(block, id) {
            var i;
            for (i = 0; i < block.fields.length; i++) {
                if (block.fields[i].id === id) {
                    return trim(block.fields[i].label) || id;
                }
            }
            return id;
        }

        function nestHost(block, fieldId) {
            var i;
            var n;
            for (i = 0; i < block.fields.length; i++) {
                var nests = block.fields[i].nests || [];
                for (n = 0; n < nests.length; n++) {
                    if (trim(nests[n]) === fieldId) {
                        return block.fields[i];
                    }
                }
            }
            return null;
        }

        function fieldCaption(field) {
            var options;
            var i;
            if (!field) {
                return '';
            }
            if (trim(field.label)) {
                return trim(field.label);
            }
            options = field.options || [];
            for (i = 0; i < options.length; i++) {
                if (trim(options[i])) {
                    return trim(options[i]);
                }
            }
            return field.id || '';
        }

        function amongMarker(block, index) {
            var child = block.fields[index];
            return {
                index: -1,
                option: '',
                nest: '',
                among: true,
                amongId: child ? child.id : '',
                text: AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.rowField') + ': ' + fieldCaption(child)
            };
        }

        function listedRows(block, field) {
            var rows = [];
            if (field.type !== 'checkbox' && field.type !== 'radio') {
                return rows;
            }
            var options = field.options || [];
            var nests = field.nests || [];
            var i;
            var before = placedChildren(block.fields, field.id, true, '');
            for (i = 0; i < before.length; i++) {
                rows.push(amongMarker(block, before[i]));
            }
            for (i = 0; i < options.length; i++) {
                var nest = trim(nests[i] || '');
                if (nest) {
                    rows.push({
                        index: i,
                        option: '',
                        nest: nest,
                        text: AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.rowField') + ': ' + nestedTitle(block, nest)
                    });
                } else if (trim(options[i])) {
                    var option = trim(options[i]);
                    rows.push({index: i, option: option, nest: '', text: option});
                    var after = placedChildren(block.fields, field.id, false, option);
                    var a;
                    for (a = 0; a < after.length; a++) {
                        rows.push(amongMarker(block, after[a]));
                    }
                }
            }
            return rows;
        }

        function bandsOf(block, field) {
            var rows = [];
            var listed = listedRows(block, field);
            var i;
            if (field.type === 'checkbox' || field.type === 'radio') {
                rows = listed;
            } else if (isChoice(field.type)) {
                var filled = filledOptions(field);
                for (i = 0; i < filled.length; i++) {
                    rows.push({option: filled[i], nest: '', text: filled[i]});
                }
            } else if (field.type === 'url') {
                var linkList = field.links || [];
                for (i = 0; i < linkList.length; i++) {
                    var caption = trim((linkList[i] && linkList[i].text) || '') || trim((linkList[i] && linkList[i].href) || '');
                    if (!caption) {
                        continue;
                    }
                    rows.push({option: '', nest: '', text: caption, link: true});
                }
            }
            if (!rows.length) {
                rows = [{option: '', nest: '', text: ''}];
            }
            var bands = [];
            var y = NODE_HEAD + nodeExtra(field);
            for (i = 0; i < rows.length; i++) {
                bands.push({
                    index: rows[i].index,
                    option: rows[i].option,
                    nest: rows[i].nest,
                    among: rows[i].among ? true : false,
                    amongId: rows[i].amongId || '',
                    text: rows[i].text,
                    link: rows[i].link ? true : false,
                    portY: y + NODE_ROW / 2
                });
                y += NODE_ROW;
            }
            return {bands: bands, bottom: y};
        }

        function nodeAccent(index) {
            return NODE_COLORS[index % NODE_COLORS.length];
        }

        function nodeColor(field, index) {
            return normalizeColor(field && field.color) || nodeAccent(index);
        }

        function nodeBoxHeight(block, field) {
            return bandsOf(block, field).bottom + 6;
        }

        function layoutNodes(block, blockIndex) {
            var columns = [];
            var i;
            for (i = 0; i < block.fields.length; i++) {
                var depth = depthOf(block.fields, i);
                if (!columns[depth]) {
                    columns[depth] = [];
                }
                columns[depth].push(i);
            }
            var laid = [];
            var col;
            for (col = 0; col < columns.length; col++) {
                var indexes = columns[col] || [];
                var y = 16;
                var row;
                for (row = 0; row < indexes.length; row++) {
                    var index = indexes[row];
                    var field = block.fields[index];
                    var bands = bandsOf(block, field);
                    var placedX = canvasCoord(field.x);
                    var placedY = canvasCoord(field.y);
                    var item = {
                        index: index,
                        x: placedX == null ? 40 + col * (NODE_W + 88) : placedX,
                        y: placedY == null ? y : placedY,
                        h: nodeBoxHeight(block, field),
                        ports: []
                    };
                    var p;
                    for (p = 0; p < bands.bands.length; p++) {
                        item.ports.push({
                            option: bands.bands[p].option,
                            nest: bands.bands[p].nest || '',
                            amongId: bands.bands[p].amongId || '',
                            y: bands.bands[p].portY
                        });
                    }
                    laid.push(item);
                    y += item.h + 16;
                }
            }
            return laid;
        }

        function edgeSvg(block, blockIndex, laid, width, height) {
            var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'sdf-edges');
            svg.setAttribute('width', String(width));
            svg.setAttribute('height', String(height));
            var indexAt = {};
            var i;
            for (i = 0; i < laid.length; i++) {
                indexAt[laid[i].index] = i;
            }
            function leftOf(at) {
                return {x: laid[at].x, y: laid[at].y + laid[at].h / 2};
            }
            function portPoint(item, option, nestId) {
                var ports = item.ports || [];
                var n;
                for (n = 0; n < ports.length; n++) {
                    if (nestId && ports[n].nest === nestId) {
                        return {x: item.x + NODE_W, y: item.y + ports[n].y};
                    }
                    if (!nestId && option && ports[n].option === option) {
                        return {x: item.x + NODE_W, y: item.y + ports[n].y};
                    }
                }
                return {x: item.x + NODE_W, y: item.y + item.h / 2};
            }
            function line(from, to, fieldIndex, kind, nestIndex, alsoIndex, strokeColor) {
                var mid = (from.x + to.x) / 2;
                var d = 'M ' + from.x + ' ' + from.y + ' C ' + mid + ' ' + from.y + ', ' + mid + ' ' + to.y + ', ' + to.x + ' ' + to.y;
                var stroke = strokeColor || '#4c9aff';
                var cls = 'sdf-edge';
                var role = 'unlink';
                if (kind === 'nest') {
                    stroke = '#6554c0';
                    cls = 'sdf-edge sdf-edge-nest';
                    role = 'unlink-nest';
                } else if (stroke === '#ff8b00') {
                    cls = 'sdf-edge sdf-edge-or';
                }
                var hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                hit.setAttribute('d', d);
                hit.setAttribute('fill', 'none');
                hit.setAttribute('stroke', 'transparent');
                hit.setAttribute('stroke-width', '22');
                hit.setAttribute('data-role', role);
                hit.setAttribute('data-block-index', String(blockIndex));
                hit.setAttribute('data-field-index', String(fieldIndex));
                if (kind === 'nest') {
                    hit.setAttribute('data-nest-index', String(nestIndex));
                }
                if (kind === 'also' && alsoIndex != null && alsoIndex >= 0) {
                    hit.setAttribute('data-also', String(alsoIndex));
                    hit.setAttribute('data-kind', 'also');
                } else if (kind === 'after' || kind === 'when') {
                    hit.setAttribute('data-kind', kind);
                }
                hit.setAttribute('class', 'sdf-edge-hit');
                svg.appendChild(hit);
                var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', d);
                path.setAttribute('fill', 'none');
                path.setAttribute('stroke', stroke);
                path.setAttribute('stroke-width', '1.5');
                path.setAttribute('class', cls);
                svg.appendChild(path);
            }
            for (i = 0; i < block.fields.length; i++) {
                if (indexAt[i] == null) {
                    continue;
                }
                bindLine(i, block.fields[i].after, true, -1);
                bindLine(i, block.fields[i].when, false, -1);
                var extras = block.fields[i].when && block.fields[i].when.also ? block.fields[i].when.also : [];
                var extra;
                for (extra = 0; extra < extras.length; extra++) {
                    bindLine(i, extras[extra], false, extra);
                }
            }
            return svg;

            function bindLine(fieldIndex, binding, placement, alsoIndex) {
                if (!binding || !binding.fieldId) {
                    return;
                }
                var parentAt = -1;
                var p;
                for (p = 0; p < fieldIndex; p++) {
                    if (block.fields[p].id === binding.fieldId || (binding.source === 'portal' && block.fields[p].portalFieldId === binding.fieldId)) {
                        parentAt = indexAt[p];
                    }
                }
                if (parentAt < 0) {
                    return;
                }
                var values = placement ? [binding.option] : (binding.values || []);
                var kind = placement ? 'after' : (alsoIndex >= 0 ? 'also' : 'when');
                var stroke = (!placement && block.fields[fieldIndex].when && block.fields[fieldIndex].when.join === 'or') ? '#ff8b00' : '#4c9aff';
                if (!placement && (!values.length || binding._mode === 'any')) {
                    line({x: laid[parentAt].x + NODE_W, y: laid[parentAt].y + laid[parentAt].h / 2}, leftOf(indexAt[fieldIndex]), fieldIndex, kind, null, alsoIndex, stroke);
                    return;
                }
                var v;
                for (v = 0; v < values.length; v++) {
                    if (!trim(values[v])) {
                        continue;
                    }
                    if (placement && block.fields[fieldIndex].when && block.fields[fieldIndex].when.fieldId === binding.fieldId && contains(block.fields[fieldIndex].when.values, values[v])) {
                        continue;
                    }
                    line(portPoint(laid[parentAt], values[v]), leftOf(indexAt[fieldIndex]), fieldIndex, kind, null, alsoIndex, stroke);
                }
            }

            function bindNest(hostIndex) {
                var host = block.fields[hostIndex];
                if (!host || (host.type !== 'checkbox' && host.type !== 'radio') || indexAt[hostIndex] == null) {
                    return;
                }
                var nests = host.nests || [];
                var n;
                for (n = 0; n < nests.length; n++) {
                    var childId = trim(nests[n] || '');
                    if (!childId) {
                        continue;
                    }
                    var childAt = -1;
                    var p;
                    for (p = 0; p < block.fields.length; p++) {
                        if (block.fields[p].id === childId) {
                            childAt = indexAt[p];
                        }
                    }
                    if (childAt == null || childAt < 0) {
                        continue;
                    }
                    line(portPoint(laid[indexAt[hostIndex]], '', childId), leftOf(childAt), hostIndex, 'nest', n);
                }
            }
        }

        function nodeButton(block, blockIndex, laid) {
            var field = block.fields[laid.index];
            var color = nodeColor(field, laid.index);
            var node = el('div', 'sdf-node' + (field.portalFieldId ? ' sdf-node-external' : ''));
            node.style.left = laid.x + 'px';
            node.style.top = laid.y + 'px';
            node.style.width = NODE_W + 'px';
            node.style.height = laid.h + 'px';
            node.style.setProperty('--sdf-accent', color);
            node.setAttribute('data-role', 'pick-node');
            node.setAttribute('data-block-index', String(blockIndex));
            node.setAttribute('data-field-index', String(laid.index));
            if (selectedField.blockIndex === blockIndex && selectedField.index === laid.index) {
                node.className += ' sdf-node-selected';
            }
            var head = el('div', 'sdf-node-head');
            head.style.background = color;
            head.setAttribute('data-role', 'pick-node');
            var title = el('span', 'sdf-node-title');
            title.appendChild(document.createTextNode(trim(field.label) || AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.questionOptional')));
            if (field.required) {
                title.appendChild(el('span', 'sdf-node-req', ' *'));
            }
            head.appendChild(title);
            head.appendChild(el('span', 'sdf-node-kind', field.portalFieldId
                ? AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingNode')
                : typeName(field.type)));
            head.appendChild(rankInput(block, laid.index));
            var remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'sdf-node-del';
            remove.setAttribute('data-role', 'remove');
            remove.setAttribute('title', AJS.I18n.getText(field.portalFieldId
                ? 'ru.saael.dynamicfields.admin.builder.existingRemove'
                : 'ru.saael.dynamicfields.admin.builder.nodeRemove'));
            remove.appendChild(document.createTextNode('\u00d7'));
            head.appendChild(remove);
            node.appendChild(head);
            var inlet = document.createElement('button');
            inlet.type = 'button';
            inlet.className = 'sdf-port sdf-port-in';
            inlet.setAttribute('data-role', 'link-among');
            inlet.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.amongPort'));
            node.appendChild(inlet);
            var body = el('div', 'sdf-node-body');
            if (field.when && field.when.fieldId) {
                body.appendChild(el('div', 'sdf-node-when', whenLine(block, field.when)));
            }
            var bands = bandsOf(block, field);
            var listed = listedRows(block, field);
            if (isChoice(field.type) && !filledOptions(field).length && !listed.length) {
                body.appendChild(el('div', 'sdf-port-empty', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.addOption')));
            } else {
                var o;
                for (o = 0; o < bands.bands.length; o++) {
                    var band = bands.bands[o];
                    if (band.among) {
                        body.appendChild(amongRow(block, band.amongId, band.text));
                        continue;
                    }
                    if (band.link) {
                        body.appendChild(el('div', 'sdf-node-link', band.text));
                        continue;
                    }
                    if (isChoice(field.type) && !band.option && !band.nest) {
                        continue;
                    }
                    if (band.nest) {
                        continue;
                    }
                    var caption = isChoice(field.type) ? band.option : AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeNext');
                    body.appendChild(portRow(blockIndex, laid.index, isChoice(field.type) ? band.option : '', caption));
                }
            }
            node.appendChild(body);
            return node;
        }

        function amongRow(block, childId, text) {
            var row = el('div', 'sdf-node-among');
            row.setAttribute('title', text);
            row.appendChild(el('span', 'sdf-node-among-mark'));
            row.appendChild(el('span', 'sdf-node-among-text', text));
            var childIndex = -1;
            var i;
            for (i = 0; i < block.fields.length; i++) {
                if (block.fields[i].id === childId) {
                    childIndex = i;
                }
            }
            var remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'sdf-among-del';
            remove.setAttribute('data-role', 'clear-among');
            remove.setAttribute('data-among-index', String(childIndex));
            remove.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.clearAmong'));
            remove.appendChild(document.createTextNode('\u00d7'));
            row.appendChild(remove);
            return row;
        }

        function rankInput(block, fieldIndex) {
            var field = block.fields[fieldIndex];
            var input = document.createElement('input');
            input.type = 'number';
            input.min = '1';
            input.step = '1';
            input.className = 'sdf-node-rank';
            input.setAttribute('data-role', 'priority');
            if (field && field.portalFieldId) {
                input.disabled = true;
                input.value = '';
                input.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.priorityExternal'));
            } else if (field && field.among && field.among.fieldId) {
                input.disabled = true;
                input.value = '';
                input.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.priorityLocked'));
            } else {
                input.value = String(formRank(block, fieldIndex));
                input.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.priority'));
            }
            return input;
        }

        function formRank(block, fieldIndex) {
            var rank = 0;
            var i;
            for (i = 0; i < block.fields.length; i++) {
                var field = block.fields[i];
                if ((field.among && field.among.fieldId) || field.portalFieldId) {
                    continue;
                }
                rank++;
                if (i === fieldIndex) {
                    return rank;
                }
            }
            return rank;
        }

        function nestIndexOf(field, nestId) {
            var nests = field.nests || [];
            var i;
            for (i = 0; i < nests.length; i++) {
                if (trim(nests[i]) === nestId) {
                    return i;
                }
            }
            return -1;
        }

        function nestPortRow(blockIndex, fieldIndex, nestIndex, text) {
            var row = el('div', 'sdf-port-row sdf-port-nest');
            row.appendChild(el('span', 'sdf-port-text', text));
            var port = document.createElement('button');
            port.type = 'button';
            port.className = 'sdf-port sdf-port-field';
            port.setAttribute('data-role', 'link-nest');
            port.setAttribute('data-nest-index', String(nestIndex));
            port.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nestLink'));
            if (nestArmed(blockIndex, fieldIndex, nestIndex, -1)) {
                port.className += ' sdf-port-armed';
            }
            row.appendChild(port);
            return row;
        }

        function nestArmed(blockIndex, fieldIndex, nestIndex, insertAfter) {
            if (!pendingLink || pendingLink.kind !== 'nest') {
                return false;
            }
            if (pendingLink.blockIndex !== blockIndex || pendingLink.fieldIndex !== fieldIndex) {
                return false;
            }
            var pendingNest = pendingLink.nestIndex == null ? -1 : pendingLink.nestIndex;
            var pendingInsert = pendingLink.insertAfter == null ? -1 : pendingLink.insertAfter;
            var wantedInsert = insertAfter == null ? -1 : insertAfter;
            return pendingNest === nestIndex && pendingInsert === wantedInsert;
        }

        function portRow(blockIndex, fieldIndex, option, text, insertAfter) {
            var row = el('div', 'sdf-port-row');
            row.appendChild(el('span', 'sdf-port-text', text));
            if (insertAfter != null && insertAfter >= 0) {
                var nest = document.createElement('button');
                nest.type = 'button';
                nest.className = 'sdf-port sdf-port-field sdf-port-insert';
                nest.setAttribute('data-role', 'link-nest');
                nest.setAttribute('data-nest-index', '-1');
                nest.setAttribute('data-insert-after', String(insertAfter));
                nest.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nestInsert'));
                if (nestArmed(blockIndex, fieldIndex, -1, insertAfter)) {
                    nest.className += ' sdf-port-armed';
                }
                row.appendChild(nest);
            }
            var add = document.createElement('button');
            add.type = 'button';
            add.className = 'sdf-port-add';
            add.setAttribute('data-role', 'add-from-answer');
            add.setAttribute('data-option', option);
            add.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeAdd'));
            add.appendChild(document.createTextNode('+'));
            row.appendChild(add);
            var port = document.createElement('button');
            port.type = 'button';
            port.className = 'sdf-port';
            port.setAttribute('data-role', 'link-from');
            port.setAttribute('data-option', option);
            port.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeConnect'));
            if (pendingLink && pendingLink.blockIndex === blockIndex && pendingLink.fieldIndex === fieldIndex && pendingLink.option === option) {
                port.className += ' sdf-port-armed';
            }
            row.appendChild(port);
            return row;
        }

        function whenLine(block, when) {
            var parts = [whenPhrase(block, when)];
            var also = when.also || [];
            var i;
            for (i = 0; i < also.length; i++) {
                if (also[i] && also[i].fieldId) {
                    parts.push(whenPhrase(block, also[i]));
                }
            }
            return parts.join(' ' + joinWord(when.join === 'or') + ' ');
        }

        function joinWord(or) {
            var text = or
                ? AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.or')
                : AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.and');
            if (!text || text.indexOf('ru.saael.') === 0) {
                return or ? '\u0438\u043b\u0438' : '\u0438';
            }
            return text;
        }

        function whenPhrase(block, when) {
            if (when.source === 'portal') {
                return portalKicker(when);
            }
            var name = when.fieldId;
            var i;
            for (i = 0; i < block.fields.length; i++) {
                if (block.fields[i].id === when.fieldId) {
                    name = trim(block.fields[i].label) || block.fields[i].id;
                }
            }
            var bits = [];
            if (when._mode !== 'any') {
                var n;
                for (n = 0; n < (when.values || []).length; n++) {
                    if (trim(when.values[n])) {
                        bits.push(trim(when.values[n]));
                    }
                }
            }
            if (!bits.length) {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.portalKicker', name);
            }
            return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.portalKickerValues', name, bits.join(', '));
        }

        function typeName(type) {
            if (type === 'checkbox') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.checkbox');
            }
            if (type === 'radio') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.radio');
            }
            if (type === 'select') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.select');
            }
            if (type === 'multiselect') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.multiselect');
            }
            if (type === 'textarea') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.textarea');
            }
            if (type === 'number') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.number');
            }
            if (type === 'date') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.date');
            }
            if (type === 'time') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.time');
            }
            if (type === 'datetime') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.datetime');
            }
            if (type === 'url') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.url');
            }
            if (type === 'user') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.user');
            }
            if (type === 'users') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.users');
            }
            if (type === 'group') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.group');
            }
            if (type === 'groups') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.groups');
            }
            if (type === 'version') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.version');
            }
            if (type === 'versions') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.versions');
            }
            if (type === 'labels') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.labels');
            }
            if (type === 'cascading') {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.cascading');
            }
            return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.text');
        }

        function placeSpots(block, index) {
            var spots = [];
            var i;
            var o;
            for (i = 0; i < index; i++) {
                var host = block.fields[i];
                if (!host || (host.type !== 'checkbox' && host.type !== 'radio')) {
                    continue;
                }
                var options = host.options || [];
                for (o = 0; o < options.length; o++) {
                    if (!trim(options[o])) {
                        continue;
                    }
                    spots.push({
                        fieldId: host.id,
                        option: options[o],
                        label: (trim(host.label) || host.id) + ' — ' + options[o]
                    });
                }
            }
            return spots;
        }

        function spotValue(fieldId, option) {
            return fieldId + '\u0001' + option;
        }

        function renderPlace(block, field, index) {
            var box = el('div', 'field-group');
            box.appendChild(el('label', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.placeMode')));
            var value = el('div', 'sdf-field-value');
            var spots = placeSpots(block, index);
            var inside = !!(field.after && field.after.fieldId && trim(field.after.option));
            var separate = document.createElement('label');
            separate.className = 'sdf-inline-check';
            var separateInput = document.createElement('input');
            separateInput.type = 'radio';
            separateInput.name = 'sdf-place-' + field.id;
            separateInput.setAttribute('data-role', 'place-mode');
            separateInput.value = 'separate';
            separateInput.checked = !inside;
            separate.appendChild(separateInput);
            separate.appendChild(document.createTextNode(' ' + AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.placeSeparate')));
            value.appendChild(separate);
            var rowsLabel = document.createElement('label');
            rowsLabel.className = 'sdf-inline-check';
            var rowsInput = document.createElement('input');
            rowsInput.type = 'radio';
            rowsInput.name = 'sdf-place-' + field.id;
            rowsInput.setAttribute('data-role', 'place-mode');
            rowsInput.value = 'rows';
            rowsInput.checked = inside;
            rowsInput.disabled = !spots.length && !inside;
            rowsLabel.appendChild(rowsInput);
            rowsLabel.appendChild(document.createTextNode(' ' + AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.placeInside')));
            value.appendChild(rowsLabel);
            if (inside) {
                var select = document.createElement('select');
                select.className = 'select';
                select.setAttribute('data-role', 'place-spot');
                var s;
                var known = false;
                var current = spotValue(field.after.fieldId, field.after.option);
                for (s = 0; s < spots.length; s++) {
                    var option = document.createElement('option');
                    option.value = spotValue(spots[s].fieldId, spots[s].option);
                    option.appendChild(document.createTextNode(spots[s].label));
                    if (option.value === current) {
                        option.selected = true;
                        known = true;
                    }
                    select.appendChild(option);
                }
                if (!known) {
                    var missing = document.createElement('option');
                    missing.value = current;
                    missing.selected = true;
                    missing.appendChild(document.createTextNode(field.after.fieldId + ' — ' + field.after.option));
                    select.appendChild(missing);
                }
                value.appendChild(select);
            }
            value.appendChild(el('div', 'description', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.placeHint')));
            box.appendChild(value);
            return box;
        }

        function renderCard(block, blockIndex, index) {
            var field = block.fields[index];
            var card = el('form', 'sdf-card aui');
            card.setAttribute('data-block-index', String(blockIndex));
            card.setAttribute('data-field-index', String(index));
            card.onsubmit = function () {
                return false;
            };
            card.appendChild(group(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.name'), questionInput(field), AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.questionHint')));
            card.appendChild(group(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.fieldHelp'), helpInput(field), AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.fieldHelpHint')));
            card.appendChild(group(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.typeLabel'), typeSelect(field.type), null));
            card.appendChild(renderRequired(field));
            card.appendChild(renderColor(field, index));
            if (isChoice(field.type)) {
                card.appendChild(renderOptions(block, field));
            }
            if (field.type === 'select') {
                card.appendChild(renderBlank(field));
            }
            if (field.type === 'url') {
                card.appendChild(renderLinks(field));
            } else {
                card.appendChild(renderDefault(field));
            }
            card.appendChild(group(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.fieldId'), idInput(field), AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.automationHint')));
            card.appendChild(renderWhen(block, field, index));
            var buttons = el('div', 'buttons-container');
            var row = el('div', 'buttons');
            row.appendChild(button('add-child', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.addChild'), false));
            if (field.when && field.when.fieldId) {
                row.appendChild(button('unlink-field', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.unlink'), false));
            }
            row.appendChild(button('remove', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.remove'), false));
            buttons.appendChild(row);
            card.appendChild(buttons);
            return card;
        }

        function renderRequired(field) {
            var box = el('div', 'field-group');
            var label = document.createElement('label');
            label.className = 'sdf-inline-check';
            var check = document.createElement('input');
            check.type = 'checkbox';
            check.setAttribute('data-role', 'field-required');
            check.checked = !!field.required;
            label.appendChild(check);
            label.appendChild(document.createTextNode(' ' + AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.required')));
            box.appendChild(label);
            box.appendChild(el('div', 'description', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.requiredHint')));
            return box;
        }

        function renderColor(field, index) {
            var box = el('div', 'field-group');
            box.appendChild(el('label', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeColor')));
            var value = el('div', 'sdf-field-value sdf-colors');
            var current = normalizeColor(field.color);
            var auto = document.createElement('button');
            auto.type = 'button';
            auto.className = 'sdf-swatch sdf-swatch-auto' + (current ? '' : ' sdf-swatch-on');
            auto.setAttribute('data-role', 'node-color');
            auto.setAttribute('data-color', '');
            auto.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeColorAuto'));
            auto.style.background = nodeAccent(index);
            value.appendChild(auto);
            var i;
            for (i = 0; i < NODE_COLORS.length; i++) {
                var swatch = document.createElement('button');
                swatch.type = 'button';
                swatch.className = 'sdf-swatch' + (current === NODE_COLORS[i] ? ' sdf-swatch-on' : '');
                swatch.setAttribute('data-role', 'node-color');
                swatch.setAttribute('data-color', NODE_COLORS[i]);
                swatch.style.background = NODE_COLORS[i];
                value.appendChild(swatch);
            }
            var picker = document.createElement('input');
            picker.type = 'color';
            picker.setAttribute('data-role', 'node-color-picker');
            picker.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeColorCustom'));
            picker.value = current || nodeAccent(index);
            value.appendChild(picker);
            box.appendChild(value);
            return box;
        }

        function paintSwatches(origin, color) {
            var box = origin;
            while (box && box !== app && !hasClass(box, 'sdf-colors')) {
                box = box.parentNode;
            }
            if (!box || box === app) {
                return;
            }
            var saved = color || '';
            var swatches = box.querySelectorAll('.sdf-swatch');
            var i;
            for (i = 0; i < swatches.length; i++) {
                var chosen = swatches[i].getAttribute('data-color') || '';
                var name = 'sdf-swatch' + (chosen ? '' : ' sdf-swatch-auto');
                if (chosen === saved) {
                    name += ' sdf-swatch-on';
                }
                swatches[i].className = name;
            }
        }

        function group(labelText, control, description) {
            var box = el('div', 'field-group');
            box.appendChild(el('label', null, labelText));
            var value = el('div', 'sdf-field-value');
            value.appendChild(control);
            if (description) {
                value.appendChild(el('div', 'description', description));
            }
            box.appendChild(value);
            return box;
        }

        function questionInput(field) {
            var name = document.createElement('input');
            name.type = 'text';
            name.className = 'text long-field';
            name.setAttribute('data-role', 'label');
            name.value = field.label || '';
            return name;
        }

        function helpInput(field) {
            var help = document.createElement('textarea');
            help.className = 'textarea long-field';
            help.setAttribute('rows', '3');
            help.setAttribute('data-role', 'help');
            help.setAttribute('maxlength', '2000');
            help.value = field.help || '';
            return help;
        }

        function automaticIssueName(field) {
            return trim(field.label) || field.id || '';
        }

        function idInput(field) {
            var input = document.createElement('input');
            input.type = 'text';
            input.className = 'text long-field';
            input.setAttribute('data-role', 'issue-name');
            input.setAttribute('maxlength', '240');
            input.setAttribute('placeholder', automaticIssueName(field) || AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.fieldPending'));
            input.value = trim(field.issueName) ? field.issueName : automaticIssueName(field);
            return input;
        }

        function applyIssueName(field, typed) {
            var value = typed == null ? '' : String(typed);
            var automatic = automaticIssueName(field);
            if (!trim(value) || trim(value) === automatic) {
                field.issueName = '';
            } else {
                field.issueName = value;
            }
        }

        function renderBlank(field) {
            var box = el('div', 'field-group');
            box.appendChild(el('label', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.blankLabel')));
            var input = document.createElement('input');
            input.type = 'text';
            input.className = 'text';
            input.setAttribute('data-role', 'blank-label');
            input.setAttribute('placeholder', AJS.I18n.getText('ru.saael.dynamicfields.portal.blank'));
            input.value = field.blankLabel || '';
            var value = el('div', 'sdf-field-value');
            value.appendChild(input);
            var hide = document.createElement('label');
            hide.className = 'sdf-inline-check';
            var check = document.createElement('input');
            check.type = 'checkbox';
            check.setAttribute('data-role', 'hide-blank');
            check.checked = !!field.hideBlank;
            hide.appendChild(check);
            hide.appendChild(document.createTextNode(' ' + AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.hideBlank')));
            value.appendChild(hide);
            value.appendChild(el('div', 'description', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.blankHint')));
            box.appendChild(value);
            return box;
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

        function appendConfiguredLinks(parent, field) {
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
            parent.appendChild(list);
            return true;
        }

        function renderLinks(field) {
            var box = el('div', 'field-group');
            box.appendChild(el('label', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.links')));
            var value = el('div', 'sdf-field-value');
            var links = field.links || [];
            var i;
            for (i = 0; i < links.length; i++) {
                var row = el('div', 'sdf-link-row');
                var text = document.createElement('input');
                text.type = 'text';
                text.className = 'text';
                text.setAttribute('data-role', 'link-text');
                text.setAttribute('data-link-index', String(i));
                text.setAttribute('data-option-index', String(i));
                text.setAttribute('placeholder', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.linkText'));
                text.value = links[i].text || '';
                var href = document.createElement('input');
                href.type = 'text';
                href.className = 'text';
                href.setAttribute('data-role', 'link-href');
                href.setAttribute('data-link-index', String(i));
                href.setAttribute('placeholder', 'https://');
                href.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.linkHref'));
                href.value = links[i].href || '';
                var remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'sdf-option-del';
                remove.setAttribute('data-role', 'remove-link');
                remove.setAttribute('data-link-index', String(i));
                remove.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.remove'));
                remove.appendChild(document.createTextNode('\u00d7'));
                row.appendChild(text);
                row.appendChild(href);
                row.appendChild(remove);
                value.appendChild(row);
            }
            value.appendChild(button('add-link', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.addLink'), false));
            value.appendChild(el('div', 'description', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.linkHint')));
            box.appendChild(value);
            return box;
        }

        function renderDefault(field) {
            var box = el('div', 'field-group');
            box.setAttribute('data-part', 'defaults');
            box.appendChild(el('label', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.defaultValue')));
            var value = el('div', 'sdf-field-value');
            if (isChoice(field.type)) {
                var opts = filledOptions(field);
                if (!opts.length) {
                    value.appendChild(el('div', 'description', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.needOption')));
                    box.appendChild(value);
                    return box;
                }
                var multiple = field.type === 'checkbox' || field.type === 'multiselect';
                if (!multiple) {
                    var noneLabel = document.createElement('label');
                    noneLabel.className = 'sdf-inline-check';
                    var none = document.createElement('input');
                    none.type = 'radio';
                    none.name = 'sdf-default-' + field.id;
                    none.setAttribute('data-role', 'default-choice');
                    none.value = '';
                    none.checked = !(field.defaults && field.defaults.length);
                    noneLabel.appendChild(none);
                    noneLabel.appendChild(document.createTextNode(' ' + AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.defaultNone')));
                    value.appendChild(noneLabel);
                }
                var i;
                for (i = 0; i < opts.length; i++) {
                    var label = document.createElement('label');
                    label.className = 'sdf-inline-check';
                    var input = document.createElement('input');
                    input.type = multiple ? 'checkbox' : 'radio';
                    input.name = 'sdf-default-' + field.id;
                    input.setAttribute('data-role', 'default-choice');
                    input.value = opts[i];
                    input.checked = contains(field.defaults, opts[i]);
                    label.appendChild(input);
                    label.appendChild(document.createTextNode(' ' + opts[i]));
                    value.appendChild(label);
                }
                box.appendChild(value);
                return box;
            }
            var inputText = document.createElement('input');
            inputText.type = inputKind(field.type);
            inputText.className = 'text';
            inputText.setAttribute('data-role', 'default-text');
            inputText.value = (field.defaults && field.defaults.length) ? field.defaults[0] : '';
            value.appendChild(inputText);
            box.appendChild(value);
            return box;
        }

        function inputKind(type) {
            if (type === 'number') {
                return 'number';
            }
            if (type === 'date') {
                return 'date';
            }
            if (type === 'time') {
                return 'time';
            }
            if (type === 'datetime') {
                return 'datetime-local';
            }
            if (type === 'url') {
                return 'text';
            }
            return 'text';
        }

        function typeSelect(current) {
            var select = document.createElement('select');
            select.className = 'select';
            select.setAttribute('data-role', 'type');
            var types = [
                ['checkbox', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.checkbox')],
                ['radio', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.radio')],
                ['select', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.select')],
                ['multiselect', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.multiselect')],
                ['text', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.text')],
                ['textarea', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.textarea')],
                ['number', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.number')],
                ['date', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.date')],
                ['time', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.time')],
                ['datetime', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.datetime')],
                ['url', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.type.url')]
            ];
            var i;
            for (i = 0; i < types.length; i++) {
                var option = document.createElement('option');
                option.value = types[i][0];
                option.appendChild(document.createTextNode(types[i][1]));
                if (types[i][0] === current) {
                    option.selected = true;
                }
                select.appendChild(option);
            }
            return select;
        }

        function alignNests(field) {
            if (!field.nests) {
                field.nests = [];
            }
            var i;
            for (i = field.nests.length; i < (field.options || []).length; i++) {
                field.nests.push('');
            }
            if (field.nests.length > (field.options || []).length) {
                field.nests.length = (field.options || []).length;
            }
        }

        function embeds(block, fromId, targetId, seen) {
            if (!fromId) {
                return false;
            }
            if (fromId === targetId) {
                return true;
            }
            if (!seen) {
                seen = {};
            }
            if (seen[fromId]) {
                return false;
            }
            seen[fromId] = true;
            var host = null;
            var i;
            for (i = 0; i < block.fields.length; i++) {
                if (block.fields[i].id === fromId) {
                    host = block.fields[i];
                }
            }
            if (!host) {
                return false;
            }
            var nests = host.nests || [];
            var n;
            for (n = 0; n < nests.length; n++) {
                var id = trim(nests[n] || '');
                if (id && embeds(block, id, targetId, seen)) {
                    return true;
                }
            }
            return false;
        }

        function nestTaken(block, ownerId, ownerIndex, childId) {
            var i;
            var n;
            for (i = 0; i < block.fields.length; i++) {
                var nests = block.fields[i].nests || [];
                for (n = 0; n < nests.length; n++) {
                    if (trim(nests[n]) !== childId) {
                        continue;
                    }
                    if (block.fields[i].id === ownerId && n === ownerIndex) {
                        continue;
                    }
                    return true;
                }
            }
            return false;
        }

        function firstNestCandidate(block, field, index) {
            var i;
            for (i = 0; i < block.fields.length; i++) {
                var other = block.fields[i];
                if (!other || !other.id || other.id === field.id) {
                    continue;
                }
                if (embeds(block, other.id, field.id)) {
                    continue;
                }
                if (nestTaken(block, field.id, index, other.id)) {
                    continue;
                }
                return other.id;
            }
            return '';
        }

        function nestSelect(block, field, index) {
            var select = document.createElement('select');
            select.className = 'select sdf-row-field';
            select.setAttribute('data-role', 'option-nest');
            select.setAttribute('data-option-index', String(index));
            var current = trim((field.nests || [])[index] || '');
            var blank = document.createElement('option');
            blank.value = '';
            blank.appendChild(document.createTextNode(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.rowFieldPick')));
            if (!current) {
                blank.selected = true;
            }
            select.appendChild(blank);
            var found = false;
            var i;
            for (i = 0; i < block.fields.length; i++) {
                var other = block.fields[i];
                if (!other || !other.id || other.id === field.id) {
                    continue;
                }
                if (embeds(block, other.id, field.id)) {
                    continue;
                }
                if (nestTaken(block, field.id, index, other.id)) {
                    continue;
                }
                var option = document.createElement('option');
                option.value = other.id;
                option.appendChild(document.createTextNode(trim(other.label) || other.id));
                if (other.id === current) {
                    option.selected = true;
                    found = true;
                }
                select.appendChild(option);
            }
            if (current && !found) {
                var missing = document.createElement('option');
                missing.value = current;
                missing.selected = true;
                missing.appendChild(document.createTextNode(nestedTitle(block, current)));
                select.appendChild(missing);
            }
            return select;
        }

        function renderOptions(block, field) {
            var box = el('div', 'field-group sdf-options');
            box.appendChild(el('label', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.options')));
            var value = el('div', 'sdf-field-value');
            var options = field.options || [];
            var nesting = field.type === 'checkbox' || field.type === 'radio';
            var i;
            for (i = 0; i < options.length; i++) {
                var row = el('div', 'sdf-option-row');
                row.setAttribute('data-option-index', String(i));
                var grip = document.createElement('button');
                grip.type = 'button';
                grip.className = 'sdf-option-grip';
                grip.draggable = true;
                grip.setAttribute('draggable', 'true');
                grip.setAttribute('data-role', 'option-grip');
                grip.setAttribute('data-option-index', String(i));
                grip.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.dragOption'));
                grip.appendChild(document.createTextNode('\u2630'));
                row.appendChild(grip);
                var input = document.createElement('input');
                input.type = 'text';
                input.className = 'text';
                input.setAttribute('data-role', 'option');
                input.setAttribute('data-option-index', String(i));
                input.setAttribute('autocomplete', 'off');
                input.setAttribute('placeholder', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.optionPlaceholder'));
                input.value = options[i];
                row.appendChild(input);
                if (nesting) {
                    var nest = document.createElement('button');
                    nest.type = 'button';
                    nest.className = 'sdf-option-add';
                    nest.setAttribute('data-role', 'add-from-answer');
                    nest.setAttribute('data-option', options[i]);
                    nest.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeAdd'));
                    nest.disabled = !trim(options[i]);
                    nest.appendChild(document.createTextNode('+'));
                    row.appendChild(nest);
                }
                var remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'sdf-option-del';
                remove.setAttribute('data-role', 'remove-option');
                remove.setAttribute('data-option-index', String(i));
                remove.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.remove'));
                remove.appendChild(document.createTextNode('\u00d7'));
                row.appendChild(remove);
                value.appendChild(row);
            }
            value.appendChild(button('add-option', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.addOption'), false));
            box.appendChild(value);
            return box;
        }

        function portalKicker(when) {
            var name = trim(when.fieldName) || when.fieldId;
            var bits = [];
            if (when._mode !== 'any') {
                var i;
                for (i = 0; i < (when.values || []).length; i++) {
                    if (trim(when.values[i])) {
                        bits.push(trim(when.values[i]));
                    }
                }
            }
            if (!bits.length) {
                return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.portalKicker', name);
            }
            return AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.portalKickerValues', name, bits.join(', '));
        }

        function projectQueryMatches(item) {
            var query = trim(projectFieldQuery).toLowerCase();
            if (!query) {
                return true;
            }
            var name = String(item.name || '').toLowerCase();
            var id = String(item.id || '').toLowerCase();
            var project = String(item.project || '').toLowerCase();
            return name.indexOf(query) >= 0 || id.indexOf(query) >= 0 || project.indexOf(query) >= 0;
        }

        function portalChoiceList(when) {
            var out = [];
            var seen = {};
            function add(text) {
                var item = trim(text);
                if (!item || seen[item]) {
                    return;
                }
                seen[item] = true;
                out.push(item);
            }
            var catalog = projectFieldById(when.fieldId);
            var list = catalog && catalog.values ? catalog.values : [];
            var i;
            for (i = 0; i < list.length; i++) {
                add(list[i]);
            }
            var saved = when.values || [];
            for (i = 0; i < saved.length; i++) {
                add(saved[i]);
            }
            return out;
        }

        function fillWhenOptions(select, block, field, index, active) {
            var currentWhen = active || field.when;
            rebuildingWhenOptions = true;
            try {
            while (select.firstChild) {
                select.removeChild(select.firstChild);
            }
            var selectedKey = '';
            if (currentWhen && currentWhen.source === 'portal') {
                selectedKey = 'portal:' + currentWhen.fieldId;
            } else if (currentWhen && currentWhen.fieldId) {
                selectedKey = currentWhen.fieldId;
            }
            var always = document.createElement('option');
            always.value = '';
            always.appendChild(document.createTextNode(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.always')));
            if (!selectedKey) {
                always.selected = true;
            }
            select.appendChild(always);
            if (index > 0) {
                var own = document.createElement('optgroup');
                own.label = AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.ownQuestions');
                var i;
                for (i = 0; i < index; i++) {
                    var earlier = block.fields[i];
                    var option = document.createElement('option');
                    option.value = earlier.id;
                    option.appendChild(document.createTextNode(earlier.label || earlier.id));
                    if (selectedKey === earlier.id) {
                        option.selected = true;
                    }
                    own.appendChild(option);
                }
                select.appendChild(own);
            }
            var catalog = projectFields || [];
            var projectGroup = document.createElement('optgroup');
            projectGroup.label = AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.projectFields');
            var added = {};
            var n;
            for (n = 0; n < catalog.length; n++) {
                if (!projectQueryMatches(catalog[n])) {
                    continue;
                }
                appendProjectOption(projectGroup, catalog[n], selectedKey);
                added[catalog[n].id] = true;
            }
            if (currentWhen && currentWhen.source === 'portal' && currentWhen.fieldId && !added[currentWhen.fieldId]) {
                var current = projectFieldById(currentWhen.fieldId);
                appendProjectOption(projectGroup, current || {
                    id: currentWhen.fieldId,
                    name: currentWhen.fieldName || currentWhen.fieldId,
                    project: ''
                }, selectedKey);
            }
            if (projectGroup.firstChild) {
                select.appendChild(projectGroup);
            }
            } finally {
                rebuildingWhenOptions = false;
            }
        }

        function appendProjectOption(parent, item, selectedKey) {
            var option = document.createElement('option');
            option.value = 'portal:' + item.id;
            var label = item.name || item.id;
            if (item.project) {
                label += ' (' + item.project + ')';
            }
            option.appendChild(document.createTextNode(label));
            if (option.value === selectedKey) {
                option.selected = true;
            }
            parent.appendChild(option);
        }

        function renderWhen(block, field, index) {
            var box = el('div', 'field-group');
            box.appendChild(el('label', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.showIf')));
            var value = el('div', 'sdf-field-value sdf-when-value');
            if (projectFields && projectFields.length) {
                var filter = document.createElement('input');
                filter.type = 'text';
                filter.className = 'text sdf-project-filter';
                filter.setAttribute('data-role', 'project-field-filter');
                filter.setAttribute('autocomplete', 'off');
                filter.setAttribute('placeholder', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.fieldFilter'));
                filter.value = projectFieldQuery;
                value.appendChild(filter);
            }
            var select = document.createElement('select');
            select.className = 'select';
            select.setAttribute('data-role', 'when-field');
            fillWhenOptions(select, block, field, index);
            value.appendChild(select);
            if (projectFields === null) {
                value.appendChild(el('div', 'sdf-when-hint', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.projectFieldsLoading')));
            } else if (!projectFields.length) {
                value.appendChild(el('div', 'sdf-when-hint', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.projectFieldsEmpty')));
            }
            if (field.when && field.when.fieldId) {
                value.appendChild(renderWhenValues(block, field, index, field.when, -1));
            }
            box.appendChild(value);
            if (field.when && field.when.fieldId) {
                var also = field.when.also || [];
                var a;
                if (also.length) {
                    box.appendChild(renderJoin(field));
                }
                for (a = 0; a < also.length; a++) {
                    box.appendChild(renderAlso(block, field, index, a));
                }
                box.appendChild(button('add-also', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.addAlso'), false));
            }
            return box;
        }

        function renderJoin(field) {
            var row = el('div', 'sdf-join');
            var joinCaption = AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.join');
            if (!joinCaption || joinCaption.indexOf('ru.saael.') === 0) {
                joinCaption = '\u0421\u0432\u044f\u0437\u044c \u0443\u0441\u043b\u043e\u0432\u0438\u0439';
            }
            row.appendChild(el('span', 'sdf-also-label', joinCaption));
            row.appendChild(joinButton('and', field.when.join !== 'or'));
            row.appendChild(joinButton('or', field.when.join === 'or'));
            return row;
        }

        function joinButton(join, on) {
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'sdf-join-btn' + (on ? ' sdf-join-on' : '');
            button.setAttribute('data-role', 'when-join');
            button.setAttribute('data-join', join);
            button.appendChild(document.createTextNode(joinWord(join === 'or')));
            return button;
        }

        function renderAlso(block, field, index, alsoIndex) {
            var when = field.when.also[alsoIndex];
            var box = el('div', 'field-group sdf-also');
            var head = el('div', 'sdf-also-head');
            head.appendChild(el('span', 'sdf-also-label', joinWord(field.when.join === 'or')));
            var remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'sdf-option-del';
            remove.setAttribute('data-role', 'remove-also');
            remove.setAttribute('data-also', String(alsoIndex));
            remove.setAttribute('title', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.removeAlso'));
            remove.appendChild(document.createTextNode('\u00d7'));
            head.appendChild(remove);
            box.appendChild(head);
            var select = document.createElement('select');
            select.className = 'select';
            select.setAttribute('data-role', 'when-field');
            select.setAttribute('data-also', String(alsoIndex));
            fillWhenOptions(select, block, field, index, when);
            box.appendChild(select);
            if (when && when.fieldId) {
                box.appendChild(renderWhenValues(block, field, index, when, alsoIndex));
            }
            return box;
        }

        function portalControl(when) {
            var catalog = projectFieldById(when.fieldId);
            if (catalog && catalog.control) {
                return catalog.control;
            }
            return portalChoiceList(when).length ? 'select' : 'text';
        }

        function renderWhenValues(block, field, index, when, alsoIndex) {
            var values = el('div', 'sdf-when-values');
            if (!when) {
                when = field.when;
            }
            if (when.source === 'portal') {
                var portalOptions = portalChoiceList(when);
                var control = portalControl(when);
                if (control === 'radio' && portalOptions.length) {
                    appendPortalRadios(values, block, index, when, portalOptions, alsoIndex);
                } else if ((control === 'select' || control === 'checkboxes' || portalOptions.length) && portalOptions.length) {
                    if (control === 'select') {
                        values.appendChild(el('div', 'sdf-when-hint', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.portalOr')));
                    }
                    appendPortalAny(values, when);
                    appendWhenChecks(values, when, portalOptions);
                } else {
                    values.appendChild(el('span', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.portalFilled')));
                }
                return stampAlso(values, alsoIndex);
            }
            var parent = null;
            var i;
            for (i = 0; i < index; i++) {
                if (block.fields[i].id === when.fieldId) {
                    parent = block.fields[i];
                }
            }
            if (!parent || !isChoice(parent.type)) {
                values.appendChild(el('span', null, AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.whenFilled')));
                return stampAlso(values, alsoIndex);
            }
            appendWhenModes(values, block, index, when, alsoIndex);
            var opts = [];
            var raw = parent.options || [];
            for (i = 0; i < raw.length; i++) {
                if (trim(raw[i])) {
                    opts.push(raw[i]);
                }
            }
            appendWhenChecks(values, when, opts);
            return stampAlso(values, alsoIndex);
        }

        function stampAlso(root, alsoIndex) {
            if (alsoIndex == null || alsoIndex < 0 || !root || !root.querySelectorAll) {
                return root;
            }
            var nodes = root.querySelectorAll('[data-role]');
            var i;
            for (i = 0; i < nodes.length; i++) {
                nodes[i].setAttribute('data-also', String(alsoIndex));
            }
            return root;
        }

        function appendPortalRadios(values, block, index, when, opts, alsoIndex) {
            values.appendChild(portalRadio(block, index, '', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.whenAny'), when._mode === 'any', alsoIndex));
            var i;
            for (i = 0; i < opts.length; i++) {
                var picked = when._mode !== 'any' && contains(when.values, opts[i]);
                values.appendChild(portalRadio(block, index, opts[i], opts[i], picked, alsoIndex));
            }
        }

        function portalRadio(block, index, value, text, checked, alsoIndex) {
            var label = document.createElement('label');
            label.className = 'sdf-inline-check';
            var input = document.createElement('input');
            input.type = 'radio';
            input.name = 'sdf-portal-radio-' + block.id + '-' + index + '-' + (alsoIndex >= 0 ? alsoIndex : 'main');
            input.setAttribute('data-role', 'when-portal-radio');
            input.value = value;
            input.checked = checked;
            label.appendChild(input);
            label.appendChild(document.createTextNode(' ' + text));
            return label;
        }

        function appendPortalAny(values, when) {
            var label = document.createElement('label');
            label.className = 'sdf-inline-check';
            var input = document.createElement('input');
            input.type = 'checkbox';
            input.setAttribute('data-role', 'when-portal-any');
            input.checked = when._mode === 'any';
            label.appendChild(input);
            label.appendChild(document.createTextNode(' ' + AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.whenAny')));
            values.appendChild(label);
        }

        function appendWhenModes(values, block, index, when, alsoIndex) {
            var mode = when._mode === 'selected' || (when.values && when.values.length) ? 'selected' : 'any';
            if (when._mode === 'any') {
                mode = 'any';
            }
            values.appendChild(modeRadio(block, index, 'any', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.whenAny'), mode === 'any', alsoIndex));
            values.appendChild(modeRadio(block, index, 'selected', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.whenSelected'), mode === 'selected', alsoIndex));
        }

        function appendWhenChecks(values, when, opts) {
            var i;
            for (i = 0; i < opts.length; i++) {
                var label = document.createElement('label');
                label.className = 'sdf-inline-check';
                var check = document.createElement('input');
                check.type = 'checkbox';
                check.setAttribute('data-role', 'when-value');
                check.value = opts[i];
                check.checked = contains(when.values, opts[i]);
                label.appendChild(check);
                label.appendChild(document.createTextNode(' ' + opts[i]));
                values.appendChild(label);
            }
        }

        function modeRadio(block, index, value, text, checked, alsoIndex) {
            var label = document.createElement('label');
            label.className = 'sdf-inline-check';
            var input = document.createElement('input');
            input.type = 'radio';
            input.name = 'sdf-when-mode-' + block.id + '-' + index + '-' + (alsoIndex >= 0 ? alsoIndex : 'main');
            input.setAttribute('data-role', 'when-mode');
            input.value = value;
            input.checked = checked;
            label.appendChild(input);
            label.appendChild(document.createTextNode(' ' + text));
            return label;
        }

        function contains(list, value) {
            var i;
            for (i = 0; i < (list || []).length; i++) {
                if (list[i] === value) {
                    return true;
                }
            }
            return false;
        }

        function parentIdsOf(field) {
            var ids = [];
            if (!field) {
                return ids;
            }
            if (field.after && field.after.fieldId) {
                ids.push(field.after.fieldId);
            }
            if (field.when && field.when.fieldId && field.when.source !== 'portal') {
                var i;
                var found = false;
                for (i = 0; i < ids.length; i++) {
                    if (ids[i] === field.when.fieldId) {
                        found = true;
                    }
                }
                if (!found) {
                    ids.push(field.when.fieldId);
                }
            }
            return ids;
        }

        function depthOf(fields, index) {
            return depthFrom(fields, index, {});
        }

        function depthFrom(fields, index, seen) {
            if (seen[index]) {
                return 0;
            }
            seen[index] = true;
            var best = 0;
            var ids = parentIdsOf(fields[index]);
            var n;
            for (n = 0; n < ids.length; n++) {
                var p;
                for (p = 0; p < index; p++) {
                    if (fields[p].id === ids[n]) {
                        var next = depthFrom(fields, p, seen) + 1;
                        if (next > best) {
                            best = next;
                        }
                    }
                }
            }
            return best;
        }

        function isUnder(fields, index, ancestorId) {
            var stack = [index];
            var seen = {};
            while (stack.length) {
                var at = stack.pop();
                if (seen[at]) {
                    continue;
                }
                seen[at] = true;
                var parents = parentIdsOf(fields[at]);
                var n;
                for (n = 0; n < parents.length; n++) {
                    if (parents[n] === ancestorId) {
                        return true;
                    }
                    var p;
                    for (p = 0; p < at; p++) {
                        if (fields[p].id === parents[n]) {
                            stack.push(p);
                        }
                    }
                }
            }
            return false;
        }

        function subtreeEnd(fields, index) {
            var id = fields[index].id;
            var end = index + 1;
            while (end < fields.length && isUnder(fields, end, id)) {
                end++;
            }
            return end;
        }

        function previousSiblingStart(fields, index) {
            var s;
            for (s = index - 1; s >= 0; s--) {
                if (subtreeEnd(fields, s) === index) {
                    return s;
                }
            }
            return -1;
        }

        function idIndex(fields, id) {
            var i;
            for (i = 0; i < fields.length; i++) {
                if (fields[i].id === id) {
                    return i;
                }
            }
            return -1;
        }

        function itemInside(fields, index, root) {
            var guard = 0;
            var current = index;
            while (current >= 0 && guard < fields.length) {
                if (current === root) {
                    return true;
                }
                var among = fields[current].among;
                if (!among || !among.fieldId) {
                    return false;
                }
                var host = idIndex(fields, among.fieldId);
                if (host < 0 || host === current) {
                    return false;
                }
                current = host;
                guard++;
            }
            return false;
        }

        function hostIndexOf(fields, index) {
            var among = fields[index] && fields[index].among;
            if (!among || !among.fieldId) {
                return -1;
            }
            var host = idIndex(fields, among.fieldId);
            if (host < 0 || host === index) {
                return -1;
            }
            var hostField = fields[host];
            if (!hostField || (hostField.type !== 'checkbox' && hostField.type !== 'radio')) {
                return -1;
            }
            if (itemInside(fields, host, index)) {
                return -1;
            }
            if (among.before) {
                return host;
            }
            if (!trim(among.option) || !contains(hostField.options || [], trim(among.option))) {
                return -1;
            }
            return host;
        }

        function placedChildren(fields, hostId, before, option) {
            var out = [];
            var i;
            for (i = 0; i < fields.length; i++) {
                var among = fields[i].among;
                if (!among || among.fieldId !== hostId) {
                    continue;
                }
                if (before) {
                    if (among.before) {
                        out.push(i);
                    }
                } else if (!among.before && trim(among.option) === option) {
                    out.push(i);
                }
            }
            return out;
        }

        function emitField(fields, index, items, seen) {
            if (seen[index]) {
                return;
            }
            seen[index] = true;
            items.push({type: 'field', index: index});
            var field = fields[index];
            if (!field || (field.type !== 'checkbox' && field.type !== 'radio')) {
                return;
            }
            var before = placedChildren(fields, field.id, true, '');
            var c;
            for (c = 0; c < before.length; c++) {
                emitField(fields, before[c], items, seen);
            }
            var options = field.options || [];
            var o;
            for (o = 0; o < options.length; o++) {
                if (!trim(options[o])) {
                    continue;
                }
                var option = trim(options[o]);
                items.push({type: 'row', index: index, optionIndex: o, option: option});
                var after = placedChildren(fields, field.id, false, option);
                for (c = 0; c < after.length; c++) {
                    emitField(fields, after[c], items, seen);
                }
            }
        }

        function layoutFields(fields) {
            var items = [];
            var seen = {};
            var i;
            for (i = 0; i < fields.length; i++) {
                if (hostIndexOf(fields, i) < 0) {
                    emitField(fields, i, items, seen);
                }
            }
            return items;
        }

        function fieldBlockEnd(fields, items, start) {
            var root = items[start].index;
            var end = start + 1;
            while (end < items.length && itemInside(fields, items[end].index, root)) {
                end++;
            }
            return end;
        }

        function fieldStep(fields, index) {
            var items = layoutFields(fields);
            var start = -1;
            var i;
            for (i = 0; i < items.length; i++) {
                if (items[i].type === 'field' && items[i].index === index) {
                    start = i;
                }
            }
            if (start < 0) {
                return {up: false, down: false};
            }
            return {up: start > 0, down: fieldBlockEnd(fields, items, start) < items.length};
        }

        function optionBefore(field, optionIndex) {
            var options = field.options || [];
            var j;
            for (j = optionIndex - 1; j >= 0; j--) {
                if (trim(options[j])) {
                    return trim(options[j]);
                }
            }
            return '';
        }

        function moveArrayBefore(fields, fieldIndex, otherIndex) {
            if (fieldIndex === otherIndex) {
                return fieldIndex;
            }
            var field = fields.splice(fieldIndex, 1)[0];
            var at = otherIndex;
            if (fieldIndex < otherIndex) {
                at = otherIndex - 1;
            }
            fields.splice(at, 0, field);
            return at;
        }

        function moveArrayAfter(fields, fieldIndex, otherIndex) {
            var field = fields.splice(fieldIndex, 1)[0];
            var at = fieldIndex > otherIndex ? otherIndex + 1 : otherIndex;
            if (at < 0) {
                at = 0;
            }
            if (at > fields.length) {
                at = fields.length;
            }
            fields.splice(at, 0, field);
            return at;
        }

        function placeAfterHost(fields, fieldIndex, hostIndex) {
            if (fieldIndex > hostIndex) {
                return fieldIndex;
            }
            var field = fields.splice(fieldIndex, 1)[0];
            fields.splice(hostIndex, 0, field);
            return hostIndex;
        }

        function pullInsideAfter(fields, childIndex) {
            var childId = fields[childIndex].id;
            var moving = [];
            var i;
            for (i = fields.length - 1; i >= 0; i--) {
                if (fields[i].id !== childId && itemInside(fields, i, childIndex)) {
                    moving.unshift(fields.splice(i, 1)[0]);
                    if (i < childIndex) {
                        childIndex--;
                    }
                }
            }
            var at = idIndex(fields, childId);
            for (i = 0; i < moving.length; i++) {
                fields.splice(at + 1 + i, 0, moving[i]);
            }
            return at;
        }

        function placeAmongLink(blockIndex, childIndex, hostIndex, before, option) {
            var fields = config.blocks[blockIndex].fields;
            var host = fields[hostIndex];
            var child = fields[childIndex];
            if (!host || !child || hostIndex === childIndex) {
                return;
            }
            if (host.portalFieldId || child.portalFieldId) {
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.existingAmong')]);
                refresh();
                return;
            }
            if (host.type !== 'checkbox' && host.type !== 'radio') {
                return;
            }
            if (!before && !trim(option)) {
                return;
            }
            if (itemInside(fields, hostIndex, childIndex)) {
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeCycle')]);
                refresh();
                return;
            }
            if (before) {
                child.among = {fieldId: host.id, before: true};
            } else {
                child.among = {fieldId: host.id, option: trim(option), before: false};
            }
            var at = placeAfterHost(fields, childIndex, hostIndex);
            at = pullInsideAfter(fields, at);
            selectedField = {blockIndex: blockIndex, index: at};
            refresh();
        }

        function sameSlot(left, right) {
            if (!left || !right || left.fieldId !== right.fieldId) {
                return false;
            }
            if (!!left.before !== !!right.before) {
                return false;
            }
            return trim(left.option || '') === trim(right.option || '');
        }

        function stepUp(fields, index, prevItem) {
            var field = fields[index];
            if (prevItem.type === 'row') {
                var earlier = optionBefore(fields[prevItem.index], prevItem.optionIndex);
                if (earlier) {
                    field.among = {fieldId: fields[prevItem.index].id, option: earlier, before: false};
                } else {
                    field.among = {fieldId: fields[prevItem.index].id, option: '', before: true};
                }
                return placeAfterHost(fields, index, prevItem.index);
            }
            if (field.among && field.among.fieldId === fields[prevItem.index].id) {
                field.among = null;
            }
            return moveArrayBefore(fields, index, prevItem.index);
        }

        function stepDown(fields, index, nextItem) {
            var field = fields[index];
            if (nextItem.type === 'row') {
                field.among = {fieldId: fields[nextItem.index].id, option: nextItem.option, before: false};
                return placeAfterHost(fields, index, nextItem.index);
            }
            var nextField = fields[nextItem.index];
            if (nextField && (nextField.type === 'checkbox' || nextField.type === 'radio') && !itemInside(fields, nextItem.index, index)) {
                field.among = {fieldId: nextField.id, option: '', before: true};
                return placeAfterHost(fields, index, nextItem.index);
            }
            if (field.among && nextField && sameSlot(field.among, nextField.among)) {
                return moveArrayAfter(fields, index, nextItem.index);
            }
            field.among = null;
            return moveArrayAfter(fields, index, nextItem.index);
        }

        function moveField(blockIndex, index, delta) {
            var fields = config.blocks[blockIndex].fields;
            var items = layoutFields(fields);
            var start = -1;
            var i;
            for (i = 0; i < items.length; i++) {
                if (items[i].type === 'field' && items[i].index === index) {
                    start = i;
                }
            }
            if (start < 0) {
                return;
            }
            var end = fieldBlockEnd(fields, items, start);
            var nextIndex = index;
            if (delta < 0) {
                if (start === 0) {
                    return;
                }
                nextIndex = stepUp(fields, index, items[start - 1]);
            } else {
                if (end >= items.length) {
                    return;
                }
                nextIndex = stepDown(fields, index, items[end]);
            }
            if (selectedField.blockIndex === blockIndex && selectedField.index === index) {
                selectedField = {blockIndex: blockIndex, index: nextIndex};
            }
            refresh();
        }

        function fieldAt(node) {
            while (node && node !== app) {
                if (node.getAttribute && node.getAttribute('data-field-index') != null && (hasClass(node, 'sdf-node') || hasClass(node, 'sdf-card'))) {
                    return {
                        blockIndex: parseInt(node.getAttribute('data-block-index'), 10) || 0,
                        fieldIndex: parseInt(node.getAttribute('data-field-index'), 10) || 0
                    };
                }
                node = node.parentNode;
            }
            return null;
        }

        function optionOf(node) {
            while (node && node !== app) {
                if (node.getAttribute && node.getAttribute('data-role') && node.getAttribute('data-option') != null) {
                    return node.getAttribute('data-option') || '';
                }
                node = node.parentNode;
            }
            return '';
        }

        function insertNestAfter(host, optionIndex, childId) {
            alignNests(host);
            var at = optionIndex + 1;
            if (at < 0) {
                at = 0;
            }
            if (at > host.options.length) {
                at = host.options.length;
            }
            while (at < host.options.length && trim(host.nests[at] || '')) {
                at++;
            }
            host.options.splice(at, 0, '');
            host.nests.splice(at, 0, childId);
        }

        function attachNest(blockIndex, hostIndex, nestIndex, childIndex) {
            var fields = config.blocks[blockIndex].fields;
            var host = fields[hostIndex];
            var child = fields[childIndex];
            var insertAfter = pendingLink && pendingLink.insertAfter != null ? pendingLink.insertAfter : -1;
            pendingLink = null;
            if (!host || !child || hostIndex === childIndex) {
                return;
            }
            if (host.type !== 'checkbox' && host.type !== 'radio') {
                return;
            }
            if (embeds(config.blocks[blockIndex], child.id, host.id) || nestTaken(config.blocks[blockIndex], host.id, insertAfter >= 0 ? -1 : nestIndex, child.id)) {
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeCycle')]);
                refresh();
                return;
            }
            alignNests(host);
            if (insertAfter >= 0) {
                insertNestAfter(host, insertAfter, child.id);
            } else if (nestIndex >= 0 && nestIndex < host.options.length) {
                host.nests[nestIndex] = child.id;
                host.options[nestIndex] = '';
            } else {
                var onlyBlank = true;
                var i;
                for (i = 0; i < host.options.length; i++) {
                    if (trim(host.options[i]) || trim(host.nests[i] || '')) {
                        onlyBlank = false;
                    }
                }
                if (onlyBlank && host.options.length) {
                    host.options[0] = '';
                    host.nests[0] = child.id;
                } else {
                    host.options.push('');
                    host.nests.push(child.id);
                }
            }
            selectedField = {blockIndex: blockIndex, index: hostIndex};
            refresh();
        }

        function connectFields(blockIndex, fromIndex, option, toIndex) {
            if (pendingLink && pendingLink.kind === 'nest') {
                attachNest(blockIndex, fromIndex, pendingLink.nestIndex, toIndex);
                return;
            }
            var fields = config.blocks[blockIndex].fields;
            if (!fields[fromIndex] || !fields[toIndex] || fromIndex === toIndex) {
                return;
            }
            if (fields[toIndex].portalFieldId) {
                pendingLink = null;
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeExternalTarget')]);
                return;
            }
            if (isUnder(fields, fromIndex, fields[toIndex].id)) {
                pendingLink = null;
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeCycle')]);
                return;
            }
            var source = fields[fromIndex];
            var sourceId = source.portalFieldId || source.id;
            var portal = !!source.portalFieldId;
            var keptAlso = fields[toIndex].when && fields[toIndex].when.also ? fields[toIndex].when.also : [];
            if (toIndex < fromIndex) {
                var end = subtreeEnd(fields, toIndex);
                var chunk = fields.splice(toIndex, end - toIndex);
                fromIndex -= chunk.length;
                var insertAt = subtreeEnd(fields, fromIndex);
                var n;
                for (n = 0; n < chunk.length; n++) {
                    fields.splice(insertAt + n, 0, chunk[n]);
                }
                toIndex = insertAt;
            }
            addCondition(fields[toIndex], sourceId, option, keptAlso, portal, source.label);
            pendingLink = null;
            selectedField = {blockIndex: blockIndex, index: toIndex};
            refresh();
        }

        function conditionPiece(sourceId, option, portal, fieldName) {
            var piece = {
                fieldId: sourceId,
                values: option ? [option] : [],
                negate: false,
                _mode: option ? 'selected' : 'any',
                source: portal ? 'portal' : '',
                join: 'and',
                also: []
            };
            if (portal && trim(fieldName)) {
                piece.fieldName = trim(fieldName);
            }
            return piece;
        }

        function mergeCondition(target, option) {
            if (!option) {
                target._mode = 'any';
                target.values = [];
                return;
            }
            target._mode = 'selected';
            var values = target.values || [];
            if (!contains(values, option)) {
                values.push(option);
            }
            target.values = values;
        }

        function addCondition(field, sourceId, option, keptAlso, portal, fieldName) {
            if (!field.when || !field.when.fieldId) {
                field.when = conditionPiece(sourceId, option, portal, fieldName);
                if (keptAlso && keptAlso.length) {
                    field.when.also = keptAlso;
                }
                return;
            }
            if (sameConditionSource(field.when, sourceId, portal)) {
                mergeCondition(field.when, option);
                return;
            }
            var also = field.when.also || [];
            var i;
            for (i = 0; i < also.length; i++) {
                if (sameConditionSource(also[i], sourceId, portal)) {
                    mergeCondition(also[i], option);
                    field.when.also = also;
                    return;
                }
            }
            also.push(conditionPiece(sourceId, option, portal, fieldName));
            field.when.also = also;
            field.when.join = 'or';
        }

        function sameConditionSource(piece, sourceId, portal) {
            if (!piece || piece.fieldId !== sourceId) {
                return false;
            }
            return (piece.source === 'portal') === !!portal;
        }

        function onPortDown(e) {
            var role = roleOf(e.target);
            if (role !== 'link-from' && role !== 'link-among') {
                return;
            }
            if (e.button) {
                return;
            }
            var source = fieldAt(e.target);
            var board = e.target;
            while (board && board !== app && !hasClass(board, 'sdf-board')) {
                board = board.parentNode;
            }
            if (!source || !board) {
                return;
            }
            var portBox = e.target.getBoundingClientRect();
            var start = boardPoint(board, portBox.left + portBox.width / 2, portBox.top + portBox.height / 2);
            var sourceNode = nodeElOf(e.target);
            var accent = '#1d7afc';
            if (sourceNode && sourceNode.style.getPropertyValue('--sdf-accent')) {
                accent = sourceNode.style.getPropertyValue('--sdf-accent');
            }
            dragLink = {
                kind: role === 'link-among' ? 'among' : 'when',
                blockIndex: source.blockIndex,
                fieldIndex: source.fieldIndex,
                option: role === 'link-among' ? '' : optionOf(e.target),
                moved: false,
                drop: null,
                dropReject: '',
                overNode: false,
                color: accent,
                board: board,
                x0: e.clientX,
                y0: e.clientY,
                x: start.x,
                y: start.y
            };
            document.addEventListener('mousemove', onPortMove);
            document.addEventListener('mouseup', onPortUp);
            document.addEventListener('selectstart', preventDragSelect);
        }

        function onPortMove(e) {
            if (!dragLink) {
                return;
            }
            if (Math.abs(e.clientX - dragLink.x0) + Math.abs(e.clientY - dragLink.y0) > 4) {
                if (!dragLink.moved) {
                    clearDragSelection();
                }
                dragLink.moved = true;
            }
            var point = boardPoint(dragLink.board, e.clientX, e.clientY);
            var color = dragLink.kind === 'among' ? dragLink.color : '#4c9aff';
            paintRubber(dragLink.board, dragLink.x, dragLink.y, point.x, point.y, color, false);
            if (dragLink.kind === 'among' && dragLink.moved) {
                markAmongDrop(e.clientX, e.clientY);
            }
        }

        function onPortUp(e) {
            document.removeEventListener('mousemove', onPortMove);
            document.removeEventListener('mouseup', onPortUp);
            document.removeEventListener('selectstart', preventDragSelect);
            clearDragSelection();
            if (!dragLink) {
                return;
            }
            var info = dragLink;
            dragLink = null;
            clearRubber(info.board);
            clearLinkMarks();
            if (!info.moved) {
                return;
            }
            ignoreLinkClickUntil = new Date().getTime() + 400;
            if (info.kind === 'among') {
                if (info.drop && info.drop.mode === 'when') {
                    connectFields(info.blockIndex, info.drop.hostIndex, info.drop.option, info.fieldIndex);
                } else if (info.drop && info.drop.mode === 'among') {
                    placeAmongLink(info.blockIndex, info.fieldIndex, info.drop.hostIndex, info.drop.before, info.drop.option);
                } else if (info.dropReject === 'cycle') {
                    showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.nodeCycle')]);
                    refresh();
                } else if (!info.overNode) {
                    var freed = config.blocks[info.blockIndex] && config.blocks[info.blockIndex].fields[info.fieldIndex];
                    if (freed && freed.among) {
                        freed.among = null;
                        selectedField = {blockIndex: info.blockIndex, index: info.fieldIndex};
                        refresh();
                    }
                }
                return;
            }
            var under = document.elementFromPoint(e.clientX, e.clientY);
            var target = fieldAt(under);
            if (target && target.blockIndex === info.blockIndex && target.fieldIndex !== info.fieldIndex) {
                connectFields(info.blockIndex, info.fieldIndex, info.option, target.fieldIndex);
            }
        }

        function paintRubber(board, x1, y1, x2, y2, color, dashed) {
            var svg = board.querySelector('.sdf-rubber');
            if (!svg) {
                svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                svg.setAttribute('class', 'sdf-rubber');
                board.appendChild(svg);
            }
            svg.setAttribute('width', board.style.width || '0');
            svg.setAttribute('height', board.style.height || '0');
            while (svg.firstChild) {
                svg.removeChild(svg.firstChild);
            }
            var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            var mid = (x1 + x2) / 2;
            path.setAttribute('d', 'M ' + x1 + ' ' + y1 + ' C ' + mid + ' ' + y1 + ', ' + mid + ' ' + y2 + ', ' + x2 + ' ' + y2);
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', color || '#0052cc');
            path.setAttribute('stroke-width', '1.5');
            if (dashed) {
                path.setAttribute('stroke-dasharray', '5 4');
            }
            svg.appendChild(path);
        }

        function nodeElOf(node) {
            while (node && node !== app) {
                if (hasClass(node, 'sdf-node')) {
                    return node;
                }
                node = node.parentNode;
            }
            return null;
        }

        function clearAmongGaps() {
            var nodes = app.getElementsByClassName('sdf-among-gap');
            var copy = [];
            var i;
            for (i = 0; i < nodes.length; i++) {
                copy.push(nodes[i]);
            }
            for (i = 0; i < copy.length; i++) {
                if (copy[i].parentNode) {
                    copy[i].parentNode.removeChild(copy[i]);
                }
            }
        }

        function clearLinkMarks() {
            clearAmongGaps();
            var hot = app.getElementsByClassName('sdf-row-hot');
            var copy = [];
            var i;
            for (i = 0; i < hot.length; i++) {
                copy.push(hot[i]);
            }
            for (i = 0; i < copy.length; i++) {
                copy[i].className = copy[i].className.replace(' sdf-row-hot', '');
            }
        }

        function bodyRows(node) {
            var body = null;
            var kids = node.children;
            var rows = [];
            var i;
            for (i = 0; i < kids.length; i++) {
                if (hasClass(kids[i], 'sdf-node-body')) {
                    body = kids[i];
                }
            }
            if (!body) {
                return rows;
            }
            for (i = 0; i < body.children.length; i++) {
                var child = body.children[i];
                if (hasClass(child, 'sdf-port-row') || hasClass(child, 'sdf-node-among') || hasClass(child, 'sdf-port-empty')) {
                    rows.push(child);
                }
            }
            return rows;
        }

        function optionOfRow(row) {
            if (!row || !hasClass(row, 'sdf-port-row') || !row.querySelector) {
                return '';
            }
            var port = row.querySelector('[data-role="link-from"]');
            if (!port) {
                return '';
            }
            return port.getAttribute('data-option') || '';
        }

        function amongAtGap(rows, index) {
            var option = '';
            var before = true;
            var j;
            for (j = index - 1; j >= 0; j--) {
                var text = optionOfRow(rows[j]);
                if (text) {
                    option = text;
                    before = false;
                    break;
                }
            }
            return {before: before, option: option};
        }

        function linkHitAt(node, clientY) {
            var rows = bodyRows(node);
            var box = node.getBoundingClientRect();
            var edge = 8;
            var i;
            if (!rows.length) {
                return {mode: 'among', before: true, option: '', y: 40};
            }
            for (i = 0; i < rows.length; i++) {
                var rect = rows[i].getBoundingClientRect();
                if (clientY < rect.top + edge) {
                    var gap = amongAtGap(rows, i);
                    gap.mode = 'among';
                    gap.y = rect.top - box.top;
                    return gap;
                }
                if (clientY <= rect.bottom - edge) {
                    if (hasClass(rows[i], 'sdf-port-row')) {
                        return {mode: 'when', option: optionOfRow(rows[i]), row: rows[i], y: 0};
                    }
                    var inside = amongAtGap(rows, i);
                    inside.mode = 'among';
                    inside.y = rect.top - box.top;
                    return inside;
                }
            }
            var last = rows[rows.length - 1].getBoundingClientRect();
            var after = amongAtGap(rows, rows.length);
            after.mode = 'among';
            after.y = last.bottom - box.top;
            return after;
        }

        function markAmongDrop(clientX, clientY) {
            clearLinkMarks();
            dragLink.drop = null;
            dragLink.dropReject = '';
            dragLink.overNode = false;
            var node = nodeElOf(document.elementFromPoint(clientX, clientY));
            if (!node) {
                return;
            }
            dragLink.overNode = true;
            var host = fieldAt(node);
            if (!host || host.blockIndex !== dragLink.blockIndex || host.fieldIndex === dragLink.fieldIndex) {
                return;
            }
            var fields = config.blocks[host.blockIndex].fields;
            var hostField = fields[host.fieldIndex];
            if (!hostField) {
                return;
            }
            if (itemInside(fields, host.fieldIndex, dragLink.fieldIndex)) {
                dragLink.dropReject = 'cycle';
                return;
            }
            var hit = linkHitAt(node, clientY);
            if (hit.mode === 'when') {
                if (hit.row && hit.row.className.indexOf('sdf-row-hot') < 0) {
                    hit.row.className += ' sdf-row-hot';
                }
                dragLink.drop = {
                    mode: 'when',
                    hostIndex: host.fieldIndex,
                    option: hit.option || '',
                    before: false
                };
                return;
            }
            if (hostField.type !== 'checkbox' && hostField.type !== 'radio') {
                return;
            }
            if (!hit.before && !trim(hit.option)) {
                return;
            }
            var gap = el('div', 'sdf-among-gap');
            gap.style.top = hit.y + 'px';
            node.appendChild(gap);
            dragLink.drop = {
                mode: 'among',
                hostIndex: host.fieldIndex,
                before: hit.before,
                option: hit.option
            };
        }

        function onQuestionDown(e) {
            if (e.button || roleOf(e.target) !== 'pick-node' || insideEditor(e.target)) {
                return;
            }
            var tag = e.target.tagName ? e.target.tagName.toLowerCase() : '';
            if (tag === 'button' || tag === 'input' || tag === 'select') {
                return;
            }
            var source = fieldAt(e.target);
            var node = nodeElOf(e.target);
            if (!source || !node) {
                return;
            }
            var board = node.parentNode;
            dragMove = {
                blockIndex: source.blockIndex,
                fieldIndex: source.fieldIndex,
                node: node,
                board: board,
                x0: e.clientX,
                y0: e.clientY,
                originX: parseFloat(node.style.left) || 0,
                originY: parseFloat(node.style.top) || 0,
                moved: false
            };
            document.addEventListener('mousemove', onQuestionMove);
            document.addEventListener('mouseup', onQuestionUp);
            document.addEventListener('selectstart', preventDragSelect);
        }

        function preventDragSelect(e) {
            if (e.preventDefault) {
                e.preventDefault();
            }
        }

        function clearDragSelection() {
            if (window.getSelection && window.getSelection()) {
                var selection = window.getSelection();
                if (selection.removeAllRanges) {
                    selection.removeAllRanges();
                }
            }
        }

        function onQuestionMove(e) {
            if (!dragMove) {
                return;
            }
            if (!dragMove.moved && Math.abs(e.clientX - dragMove.x0) + Math.abs(e.clientY - dragMove.y0) > 6) {
                dragMove.moved = true;
                ensureCanvasPositions(config.blocks[dragMove.blockIndex]);
                clearDragSelection();
            }
            if (!dragMove.moved) {
                return;
            }
            var zoom = boardZoom(dragMove.board);
            var x = dragMove.originX + (e.clientX - dragMove.x0) / zoom;
            var y = dragMove.originY + (e.clientY - dragMove.y0) / zoom;
            if (x < 28) {
                x = 28;
            }
            if (y < 8) {
                y = 8;
            }
            var moving = config.blocks[dragMove.blockIndex] && config.blocks[dragMove.blockIndex].fields[dragMove.fieldIndex];
            if (moving) {
                moving.x = Math.round(x);
                moving.y = Math.round(y);
                x = moving.x;
                y = moving.y;
            }
            dragMove.node.style.left = x + 'px';
            dragMove.node.style.top = y + 'px';
            dragMove.x = x;
            dragMove.y = y;
            repaintEdges(dragMove.board, dragMove.blockIndex);
        }

        function repaintEdges(board, blockIndex) {
            var block = config.blocks[blockIndex];
            if (!board || !block) {
                return;
            }
            var laid = layoutNodes(block, blockIndex);
            var maxX = 200;
            var maxY = 80;
            var i;
            for (i = 0; i < laid.length; i++) {
                if (laid[i].x + NODE_W + 40 > maxX) {
                    maxX = laid[i].x + NODE_W + 40;
                }
                if (laid[i].y + laid[i].h + 16 > maxY) {
                    maxY = laid[i].y + laid[i].h + 16;
                }
            }
            if (maxY < 200) {
                maxY = 200;
            }
            paintBoardSize(board, maxX, maxY, boardZoom(board));
            var svg = edgeSvg(block, blockIndex, laid, maxX, maxY);
            var old = board.querySelector('.sdf-edges');
            if (old) {
                board.replaceChild(svg, old);
            } else {
                board.insertBefore(svg, board.firstChild);
            }
        }

        function onQuestionUp(e) {
            document.removeEventListener('mousemove', onQuestionMove);
            document.removeEventListener('mouseup', onQuestionUp);
            document.removeEventListener('selectstart', preventDragSelect);
            clearDragSelection();
            if (!dragMove) {
                return;
            }
            var info = dragMove;
            dragMove = null;
            if (!info.moved) {
                return;
            }
            ignorePickUntil = new Date().getTime() + 400;
            var field = config.blocks[info.blockIndex] && config.blocks[info.blockIndex].fields[info.fieldIndex];
            if (!field) {
                return;
            }
            field.x = Math.round(info.x);
            field.y = Math.round(info.y);
            refresh();
        }

        function ensureCanvasPositions(block) {
            if (!block) {
                return;
            }
            var laid = layoutNodes(block, 0);
            var i;
            for (i = 0; i < laid.length; i++) {
                var field = block.fields[laid[i].index];
                if (canvasCoord(field.x) == null || canvasCoord(field.y) == null) {
                    field.x = laid[i].x;
                    field.y = laid[i].y;
                }
            }
        }

        function parkNewField(block, field) {
            var bottom = 8;
            var any = false;
            var i;
            for (i = 0; i < block.fields.length; i++) {
                var other = block.fields[i];
                if (other === field || canvasCoord(other.x) == null || canvasCoord(other.y) == null) {
                    continue;
                }
                any = true;
                var y = other.y + nodeBoxHeight(block, other) + 16;
                if (y > bottom) {
                    bottom = y;
                }
            }
            if (any) {
                field.x = 40;
                field.y = bottom;
            }
        }

        function growBoard(board, x, y, height) {
            if (!board) {
                return;
            }
            var needX = x + NODE_W + 40;
            var needY = y + height + 16;
            var width = parseFloat(board.style.width) || 0;
            var boardHeight = parseFloat(board.style.height) || 0;
            if (needX > width) {
                board.style.width = needX + 'px';
            }
            if (needY > boardHeight) {
                board.style.height = needY + 'px';
            }
        }

        function clearDropMarks() {
            var nodes = app.getElementsByClassName('sdf-node-drop');
            var copy = [];
            var i;
            for (i = 0; i < nodes.length; i++) {
                copy.push(nodes[i]);
            }
            for (i = 0; i < copy.length; i++) {
                copy[i].className = copy[i].className.replace(' sdf-node-drop', '');
            }
        }

        function moveNodeTo(blockIndex, fromIndex, toIndex) {
            var fields = config.blocks[blockIndex].fields;
            if (!fields[fromIndex] || !fields[toIndex] || fromIndex === toIndex) {
                return;
            }
            if (isUnder(fields, toIndex, fields[fromIndex].id)) {
                return;
            }
            var end = subtreeEnd(fields, fromIndex);
            var chunk = fields.splice(fromIndex, end - fromIndex);
            if (toIndex > fromIndex) {
                toIndex -= chunk.length;
            }
            var n;
            for (n = 0; n < chunk.length; n++) {
                fields.splice(toIndex + n, 0, chunk[n]);
            }
            selectedField = {blockIndex: blockIndex, index: toIndex};
            refresh();
        }

        function clearRubber(board) {
            if (!board) {
                return;
            }
            var svg = board.querySelector('.sdf-rubber');
            if (svg && svg.parentNode) {
                svg.parentNode.removeChild(svg);
            }
        }

        function optionRowOf(node) {
            while (node && node !== app) {
                if (hasClass(node, 'sdf-option-row')) {
                    return node;
                }
                node = node.parentNode;
            }
            return null;
        }

        function optionOwner(node) {
            while (node && node !== app) {
                if (node.getAttribute && node.getAttribute('data-field-index') != null && hasClass(node, 'sdf-card')) {
                    return {
                        blockIndex: parseInt(node.getAttribute('data-block-index'), 10) || 0,
                        fieldIndex: parseInt(node.getAttribute('data-field-index'), 10) || 0
                    };
                }
                node = node.parentNode;
            }
            return null;
        }

        function onOptionDragStart(e) {
            if (roleOf(e.target) !== 'option-grip') {
                return;
            }
            var row = optionRowOf(e.target);
            var owner = optionOwner(e.target);
            if (!row || !owner) {
                return;
            }
            dragOption = {
                blockIndex: owner.blockIndex,
                fieldIndex: owner.fieldIndex,
                index: parseInt(row.getAttribute('data-option-index'), 10)
            };
            if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                try {
                    e.dataTransfer.setData('text/plain', String(dragOption.index));
                } catch (err) {
                    /* older browsers reject custom drag data */
                }
            }
        }

        function onOptionDragOver(e) {
            if (!dragOption) {
                return;
            }
            var row = optionRowOf(e.target);
            if (!row) {
                return;
            }
            if (e.preventDefault) {
                e.preventDefault();
            }
            if (e.dataTransfer) {
                e.dataTransfer.dropEffect = 'move';
            }
        }

        function onOptionDrop(e) {
            if (!dragOption) {
                return;
            }
            var row = optionRowOf(e.target);
            var owner = row ? optionOwner(row) : null;
            var from = dragOption;
            dragOption = null;
            if (!row || !owner) {
                return;
            }
            if (e.preventDefault) {
                e.preventDefault();
            }
            if (owner.blockIndex !== from.blockIndex || owner.fieldIndex !== from.fieldIndex) {
                return;
            }
            var to = parseInt(row.getAttribute('data-option-index'), 10);
            moveOption(from.blockIndex, from.fieldIndex, from.index, to);
        }

        function onOptionDragEnd() {
            dragOption = null;
        }

        function moveOption(blockIndex, fieldIndex, from, to) {
            var block = config.blocks[blockIndex];
            var field = block && block.fields[fieldIndex];
            if (!field || !field.options || from === to || isNaN(from) || isNaN(to)) {
                return;
            }
            if (from < 0 || to < 0 || from >= field.options.length || to >= field.options.length) {
                return;
            }
            alignNests(field);
            var item = field.options.splice(from, 1)[0];
            var nestItem = field.nests.splice(from, 1)[0];
            field.options.splice(to, 0, item);
            field.nests.splice(to, 0, nestItem || '');
            refresh();
        }

        function onClick(e) {
            var inMenu = insideMenu(e.target);
            if (!inMenu) {
                closeMenu();
                closePicker();
            }
            var role = roleOf(e.target);
            if (role === 'close-field') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                selectedField = {blockIndex: -1, index: -1};
                refresh();
                return;
            }
            if (role === 'context-add-field') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                closeMenu();
                addField(parseInt(e.target.getAttribute('data-block-index'), 10) || 0, null);
                return;
            }
            if (role === 'context-open-existing') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var opener = e.target;
                while (opener && opener !== app && !(opener.getAttribute && opener.getAttribute('data-role') === 'context-open-existing')) {
                    opener = opener.parentNode;
                }
                var openBlock = parseInt(opener.getAttribute('data-block-index'), 10) || 0;
                openExistingPicker(openBlock);
                return;
            }
            if (role === 'close-picker') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                closePicker();
                return;
            }
            if (role === 'context-add-existing') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var existingButton = e.target;
                while (existingButton && existingButton !== app && !(existingButton.getAttribute && existingButton.getAttribute('data-role') === 'context-add-existing')) {
                    existingButton = existingButton.parentNode;
                }
                var existingBlock = parseInt(existingButton.getAttribute('data-block-index'), 10) || 0;
                var portalId = existingButton.getAttribute('data-portal-id');
                closeMenu();
                closePicker();
                addExistingField(existingBlock, portalId, menuAt);
                return;
            }
            if (role === 'context-field-filter') {
                return;
            }
            if (role === 'node-color') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var colorLoc = locate(e.target);
                if (colorLoc.blockIndex < 0 || colorLoc.fieldIndex < 0) {
                    return;
                }
                var pickedColor = normalizeColor(e.target.getAttribute('data-color'));
                config.blocks[colorLoc.blockIndex].fields[colorLoc.fieldIndex].color = pickedColor;
                sync();
                patchNodeColor(colorLoc.blockIndex, colorLoc.fieldIndex);
                paintSwatches(e.target, pickedColor);
                return;
            }
            if (role === 'zoom-in' || role === 'zoom-out' || role === 'zoom-reset') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var zoomCanvas = canvasNear(e.target);
                if (!zoomCanvas) {
                    return;
                }
                var zoomNow = parseFloat(zoomCanvas.getAttribute('data-zoom')) || 1;
                var zoomNext = 1;
                if (role === 'zoom-in') {
                    zoomNext = zoomNow * 1.1;
                } else if (role === 'zoom-out') {
                    zoomNext = zoomNow / 1.1;
                }
                setCanvasZoom(zoomCanvas, zoomNext, null, null);
                return;
            }
            if (!role) {
                if (new Date().getTime() < ignoreCanvasClickUntil) {
                    return;
                }
                if (!insideFloat(e.target) && insideCanvas(e.target) && selectedField.blockIndex >= 0) {
                    selectedField = {blockIndex: -1, index: -1};
                    refresh();
                }
                return;
            }
            if (role === 'link-nest') {
                if (new Date().getTime() < ignoreLinkClickUntil) {
                    return;
                }
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var nestSource = fieldAt(e.target);
                if (!nestSource) {
                    return;
                }
                var nestIndex = parseInt(e.target.getAttribute('data-nest-index'), 10);
                if (isNaN(nestIndex)) {
                    nestIndex = -1;
                }
                var insertAfter = -1;
                var rawInsert = e.target.getAttribute('data-insert-after');
                if (rawInsert != null && rawInsert !== '') {
                    insertAfter = parseInt(rawInsert, 10);
                    if (isNaN(insertAfter)) {
                        insertAfter = -1;
                    }
                }
                if (nestArmed(nestSource.blockIndex, nestSource.fieldIndex, nestIndex, insertAfter)) {
                    pendingLink = null;
                } else {
                    pendingLink = {
                        kind: 'nest',
                        blockIndex: nestSource.blockIndex,
                        fieldIndex: nestSource.fieldIndex,
                        option: '',
                        nestIndex: nestIndex,
                        insertAfter: insertAfter
                    };
                    selectedField = {blockIndex: nestSource.blockIndex, index: nestSource.fieldIndex};
                }
                refresh();
                return;
            }
            if (role === 'link-from') {
                if (new Date().getTime() < ignoreLinkClickUntil) {
                    return;
                }
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var source = fieldAt(e.target);
                if (!source) {
                    return;
                }
                var option = optionOf(e.target);
                if (pendingLink && pendingLink.blockIndex === source.blockIndex && pendingLink.fieldIndex === source.fieldIndex && pendingLink.option === option) {
                    pendingLink = null;
                } else {
                    pendingLink = {blockIndex: source.blockIndex, fieldIndex: source.fieldIndex, option: option};
                    selectedField = {blockIndex: source.blockIndex, index: source.fieldIndex};
                }
                refresh();
                return;
            }
            if (role === 'pick-block') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var pickedBlock = e.target;
                while (pickedBlock && pickedBlock !== app && !(pickedBlock.getAttribute && pickedBlock.getAttribute('data-value'))) {
                    pickedBlock = pickedBlock.parentNode;
                }
                if (!pickedBlock || !pickedBlock.getAttribute) {
                    return;
                }
                selectedBlockId = pickedBlock.getAttribute('data-value') || '';
                var pickedIndex = -1;
                var bi;
                for (bi = 0; bi < config.blocks.length; bi++) {
                    if (config.blocks[bi].id === selectedBlockId) {
                        pickedIndex = bi;
                    }
                }
                selectedField = {blockIndex: pickedIndex, index: 0};
                refresh();
                return;
            }
            if (role === 'current-type') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var holder = e.target;
                while (holder && holder !== app && !(holder.getAttribute && holder.getAttribute('data-value'))) {
                    holder = holder.parentNode;
                }
                if (!holder || !holder.getAttribute) {
                    return;
                }
                selectedType = parseInt(holder.getAttribute('data-value'), 10) || 0;
                typePicked = true;
                refresh();
                return;
            }
            if (role === 'unlink-nest') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var nestHostNode = e.target;
                while (nestHostNode && nestHostNode !== app && !(nestHostNode.getAttribute && nestHostNode.getAttribute('data-field-index') != null)) {
                    nestHostNode = nestHostNode.parentNode;
                }
                if (!nestHostNode) {
                    return;
                }
                var nestBlock = parseInt(nestHostNode.getAttribute('data-block-index'), 10) || 0;
                var nestField = parseInt(nestHostNode.getAttribute('data-field-index'), 10) || 0;
                var nestAt = parseInt(nestHostNode.getAttribute('data-nest-index'), 10);
                var nestOwner = config.blocks[nestBlock] && config.blocks[nestBlock].fields[nestField];
                if (nestOwner && !isNaN(nestAt)) {
                    alignNests(nestOwner);
                    if (nestAt >= 0 && nestAt < nestOwner.nests.length) {
                        nestOwner.nests[nestAt] = '';
                        if (!trim(nestOwner.options[nestAt]) && nestOwner.options.length > 1) {
                            nestOwner.options.splice(nestAt, 1);
                            nestOwner.nests.splice(nestAt, 1);
                        }
                    }
                    selectedField = {blockIndex: nestBlock, index: nestField};
                    refresh();
                }
                return;
            }
            if (role === 'link-among') {
                return;
            }
            if (role === 'unlink' || role === 'unlink-field') {
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var linked = e.target;
                while (linked && linked !== app && !(linked.getAttribute && linked.getAttribute('data-field-index') != null)) {
                    linked = linked.parentNode;
                }
                if (!linked) {
                    return;
                }
                var linkBlock = parseInt(linked.getAttribute('data-block-index'), 10) || 0;
                var linkField = parseInt(linked.getAttribute('data-field-index'), 10) || 0;
                if (config.blocks[linkBlock] && config.blocks[linkBlock].fields[linkField]) {
                    var linkedField = config.blocks[linkBlock].fields[linkField];
                    var linkKind = linked.getAttribute('data-kind');
                    var linkAlso = linked.getAttribute('data-also');
                    if (linkKind === 'after') {
                        linkedField.after = null;
                    } else if (linkKind === 'also' && linkAlso != null && linkedField.when && linkedField.when.also) {
                        linkedField.when.also.splice(parseInt(linkAlso, 10), 1);
                        if (!linkedField.when.also.length) {
                            linkedField.when.also = [];
                            if (linkedField.when.join === 'or') {
                                linkedField.when.join = 'and';
                            }
                        }
                    } else if (linkedField.when && linkedField.when.also && linkedField.when.also.length) {
                        var promoted = linkedField.when.also.shift();
                        promoted.also = linkedField.when.also;
                        promoted.join = linkedField.when.join === 'or' && promoted.also.length ? 'or' : 'and';
                        linkedField.when = promoted;
                    } else {
                        linkedField.when = null;
                        if (linkKind !== 'when') {
                            linkedField.after = null;
                        }
                    }
                    selectedField = {blockIndex: linkBlock, index: linkField};
                    refresh();
                }
                return;
            }
            if (role === 'pick-node') {
                if (insideEditor(e.target) || new Date().getTime() < ignorePickUntil) {
                    return;
                }
                if (e.preventDefault) {
                    e.preventDefault();
                }
                var picked = fieldAt(e.target);
                if (!picked) {
                    return;
                }
                if (pendingLink && pendingLink.blockIndex === picked.blockIndex && pendingLink.fieldIndex !== picked.fieldIndex) {
                    connectFields(picked.blockIndex, pendingLink.fieldIndex, pendingLink.option, picked.fieldIndex);
                    return;
                }
                pendingLink = null;
                selectedField = {blockIndex: picked.blockIndex, index: picked.fieldIndex};
                refresh();
                return;
            }
            if (role === 'add-block') {
                addBlock();
                return;
            }
            if (role === 'open-type') {
                openTypedId();
                return;
            }
            if (role === 'save') {
                save();
                return;
            }
            if (role === 'reload') {
                reload();
                return;
            }
            if (role === 'example') {
                loadExample();
                return;
            }
            if (role === 'apply-json') {
                applyJson();
                return;
            }
            if (role === 'validate') {
                validateOnly();
                return;
            }
            if (role === 'format') {
                sync();
                return;
            }
            var loc = locate(e.target);
            if (loc.blockIndex < 0) {
                return;
            }
            if (role === 'remove-block') {
                config.blocks.splice(loc.blockIndex, 1);
                refresh();
            } else if (role === 'add-field') {
                addField(loc.blockIndex, null);
            } else if (role === 'block-up') {
                moveBlock(loc.blockIndex, -1);
            } else if (role === 'block-down') {
                moveBlock(loc.blockIndex, 1);
            } else if (loc.fieldIndex < 0) {
                return;
            } else if (role === 'add-from-answer') {
                addField(loc.blockIndex, loc.fieldIndex, optionOf(e.target));
            } else if (role === 'when-join') {
                var joinHost = config.blocks[loc.blockIndex].fields[loc.fieldIndex];
                if (joinHost && joinHost.when) {
                    joinHost.when.join = e.target.getAttribute('data-join') === 'or' ? 'or' : 'and';
                    refresh();
                }
            } else if (role === 'add-also') {
                var host = config.blocks[loc.blockIndex].fields[loc.fieldIndex];
                if (!host || !host.when) {
                    return;
                }
                if (!host.when.also) {
                    host.when.also = [];
                }
                host.when.also.push({fieldId: '', values: [], negate: false, _mode: 'any', source: '', also: []});
                refresh();
            } else if (role === 'clear-among') {
                clearAmong(loc.blockIndex, parseInt(e.target.getAttribute('data-among-index'), 10));
            } else if (role === 'remove-also') {
                var alsoIndex = parseInt(e.target.getAttribute('data-also'), 10);
                var alsoHost = config.blocks[loc.blockIndex].fields[loc.fieldIndex];
                if (alsoHost && alsoHost.when && alsoHost.when.also && alsoIndex >= 0) {
                    alsoHost.when.also.splice(alsoIndex, 1);
                    refresh();
                }
            } else if (role === 'add-child') {
                addField(loc.blockIndex, loc.fieldIndex);
            } else if (role === 'remove') {
                removeField(loc.blockIndex, loc.fieldIndex);
            } else if (role === 'add-option') {
                var field = config.blocks[loc.blockIndex].fields[loc.fieldIndex];
                alignNests(field);
                field.options.push('');
                field.nests.push('');
                refresh();
                focusOption(loc.blockIndex, loc.fieldIndex, field.options.length - 1);
            } else if (role === 'add-link') {
                var linkField = config.blocks[loc.blockIndex].fields[loc.fieldIndex];
                if (!linkField.links) {
                    linkField.links = [];
                }
                linkField.links.push({text: '', href: ''});
                refresh();
                focusLink(loc.blockIndex, loc.fieldIndex, linkField.links.length - 1);
            } else if (role === 'remove-link') {
                var removedLink = parseInt(e.target.getAttribute('data-link-index'), 10);
                var linkHost = config.blocks[loc.blockIndex].fields[loc.fieldIndex];
                if (linkHost && linkHost.links && removedLink >= 0 && removedLink < linkHost.links.length) {
                    linkHost.links.splice(removedLink, 1);
                    refresh();
                }
            } else if (role === 'remove-option') {
                var optIndex = parseInt(e.target.getAttribute('data-option-index'), 10);
                var target = config.blocks[loc.blockIndex].fields[loc.fieldIndex];
                alignNests(target);
                var removed = target.options.splice(optIndex, 1)[0];
                if (optIndex >= 0 && optIndex < target.nests.length) {
                    target.nests.splice(optIndex, 1);
                }
                renameOption(config.blocks[loc.blockIndex], target.id, removed, '');
                refresh();
            }
        }

        function onInput(e) {
            var role = roleOf(e.target);
            if (role === 'context-field-filter') {
                filterContextMenu(e.target.value);
                return;
            }
            var loc = locate(e.target);
            if (loc.blockIndex < 0) {
                return;
            }
            var block = config.blocks[loc.blockIndex];
            if (role === 'project-field-filter' && loc.fieldIndex >= 0) {
                projectFieldQuery = e.target.value;
                var holder = e.target.parentNode;
                var whenSelect = holder ? holder.querySelector('select[data-role="when-field"]') : null;
                if (whenSelect) {
                    fillWhenOptions(whenSelect, block, block.fields[loc.fieldIndex], loc.fieldIndex);
                }
                return;
            }
            if (role === 'block-title') {
                block.title = e.target.value;
                sync();
                renderPreview();
            } else if (role === 'place-after') {
                block.placeAfter = e.target.value;
                sync();
            } else if (role === 'label' && loc.fieldIndex >= 0) {
                block.fields[loc.fieldIndex].label = e.target.value;
                // The question box stays in the page. Rebuilding it here removed the
                // focused input, and the browser then left the new box without a caret.
                sync();
                patchQuestionTitle(loc.blockIndex, loc.fieldIndex);
                patchIssueName(loc.blockIndex, loc.fieldIndex);
                renderPreview();
            } else if (role === 'help' && loc.fieldIndex >= 0) {
                block.fields[loc.fieldIndex].help = e.target.value;
                sync();
                renderPreview();
            } else if (role === 'issue-name' && loc.fieldIndex >= 0) {
                applyIssueName(block.fields[loc.fieldIndex], e.target.value);
                sync();
            } else if (role === 'option' && loc.fieldIndex >= 0) {
                var optIndex = parseInt(e.target.getAttribute('data-option-index'), 10);
                var field = block.fields[loc.fieldIndex];
                if (!field || !field.options || isNaN(optIndex) || optIndex < 0 || optIndex >= field.options.length) {
                    return;
                }
                var old = field.options[optIndex];
                field.options[optIndex] = e.target.value;
                renameOption(block, field.id, old, e.target.value);
                var optionRow = e.target.parentNode;
                if (optionRow && optionRow.getElementsByTagName) {
                    var optionButtons = optionRow.getElementsByTagName('button');
                    var optionButton;
                    for (optionButton = 0; optionButton < optionButtons.length; optionButton++) {
                        var optionRole = optionButtons[optionButton].getAttribute('data-role');
                        if (optionRole === 'add-from-answer') {
                            optionButtons[optionButton].setAttribute('data-option', e.target.value);
                            optionButtons[optionButton].disabled = !trim(e.target.value);
                        }
                    }
                }
                sync();
                replaceCanvas(loc.blockIndex);
                replaceDefaults(loc.blockIndex, loc.fieldIndex);
                renderPreview();
            } else if ((role === 'link-text' || role === 'link-href') && loc.fieldIndex >= 0) {
                var linkIndex = parseInt(e.target.getAttribute('data-link-index'), 10);
                var linkHost = block.fields[loc.fieldIndex];
                if (!linkHost || !linkHost.links || isNaN(linkIndex) || linkIndex < 0 || linkIndex >= linkHost.links.length) {
                    return;
                }
                if (role === 'link-text') {
                    linkHost.links[linkIndex].text = e.target.value;
                } else {
                    linkHost.links[linkIndex].href = e.target.value;
                }
                sync();
                replaceCanvas(loc.blockIndex);
                renderPreview();
            } else if (role === 'blank-label' && loc.fieldIndex >= 0) {
                block.fields[loc.fieldIndex].blankLabel = e.target.value;
                sync();
                renderPreview();
            } else if (role === 'default-text' && loc.fieldIndex >= 0) {
                block.fields[loc.fieldIndex].defaults = trim(e.target.value) ? [e.target.value] : [];
                sync();
                renderPreview();
            } else if (role === 'node-color-picker' && loc.fieldIndex >= 0) {
                var picked = normalizeColor(e.target.value);
                block.fields[loc.fieldIndex].color = picked;
                sync();
                patchNodeColor(loc.blockIndex, loc.fieldIndex);
                paintSwatches(e.target, picked);
            }
        }

        function onChange(e) {
            var role = roleOf(e.target);
            if (role === 'current-project') {
                selectedProject = e.target.value;
                projectChosen = true;
                var choices = typesInProject();
                var next = 0;
                var n;
                for (n = 0; n < choices.length; n++) {
                    if (choices[n].project === selectedProject && countForType(choices[n].id)) {
                        next = choices[n].id;
                        break;
                    }
                }
                if (!next) {
                    for (n = 0; n < choices.length; n++) {
                        if (choices[n].project === selectedProject) {
                            next = choices[n].id;
                            break;
                        }
                    }
                }
                selectedType = next;
                typePicked = true;
                selectedField = {blockIndex: -1, index: 0};
                refresh();
                return;
            }
            var loc = locate(e.target);
            if (loc.blockIndex < 0) {
                return;
            }
            var block = config.blocks[loc.blockIndex];
            if (role === 'block-clear') {
                block.clearOnHide = e.target.checked;
                sync();
                renderPreview();
                return;
            }
            if (role === 'priority' && loc.fieldIndex >= 0) {
                applyPriority(loc.blockIndex, loc.fieldIndex, e.target.value);
                return;
            }
            if (role === 'block-type') {
                var typeId = parseInt(e.target.value, 10) || 0;
                block.requestTypeIds = typeId > 0 ? [typeId] : [];
                if (typeId > 0 && typeId !== Number(selectedType)) {
                    showMessage('success', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.moved')]);
                }
                sync();
                refresh();
                return;
            }
            if (role === 'place') {
                block.place = e.target.value === 'start' || e.target.value === 'after' ? e.target.value : 'end';
                if (block.place !== 'after') {
                    block.anchorFieldId = '';
                    block.placeAfter = '';
                    block.anchorValues = [];
                }
                refresh();
                return;
            }
            if (role === 'anchor-field') {
                var raw = e.target.value || '';
                if (!raw) {
                    block.anchorFieldId = '';
                    block.placeAfter = '';
                } else if (raw.indexOf('label:') === 0) {
                    block.anchorFieldId = '';
                    block.placeAfter = raw.substring(6);
                } else {
                    var bound = portalFieldById(raw);
                    block.anchorFieldId = raw;
                    block.placeAfter = bound ? bound.name : block.placeAfter;
                }
                block.anchorValues = [];
                block.place = 'after';
                sync();
                refresh();
                return;
            }
            if (role === 'anchor-value') {
                var values = [];
                var kept = block.anchorValues || [];
                var v;
                for (v = 0; v < kept.length; v++) {
                    if (kept[v] !== e.target.value) {
                        values.push(kept[v]);
                    }
                }
                if (e.target.checked) {
                    values.push(e.target.value);
                }
                block.anchorValues = values;
                sync();
                return;
            }
            if (loc.fieldIndex < 0) {
                return;
            }
            var field = block.fields[loc.fieldIndex];
            if (role === 'issue-name') {
                if (!trim(field.issueName)) {
                    e.target.value = automaticIssueName(field);
                }
                return;
            }
            if (role === 'field-required') {
                field.required = !!e.target.checked;
                sync();
                patchQuestionTitle(loc.blockIndex, loc.fieldIndex);
                renderPreview();
                return;
            }
            if (role === 'option-kind' && loc.fieldIndex >= 0) {
                var kindIndex = parseInt(e.target.getAttribute('data-option-index'), 10);
                var kindField = block.fields[loc.fieldIndex];
                if (!kindField || !kindField.options || isNaN(kindIndex) || kindIndex < 0 || kindIndex >= kindField.options.length) {
                    return;
                }
                alignNests(kindField);
                if (e.target.value === 'field') {
                    var pick = firstNestCandidate(block, kindField, kindIndex);
                    if (!pick) {
                        e.target.value = 'answer';
                        return;
                    }
                    kindField.nests[kindIndex] = pick;
                    kindField.options[kindIndex] = '';
                } else {
                    kindField.nests[kindIndex] = '';
                }
                refresh();
                return;
            }
            if (role === 'option-nest' && loc.fieldIndex >= 0) {
                var nestIndex = parseInt(e.target.getAttribute('data-option-index'), 10);
                var nestField = block.fields[loc.fieldIndex];
                if (!nestField || isNaN(nestIndex) || nestIndex < 0) {
                    return;
                }
                alignNests(nestField);
                nestField.nests[nestIndex] = e.target.value || '';
                if (nestField.nests[nestIndex]) {
                    nestField.options[nestIndex] = '';
                }
                refresh();
                return;
            }
            if (role === 'place-mode') {
                if (e.target.value === 'separate') {
                    field.after = null;
                } else {
                    var spots = placeSpots(block, loc.fieldIndex);
                    if (!spots.length) {
                        return;
                    }
                    field.after = {fieldId: spots[0].fieldId, option: spots[0].option};
                }
                refresh();
                return;
            }
            if (role === 'place-spot') {
                var parts = String(e.target.value || '').split('\u0001');
                if (parts.length < 2 || !parts[0] || !parts[1]) {
                    return;
                }
                field.after = {fieldId: parts[0], option: parts.slice(1).join('\u0001')};
                refresh();
                return;
            }
            if (role === 'type') {
                field.type = e.target.value;
                if (isChoice(field.type)) {
                    if (!field.options || !field.options.length) {
                        field.options = [''];
                    }
                } else {
                    field.options = [];
                    field.nests = [];
                    relaxDependents(block, field.id);
                }
                if (field.type === 'url') {
                    if (!field.links || !field.links.length) {
                        field.links = [{text: '', href: ''}];
                    }
                } else {
                    field.links = [];
                }
                if (field.type !== 'checkbox' && field.type !== 'radio') {
                    field.nests = [];
                    var placed;
                    for (placed = 0; placed < block.fields.length; placed++) {
                        if (block.fields[placed].among && block.fields[placed].among.fieldId === field.id) {
                            block.fields[placed].among = null;
                        }
                    }
                }
                refresh();
            } else if (role === 'hide-blank') {
                field.hideBlank = !!e.target.checked;
                refresh();
            } else if (role === 'default-choice') {
                var chosen = [];
                var kept = field.defaults || [];
                var n;
                for (n = 0; n < kept.length; n++) {
                    if (kept[n] !== e.target.value) {
                        chosen.push(kept[n]);
                    }
                }
                if (e.target.checked) {
                    if (e.target.type === 'radio') {
                        chosen = e.target.value ? [e.target.value] : [];
                    } else {
                        chosen.push(e.target.value);
                    }
                }
                field.defaults = chosen;
                sync();
                renderPreview();
            } else if (role === 'when-field') {
                if (rebuildingWhenOptions) {
                    return;
                }
                var chosen = e.target.value || '';
                var nextWhen = null;
                if (chosen && chosen.indexOf('portal:') === 0) {
                    var portalId = chosen.substring('portal:'.length);
                    var catalog = projectFieldById(portalId);
                    var previous = activeWhen(field, e.target);
                    var knownName = catalog && catalog.name ? catalog.name : '';
                    if (!knownName && previous && previous.fieldId === portalId && previous.fieldName) {
                        knownName = previous.fieldName;
                    }
                    var optionCount = catalog && catalog.values ? catalog.values.length : 0;
                    var choice = catalog && (catalog.control === 'select' || catalog.control === 'checkboxes' || catalog.control === 'radio');
                    nextWhen = {
                        fieldId: portalId,
                        fieldName: knownName,
                        source: 'portal',
                        values: [],
                        negate: false,
                        _mode: (choice && optionCount) || optionCount ? 'selected' : 'any',
                        also: []
                    };
                } else if (chosen) {
                    nextWhen = {fieldId: chosen, values: [], negate: false, _mode: 'any', source: '', also: []};
                }
                assignWhen(field, e.target, nextWhen);
                refresh();
            } else if (role === 'when-portal-radio') {
                var radioWhen = activeWhen(field, e.target);
                if (!radioWhen) {
                    return;
                }
                if (!e.target.value) {
                    radioWhen._mode = 'any';
                    radioWhen.values = [];
                } else {
                    radioWhen._mode = 'selected';
                    radioWhen.values = [e.target.value];
                }
                sync();
                renderPreview();
            } else if (role === 'when-portal-any') {
                var anyWhen = activeWhen(field, e.target);
                if (!anyWhen) {
                    return;
                }
                if (e.target.checked) {
                    anyWhen._mode = 'any';
                    anyWhen.values = [];
                } else {
                    anyWhen._mode = 'selected';
                }
                refresh();
            } else if (role === 'when-mode') {
                var modeWhen = activeWhen(field, e.target);
                if (!modeWhen) {
                    return;
                }
                modeWhen._mode = e.target.value === 'selected' ? 'selected' : 'any';
                if (modeWhen._mode === 'any') {
                    modeWhen.values = [];
                }
                sync();
                renderPreview();
            } else if (role === 'when-value') {
                var valueWhen = activeWhen(field, e.target);
                if (!valueWhen) {
                    return;
                }
                var next = [];
                var i;
                for (i = 0; i < (valueWhen.values || []).length; i++) {
                    if (valueWhen.values[i] !== e.target.value) {
                        next.push(valueWhen.values[i]);
                    }
                }
                if (e.target.checked) {
                    next.push(e.target.value);
                }
                valueWhen.values = next;
                valueWhen._mode = 'selected';
                if (valueWhen.source === 'portal') {
                    refresh();
                } else {
                    sync();
                    renderPreview();
                }
            }
        }

        function activeWhen(field, node) {
            if (!field || !field.when) {
                return null;
            }
            var mark = node && node.getAttribute ? node.getAttribute('data-also') : null;
            if (mark == null || mark === '') {
                return field.when;
            }
            var index = parseInt(mark, 10);
            if (!field.when.also || !field.when.also[index]) {
                return null;
            }
            return field.when.also[index];
        }

        function assignWhen(field, node, nextWhen) {
            var mark = node && node.getAttribute ? node.getAttribute('data-also') : null;
            if (mark == null || mark === '') {
                var kept = field.when && field.when.also ? field.when.also : [];
                field.when = nextWhen;
                if (field.when && kept.length) {
                    field.when.also = kept;
                }
                return;
            }
            if (!field.when) {
                return;
            }
            if (!field.when.also) {
                field.when.also = [];
            }
            var index = parseInt(mark, 10);
            if (!nextWhen || !nextWhen.fieldId) {
                field.when.also.splice(index, 1);
                return;
            }
            field.when.also[index] = nextWhen;
        }

        function openTypedId() {
            var input = document.querySelector('#sdf-type-nav input[data-role="type-manual"]');
            var raw = input ? trim(input.value) : '';
            if (!/^[1-9]\d*$/.test(raw)) {
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.needTypes')]);
                return;
            }
            selectedType = parseInt(raw, 10);
            typePicked = true;
            refresh();
        }

        function renameOption(block, fieldId, oldValue, newValue) {
            if (oldValue === newValue) {
                return;
            }
            var i;
            for (i = 0; i < block.fields.length; i++) {
                var field = block.fields[i];
                if (field.id === fieldId) {
                    field.defaults = renameList(field.defaults, oldValue, newValue);
                }
                var when = field.when;
                if (when && when.fieldId === fieldId) {
                    when.values = renameList(when.values, oldValue, newValue);
                }
                if (field.after && field.after.fieldId === fieldId && field.after.option === oldValue) {
                    if (newValue) {
                        field.after.option = newValue;
                    } else {
                        field.after = null;
                    }
                }
                if (field.among && field.among.fieldId === fieldId && !field.among.before && field.among.option === oldValue) {
                    if (newValue) {
                        field.among.option = newValue;
                    } else {
                        field.among = null;
                    }
                }
            }
        }

        function renameList(list, oldValue, newValue) {
            var next = [];
            var source = list || [];
            var v;
            for (v = 0; v < source.length; v++) {
                if (source[v] === oldValue) {
                    if (newValue) {
                        next.push(newValue);
                    }
                } else {
                    next.push(source[v]);
                }
            }
            return next;
        }

        function relaxDependents(block, id) {
            var i;
            for (i = 0; i < block.fields.length; i++) {
                if (block.fields[i].when && block.fields[i].when.fieldId === id) {
                    block.fields[i].when.values = [];
                    block.fields[i].when._mode = 'any';
                }
                if (block.fields[i].after && block.fields[i].after.fieldId === id) {
                    block.fields[i].after = null;
                }
            }
        }

        function refresh() {
            repair(config);
            sync();
            render();
        }

        function refreshKeepingFocus() {
            var snap = snapshotFocus();
            refresh();
            restoreFocus(snap);
        }

        function renderKeepingFocus() {
            var snap = snapshotFocus();
            render();
            restoreFocus(snap);
        }

        function blockCard(blockIndex) {
            return host.querySelector('.sdf-block-card[data-block-index="' + blockIndex + '"]');
        }

        function fieldCard(blockIndex, fieldIndex) {
            var scope = blockCard(blockIndex);
            if (!scope) {
                return null;
            }
            var cards = scope.querySelectorAll('.sdf-card');
            var i;
            for (i = 0; i < cards.length; i++) {
                if (parseInt(cards[i].getAttribute('data-field-index'), 10) === fieldIndex) {
                    return cards[i];
                }
            }
            return null;
        }

        function patchNodeColor(blockIndex, fieldIndex) {
            var scope = blockCard(blockIndex);
            var field = config.blocks[blockIndex] && config.blocks[blockIndex].fields[fieldIndex];
            if (!scope || !field) {
                return;
            }
            var color = nodeColor(field, fieldIndex);
            var nodes = scope.querySelectorAll('.sdf-node');
            var i;
            for (i = 0; i < nodes.length; i++) {
                if (parseInt(nodes[i].getAttribute('data-field-index'), 10) !== fieldIndex) {
                    continue;
                }
                nodes[i].style.setProperty('--sdf-accent', color);
                var head = nodes[i].querySelector('.sdf-node-head');
                if (head) {
                    head.style.background = color;
                }
                return;
            }
        }

        function patchQuestionTitle(blockIndex, fieldIndex) {
            var scope = blockCard(blockIndex);
            var field = config.blocks[blockIndex] && config.blocks[blockIndex].fields[fieldIndex];
            if (!scope || !field) {
                return;
            }
            var nodes = scope.querySelectorAll('.sdf-node');
            var i;
            for (i = 0; i < nodes.length; i++) {
                if (parseInt(nodes[i].getAttribute('data-field-index'), 10) !== fieldIndex) {
                    continue;
                }
                var title = nodes[i].querySelector('.sdf-node-title');
                if (title) {
                    title.textContent = trim(field.label) || AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.questionOptional');
                    if (field.required) {
                        title.appendChild(el('span', 'sdf-node-req', ' *'));
                    }
                }
                var panel = scope.querySelector('.sdf-float');
                if (panel && panel.getAttribute('data-field-index') === String(fieldIndex)) {
                    var floatTitle = panel.querySelector('.sdf-float-title');
                    if (floatTitle) {
                        floatTitle.textContent = trim(field.label) || AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.questionOptional');
                        if (field.required) {
                            floatTitle.appendChild(el('span', 'sdf-req', ' *'));
                        }
                    }
                }
                return;
            }
        }

        function patchIssueName(blockIndex, fieldIndex) {
            var field = config.blocks[blockIndex] && config.blocks[blockIndex].fields[fieldIndex];
            var card = fieldCard(blockIndex, fieldIndex);
            if (!field || !card || trim(field.issueName)) {
                return;
            }
            var input = card.querySelector('input[data-role="issue-name"]');
            if (!input || document.activeElement === input) {
                return;
            }
            var auto = automaticIssueName(field);
            input.value = auto;
            input.setAttribute('placeholder', auto || AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.fieldPending'));
        }

        function replaceCanvas(blockIndex) {
            var card = blockCard(blockIndex);
            if (!card || !config.blocks[blockIndex]) {
                return;
            }
            var current = card.querySelector('.sdf-canvas-wrap');
            if (!current || !current.parentNode) {
                return;
            }
            var snap = snapshotFocus();
            var kept = current.querySelector('.sdf-node-editor');
            var editorScroll = kept ? kept.scrollTop : 0;
            if (kept && kept.parentNode) {
                kept.parentNode.removeChild(kept);
            }
            var scrolled = current.querySelector('.sdf-canvas');
            var top = scrolled ? scrolled.scrollTop : 0;
            var left = scrolled ? scrolled.scrollLeft : 0;
            var fresh = renderCanvas(config.blocks[blockIndex], blockIndex);
            var freshEditor = fresh.querySelector('.sdf-node-editor');
            if (kept && freshEditor && freshEditor.parentNode) {
                freshEditor.parentNode.replaceChild(kept, freshEditor);
            }
            current.parentNode.replaceChild(fresh, current);
            var next = fresh.querySelector('.sdf-canvas');
            if (next) {
                next.scrollTop = top;
                next.scrollLeft = left;
            }
            if (kept) {
                kept.scrollTop = editorScroll;
            }
            restoreFocus(snap);
            placeFloats();
        }

        function replaceDefaults(blockIndex, fieldIndex) {
            var card = fieldCard(blockIndex, fieldIndex);
            var field = config.blocks[blockIndex] && config.blocks[blockIndex].fields[fieldIndex];
            if (!card || !field) {
                return;
            }
            var current = card.querySelector('[data-part="defaults"]');
            if (!current || !current.parentNode) {
                return;
            }
            current.parentNode.replaceChild(renderDefault(field), current);
        }

        function snapshotFocus() {
            var active = document.activeElement;
            if (!active || !active.getAttribute || !app.contains(active)) {
                return null;
            }
            var loc = locate(active);
            return {
                role: active.getAttribute('data-role'),
                blockIndex: loc.blockIndex,
                fieldIndex: loc.fieldIndex,
                optionIndex: active.getAttribute('data-option-index'),
                start: typeof active.selectionStart === 'number' ? active.selectionStart : null,
                end: typeof active.selectionEnd === 'number' ? active.selectionEnd : null
            };
        }

        function restoreFocus(snap) {
            if (!snap || snap.blockIndex < 0 || snap.blockIndex !== snap.blockIndex || !snap.role) {
                return;
            }
            var scope = blockCard(snap.blockIndex);
            if (!scope) {
                return;
            }
            var nodes = scope.querySelectorAll('[data-role]');
            var found = null;
            var i;
            for (i = 0; i < nodes.length; i++) {
                if (nodes[i].getAttribute('data-role') !== snap.role) {
                    continue;
                }
                if (snap.fieldIndex >= 0) {
                    var loc = locate(nodes[i]);
                    if (loc.fieldIndex !== snap.fieldIndex) {
                        continue;
                    }
                }
                if (snap.optionIndex != null && nodes[i].getAttribute('data-option-index') !== String(snap.optionIndex)) {
                    continue;
                }
                found = nodes[i];
                break;
            }
            if (!found) {
                return;
            }
            focusLater(found, snap.start, snap.end);
        }

        function focusLater(node, start, end) {
            function captureScroll() {
                var tops = [];
                var current = node ? node.parentNode : null;
                while (current && current !== document) {
                    if (current.scrollHeight > current.clientHeight + 1 || current.scrollWidth > current.clientWidth + 1) {
                        tops.push({
                            node: current,
                            top: current.scrollTop,
                            left: current.scrollLeft
                        });
                    }
                    current = current.parentNode;
                }
                return {
                    tops: tops,
                    pageX: window.pageXOffset || document.documentElement.scrollLeft || 0,
                    pageY: window.pageYOffset || document.documentElement.scrollTop || 0
                };
            }
            function restoreScroll(saved) {
                if (!saved) {
                    return;
                }
                var i;
                for (i = 0; i < saved.tops.length; i++) {
                    if (!saved.tops[i].node || !document.documentElement.contains(saved.tops[i].node)) {
                        continue;
                    }
                    saved.tops[i].node.scrollTop = saved.tops[i].top;
                    saved.tops[i].node.scrollLeft = saved.tops[i].left;
                }
                if (window.scrollTo) {
                    window.scrollTo(saved.pageX, saved.pageY);
                }
            }
            function nudgeIntoView() {
                var current = node.parentNode;
                while (current && current !== document.body && current !== document.documentElement) {
                    if (current.scrollHeight > current.clientHeight + 1) {
                        var nodeBox = node.getBoundingClientRect();
                        var box = current.getBoundingClientRect();
                        if (nodeBox.top < box.top + 4) {
                            current.scrollTop -= box.top + 4 - nodeBox.top;
                        } else if (nodeBox.bottom > box.bottom - 4) {
                            current.scrollTop += nodeBox.bottom - (box.bottom - 4);
                        }
                    }
                    current = current.parentNode;
                }
            }
            function apply(saved) {
                if (!node || !node.focus || !document.documentElement || !document.documentElement.contains(node)) {
                    return;
                }
                try {
                    node.focus({preventScroll: true});
                } catch (err) {
                    node.focus();
                }
                if (start != null && node.setSelectionRange) {
                    try {
                        node.setSelectionRange(start, end);
                    } catch (err2) {
                        // some input types reject a range
                    }
                }
                restoreScroll(saved);
                nudgeIntoView();
            }
            var saved = captureScroll();
            apply(saved);
            setTimeout(function () {
                apply(saved);
            }, 0);
            setTimeout(function () {
                restoreScroll(saved);
                if (node && document.documentElement && document.documentElement.contains(node)) {
                    nudgeIntoView();
                }
            }, 50);
        }

        function focusField(blockIndex, fieldIndex) {
            var scope = host.querySelector('.sdf-block-card[data-block-index="' + blockIndex + '"]');
            if (!scope) {
                return;
            }
            var cards = scope.querySelectorAll('.sdf-card');
            var card = null;
            var i;
            for (i = 0; i < cards.length; i++) {
                if (parseInt(cards[i].getAttribute('data-field-index'), 10) === fieldIndex) {
                    card = cards[i];
                }
            }
            if (!card) {
                return;
            }
            if (card.scrollIntoView) {
                card.scrollIntoView(false);
            }
            var input = card.querySelector('input[data-role="label"]');
            if (input) {
                focusLater(input, null, null);
            }
        }

        function focusOption(blockIndex, fieldIndex, optionIndex) {
            restoreFocus({
                role: 'option',
                blockIndex: blockIndex,
                fieldIndex: fieldIndex,
                optionIndex: String(optionIndex),
                start: null,
                end: null
            });
        }

        function focusLink(blockIndex, fieldIndex, linkIndex) {
            restoreFocus({
                role: 'link-text',
                blockIndex: blockIndex,
                fieldIndex: fieldIndex,
                optionIndex: String(linkIndex),
                start: null,
                end: null
            });
        }

        function addBlock() {
            config.blocks.push({
                id: freshBlockId(config.blocks),
                title: '',
                clearOnHide: true,
                requestTypeIds: [],
                place: 'end',
                placeAfter: '',
                anchorFieldId: '',
                anchorValues: [],
                fields: []
            });
            refresh();
            var card = host.querySelector('.sdf-block-card[data-block-index="' + (config.blocks.length - 1) + '"]');
            if (card && card.scrollIntoView) {
                card.scrollIntoView(false);
            }
            if (card) {
                var title = card.querySelector('input[data-role="block-title"]');
                if (title) {
                    title.focus();
                }
            }
        }

        function fieldByPortalId(block, portalId) {
            if (!block || !portalId) {
                return -1;
            }
            var i;
            for (i = 0; i < block.fields.length; i++) {
                if (block.fields[i].portalFieldId === portalId) {
                    return i;
                }
            }
            return -1;
        }

        function nodeTypeFor(control) {
            if (control === 'checkboxes') {
                return 'checkbox';
            }
            if (control === 'radio') {
                return 'radio';
            }
            if (control === 'select') {
                return 'select';
            }
            if (control === 'textarea' || control === 'number' || control === 'date'
                    || control === 'datetime' || control === 'url'
                    || control === 'user' || control === 'users' || control === 'group' || control === 'groups'
                    || control === 'version' || control === 'versions' || control === 'labels'
                    || control === 'cascading') {
                return control;
            }
            return 'text';
        }

        function boardDropPoint(blockIndex, point) {
            var card = blockCard(blockIndex);
            var board = card && card.querySelector('.sdf-board');
            if (!board || !point) {
                return {x: 40, y: 16};
            }
            var box = board.getBoundingClientRect();
            var x = point.x - box.left;
            var y = point.y - box.top;
            if (x < 28) {
                x = 28;
            }
            if (y < 8) {
                y = 8;
            }
            return {x: Math.round(x), y: Math.round(y)};
        }

        function addExistingField(blockIndex, portalId, point) {
            var block = config.blocks[blockIndex];
            var source = projectFieldById(portalId);
            if (!block || !source) {
                return;
            }
            var at = boardDropPoint(blockIndex, point);
            var existing = fieldByPortalId(block, portalId);
            if (existing >= 0) {
                block.fields[existing].x = at.x;
                block.fields[existing].y = at.y;
                selectedField = {blockIndex: blockIndex, index: existing};
                refresh();
                return;
            }
            var type = nodeTypeFor(source.control);
            var options = [];
            if (type === 'checkbox' || type === 'radio' || type === 'select' || type === 'cascading') {
                var values = source.values || [];
                var i;
                for (i = 0; i < values.length; i++) {
                    if (trim(values[i])) {
                        options.push(values[i]);
                    }
                }
                if (!options.length) {
                    options = [''];
                }
            }
            block.fields.push({
                id: nextId(block.fields),
                label: source.name || source.id,
                type: type,
                options: options,
                portalFieldId: source.id,
                when: null,
                x: at.x,
                y: at.y
            });
            selectedField = {blockIndex: blockIndex, index: block.fields.length - 1};
            refresh();
            focusField(blockIndex, selectedField.index);
        }

        function addField(blockIndex, parentIndex, option) {
            var block = config.blocks[blockIndex];
            var field = {id: nextId(block.fields), label: '', type: 'checkbox', options: [''], when: null};
            var insertAt = block.fields.length;
            if (parentIndex != null && parentIndex >= 0) {
                var parent = block.fields[parentIndex];
                if (option && parent && (parent.type === 'checkbox' || parent.type === 'radio')) {
                    field.after = {fieldId: parent.id, option: option};
                } else {
                    field.when = {
                        fieldId: parent.id,
                        values: option ? [option] : [],
                        negate: false,
                        _mode: option ? 'selected' : 'any'
                    };
                }
                insertAt = parentIndex + 1;
            }
            pendingLink = null;
            block.fields.splice(insertAt, 0, field);
            parkNewField(block, field);
            selectedField = {blockIndex: blockIndex, index: insertAt};
            refresh();
            focusField(blockIndex, insertAt);
        }

        function removeField(blockIndex, fieldIndex) {
            var fields = config.blocks[blockIndex].fields;
            var removed = fields[fieldIndex];
            var parentId = removed.when && removed.when.fieldId;
            fields.splice(fieldIndex, 1);
            if (selectedField.blockIndex === blockIndex) {
                if (selectedField.index === fieldIndex) {
                    selectedField = {blockIndex: -1, index: -1};
                } else if (selectedField.index > fieldIndex) {
                    selectedField.index -= 1;
                }
            }
            var i;
            for (i = 0; i < fields.length; i++) {
                var nests = fields[i].nests || [];
                var n;
                for (n = 0; n < nests.length; n++) {
                    if (trim(nests[n]) === removed.id) {
                        nests[n] = '';
                    }
                }
                if (fields[i].after && fields[i].after.fieldId === removed.id) {
                    fields[i].after = null;
                }
                if (fields[i].among && fields[i].among.fieldId === removed.id) {
                    fields[i].among = null;
                }
                if (fields[i].when && fields[i].when.fieldId === removed.id) {
                    if (removed.when && removed.when.source === 'portal') {
                        fields[i].when = {
                            fieldId: removed.when.fieldId,
                            fieldName: removed.when.fieldName || '',
                            source: 'portal',
                            values: (removed.when.values || []).slice(),
                            negate: !!removed.when.negate,
                            _mode: removed.when._mode || 'any'
                        };
                    } else if (parentId) {
                        fields[i].when.fieldId = parentId;
                        fields[i].when.source = '';
                    } else {
                        fields[i].when = null;
                    }
                }
            }
            refresh();
        }

        function moveBlock(index, delta) {
            var order = visibleBlockIndexes();
            var pos = indexOfNumber(order, index);
            var nextPos = pos + delta;
            if (pos < 0 || nextPos < 0 || nextPos >= order.length) {
                return;
            }
            var other = order[nextPos];
            var item = config.blocks[index];
            config.blocks[index] = config.blocks[other];
            config.blocks[other] = item;
            refresh();
        }

        function resolvedIssueName(field) {
            if (!field) {
                return '';
            }
            return trim(field.issueName) || trim(field.label) || field.id || '';
        }

        function clientErrors(doc) {
            var errors = [];
            var seen = {};
            function pushText(text) {
                if (!seen[text]) {
                    seen[text] = true;
                    errors.push(text);
                }
            }
            var issueNames = {};
            var catalog = projectFields || [];
            var b;
            for (b = 0; b < config.blocks.length; b++) {
                var fields = doc.blocks[b].fields;
                var i;
                for (i = 0; i < fields.length; i++) {
                    if (isChoice(fields[i].type)) {
                        if (!fields[i].options.length) {
                            pushText(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.needOption'));
                        }
                    } else if (!fields[i].label) {
                        pushText(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.needName'));
                    }
                    var live = config.blocks[b].fields[i];
                    if (live && live.type === 'url') {
                        var liveLinks = live.links || [];
                        var linkRow;
                        for (linkRow = 0; linkRow < liveLinks.length; linkRow++) {
                            var liveHref = trim((liveLinks[linkRow] && liveLinks[linkRow].href) || '');
                            var liveText = trim((liveLinks[linkRow] && liveLinks[linkRow].text) || '');
                            if (!liveHref && !liveText) {
                                continue;
                            }
                            if (!liveHref || !safeHref(liveHref)) {
                                pushText(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.needLink'));
                            }
                        }
                    }
                    var when = config.blocks[b].fields[i].when;
                    if (selectedWithoutValues(when)) {
                        pushText(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.needValue'));
                    }
                    if (fields[i].portalFieldId) {
                        continue;
                    }
                    var issueName = resolvedIssueName(fields[i]);
                    if (!issueName) {
                        continue;
                    }
                    var nameKey = issueName.toLowerCase();
                    if (issueNames[nameKey]) {
                        pushText(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.duplicateIssueName', issueName));
                    } else {
                        issueNames[nameKey] = true;
                    }
                    var ownId = fields[i].jiraFieldId ? String(fields[i].jiraFieldId) : '';
                    var c;
                    for (c = 0; c < catalog.length; c++) {
                        if (!catalog[c] || !catalog[c].name) {
                            continue;
                        }
                        if (String(catalog[c].name).toLowerCase() !== nameKey) {
                            continue;
                        }
                        if (ownId && catalog[c].id === ownId) {
                            continue;
                        }
                        pushText(AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.issueNameExists', issueName));
                        break;
                    }
                }
            }
            return errors;
        }

        function showMessage(kind, lines) {
            var box = document.getElementById('sdf-messages');
            var html = '<div class="aui-message aui-message-' + kind + '"><p>';
            var i;
            for (i = 0; i < lines.length; i++) {
                if (i) {
                    html += '<br>';
                }
                html += escapeHtml(lines[i]);
            }
            html += '</p></div>';
            box.innerHTML = html;
        }

        function escapeHtml(text) {
            return String(text)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        }

        function parseBody(text) {
            var data = JSON.parse(text);
            if (typeof data === 'string') {
                data = JSON.parse(data);
            }
            return data;
        }

        function applyDocument(raw) {
            config = fromRaw(raw);
            refresh();
        }

        function save() {
            var doc = documentForSave();
            var errors = clientErrors(doc);
            if (errors.length) {
                showMessage('error', errors);
                return;
            }
            AJS.$.ajax({
                url: contextPath + '/rest/dynamic-fields/1.0/form',
                type: 'PUT',
                contentType: 'application/json',
                data: JSON.stringify(doc),
                dataType: 'text',
                headers: {'X-Atlassian-Token': 'no-check'}
            }).done(function (text) {
                applyDocument(parseBody(text));
                showMessage('success', [AJS.I18n.getText('ru.saael.dynamicfields.admin.saved')]);
            }).fail(function (xhr) {
                showMessage('error', errorLines(xhr));
            });
        }

        function validateOnly() {
            var doc = documentForSave();
            var errors = clientErrors(doc);
            if (errors.length) {
                showMessage('error', errors);
                return;
            }
            AJS.$.ajax({
                url: contextPath + '/rest/dynamic-fields/1.0/form/validate',
                type: 'POST',
                contentType: 'application/json',
                data: JSON.stringify(doc),
                dataType: 'text',
                headers: {'X-Atlassian-Token': 'no-check'}
            }).done(function () {
                showMessage('success', [AJS.I18n.getText('ru.saael.dynamicfields.admin.valid')]);
            }).fail(function (xhr) {
                showMessage('error', errorLines(xhr));
            });
        }

        function reload() {
            AJS.$.ajax({
                url: contextPath + '/rest/dynamic-fields/1.0/form',
                type: 'GET',
                dataType: 'text',
                cache: false,
                headers: {'X-Atlassian-Token': 'no-check'}
            }).done(function (text) {
                applyDocument(parseBody(text));
                showMessage('success', [AJS.I18n.getText('ru.saael.dynamicfields.admin.valid')]);
            }).fail(function (xhr) {
                showMessage('error', errorLines(xhr));
            });
        }

        function loadExample() {
            if (fieldCount() && !window.confirm(AJS.I18n.getText('ru.saael.dynamicfields.admin.example.confirm'))) {
                return;
            }
            AJS.$.ajax({
                url: contextPath + '/rest/dynamic-fields/1.0/form/example',
                type: 'GET',
                dataType: 'text',
                headers: {'X-Atlassian-Token': 'no-check'}
            }).done(function (text) {
                applyDocument(parseBody(text));
                showMessage('success', [AJS.I18n.getText('ru.saael.dynamicfields.admin.example.loaded')]);
            }).fail(function (xhr) {
                showMessage('error', errorLines(xhr));
            });
        }

        function applyJson() {
            var raw;
            try {
                raw = JSON.parse(textarea.value);
            } catch (e) {
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.jsonError')]);
                return;
            }
            if (!raw || typeof raw !== 'object' || Number(raw.version) === 1) {
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.jsonError')]);
                return;
            }
            applyDocument(raw);
        }

        function errorLines(xhr) {
            var lines = [];
            try {
                var body = parseBody(xhr.responseText || '');
                if (body.errors && body.errors.length) {
                    var i;
                    for (i = 0; i < body.errors.length; i++) {
                        lines.push(body.errors[i]);
                    }
                } else if (body.error) {
                    lines.push(body.error);
                }
            } catch (e) {
                // fall through
            }
            if (!lines.length) {
                lines.push(AJS.I18n.getText('ru.saael.dynamicfields.admin.error.request'));
            }
            return lines;
        }

        function renderPreview() {
            var previous = {};
            var current = document.getElementById('sdf-preview-form');
            if (current) {
                previous = readPreview(current);
            }
            while (preview.firstChild) {
                preview.removeChild(preview.firstChild);
            }
            var form = buildPreview(config);
            preview.appendChild(form);
            restorePreview(form, previous);
            applyPreviewVisibility(form);
            form.addEventListener('change', function () {
                applyPreviewVisibility(form);
            });
            form.addEventListener('input', function () {
                applyPreviewVisibility(form);
            });
        }

        function buildPreview(cfg) {
            var root = el('div', 'sdf-preview-root');
            root.id = 'sdf-preview-form';
            var any = false;
            var b;
            for (b = 0; b < cfg.blocks.length; b++) {
                var block = cfg.blocks[b];
                if (!shownInBuilder(block) || !block.fields.length) {
                    continue;
                }
                any = true;
                var section = el('div', 'sdf-block');
                section.setAttribute('data-sdf-block', block.id);
                if (trim(block.title)) {
                    section.appendChild(el('h3', 'sdf-title', trim(block.title)));
                }
                var parents = externalParents(block);
                var p;
                for (p = 0; p < parents.length; p++) {
                    section.appendChild(buildExternal(parents[p]));
                }
                var visible = visibility(block.fields, {});
                var i;
                for (i = 0; i < block.fields.length; i++) {
                    if (block.fields[i].portalFieldId) {
                        continue;
                    }
                    var node = buildField(block.fields[i], block.id);
                    var show = !!visible[block.fields[i].id];
                    node.setAttribute('data-sdf-shown', show ? '1' : '0');
                    if (!show) {
                        node.className += ' sdf-hidden';
                    }
                    section.appendChild(node);
                }
                root.appendChild(section);
            }
            if (!any) {
                root.appendChild(el('p', 'sdf-preview-empty', AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.previewEmpty')));
            }
            return root;
        }

        function externalParents(block) {
            var list = [];
            var seen = {};
            function note(when) {
                if (!when || when.source !== 'portal' || !when.fieldId || seen[when.fieldId]) {
                    return;
                }
                seen[when.fieldId] = true;
                var catalog = projectFieldById(when.fieldId);
                var values = [];
                var known = {};
                var source = catalog && catalog.values ? catalog.values : [];
                var v;
                for (v = 0; v < source.length; v++) {
                    if (trim(source[v]) && !known[source[v]]) {
                        known[source[v]] = true;
                        values.push(source[v]);
                    }
                }
                var saved = when.values || [];
                for (v = 0; v < saved.length; v++) {
                    if (trim(saved[v]) && !known[saved[v]]) {
                        known[saved[v]] = true;
                        values.push(saved[v]);
                    }
                }
                list.push({
                    id: when.fieldId,
                    name: (catalog && catalog.name) || when.fieldName || when.fieldId,
                    control: catalog && catalog.control,
                    values: values
                });
            }
            var i;
            for (i = 0; i < block.fields.length; i++) {
                var own = block.fields[i];
                if (own.portalFieldId && !seen[own.portalFieldId]) {
                    seen[own.portalFieldId] = true;
                    var ownValues = [];
                    var knownOwn = {};
                    var ownOptions = own.options || [];
                    var ov;
                    for (ov = 0; ov < ownOptions.length; ov++) {
                        if (trim(ownOptions[ov]) && !knownOwn[ownOptions[ov]]) {
                            knownOwn[ownOptions[ov]] = true;
                            ownValues.push(ownOptions[ov]);
                        }
                    }
                    list.push({
                        id: own.portalFieldId,
                        name: trim(own.label) || own.portalFieldId,
                        control: externalControl(own),
                        values: ownValues
                    });
                }
                var when = own.when;
                note(when);
                var also = when && when.also ? when.also : [];
                var a;
                for (a = 0; a < also.length; a++) {
                    note(also[a]);
                }
            }
            return list;
        }

        function externalControl(field) {
            if (!field) {
                return 'text';
            }
            if (field.type === 'checkbox') {
                return 'checkboxes';
            }
            if (field.type === 'radio') {
                return 'radio';
            }
            if (field.type === 'select' || field.type === 'multiselect') {
                return 'select';
            }
            if (field.type === 'cascading') {
                return 'select';
            }
            if (field.type === 'textarea' || field.type === 'number' || field.type === 'date'
                    || field.type === 'time' || field.type === 'datetime' || field.type === 'url'
                    || field.type === 'user' || field.type === 'users' || field.type === 'group'
                    || field.type === 'groups' || field.type === 'version' || field.type === 'versions'
                    || field.type === 'labels') {
                return field.type;
            }
            return 'text';
        }

        function buildExternal(item) {
            var wrap = el('div', 'sdf-field sdf-external');
            wrap.setAttribute('data-sdf-external', '1');
            wrap.setAttribute('data-sdf-field', item.id);
            wrap.setAttribute('data-sdf-shown', '1');
            wrap.appendChild(el('div', 'sdf-label', item.name));
            var control = item.control || (item.values.length ? 'select' : 'text');
            if ((control === 'checkboxes' || control === 'radio') && item.values.length) {
                wrap.setAttribute('data-sdf-type', control === 'radio' ? 'radio' : 'checkbox');
                var choices = el('div', 'sdf-choices');
                var n;
                for (n = 0; n < item.values.length; n++) {
                    var line = el('label', 'sdf-option');
                    var input = document.createElement('input');
                    input.type = control === 'radio' ? 'radio' : 'checkbox';
                    input.value = item.values[n];
                    if (control === 'radio') {
                        input.name = 'sdf-external-' + item.id;
                    }
                    line.appendChild(input);
                    line.appendChild(document.createTextNode(' ' + item.values[n]));
                    choices.appendChild(line);
                }
                wrap.appendChild(choices);
            } else if (item.values.length) {
                wrap.setAttribute('data-sdf-type', 'select');
                var select = document.createElement('select');
                select.className = 'sdf-select';
                var empty = document.createElement('option');
                empty.value = '';
                empty.appendChild(document.createTextNode(AJS.I18n.getText('ru.saael.dynamicfields.portal.blank')));
                select.appendChild(empty);
                var i;
                for (i = 0; i < item.values.length; i++) {
                    var option = document.createElement('option');
                    option.value = item.values[i];
                    option.appendChild(document.createTextNode(item.values[i]));
                    select.appendChild(option);
                }
                wrap.appendChild(select);
            } else if (control === 'textarea') {
                wrap.setAttribute('data-sdf-type', 'textarea');
                var area = document.createElement('textarea');
                area.className = 'sdf-input';
                area.setAttribute('rows', '3');
                wrap.appendChild(area);
            } else {
                var kind = control === 'number' || control === 'date' || control === 'time'
                    || control === 'datetime' || control === 'url' ? control : 'text';
                wrap.setAttribute('data-sdf-type', kind);
                var text = document.createElement('input');
                text.type = kind === 'datetime' ? 'datetime-local' : kind;
                text.className = 'sdf-input';
                wrap.appendChild(text);
            }
            return wrap;
        }

        function buildField(field, blockId) {
            var wrap = el('div', 'sdf-field');
            wrap.setAttribute('data-sdf-field', field.id);
            wrap.setAttribute('data-sdf-owner', blockId);
            wrap.setAttribute('data-sdf-type', field.type || 'text');
            var linked = field.type === 'url' && linkRows(field).length;
            if (field.required && !linked) {
                wrap.setAttribute('data-sdf-required', '1');
            }
            if (trim(field.label) || (field.required && !linked)) {
                var caption = el('div', 'sdf-label');
                caption.appendChild(document.createTextNode(trim(field.label)));
                if (field.required && !linked) {
                    caption.appendChild(el('span', 'sdf-req', ' *'));
                }
                wrap.appendChild(caption);
            }
            var options = field.options || [];
            var i;
            if (field.type === 'checkbox' || field.type === 'radio') {
                var choices = el('div', 'sdf-choices');
                choices.appendChild(amongSlot(field.id, ''));
                for (i = 0; i < options.length; i++) {
                    if (!trim(options[i])) {
                        continue;
                    }
                    var line = el('label', 'sdf-option');
                    var input = document.createElement('input');
                    input.type = field.type;
                    input.value = options[i];
                    input.checked = contains(field.defaults, options[i]);
                    if (field.type === 'radio') {
                        input.name = 'sdf-preview-' + blockId + '-' + field.id;
                    }
                    line.appendChild(input);
                    line.appendChild(document.createTextNode(' ' + options[i]));
                    choices.appendChild(line);
                    choices.appendChild(amongSlot(field.id, trim(options[i])));
                }
                wrap.appendChild(choices);
            } else if (field.type === 'select' || field.type === 'multiselect') {
                var select = document.createElement('select');
                select.className = 'sdf-select';
                if (field.type === 'multiselect') {
                    select.multiple = true;
                    select.size = options.length > 6 ? 6 : Math.max(options.length, 2);
                } else if (!(field.hideBlank && hasDefault(field))) {
                    var empty = document.createElement('option');
                    empty.value = '';
                    empty.appendChild(document.createTextNode(blankCaption(field)));
                    select.appendChild(empty);
                }
                for (i = 0; i < options.length; i++) {
                    if (!trim(options[i])) {
                        continue;
                    }
                    var option = document.createElement('option');
                    option.value = options[i];
                    option.selected = contains(field.defaults, options[i]);
                    option.appendChild(document.createTextNode(options[i]));
                    select.appendChild(option);
                }
                wrap.appendChild(select);
            } else if (field.type === 'textarea') {
                var area = document.createElement('textarea');
                area.className = 'sdf-textarea';
                area.rows = 3;
                area.value = (field.defaults && field.defaults.length) ? field.defaults[0] : '';
                wrap.appendChild(area);
            } else if (field.type === 'url' && appendConfiguredLinks(wrap, field)) {
                // The question shows the configured links.
            } else {
                var text = document.createElement('input');
                text.type = inputKind(field.type);
                text.className = 'sdf-input';
                text.value = (field.defaults && field.defaults.length) ? field.defaults[0] : '';
                if (field.type === 'url') {
                    text.setAttribute('placeholder', 'https://');
                }
                wrap.appendChild(text);
            }
            appendHelp(wrap, field);
            return wrap;
        }

        function appendHelp(wrap, field) {
            var text = trim(field.help || '');
            if (!text) {
                return;
            }
            var help = el('div', 'sdf-help');
            help.appendChild(document.createTextNode(text));
            wrap.appendChild(help);
        }

        function hasDefault(field) {
            var list = field.defaults || [];
            var i;
            for (i = 0; i < list.length; i++) {
                if (trim(list[i])) {
                    return true;
                }
            }
            return false;
        }

        function blankCaption(field) {
            if (field.blankLabel && trim(field.blankLabel)) {
                return trim(field.blankLabel);
            }
            return AJS.I18n.getText('ru.saael.dynamicfields.portal.blank');
        }

        function clearAmong(blockIndex, childIndex) {
            var fields = config.blocks[blockIndex] && config.blocks[blockIndex].fields;
            var child = fields && fields[childIndex];
            if (!child || !child.among || !child.among.fieldId) {
                return;
            }
            child.among = null;
            refresh();
        }

        function applyPriority(blockIndex, fieldIndex, raw) {
            var block = config.blocks[blockIndex];
            var fields = block && block.fields;
            var field = fields && fields[fieldIndex];
            if (!field || (field.among && field.among.fieldId) || field.portalFieldId) {
                return;
            }
            var wanted = parseInt(raw, 10);
            if (isNaN(wanted) || wanted < 1) {
                refresh();
                return;
            }
            var tops = [];
            var i;
            for (i = 0; i < fields.length; i++) {
                if (!(fields[i].among && fields[i].among.fieldId) && !fields[i].portalFieldId) {
                    tops.push(fields[i]);
                }
            }
            if (wanted > tops.length) {
                wanted = tops.length;
            }
            var current = -1;
            for (i = 0; i < tops.length; i++) {
                if (tops[i] === field) {
                    current = i;
                }
            }
            if (current < 0 || wanted - 1 === current) {
                return;
            }
            var nextTops = [];
            for (i = 0; i < tops.length; i++) {
                if (tops[i] !== field) {
                    nextTops.push(tops[i]);
                }
            }
            nextTops.splice(wanted - 1, 0, field);
            var seen = {};
            var order = [];
            for (i = 0; i < fields.length; i++) {
                if (fields[i].portalFieldId) {
                    pushWithChildren(fields, fields[i], order, seen);
                }
            }
            for (i = 0; i < nextTops.length; i++) {
                pushWithChildren(fields, nextTops[i], order, seen);
            }
            for (i = 0; i < fields.length; i++) {
                if (!seen[fields[i].id]) {
                    order.push(fields[i]);
                    seen[fields[i].id] = true;
                }
            }
            if (!previewOrderOk(order)) {
                showMessage('error', [AJS.I18n.getText('ru.saael.dynamicfields.admin.builder.previewBlocked')]);
                refresh();
                return;
            }
            block.fields = order;
            if (selectedField.blockIndex === blockIndex) {
                var n;
                for (n = 0; n < order.length; n++) {
                    if (order[n] === field) {
                        selectedField = {blockIndex: blockIndex, index: n};
                    }
                }
            }
            refresh();
        }

        function pushWithChildren(fields, field, order, seen) {
            if (!field || !field.id || seen[field.id]) {
                return;
            }
            seen[field.id] = true;
            order.push(field);
            var i;
            for (i = 0; i < fields.length; i++) {
                var child = fields[i];
                if (child.among && child.among.fieldId === field.id) {
                    pushWithChildren(fields, child, order, seen);
                }
            }
        }


        function previewOrderOk(fields) {
            var at = {};
            var i;
            for (i = 0; i < fields.length; i++) {
                at[fields[i].id] = i;
            }
            for (i = 0; i < fields.length; i++) {
                var field = fields[i];
                if (field.among && field.among.fieldId && !(at[field.among.fieldId] < i)) {
                    return false;
                }
                if (field.after && field.after.fieldId && !(at[field.after.fieldId] < i)) {
                    return false;
                }
                if (field.when && field.when.source !== 'portal' && field.when.fieldId && !(at[field.when.fieldId] < i)) {
                    return false;
                }
                var also = field.when && field.when.also ? field.when.also : [];
                var a;
                for (a = 0; a < also.length; a++) {
                    if (also[a] && also[a].source !== 'portal' && also[a].fieldId && !(at[also[a].fieldId] < i)) {
                        return false;
                    }
                }
            }
            return true;
        }

        function readPreview(root) {
            var result = {};
            var sections = root.querySelectorAll('[data-sdf-block]');
            var s;
            for (s = 0; s < sections.length; s++) {
                var id = sections[s].getAttribute('data-sdf-block');
                var values = readValues(sections[s], false);
                var fieldId;
                for (fieldId in values) {
                    if (values.hasOwnProperty(fieldId)) {
                        result[id + '|' + fieldId] = values[fieldId];
                    }
                }
            }
            return result;
        }

        function restorePreview(root, previous) {
            var sections = root.querySelectorAll('[data-sdf-block]');
            var s;
            for (s = 0; s < sections.length; s++) {
                var id = sections[s].getAttribute('data-sdf-block');
                var nodes = sections[s].querySelectorAll('[data-sdf-field]');
                var i;
                for (i = 0; i < nodes.length; i++) {
                    var fieldId = nodes[i].getAttribute('data-sdf-field');
                    var values = previous[id + '|' + fieldId] || [];
                    if (!values.length) {
                        continue;
                    }
                    restoreNode(nodes[i], values);
                }
            }
        }

        function ownedControl(node, el) {
            var current = el;
            while (current) {
                if (current.getAttribute && current.getAttribute('data-sdf-field')) {
                    return current === node;
                }
                current = current.parentNode;
            }
            return false;
        }

        function restoreNode(node, values) {
            var type = node.getAttribute('data-sdf-type');
            if (type === 'checkbox' || type === 'radio') {
                var inputs = node.getElementsByTagName('input');
                var n;
                for (n = 0; n < inputs.length; n++) {
                    if (!ownedControl(node, inputs[n])) {
                        continue;
                    }
                    inputs[n].checked = contains(values, inputs[n].value);
                }
            } else if (type === 'select' || type === 'multiselect') {
                var select = firstOwned(node, 'select');
                if (select && select.multiple) {
                    var opts = select.options;
                    var m;
                    for (m = 0; m < opts.length; m++) {
                        opts[m].selected = contains(values, opts[m].value);
                    }
                } else if (select) {
                    select.value = values[0];
                }
            } else if (type === 'textarea') {
                var area = firstOwned(node, 'textarea');
                if (area) {
                    area.value = values[0];
                }
            } else {
                var text = firstOwned(node, 'input');
                if (text) {
                    text.value = values[0];
                }
            }
        }

        function firstOwned(node, tag) {
            var list = node.getElementsByTagName(tag);
            var i;
            for (i = 0; i < list.length; i++) {
                if (ownedControl(node, list[i])) {
                    return list[i];
                }
            }
            return null;
        }

        function readValues(root, onlyVisible) {
            var result = {};
            var nodes = root.querySelectorAll('[data-sdf-field]');
            var i;
            for (i = 0; i < nodes.length; i++) {
                if (onlyVisible && (' ' + nodes[i].className + ' ').indexOf(' sdf-hidden ') !== -1) {
                    continue;
                }
                result[nodes[i].getAttribute('data-sdf-field')] = readField(nodes[i]);
            }
            return result;
        }

        function readField(node) {
            var type = node.getAttribute('data-sdf-type');
            var values = [];
            var i;
            if (type === 'checkbox' || type === 'radio') {
                var inputs = node.getElementsByTagName('input');
                for (i = 0; i < inputs.length; i++) {
                    if (ownedControl(node, inputs[i]) && inputs[i].checked) {
                        values.push(inputs[i].value);
                    }
                }
            } else if (type === 'select' || type === 'multiselect') {
                var select = firstOwned(node, 'select');
                if (select && select.multiple) {
                    var opts = select.options;
                    for (i = 0; i < opts.length; i++) {
                        if (opts[i].selected && opts[i].value) {
                            values.push(opts[i].value);
                        }
                    }
                } else if (select && select.value) {
                    values.push(select.value);
                }
            } else if (type === 'textarea') {
                var area = firstOwned(node, 'textarea');
                if (area && trim(area.value)) {
                    values.push(trim(area.value));
                }
            } else {
                var text = firstOwned(node, 'input');
                if (text && trim(text.value)) {
                    values.push(trim(text.value));
                }
            }
            return values;
        }

        function applyPreviewVisibility(root) {
            var sections = root.querySelectorAll('[data-sdf-block]');
            var i;
            for (i = 0; i < sections.length; i++) {
                var block = blockById(sections[i].getAttribute('data-sdf-block'));
                if (block) {
                    applyVisibility(sections[i], block);
                }
            }
        }

        function applyVisibility(root, block) {
            var values = readValues(root, false);
            var visible = visibility(block.fields, values);
            var nodes = root.querySelectorAll('[data-sdf-field]');
            var i;
            for (i = 0; i < nodes.length; i++) {
                var node = nodes[i];
                if (node.getAttribute('data-sdf-external') === '1') {
                    node.setAttribute('data-sdf-shown', '1');
                    node.className = (' ' + node.className + ' ').replace(' sdf-hidden ', ' ').replace(/^\s+|\s+$/g, '');
                    continue;
                }
                var show = !!visible[node.getAttribute('data-sdf-field')];
                var was = node.getAttribute('data-sdf-shown') === '1';
                if (!show && was && block.clearOnHide !== false) {
                    clearNode(node);
                }
                node.setAttribute('data-sdf-shown', show ? '1' : '0');
                if (show) {
                    node.className = (' ' + node.className + ' ').replace(' sdf-hidden ', ' ').replace(/^\s+|\s+$/g, '');
                } else if ((' ' + node.className + ' ').indexOf(' sdf-hidden ') === -1) {
                    node.className += ' sdf-hidden';
                }
            }
            placeBetween(root, block.fields);
            placeNests(root);
            placeAmong(root, block.fields);
        }

        function amongSlot(fieldId, option) {
            var slot = el('div', 'sdf-under');
            slot.setAttribute('data-sdf-among', fieldId);
            slot.setAttribute('data-sdf-among-at', option || '');
            return slot;
        }

        function placeAmong(section, fields) {
            if (!section || !section.querySelectorAll || !fields) {
                return;
            }
            var i;
            for (i = 0; i < fields.length; i++) {
                var among = fields[i].among;
                if (!among || !among.fieldId) {
                    continue;
                }
                var node = previewNode(section, fields[i].id);
                var slots = section.querySelectorAll('[data-sdf-among]');
                var slot = null;
                var s;
                for (s = 0; s < slots.length; s++) {
                    if (slots[s].getAttribute('data-sdf-among') !== among.fieldId) {
                        continue;
                    }
                    var at = slots[s].getAttribute('data-sdf-among-at') || '';
                    if (among.before ? !at : at === trim(among.option || '')) {
                        slot = slots[s];
                    }
                }
                if (!node || !slot || node === slot || previewContains(node, slot)) {
                    continue;
                }
                if (node.parentNode !== slot) {
                    slot.appendChild(node);
                }
            }
        }

        function clearNode(node) {
            var inputs = node.getElementsByTagName('input');
            var i;
            for (i = 0; i < inputs.length; i++) {
                if (!ownedControl(node, inputs[i])) {
                    continue;
                }
                if (inputs[i].type === 'checkbox' || inputs[i].type === 'radio') {
                    inputs[i].checked = false;
                } else {
                    inputs[i].value = '';
                }
            }
            var areas = node.getElementsByTagName('textarea');
            for (i = 0; i < areas.length; i++) {
                if (!ownedControl(node, areas[i])) {
                    continue;
                }
                areas[i].value = '';
            }
            var selects = node.getElementsByTagName('select');
            for (i = 0; i < selects.length; i++) {
                if (!ownedControl(node, selects[i])) {
                    continue;
                }
                if (selects[i].multiple) {
                    var opts = selects[i].options;
                    var n;
                    for (n = 0; n < opts.length; n++) {
                        opts[n].selected = false;
                    }
                } else {
                    selects[i].selectedIndex = 0;
                }
            }
        }

        function visibility(fields, values) {
            var visible = {};
            var i;
            for (i = 0; i < fields.length; i++) {
                visible[fields[i].id] = shown(fields[i], visible, values || {});
            }
            return visible;
        }

        function flatText(value) {
            return String(value == null ? '' : value).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
        }

        function selectedWithoutValues(when) {
            if (!when || !when.fieldId) {
                return false;
            }
            if (when._mode === 'selected' && !(when.values && when.values.length)) {
                return true;
            }
            var extras = when.also || [];
            var n;
            for (n = 0; n < extras.length; n++) {
                if (selectedWithoutValues(extras[n])) {
                    return true;
                }
            }
            return false;
        }

        function previewMatches(when, visible, values) {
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
                    if (portal ? flatText(current[i]) : trim(current[i])) {
                        match = true;
                    }
                }
            } else {
                for (a = 0; a < current.length; a++) {
                    for (b = 0; b < expected.length; b++) {
                        if (portal) {
                            if (flatText(current[a]) && flatText(current[a]) === flatText(expected[b])) {
                                match = true;
                            }
                        } else if (String(current[a]) === String(expected[b])) {
                            match = true;
                        }
                    }
                }
            }
            return when.negate ? !match : match;
        }

        function afterShown(field, visible, values) {
            if (!field || !field.after || !field.after.fieldId || !trim(field.after.option)) {
                return true;
            }
            if (!visible[field.after.fieldId]) {
                return false;
            }
            var current = values[field.after.fieldId] || [];
            var option = trim(field.after.option);
            var i;
            for (i = 0; i < current.length; i++) {
                if (String(current[i]) === option) {
                    return true;
                }
            }
            return false;
        }

        function shown(field, visible, values) {
            if (!afterShown(field, visible, values)) {
                return false;
            }
            var when = field.when;
            if (!when || !when.fieldId) {
                return true;
            }
            return conditionsHold(when, function (item) {
                return previewMatches(item, visible, values);
            });
        }

        function conditionsHold(when, matches) {
            var also = when.also || [];
            var i;
            if (when.join === 'or') {
                if (matches(when)) {
                    return true;
                }
                for (i = 0; i < also.length; i++) {
                    if (also[i] && also[i].fieldId && matches(also[i])) {
                        return true;
                    }
                }
                return false;
            }
            if (!matches(when)) {
                return false;
            }
            for (i = 0; i < also.length; i++) {
                if (also[i] && also[i].fieldId && !matches(also[i])) {
                    return false;
                }
            }
            return true;
        }

        function placeNests(section) {
            if (!section || !section.querySelectorAll) {
                return;
            }
            var slots = section.querySelectorAll('[data-sdf-nest]');
            var i;
            for (i = 0; i < slots.length; i++) {
                var slot = slots[i];
                var id = slot.getAttribute('data-sdf-nest');
                if (!id) {
                    continue;
                }
                var nodes = section.querySelectorAll('[data-sdf-field]');
                var node = null;
                var n;
                for (n = 0; n < nodes.length; n++) {
                    if (nodes[n].getAttribute('data-sdf-field') === id && nodes[n].getAttribute('data-sdf-external') !== '1') {
                        node = nodes[n];
                        break;
                    }
                }
                if (!node || node === slot || previewContains(node, slot)) {
                    continue;
                }
                if (node.parentNode !== slot) {
                    slot.appendChild(node);
                }
            }
        }

        function placeBetween(section, fields) {
            if (!section || !fields) {
                return;
            }
            var byId = {};
            var i;
            for (i = 0; i < fields.length; i++) {
                if (fields[i] && fields[i].id) {
                    byId[fields[i].id] = fields[i];
                }
            }
            for (i = 0; i < fields.length; i++) {
                var anchor = previewAnchor(fields[i], byId);
                if (!anchor) {
                    continue;
                }
                var node = previewNode(section, fields[i].id);
                var host = previewNode(section, anchor.fieldId);
                if (!node || !host || host === node || previewContains(node, host)) {
                    continue;
                }
                var slot = previewSlot(host, anchor.values);
                if (!slot || previewContains(node, slot)) {
                    continue;
                }
                if (node.parentNode !== slot) {
                    slot.appendChild(node);
                }
            }
        }

        function previewContains(parent, child) {
            var current = child;
            while (current) {
                if (current === parent) {
                    return true;
                }
                current = current.parentNode;
            }
            return false;
        }

        function previewNode(section, fieldId) {
            if (!section || !section.querySelectorAll) {
                return null;
            }
            var all = section.querySelectorAll('[data-sdf-field]');
            var i;
            for (i = 0; i < all.length; i++) {
                if (all[i].getAttribute('data-sdf-field') === fieldId) {
                    return all[i];
                }
            }
            return null;
        }

        function previewAnchor() {
            return null;
        }

        function previewChoices(node) {
            if (!node || !node.getElementsByTagName) {
                return null;
            }
            var divs = node.getElementsByTagName('div');
            var i;
            for (i = 0; i < divs.length; i++) {
                if (!hasClass(divs[i], 'sdf-choices')) {
                    continue;
                }
                var owner = divs[i];
                while (owner) {
                    if (owner.getAttribute && owner.getAttribute('data-sdf-field')) {
                        break;
                    }
                    owner = owner.parentNode;
                }
                if (owner === node) {
                    return divs[i];
                }
            }
            return null;
        }

        function previewSlot(host, values) {
            var choices = previewChoices(host);
            if (!choices) {
                return null;
            }
            var rows = [];
            var i;
            for (i = 0; i < choices.children.length; i++) {
                if (hasClass(choices.children[i], 'sdf-under') || choices.children[i].getAttribute('data-sdf-field')) {
                    continue;
                }
                rows.push(choices.children[i]);
            }
            var fallback = null;
            var picked = null;
            for (i = 0; i < rows.length; i++) {
                var input = previewChoiceInput(rows[i]);
                if (!input || !previewValueHit(input.value, values)) {
                    continue;
                }
                if (!fallback) {
                    fallback = rows[i];
                }
                if (input.checked) {
                    picked = rows[i];
                    break;
                }
            }
            var row = picked || fallback;
            if (!row) {
                return null;
            }
            var key = previewChoiceInput(row).value;
            var next = row.nextSibling;
            while (next && next.nodeType !== 1) {
                next = next.nextSibling;
            }
            if (next && next.getAttribute && next.getAttribute('data-sdf-under') === key) {
                return next;
            }
            var slot = document.createElement('div');
            slot.className = 'sdf-under';
            slot.setAttribute('data-sdf-under', key);
            if (row.nextSibling) {
                choices.insertBefore(slot, row.nextSibling);
            } else {
                choices.appendChild(slot);
            }
            return slot;
        }

        function previewChoiceInput(row) {
            var inputs = row.getElementsByTagName('input');
            var i;
            for (i = 0; i < inputs.length; i++) {
                var type = String(inputs[i].type || '').toLowerCase();
                if (type !== 'checkbox' && type !== 'radio') {
                    continue;
                }
                var current = inputs[i];
                var nested = false;
                while (current && current !== row) {
                    if (current.getAttribute && current.getAttribute('data-sdf-field')) {
                        nested = true;
                        break;
                    }
                    current = current.parentNode;
                }
                if (!nested) {
                    return inputs[i];
                }
            }
            return null;
        }

        function previewValueHit(value, values) {
            var i;
            for (i = 0; i < (values || []).length; i++) {
                if (String(value) === String(values[i]) || flatText(value) === flatText(values[i])) {
                    return true;
                }
            }
            return false;
        }
    }

    if (window.AJS && AJS.toInit) {
        AJS.toInit(start);
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
