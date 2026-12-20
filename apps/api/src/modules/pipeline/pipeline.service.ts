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

  async runLocal(ownerId: string, records: readonly unknown[]) {
    const { profile, resume } = await this.candidates.read(ownerId);
    if (!profile || !resume) throw new Error('Missing profile or resume');
    const { jobs, rejected } = readLocalJobs(records);
    const { inserted, duplicates, jobIds } = await this.jobs.importJobs(jobs);
    const stats = {
      received: records.length,
      invalid: rejected.length,
      inserted,
      duplicates,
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
      const result = await this.notifications.preview(ownerId, match.id);
      if (result === 'created') stats.createdPreviews++;
    }
    return stats;
  }
}
