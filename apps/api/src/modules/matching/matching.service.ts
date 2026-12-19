import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';
import { profileSettingsSchema } from '../candidate/profile-settings';
import { filterJob } from './filter-job';

@Injectable()
export class MatchingService {
  constructor(private readonly db: PrismaService) {}

  async evaluate(ownerId: string, jobId: string) {
    const profile = await this.db.profile.findFirstOrThrow({
      where: { userId: z.uuid().parse(ownerId) },
      orderBy: { version: 'desc' },
      select: { id: true, settings: true },
    });
    const job = await this.db.job.findUniqueOrThrow({
      where: { id: z.uuid().parse(jobId) },
      select: { workMode: true, country: true, monthlySalaryUsd: true },
    });
    const decision = filterJob(
      profileSettingsSchema.parse(profile.settings),
      job,
    );
    const key = { profileId: profile.id, jobId };
    return this.db.filterDecision.upsert({
      where: { profileId_jobId: key },
      create: { ...key, ...decision },
      update: decision,
    });
  }
}
