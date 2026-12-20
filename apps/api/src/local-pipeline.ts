import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { localJobs } from '../test/fixtures/jobs';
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
    const stats = await app
      .get(PipelineService)
      .runLocal(demoOwnerId, localJobs);
    console.log(JSON.stringify(stats, null, 2));
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  console.error(
    'Local pipeline failed. Check configuration, PostgreSQL, migrations and demo seed.',
  );
  process.exitCode = 1;
});
