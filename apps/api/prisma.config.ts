import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { defineConfig } from 'prisma/config';
import { validateEnv } from './src/config/env.schema';

const file = resolve(__dirname, '../../.env');
if (process.env.NODE_ENV !== 'test' && existsSync(file)) {
  loadEnvFile(file);
}

function datasourceUrl() {
  const env = validateEnv(process.env);
  const url = new URL('postgresql://127.0.0.1');
  url.port = String(env.POSTGRES_PORT);
  url.username = env.POSTGRES_USER;
  url.password = env.POSTGRES_PASSWORD;
  url.pathname = encodeURIComponent(env.POSTGRES_DB);
  return url.href;
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'ts-node prisma/seed.ts' },
  datasource: { url: datasourceUrl() },
});
