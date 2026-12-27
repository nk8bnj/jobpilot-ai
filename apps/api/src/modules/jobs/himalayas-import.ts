import { isDeepStrictEqual } from 'node:util';
import type { Job, Prisma } from '../../../generated/prisma/client';
import type { JobInput } from './job.schema';

type Incoming = JobInput & { source: 'himalayas' };
type Tx = Prisma.TransactionClient;

function content(job: Incoming | Job) {
  return {
    title: job.title,
    company: job.company,
    originalUrl: job.originalUrl,
    description: job.description,
    workMode: job.workMode ?? null,
    locationScope: job.locationScope,
    countries: [...job.countries].sort(),
    utcOffsets: [...job.utcOffsets].sort((a, b) => a - b),
    seniority: [...job.seniority].sort(),
    employmentType: job.employmentType ?? null,
    salaryMin: job.salaryMin == null ? null : Number(job.salaryMin),
    salaryMax: job.salaryMax == null ? null : Number(job.salaryMax),
    salaryCurrency: job.salaryCurrency ?? null,
    salaryPeriod: job.salaryPeriod ?? null,
    expiresAt: job.expiresAt ?? null,
  };
}

async function clearResults(tx: Tx, ids: string[]) {
  const where = { jobId: { in: ids } };
  await tx.notification.deleteMany({ where });
  await tx.jobMatch.deleteMany({ where });
  await tx.filterDecision.deleteMany({ where });
}

export type ClosureCheck = {
  id: string;
  sourceUpdatedAt: Date;
  closedVersion: Date;
};

// Serialize local import and cleanup even when there is no job row left to lock.
async function lockClosures(tx: Tx) {
  await tx.$executeRaw`LOCK TABLE himalayas_closures IN SHARE ROW EXCLUSIVE MODE`;
}

export async function removeHimalayas(tx: Tx, closed?: ClosureCheck) {
  await lockClosures(tx);
  if (!closed)
    await tx.himalayasClosure.deleteMany({
      where: { retainUntil: { lte: new Date() } },
    });
  const rows = closed
    ? await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM jobs WHERE source='himalayas' AND id=${closed.id}::uuid AND source_updated_at=${closed.sourceUpdatedAt} FOR UPDATE`
    : await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM jobs WHERE source='himalayas' AND expires_at<=CURRENT_TIMESTAMP ORDER BY external_id FOR UPDATE`;
  return removeRows(tx, rows, closed?.closedVersion);
}

async function removeRows(
  tx: Tx,
  rows: { id: string }[],
  closedVersion?: Date,
  expiredGuid?: string,
) {
  const ids = rows.map((row) => row.id);
  if (!ids.length && !expiredGuid) return 0;
  await tx.$executeRaw`
    INSERT INTO himalayas_closures (external_id, source_updated_at, retain_until)
    SELECT external_id, GREATEST(source_updated_at, ${closedVersion ?? null}::timestamptz),
           GREATEST(expires_at, CURRENT_TIMESTAMP + INTERVAL '30 days')
    FROM jobs WHERE id = ANY(${ids}::uuid[]) AND source='himalayas'
    UNION ALL
    SELECT ${expiredGuid ?? null}::text, ${closedVersion ?? null}::timestamptz, CURRENT_TIMESTAMP + INTERVAL '30 days'
    WHERE ${expiredGuid ?? null}::text IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM jobs WHERE source='himalayas' AND external_id=${expiredGuid ?? null})
    ON CONFLICT (external_id) DO UPDATE SET
      source_updated_at=GREATEST(himalayas_closures.source_updated_at, EXCLUDED.source_updated_at),
      retain_until=GREATEST(himalayas_closures.retain_until,EXCLUDED.retain_until)
  `;
  if (!ids.length) return 0;
  await clearResults(tx, ids);
  const result = await tx.job.deleteMany({
    where: { source: 'himalayas', id: { in: ids } },
  });
  return result.count;
}

type Revision = {
  externalId: string;
  sourceUpdatedAt: Date;
  expiresAt: Date;
  data: ReturnType<typeof content>;
  conflict: boolean;
};

function latestRevisions(records: readonly Incoming[]) {
  const latest = new Map<string, Revision>();
  for (const job of records) {
    const { externalId, sourceUpdatedAt, expiresAt } = job;
    if (!externalId || !sourceUpdatedAt || !expiresAt)
      throw new Error('Incomplete Himalayas identity or dates');
    const previous = latest.get(externalId);
    if (!previous || sourceUpdatedAt > previous.sourceUpdatedAt) {
      latest.set(externalId, {
        externalId,
        sourceUpdatedAt,
        expiresAt,
        data: content(job),
        conflict: false,
      });
    } else if (
      +sourceUpdatedAt === +previous.sourceUpdatedAt &&
      !isDeepStrictEqual(previous.data, content(job))
    ) {
      previous.conflict = true;
    }
  }
  // Lock jobs in a consistent order across concurrent imports.
  return [...latest.values()].sort((a, b) =>
    a.externalId.localeCompare(b.externalId),
  );
}

async function saveActive(
  tx: Tx,
  { externalId, sourceUpdatedAt, data }: Revision,
) {
  const key = { source: 'himalayas', externalId };
  const created = await tx.job.createManyAndReturn({
    data: [{ ...key, ...data, sourceUpdatedAt }],
    select: { id: true },
    skipDuplicates: true,
  });
  if (created.length) return { id: created[0].id, status: 'inserted' } as const;
  await tx.$queryRaw`SELECT id FROM jobs WHERE source='himalayas' AND external_id=${externalId} FOR UPDATE`;
  const saved = await tx.job.findUniqueOrThrow({
    where: { source_externalId: key },
  });
  const { id } = saved;
  const delta = sourceUpdatedAt.getTime() - Number(saved.sourceUpdatedAt);
  const changed = !isDeepStrictEqual(data, content(saved));
  if (delta === 0 && changed) return { id, status: 'conflicts' } as const;
  if (delta <= 0) return { id, status: 'unchanged' } as const;
  if (changed) await clearResults(tx, [id]);
  await tx.job.update({
    where: { id },
    data: changed ? { ...data, sourceUpdatedAt } : { sourceUpdatedAt },
  });
  return { id, status: changed ? 'updated' : 'unchanged' } as const;
}

export async function syncHimalayas(tx: Tx, records: readonly Incoming[]) {
  const latest = latestRevisions(records);
  await lockClosures(tx);
  const closures = await tx.himalayasClosure.findMany({
    where: {
      externalId: { in: latest.map((r) => r.externalId) },
      retainUntil: { gt: new Date() },
    },
  });
  const versions = new Map(
    closures.map((c) => [c.externalId, c.sourceUpdatedAt]),
  );
  const stats = {
    inserted: 0,
    updated: 0,
    unchanged: 0,
    conflicts: 0,
    expired: 0,
    suppressed: 0,
    removed: 0,
    duplicates: records.length - latest.length,
    jobIds: [] as string[],
  };
  for (const revision of latest) {
    if (revision.conflict) {
      stats.conflicts++;
      continue;
    }
    const closed = versions.get(revision.externalId);
    if (closed && revision.sourceUpdatedAt <= closed) {
      stats.suppressed++;
      continue;
    }
    if (revision.expiresAt <= new Date()) {
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM jobs WHERE source='himalayas' AND external_id=${revision.externalId} AND source_updated_at < ${revision.sourceUpdatedAt} FOR UPDATE`;
      stats.removed += await removeRows(
        tx,
        rows,
        revision.sourceUpdatedAt,
        revision.externalId,
      );
      stats.expired++;
      continue;
    }
    const { id, status } = await saveActive(tx, revision);
    stats[status]++;
    if (status !== 'conflicts') stats.jobIds.push(id);
  }
  return stats;
}
