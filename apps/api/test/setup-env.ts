import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

Object.assign(process.env, {
  NODE_ENV: 'test',
  API_PORT: '3001',
  ...parseEnv(readFileSync(join(__dirname, 'postgres.env'), 'utf8')),
});
