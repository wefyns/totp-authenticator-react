# 006. Заголовки Firebase

- **Статус:** выполнена
- **Приоритет:** высокий
- **Ветка:** `refactor/reliability-and-cleanup`
- **Создана:** 2026-12-04
- **Закрыта:** 2026-12-04

## Задача

Описать сборку и отдачу статики так, чтобы проверка качества и заголовки безопасности
были в репозитории, а не только на машине, где писался код.

## Почему

В `firebase.json` не было CSP и запрета встраивания во фрейм. В git лежал кэш `.firebase/hosting.ZGlzdA.cache`.

## Состав работы

- [x] Заголовки и кэш в `firebase.json`
- [x] `.nvmrc` и дополненный `.gitignore`
- [x] CI, Dockerfile, `.dockerignore` и каталог `nginx/` — записаны в сессии и удалены: проекту они не нужны

## Критерии приёмки

- [x] Заголовки Firebase совпадают с [security.md](../security.md)
- [x] В дереве нет `.github/workflows`, `Dockerfile`, `.dockerignore` и `nginx/`

## Итог

`firebase.json` записан около 10:33. Туда же сессия положила CI, Dockerfile и nginx. Владелец проекта это убрал: GitHub Actions, Docker и nginx проекту не нужны. Заголовки безопасности остаются только в `firebase.json`.

Форматирование дерева по-прежнему не прогонялось — [007](../tasks/007-format-and-recheck.md).

Кэш `.firebase` добавлен в `.gitignore` и убран из дерева. `.firebaserc` не менялся.
Пустые `.env`, `settings.json` и `postcss.config.js` удалены: отдельных окружений
сборки больше нет, Tailwind 4 живёт плагином Vite.

README в эту задачу не входил и остался старым — [008](../tasks/008-readme.md).
