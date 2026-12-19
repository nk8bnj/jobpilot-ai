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

Перед первым запуском скопируй `.env.example` в корневой `.env`, если файла ещё нет. Укажи в `POSTGRES_PASSWORD` уникальный локальный пароль. Его можно сгенерировать командой `openssl rand -hex 24`.

Из корня проекта установи зависимости по зафиксированным версиям и запусти NestJS из `apps/api` в режиме разработки.

```sh
pnpm install --frozen-lockfile
pnpm --filter @jobpilot/api db:generate
pnpm --filter @jobpilot/api dev
```

Во втором терминале выполни `curl -i http://127.0.0.1:3000/health`. Ожидается HTTP 200 и `{"status":"ok"}`. Если изменил `API_PORT`, подставь его вместо 3000. Для остановки сервера нажми Ctrl+C.

При запуске NestJS проверяет `POSTGRES_DB`, `POSTGRES_USER` и `POSTGRES_PASSWORD`. Запущенная база для проверки `/health` пока не нужна. По умолчанию `NODE_ENV=development`, `API_PORT=3000`, `POSTGRES_PORT=5433`. Переменные процесса имеют приоритет над файлом. После изменения файла перезапусти API.

## Локальная PostgreSQL

Docker Compose использует тот же корневой `.env`, что и API.

```sh
docker compose --env-file .env -f infrastructure/compose.yaml up -d --wait
docker compose --env-file .env -f infrastructure/compose.yaml ps
```

Дождись статуса `healthy`. PostgreSQL 17 доступна на `127.0.0.1:5433`. Если порт занят, измени `POSTGRES_PORT` в `.env` и повтори запуск. Внутри контейнера используется порт 5432.

Чтобы остановить базу, выполни `docker compose --env-file .env -f infrastructure/compose.yaml stop`. Данные хранятся в томе `jobpilot-ai_postgres_data`. Команда `down -v` удалит том вместе с данными. Имя базы, пользователя и пароль образ применяет при первой инициализации пустого тома.

## Prisma

После установки зависимостей и изменений в `apps/api/prisma/schema.prisma` запускай `pnpm --filter @jobpilot/api db:generate`. Команда создаёт TypeScript-клиент в `apps/api/generated/prisma` и не меняет базу. Для загрузки конфигурации нужен заполненный `.env`.

Чтобы применить сохранённые миграции к локальной базе разработки, запусти PostgreSQL и выполни `pnpm --filter @jobpilot/api db:migrate`. Первая миграция создаёт таблицы users, profiles и resumes. Вторая добавляет таблицу jobs для вакансий. API подключается при первом запросе к базе. Маршрут `/health` проверяет только доступность HTTP-сервера.

## Демонстрационный кандидат

После запуска PostgreSQL и генерации клиента выполни из корня проекта

```sh
pnpm --filter @jobpilot/api db:migrate
pnpm --filter @jobpilot/api db:seed
```

Seed создаёт вымышленного кандидата с опытом React и TypeScript и обязательной удалённой работой из Украины. Команда выводит UUID кандидата. Повторный запуск сохраняет существующие данные. В режиме production заполнение отключено.

Внутренний сервис NestJS `CandidateService` принимает идентификатор владельца отдельно от данных. Метод `save` сохраняет профиль и резюме в одной транзакции, добавляя новую версию только при изменении соответствующей записи. Метод `read` возвращает последние версии владельца. HTTP-доступ к профилям пока не реализован.

## Проверки

Сначала сгенерируй клиент Prisma. Jest задаёт `NODE_ENV=test` и читает вымышленные настройки из `apps/api/test/postgres.env`. В этом режиме API пропускает корневой `.env`. Обычные тесты работают без базы.

```sh
pnpm --filter @jobpilot/api typecheck
pnpm --filter @jobpilot/api lint
pnpm --filter @jobpilot/api format:check
pnpm --filter @jobpilot/api test
```

Для интеграционной проверки выполни `pnpm --filter @jobpilot/api test:db`. Нужны Docker, оболочка sh и свободный порт 5434. Скрипт создаёт временный PostgreSQL, применяет миграции, дважды запускает seed и перезапускает контейнер. Затем Jest проверяет чтение, версии, изоляцию владельцев и сохранение тестовых вакансий. После проверки контейнер удаляется. В `test/postgres.env` допустимы только вымышленные значения.

## Локальные данные

Храни секреты в локальном `.env`, личные файлы — в каталоге `private/` в корне проекта. В `.env.example` допускаются только примеры без секретов. Для тестов используй вымышленные данные.
