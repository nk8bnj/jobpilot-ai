import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { JobInput } from './job.schema';
import { normalizeJobUrl } from './normalize-job-url';

@Injectable()
export class JobsService {
  constructor(private readonly db: PrismaService) {}

  async importJobs(jobs: readonly (JobInput & { source: string })[]) {
    const data = jobs.map((job) => ({
      ...job,
      fallbackUrl:
        job.externalId === undefined ? normalizeJobUrl(job.originalUrl) : null,
    }));
    const { count } = await this.db.job.createMany({
      data,
      skipDuplicates: true,
    });
    return { inserted: count, duplicates: jobs.length - count };
  }
}
