# Разработка

Менеджер пакетов — Yarn classic. npm-скриптов запуска нет, хотя корневой README
всё ещё говорит `npm start`. Исправление README — [задача 008](tasks/008-readme.md).

Node: `.nvmrc` содержит `24`. В `package.json` допускаются `^22.22.2`, `^24.15.0` и `>=26`.

```bash
yarn install
yarn dev          # http://localhost:5173
yarn test
yarn typecheck
yarn lint
yarn format:check
yarn build        # tsc -b, затем vite build
yarn build:extension  # то же приложение как расширение Chrome, в dist-extension
yarn preview      # http://localhost:3000
```

`yarn format` переписывает файлы. Порт dev-сервера — 5173: 4000 на этой машине занят.

## Что проверяет pre-commit

Husky запускает lint-staged. Для `js/mjs/cjs/ts/tsx` — ESLint с `--fix` и Prettier,
для `json/css/html/md/yml/yaml` — Prettier. Раньше шаблон был `*.{js,ts}` и не видел
ни одного `.tsx`.

## Тесты

Vitest, окружение jsdom, файл настройки `src/test/setup.ts`.
Тесты ядра, которым нужен `node:crypto`, идут в окружении node.
Типы тестов вынесены в `tsconfig.test.json`, чтобы код приложения не видел `process`
и `Buffer`.

Последний прогон после доделки плана: 26 файлов, 260 тестов, `tsc -b` и `eslint .` без замечаний.

Покрыты RFC-векторы TOTP/HOTP, HMAC-SHA-1 против `node:crypto`, Steam-коды против
`browserify-steam-totp` 1.0.3, миграция старого хранилища, битое хранилище, форма,
меню, диалоги, уведомления, хуки и страница.

## Сборка и выкладка

Первая сборка нового кода: основной файл около 407 КБ (131 КБ gzip), ленивый `jsqr`
около 130 КБ (47 КБ gzip). Старая сборка была около 3 МБ, из них gzip основного
куска 423 КБ плюс 465 КБ копии для IE 11.

- Firebase: `firebase.json` указывает на `dist`, все пути ведут на `index.html`,
  заголовки описаны в [security.md](security.md). `.firebaserc` не менялся.
- CI и Dockerfile в проекте не используются. Файлы, которые сессия ZCode добавила
  4 декабря, удалены в тот же день.

## Ветка

`refactor/reliability-and-cleanup`, создана от `main` и не запушена.
Коммита с этой работой нет — [задача 010](tasks/010-commit.md).
