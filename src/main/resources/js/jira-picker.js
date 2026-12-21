/* Calendar and clock for date, time and date-time questions. Same layout as the Jira picker. */
(function () {
    var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    var MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var MONTHS_EN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    var DAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    var pop = null;
    var openInput = null;
    var viewYear = 2026;
    var viewMonth = 11;
    var draft = null;

    function russian() {
        var lang = '';
        if (document.documentElement) {
            lang = (document.documentElement.getAttribute('lang') || '').toLowerCase();
        }
        if (!lang && window.AJS && AJS.params && AJS.params.userLocale) {
            lang = String(AJS.params.userLocale).toLowerCase();
        }
        if (lang.indexOf('en') === 0) {
            return false;
        }
        return true;
    }

    function translated(key, fallback) {
        if (window.AJS && AJS.I18n && AJS.I18n.getText) {
            var value = AJS.I18n.getText(key);
            if (value && value !== key) {
                return value;
            }
        }
        return fallback;
    }

    function phrase(name) {
        if (name === 'time') {
            return translated('ru.saael.dynamicfields.picker.time', 'Выберите время');
        }
        if (name === 'today') {
            return translated('ru.saael.dynamicfields.picker.today', 'Сегодня');
        }
        if (name === 'now') {
            return translated('ru.saael.dynamicfields.picker.now', 'Сейчас');
        }
        if (name === 'week') {
            return translated('ru.saael.dynamicfields.picker.week', 'нд');
        }
        if (name === 'timeLabel') {
            return translated('ru.saael.dynamicfields.picker.timeLabel', 'Время');
        }
        return translated('ru.saael.dynamicfields.picker.date', 'Выберите дату');
    }

    // Literal keys so the plugin packs these phrases into the page.
    function pickerPhrases() {
        return [
            AJS.I18n.getText('ru.saael.dynamicfields.picker.date'),
            AJS.I18n.getText('ru.saael.dynamicfields.picker.time'),
            AJS.I18n.getText('ru.saael.dynamicfields.picker.today'),
            AJS.I18n.getText('ru.saael.dynamicfields.picker.now'),
            AJS.I18n.getText('ru.saael.dynamicfields.picker.week'),
            AJS.I18n.getText('ru.saael.dynamicfields.picker.timeLabel')
        ];
    }

    function pad(n) {
        n = Number(n);
        return (n < 10 ? '0' : '') + n;
    }

    function trim(value) {
        return value == null ? '' : String(value).replace(/^\s+|\s+$/g, '');
    }

    function months() {
        return russian() ? MONTHS : MONTHS_EN;
    }

    function monthsShort() {
        return russian() ? MONTHS_SHORT : MONTHS_EN_SHORT;
    }

    function dayNames() {
        return russian() ? DAYS : DAYS_EN;
    }

    function monthIndex(token) {
        var text = String(token || '').toLowerCase();
        var lists = [MONTHS_SHORT, MONTHS, MONTHS_EN_SHORT, MONTHS_EN];
        var i;
        var n;
        for (i = 0; i < lists.length; i++) {
            for (n = 0; n < lists[i].length; n++) {
                if (lists[i][n].toLowerCase() === text) {
                    return n;
                }
            }
        }
        return -1;
    }

    function blankDraft() {
        var now = new Date();
        return {
            hasDate: false,
            hasTime: false,
            y: now.getFullYear(),
            m: now.getMonth(),
            d: now.getDate(),
            h: now.getHours(),
            min: now.getMinutes()
        };
    }

    function parseDateParts(text) {
        var raw = trim(text);
        var iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
        if (iso) {
            return {y: Number(iso[1]), m: Number(iso[2]) - 1, d: Number(iso[3])};
        }
        var dotted = /^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/.exec(raw);
        if (dotted) {
            var year = Number(dotted[3]);
            if (year < 100) {
                year += 2000;
            }
            return {y: year, m: Number(dotted[2]) - 1, d: Number(dotted[1])};
        }
        var named = /^(\d{1,2})\/([^\s/]+)\/(\d{2,4})/.exec(raw);
        if (named) {
            var index = monthIndex(named[2]);
            var namedYear = Number(named[3]);
            if (index >= 0) {
                if (namedYear < 100) {
                    namedYear += 2000;
                }
                return {y: namedYear, m: index, d: Number(named[1])};
            }
        }
        return null;
    }

    function parseTimeParts(text) {
        var match = /(\d{1,2}):(\d{2})/.exec(String(text || ''));
        if (!match) {
            return null;
        }
        var h = Number(match[1]);
        var min = Number(match[2]);
        if (h > 23 || min > 59) {
            return null;
        }
        return {h: h, min: min};
    }

    function validDay(parts) {
        if (!parts) {
            return false;
        }
        var date = new Date(parts.y, parts.m, parts.d);
        return date.getFullYear() === parts.y && date.getMonth() === parts.m && date.getDate() === parts.d;
    }

    function readDraft(kind, text) {
        var draftValue = blankDraft();
        var date = parseDateParts(text);
        var time = parseTimeParts(text);
        if (kind !== 'time' && validDay(date)) {
            draftValue.hasDate = true;
            draftValue.y = date.y;
            draftValue.m = date.m;
            draftValue.d = date.d;
        }
        if (kind !== 'date' && time) {
            draftValue.hasTime = true;
            draftValue.h = time.h;
            draftValue.min = time.min;
        }
        return draftValue;
    }

    function isoDate(value) {
        return value.y + '-' + pad(value.m + 1) + '-' + pad(value.d);
    }

    function isoTime(value) {
        return pad(value.h) + ':' + pad(value.min);
    }

    function canonical(kind, value) {
        if (kind === 'time') {
            return value.hasTime ? isoTime(value) : '';
        }
        if (!value.hasDate) {
            return '';
        }
        if (kind === 'datetime') {
            return isoDate(value) + 'T' + isoTime(value);
        }
        return isoDate(value);
    }

    function prettyDate(value) {
        return value.d + '/' + monthsShort()[value.m] + '/' + String(value.y).slice(2);
    }

    function pretty(kind, value) {
        if (kind === 'time') {
            return value.hasTime ? isoTime(value) : '';
        }
        if (!value.hasDate) {
            return '';
        }
        if (kind === 'datetime') {
            return prettyDate(value) + ' ' + isoTime(value);
        }
        return prettyDate(value);
    }

    function promptFor(kind) {
        if (kind === 'time') {
            return phrase('time');
        }
        return phrase('date');
    }

    function footerText(kind, value) {
        var shown = pretty(kind, value);
        return shown || promptFor(kind);
    }

    function emit(input) {
        var events = ['input', 'change'];
        var i;
        for (i = 0; i < events.length; i++) {
            var event;
            if (document.createEvent) {
                event = document.createEvent('HTMLEvents');
                event.initEvent(events[i], true, false);
                input.dispatchEvent(event);
            }
        }
    }

    function paintInput(input, kind, value, notify) {
        var stored = canonical(kind, value);
        var shown = pretty(kind, value);
        input.setAttribute('data-sdf-iso', stored);
        input.setAttribute('data-sdf-kind', kind);
        if (notify) {
            input.value = stored;
            emit(input);
        }
        input.value = shown;
        if (!shown) {
            input.setAttribute('placeholder', promptFor(kind));
        }
    }

    function isoWeek(year, month, day) {
        var date = new Date(year, month, day);
        date.setHours(0, 0, 0, 0);
        var dayNum = date.getDay() || 7;
        date.setDate(date.getDate() + 4 - dayNum);
        var yearStart = new Date(date.getFullYear(), 0, 1);
        return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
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

    function button(className, text) {
        var node = el('button', className, text);
        node.type = 'button';
        return node;
    }

    function icon(kind) {
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '16');
        svg.setAttribute('height', '16');
        svg.setAttribute('aria-hidden', 'true');
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('fill', 'currentColor');
        if (kind === 'time') {
            path.setAttribute('d', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 11.3l4.2 2.5-.9 1.5L11 14V7h2v6.3z');
        } else {
            path.setAttribute('d', 'M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm12 8H5v10h14V10z');
        }
        svg.appendChild(path);
        return svg;
    }

    function closePop() {
        if (pop && pop.parentNode) {
            pop.parentNode.removeChild(pop);
        }
        pop = null;
        openInput = null;
        draft = null;
    }

    function placePop() {
        if (!pop || !openInput) {
            return;
        }
        var rect = openInput.getBoundingClientRect();
        var width = pop.offsetWidth;
        var height = pop.offsetHeight;
        var left = rect.left;
        var top = rect.bottom + 4;
        if (left + width > window.innerWidth - 8) {
            left = window.innerWidth - width - 8;
        }
        if (left < 8) {
            left = 8;
        }
        if (top + height > window.innerHeight - 8 && rect.top - height - 4 > 8) {
            top = rect.top - height - 4;
        }
        pop.style.left = left + 'px';
        pop.style.top = top + 'px';
    }

    function commit(close) {
        if (!openInput || !draft) {
            return;
        }
        var kind = openInput.getAttribute('data-sdf-kind') || 'date';
        paintInput(openInput, kind, draft, true);
        if (close) {
            closePop();
        } else {
            renderPop();
        }
    }

    function shiftMonth(delta) {
        viewMonth += delta;
        if (viewMonth < 0) {
            viewMonth = 11;
            viewYear -= 1;
        } else if (viewMonth > 11) {
            viewMonth = 0;
            viewYear += 1;
        }
        renderPop();
    }

    function sameDay(value, year, month, day) {
        return value && value.hasDate && value.y === year && value.m === month && value.d === day;
    }

    function renderCalendar(kind) {
        var names = dayNames();
        var now = new Date();
        var table = el('table', 'sdf-cal-grid');
        var head = document.createElement('thead');
        var headRow = document.createElement('tr');
        headRow.appendChild(el('th', 'sdf-cal-wk', phrase('week')));
        var d;
        for (d = 0; d < names.length; d++) {
            headRow.appendChild(el('th', null, names[d]));
        }
        head.appendChild(headRow);
        table.appendChild(head);
        var body = document.createElement('tbody');
        var first = new Date(viewYear, viewMonth, 1);
        var offset = (first.getDay() + 6) % 7;
        var cursor = new Date(viewYear, viewMonth, 1 - offset);
        var week;
        for (week = 0; week < 6; week++) {
            var row = document.createElement('tr');
            var weekDay = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
            row.appendChild(el('td', 'sdf-cal-week', String(isoWeek(weekDay.getFullYear(), weekDay.getMonth(), weekDay.getDate()))));
            for (d = 0; d < 7; d++) {
                var cell = document.createElement('td');
                var year = cursor.getFullYear();
                var month = cursor.getMonth();
                var day = cursor.getDate();
                var dayButton = button('sdf-cal-day', String(day));
                dayButton.setAttribute('data-y', String(year));
                dayButton.setAttribute('data-m', String(month));
                dayButton.setAttribute('data-d', String(day));
                if (month !== viewMonth) {
                    dayButton.className += ' sdf-cal-out';
                }
                if (sameDay(draft, year, month, day)) {
                    dayButton.className += ' sdf-cal-on';
                } else if (year === now.getFullYear() && month === now.getMonth() && day === now.getDate()) {
                    dayButton.className += draft && draft.hasDate ? ' sdf-cal-now' : ' sdf-cal-on';
                }
                cell.appendChild(dayButton);
                row.appendChild(cell);
                cursor.setDate(cursor.getDate() + 1);
            }
            body.appendChild(row);
        }
        table.appendChild(body);
        return table;
    }

    function renderClock() {
        var box = el('div', 'sdf-cal-clock');
        var hours = el('div', 'sdf-cal-hours');
        var h;
        for (h = 0; h < 24; h++) {
            var hour = button('sdf-cal-tick', pad(h));
            hour.setAttribute('data-hour', String(h));
            if (draft && draft.hasTime && draft.h === h) {
                hour.className += ' sdf-cal-on';
            }
            hours.appendChild(hour);
        }
        box.appendChild(hours);
        var minutes = el('div', 'sdf-cal-mins');
        var step;
        for (step = 0; step < 60; step += 5) {
            var minute = button('sdf-cal-tick', pad(step));
            minute.setAttribute('data-minute', String(step));
            if (draft && draft.hasTime && draft.min === step) {
                minute.className += ' sdf-cal-on';
            }
            minutes.appendChild(minute);
        }
        box.appendChild(minutes);
        return box;
    }

    function renderTimeRow() {
        var row = el('div', 'sdf-cal-time');
        row.appendChild(el('span', 'sdf-cal-time-label', phrase('timeLabel')));
        var downH = button('sdf-cal-spin', '\u2039');
        downH.setAttribute('data-spin', 'h-');
        var upH = button('sdf-cal-spin', '\u203a');
        upH.setAttribute('data-spin', 'h+');
        var downM = button('sdf-cal-spin', '\u2039');
        downM.setAttribute('data-spin', 'm-');
        var upM = button('sdf-cal-spin', '\u203a');
        upM.setAttribute('data-spin', 'm+');
        row.appendChild(downH);
        row.appendChild(el('span', 'sdf-cal-hh', pad(draft.h)));
        row.appendChild(upH);
        row.appendChild(el('span', 'sdf-cal-colon', ':'));
        row.appendChild(downM);
        row.appendChild(el('span', 'sdf-cal-hh', pad(draft.min)));
        row.appendChild(upM);
        return row;
    }

    function renderPop() {
        if (!openInput) {
            return;
        }
        var kind = openInput.getAttribute('data-sdf-kind') || 'date';
        var fresh = el('div', 'sdf-cal');
        fresh.setAttribute('data-sdf-pop', '1');
        var bar = el('div', 'sdf-cal-bar');
        if (kind === 'time') {
            bar.appendChild(el('span', 'sdf-cal-title sdf-cal-title-only', phrase('timeLabel')));
        } else {
            var prev = button('sdf-cal-nav', '\u2039');
            prev.setAttribute('data-nav', '-1');
            var next = button('sdf-cal-nav', '\u203a');
            next.setAttribute('data-nav', '1');
            bar.appendChild(prev);
            bar.appendChild(el('span', 'sdf-cal-title', months()[viewMonth] + ', ' + viewYear));
            bar.appendChild(next);
        }
        fresh.appendChild(bar);
        var today = button('sdf-cal-today', kind === 'time' ? phrase('now') : phrase('today'));
        today.setAttribute('data-today', '1');
        fresh.appendChild(today);
        if (kind === 'time') {
            fresh.appendChild(renderClock());
        } else {
            fresh.appendChild(renderCalendar(kind));
            if (kind === 'datetime') {
                fresh.appendChild(renderTimeRow());
            }
        }
        fresh.appendChild(el('div', 'sdf-cal-foot', footerText(kind, draft)));
        fresh.addEventListener('mousedown', function (event) {
            event.preventDefault();
        });
        fresh.addEventListener('click', onPopClick);
        if (pop && pop.parentNode) {
            pop.parentNode.replaceChild(fresh, pop);
        } else {
            document.body.appendChild(fresh);
        }
        pop = fresh;
        placePop();
    }

    function selectDay(year, month, day) {
        var kind = openInput.getAttribute('data-sdf-kind') || 'date';
        draft.hasDate = true;
        draft.y = year;
        draft.m = month;
        draft.d = day;
        if (kind === 'datetime') {
            draft.hasTime = true;
            viewYear = year;
            viewMonth = month;
            commit(false);
            return;
        }
        commit(true);
    }

    function selectToday() {
        var kind = openInput.getAttribute('data-sdf-kind') || 'date';
        var now = new Date();
        if (kind === 'time') {
            draft.hasTime = true;
            draft.h = now.getHours();
            draft.min = now.getMinutes();
            commit(true);
            return;
        }
        draft.hasDate = true;
        draft.y = now.getFullYear();
        draft.m = now.getMonth();
        draft.d = now.getDate();
        viewYear = draft.y;
        viewMonth = draft.m;
        if (kind === 'datetime') {
            draft.hasTime = true;
            draft.h = now.getHours();
            draft.min = now.getMinutes();
        }
        commit(true);
    }

    function spin(action) {
        if (action === 'h-') {
            draft.h = (draft.h + 23) % 24;
        } else if (action === 'h+') {
            draft.h = (draft.h + 1) % 24;
        } else if (action === 'm-') {
            draft.min = (draft.min + 59) % 60;
        } else if (action === 'm+') {
            draft.min = (draft.min + 1) % 60;
        }
        draft.hasTime = true;
        if (draft.hasDate) {
            commit(false);
        } else {
            renderPop();
        }
    }

    function onPopClick(event) {
        var node = event.target;
        while (node && node !== pop) {
            if (node.getAttribute) {
                if (node.getAttribute('data-nav')) {
                    shiftMonth(Number(node.getAttribute('data-nav')));
                    return;
                }
                if (node.getAttribute('data-today')) {
                    selectToday();
                    return;
                }
                if (node.getAttribute('data-y')) {
                    selectDay(Number(node.getAttribute('data-y')), Number(node.getAttribute('data-m')), Number(node.getAttribute('data-d')));
                    return;
                }
                if (node.getAttribute('data-hour') != null && node.getAttribute('data-hour') !== '') {
                    draft.h = Number(node.getAttribute('data-hour'));
                    draft.hasTime = true;
                    renderPop();
                    return;
                }
                if (node.getAttribute('data-minute') != null && node.getAttribute('data-minute') !== '') {
                    draft.min = Number(node.getAttribute('data-minute'));
                    draft.hasTime = true;
                    commit(true);
                    return;
                }
                if (node.getAttribute('data-spin')) {
                    spin(node.getAttribute('data-spin'));
                    return;
                }
            }
            node = node.parentNode;
        }
    }

    function open(input) {
        if (openInput === input && pop) {
            closePop();
            return;
        }
        closePop();
        openInput = input;
        var kind = input.getAttribute('data-sdf-kind') || 'date';
        draft = readDraft(kind, input.getAttribute('data-sdf-iso') || '');
        if (!draft.hasDate) {
            var now = new Date();
            viewYear = now.getFullYear();
            viewMonth = now.getMonth();
        } else {
            viewYear = draft.y;
            viewMonth = draft.m;
        }
        renderPop();
    }

    function attach(input, kind) {
        if (!input || input.getAttribute('data-sdf-picker') === '1') {
            return;
        }
        if (kind !== 'date' && kind !== 'time' && kind !== 'datetime') {
            return;
        }
        input.setAttribute('data-sdf-picker', '1');
        input.setAttribute('data-sdf-kind', kind);
        input.type = 'text';
        input.readOnly = true;
        input.setAttribute('autocomplete', 'off');
        if ((' ' + input.className + ' ').indexOf(' sdf-jira-input ') < 0) {
            input.className = trim(input.className + ' sdf-jira-input');
        }
        var parent = input.parentNode;
        var wrap = document.createElement('span');
        wrap.className = 'sdf-jira-field';
        parent.insertBefore(wrap, input);
        wrap.appendChild(input);
        var trigger = button('sdf-jira-cal', '');
        trigger.setAttribute('aria-label', promptFor(kind));
        trigger.setAttribute('tabindex', '-1');
        trigger.appendChild(icon(kind));
        wrap.appendChild(trigger);
        paintInput(input, kind, readDraft(kind, input.value), false);
        function show(event) {
            if (event) {
                event.preventDefault();
            }
            open(input);
        }
        input.addEventListener('click', show);
        trigger.addEventListener('click', show);
    }

    function sync(input) {
        if (!input || input.getAttribute('data-sdf-picker') !== '1') {
            return;
        }
        var kind = input.getAttribute('data-sdf-kind') || 'date';
        var source = input.getAttribute('data-sdf-iso');
        if (!trim(source)) {
            source = input.value;
        }
        paintInput(input, kind, readDraft(kind, source), false);
    }

    document.addEventListener('mousedown', function (event) {
        if (!pop || !openInput) {
            return;
        }
        var target = event.target;
        if (pop.contains && pop.contains(target)) {
            return;
        }
        var wrap = openInput.parentNode;
        if (wrap && wrap.contains && wrap.contains(target)) {
            return;
        }
        closePop();
    }, true);

    document.addEventListener('keydown', function (event) {
        if (event.keyCode === 27) {
            closePop();
        }
    });

    window.addEventListener('resize', placePop);
    window.addEventListener('scroll', placePop, true);

    window.SaaelJiraPicker = {
        attach: attach,
        sync: sync
    };
})();
