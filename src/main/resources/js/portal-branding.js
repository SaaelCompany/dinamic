(function ($) {
    'use strict';

    function contextPath() {
        var root = document.getElementById('cp-branding-app');
        return (root && root.getAttribute('data-context-path')) || (window.AJS && AJS.contextPath && AJS.contextPath()) || '';
    }

    function readInitial() {
        var root = document.getElementById('cp-branding-app');
        if (!root) {
            return {};
        }
        try {
            return JSON.parse(root.getAttribute('data-branding') || '{}');
        } catch (e) {
            return {};
        }
    }

    function message(text, type) {
        var host = document.getElementById('cp-branding-messages');
        if (!host) {
            return;
        }
        host.innerHTML = '';
        var flag = document.createElement('div');
        flag.className = 'aui-message aui-message-' + (type || 'info');
        flag.appendChild(document.createTextNode(text));
        host.appendChild(flag);
    }

    function render() {
        var data = readInitial();
        var root = document.getElementById('cp-branding-app');
        if (!root) {
            return;
        }
        root.innerHTML = ''
            + '<form id="cp-branding-form" class="aui">'
            +   '<div class="field-group"><label for="cp-brand">Название</label>'
            +   '<input class="text long-field" id="cp-brand" name="brandName" type="text"/></div>'
            +   '<div class="field-group"><label for="cp-tagline">Подзаголовок</label>'
            +   '<input class="text long-field" id="cp-tagline" name="tagline" type="text"/></div>'
            +   '<div class="field-group"><label for="cp-accent">Акцент</label>'
            +   '<input class="text" id="cp-accent" name="accentColor" type="text" placeholder="#1FA7A0"/></div>'
            +   '<div class="field-group"><label for="cp-ink">Основной цвет текста</label>'
            +   '<input class="text" id="cp-ink" name="inkColor" type="text" placeholder="#102A33"/></div>'
            +   '<div class="field-group"><label for="cp-logo">URL логотипа</label>'
            +   '<input class="text long-field" id="cp-logo" name="logoUrl" type="text"/></div>'
            +   '<div class="field-group"><label for="cp-css">Свой CSS</label>'
            +   '<textarea class="textarea long-field" id="cp-css" name="customCss" rows="8"></textarea></div>'
            +   '<div class="field-group"><label for="cp-redirect">'
            +   '<input type="checkbox" class="checkbox" id="cp-redirect" name="redirectStockPortal"/> '
            +   'Перенаправлять штатный /servicedesk/customer на кастомный портал</label></div>'
            +   '<div class="buttons-container"><div class="buttons">'
            +   '<button type="submit" class="aui-button aui-button-primary">Сохранить</button>'
            +   '</div></div>'
            + '</form>';

        $('#cp-brand').val(data.brandName || '');
        $('#cp-tagline').val(data.tagline || '');
        $('#cp-accent').val(data.accentColor || '');
        $('#cp-ink').val(data.inkColor || '');
        $('#cp-logo').val(data.logoUrl || '');
        $('#cp-css').val(data.customCss || '');
        $('#cp-redirect').prop('checked', !!data.redirectStockPortal);

        $('#cp-branding-form').on('submit', function (e) {
            e.preventDefault();
            var payload = {
                brandName: $('#cp-brand').val(),
                tagline: $('#cp-tagline').val(),
                accentColor: $('#cp-accent').val(),
                inkColor: $('#cp-ink').val(),
                logoUrl: $('#cp-logo').val(),
                customCss: $('#cp-css').val(),
                redirectStockPortal: $('#cp-redirect').is(':checked')
            };
            $.ajax({
                url: contextPath() + '/rest/dynamic-fields/1.0/portal-branding',
                method: 'PUT',
                contentType: 'application/json',
                data: JSON.stringify(payload),
                headers: { 'X-Atlassian-Token': 'no-check' }
            }).done(function () {
                message('Сохранено. Откройте кастомный портал, чтобы увидеть изменения.', 'success');
            }).fail(function (xhr) {
                message('Не удалось сохранить: ' + (xhr.status || ''), 'error');
            });
        });
    }

    $(render);
})(window.AJS && AJS.$ ? AJS.$ : window.jQuery);
