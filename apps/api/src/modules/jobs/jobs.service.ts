import {
  syncHimalayas,
  removeHimalayas,
  type ClosureCheck,
} from './himalayas-import';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { JobInput } from './job.schema';
import { normalizeJobUrl } from './normalize-job-url';

@Injectable()
export class JobsService {
  constructor(private readonly db: PrismaService) {}

  async assertHimalayasSchema() {
    const [row] = await this.db.$queryRaw<{ ready: boolean }[]>`
      SELECT 'FORTNIGHT' = ANY(enum_range(NULL::"SalaryPeriod")::text[]) AS ready
    `;
    if (!row.ready) throw new Error('Missing FORTNIGHT migration');
    await this.db.himalayasClosure.findFirst({ select: { externalId: true } });
  }

  importHimalayas(jobs: readonly (JobInput & { source: 'himalayas' })[]) {
    return this.db.$transaction((tx) => syncHimalayas(tx, jobs));
  }

  removeHimalayas(closed?: ClosureCheck) {
    return this.db.$transaction((tx) => removeHimalayas(tx, closed));
  }

  async activeHimalayasJob(id: string) {
    return this.db.job.findFirst({
      where: { id, source: 'himalayas', expiresAt: { gt: new Date() } },
      select: { externalId: true, sourceUpdatedAt: true },
    });
  }

  async importJobs(jobs: readonly (JobInput & { source: string })[]) {
    const data = jobs.map((job) => ({
      ...job,
      fallbackUrl:
        job.externalId === undefined ? normalizeJobUrl(job.originalUrl) : null,
    }));
    if (!data.length) return { inserted: 0, duplicates: 0, jobIds: [] };
    const [created, saved] = await this.db.$transaction([
      this.db.job.createMany({ data, skipDuplicates: true }),
      this.db.job.findMany({
        where: {
          OR: data.map(({ source, externalId, fallbackUrl }) =>
            fallbackUrl !== null
              ? { source, fallbackUrl }
              : { source, externalId },
          ),
        },
        select: { id: true },
        orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }],
      }),
    ]);
    return {
      inserted: created.count,
      duplicates: jobs.length - created.count,
      jobIds: saved.map((job) => job.id),
    };
  }
}
