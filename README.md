# JobPilot AI

Персональный помощник для поиска работы. Цель первой версии — отбирать вакансии по профилю и резюме, объяснять совпадения и присылать их в Telegram.

## Локальное окружение

Установи Node.js через nvm и используй pnpm 10.31.0. Выполни из корня проекта

```sh
nvm install
nvm use
node --version
pnpm --version
```

Ожидаемые версии — Node.js v24.22.1 и pnpm 10.31.0. nvm читает версию Node.js из `.nvmrc`, а `package.json` указывает версии обоих инструментов. Если pnpm ещё не установлен, после выбора Node.js выполни `npm install --global pnpm@10.31.0`.

## Запуск API

Из корня проекта установи зависимости по зафиксированным версиям и запусти NestJS из `apps/api` в режиме разработки.

```sh
pnpm install --frozen-lockfile
pnpm --filter @jobpilot/api dev
```

Во втором терминале выполни `curl -i http://127.0.0.1:3000/health`. Ожидается HTTP 200 и `{"status":"ok"}`. Этот маршрут проверяет доступность API. База данных пока не требуется. Для остановки сервера нажми Ctrl+C.

## Проверки

```sh
pnpm --filter @jobpilot/api typecheck
pnpm --filter @jobpilot/api lint
pnpm --filter @jobpilot/api format:check
pnpm --filter @jobpilot/api test
```

## Локальные данные

Храни секреты в локальном `.env`, личные файлы — в каталоге `private/` в корне проекта. В `.env.example` допускаются только примеры без секретов. Для тестов используй вымышленные данные.
