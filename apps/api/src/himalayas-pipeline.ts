import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { parseArgs } from 'node:util';
import { HimalayasHttpError } from './modules/sources/himalayas/client';
import { AppModule } from './app.module';
import { demoOwnerId } from './modules/candidate/demo-owner';
import { PipelineService } from './modules/pipeline/pipeline.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    if (app.get(ConfigService).get('NODE_ENV') === 'production') {
      console.error('Local pipeline is disabled in production.');
      process.exitCode = 1;
      return;
    }
    const { values } = parseArgs({
      options: {
        q: { type: 'string' },
        country: { type: 'string' },
        page: { type: 'string' },
      },
    });
    if (!values.q) throw new Error('Missing query');
    const stats = await app.get(PipelineService).runHimalayas(demoOwnerId, {
      q: values.q,
      country: values.country,
      page: Number(values.page ?? 1),
    });
    console.log(JSON.stringify(stats, null, 2));
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  if (error instanceof HimalayasHttpError)
    console.error(error.message, 'Retry-After', error.retryAfter ?? 'unknown');
  else
    console.error(
      'Himalayas pipeline failed. Check --q, --country, --page, connection, migrations and demo profile.',
    );
  process.exitCode = 1;
});
