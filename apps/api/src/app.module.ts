import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import { validateEnv } from './config/env.schema';
import { CandidateModule } from './modules/candidate/candidate.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { MatchingModule } from './modules/matching/matching.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PipelineService } from './modules/pipeline/pipeline.service';
import { HealthController } from './health.controller';

@Module({
  imports: [
    CandidateModule,
    JobsModule,
    MatchingModule,
    NotificationsModule,
    ConfigModule.forRoot({
      envFilePath: resolve(__dirname, '../../../.env'),
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnv,
    }),
  ],
  providers: [PipelineService],
  controllers: [HealthController],
})
export class AppModule {}
