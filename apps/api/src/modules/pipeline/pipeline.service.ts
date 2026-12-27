import { profileSettingsSchema } from '../candidate/profile-settings';
import {
  checkHimalayasJob,
  searchHimalayas,
} from '../sources/himalayas/client';
import { Injectable } from '@nestjs/common';
import { CandidateService } from '../candidate/candidate.service';
import { JobsService } from '../jobs/jobs.service';
import { MatchingService } from '../matching/matching.service';
import { NotificationsService } from '../notifications/notifications.service';
import { readLocalJobs } from '../sources/local-source';

@Injectable()
export class PipelineService {
  constructor(
    private readonly candidates: CandidateService,
    private readonly jobs: JobsService,
    private readonly matching: MatchingService,
    private readonly notifications: NotificationsService,
  ) {}

  private async readSettings(ownerId: string) {
    const { profile, resume } = await this.candidates.read(ownerId);
    if (!profile || !resume) throw new Error('Missing profile or resume');
    return profileSettingsSchema.parse(profile.settings);
  }

  async runLocal(ownerId: string, records: readonly unknown[]) {
    await this.readSettings(ownerId);
    const { jobs, rejected } = readLocalJobs(records);
    const { inserted, duplicates, jobIds } = await this.jobs.importJobs(jobs);
    return this.process(ownerId, jobIds, {
      received: records.length,
      invalid: rejected.length,
      inserted,
      duplicates,
    });
  }

  async runHimalayas(
    ownerId: string,
    query: { q: string; country?: string; page?: number },
    request: typeof fetch = fetch,
  ) {
    const settings = await this.readSettings(ownerId);
    const country = query.country ?? settings.country;
    await this.jobs.assertHimalayasSchema();
    const removed = await this.jobs.removeHimalayas();
    const { jobs, rejected } = await searchHimalayas(
      { q: query.q, country, page: query.page ?? 1 },
      request,
    );
    const { jobIds, ...counts } = await this.jobs.importHimalayas(jobs);
    const stats = {
      received: jobs.length + rejected.length,
      invalid: rejected.length,
      ...counts,
    };
    const checks = { removed: removed + counts.removed, unavailable: 0 };
    const result = await this.process(ownerId, jobIds, stats, async (id) => {
      const row = await this.jobs.activeHimalayasJob(id);
      if (!row?.externalId || !row.sourceUpdatedAt) return false;
      const check = await checkHimalayasJob(
        row.externalId,
        row.sourceUpdatedAt,
        request,
      );
      const { status } = check;
      if (status === 'closed')
        checks.removed += await this.jobs.removeHimalayas({
          id,
          sourceUpdatedAt: row.sourceUpdatedAt,
          closedVersion: check.version,
        });
      if (status === 'unavailable') checks.unavailable++;
      return status === 'open';
    });
    return { ...result, ...checks };
  }

  private async process<T extends object>(
    ownerId: string,
    jobIds: string[],
    counts: T,
    canPreview?: (id: string) => Promise<boolean>,
  ) {
    const stats = {
      ...counts,
      uniqueJobs: jobIds.length,
      filtered: 0,
      modelCalls: 0,
      reused: 0,
      successful: 0,
      errors: 0,
      createdPreviews: 0,
    };
    for (const jobId of jobIds) {
      const { match, modelCalled } = await this.matching.analyze(
        ownerId,
        jobId,
      );
      if (!match) {
        stats.filtered++;
        continue;
      }
      if (modelCalled) stats.modelCalls++;
      else stats.reused++;
      if (match.error) {
        stats.errors++;
        continue;
      }
      stats.successful++;
      if (canPreview && match.matches.length && !(await canPreview(jobId)))
        continue;
      const result = await this.notifications.preview(ownerId, match.id);
      if (result === 'created') stats.createdPreviews++;
    }
    return stats;
  }
}
