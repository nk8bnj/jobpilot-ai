#!/bin/sh
set -eu

set -a
. ./test/postgres.env
set +a
export NODE_ENV=test API_PORT=3001

container=$(docker run --rm -d -p "127.0.0.1:$POSTGRES_PORT:5432" \
  --env-file test/postgres.env postgres:17-alpine)
trap 'docker stop "$container" >/dev/null' EXIT

for attempt in $(seq 1 30); do
  if docker exec "$container" pg_isready -q -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"; then
    prisma migrate deploy
    NODE_OPTIONS="--experimental-vm-modules" jest --runInBand --testMatch '**/database.integration.ts'
    exit 0
  fi
  sleep 1
done
echo 'Test PostgreSQL did not start within 30 seconds' >&2
exit 1
