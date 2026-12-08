# Отдельный пользовательский портал JSM через плагин

## Статус (2.14.0)

| Что | Где |
|---|---|
| Кастомный портал | `/plugins/servlet/custom-portal` |
| WYSIWYG-конструктор | Администрирование → Конструктор портала |
| Динамические поля | В форме create (тот же `/form`) |
| Редирект со штатного портала | Чекбокс в конструкторе (server filter + JS) |

## Редирект `/servicedesk/customer`

Работает в два слоя:

1. **Servlet filter** `after-encoding` на `/servicedesk/customer*` — 302 на кастомный портал (логин `/user/` и ассеты не трогаем).
2. **JS** `stock-portal-redirect.js` в контексте `customerportal` — запасной путь для SPA, если HTML-хит filter не поймал.

После включения сохраните конструктор и откройте штатный портал в новой вкладке (лучше с очисткой кэша).

## WYSIWYG-конструктор

Как визуальный редактор макета:

- артборд страниц Home / Desk / Create / Requests / Request;
- инструменты: текст, hero, rect, image, button, nav, виджеты данных JSM;
- слои, drag, resize-ручки, z-order, hide/lock;
- инспектор свойств + брендинг сайта и флаг редиректа;
- undo/redo, zoom, сохранение layout + branding.

Кастомный портал читает layout и раскладывает элементы; виджеты (`portalGrid`, `createForm`, …) наполняются живыми данными `servicedeskapi`.
