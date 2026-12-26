import { salarySelect } from '../jobs/salary';
import type { Prisma } from '../../../generated/prisma/client';
import { MockModel } from '../ai/mock-model';
import { parseAnalysis } from '../ai/analysis';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';
import { profileSettingsSchema } from '../candidate/profile-settings';
import { filterJob } from './filter-job';

@Injectable()
export class MatchingService {
  constructor(
    private readonly db: PrismaService,
    private readonly model: MockModel,
  ) {}

  evaluate(ownerId: string, jobId: string) {
    return this.evaluateWith(this.db, ownerId, jobId);
  }

  private async evaluateWith(
    db: Prisma.TransactionClient,
    ownerId: string,
    jobId: string,
  ) {
    const profile = await db.profile.findFirstOrThrow({
      where: { userId: z.uuid().parse(ownerId) },
      orderBy: { version: 'desc' },
      select: { id: true, settings: true },
    });
    const job = await db.job.findUniqueOrThrow({
      where: { id: z.uuid().parse(jobId) },
      select: {
        workMode: true,
        expiresAt: true,
        locationScope: true,
        countries: true,
        utcOffsets: true,
        ...salarySelect,
      },
    });
    const decision = filterJob(
      profileSettingsSchema.parse(profile.settings),
      job,
      new Date(),
    );
    const key = { profileId: profile.id, jobId };
    return db.filterDecision.upsert({
      where: { profileId_jobId: key },
      create: { ...key, ...decision },
      update: decision,
    });
  }

  analyze(
    ownerId: string,
    jobId: string,
    options: { retryFailed?: boolean } = {},
  ) {
    const userId = z.uuid().parse(ownerId);
    return this.db.$transaction(async (tx) => {
      // Use the same lock as CandidateService.save while selecting versions
      // and running the synchronous local model.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const decision = await this.evaluateWith(tx, userId, jobId);
      if (!decision.eligible)
        return { decision, match: null, modelCalled: false };

      const resume = await tx.resume.findFirstOrThrow({
        where: { userId },
        orderBy: { version: 'desc' },
        select: { id: true, text: true },
      });
      const analysisKey = {
        profileId: decision.profileId,
        jobId,
        resumeId: resume.id,
        rulesVersion: 'mock-v1',
      };
      const previous = await tx.jobMatch.findUnique({ where: { analysisKey } });
      if (previous && (!previous.error || !options.retryFailed)) {
        return { decision, match: previous, modelCalled: false };
      }

      const job = await tx.job.findUniqueOrThrow({
        where: { id: jobId },
        select: { source: true, externalId: true, description: true },
      });
      const result = parseAnalysis(this.model.analyze(job, resume.text));
      const data =
        result.error === null
          ? { ...result.data, error: null }
          : { score: null, error: result.error };
      const match = await tx.jobMatch.upsert({
        where: { analysisKey },
        create: { ...analysisKey, ...data },
        update: data,
      });
      return { decision, match, modelCalled: true };
    });
  }
}
