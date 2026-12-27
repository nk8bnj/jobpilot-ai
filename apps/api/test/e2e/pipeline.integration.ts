import { CandidateService } from '../../src/modules/candidate/candidate.service';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/database/prisma.service';
import { demoOwnerId } from '../../src/modules/candidate/demo-owner';
import { JobsService } from '../../src/modules/jobs/jobs.service';
import { readHimalayasPage } from '../../src/modules/sources/himalayas/mapper';
import { MatchingService } from '../../src/modules/matching/matching.service';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { PipelineService } from '../../src/modules/pipeline/pipeline.service';

const execute = promisify(execFile);
async function run() {
  const { stdout } = await execute('pnpm', ['--silent', 'pipeline:local']);
  return JSON.parse(stdout) as unknown;
}

it('runs the CLI twice without duplicating analyses or previews', async () => {
  const app = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  try {
    const db = app.get(PrismaService);
    const first = {
      received: 5,
      invalid: 0,
      inserted: 4,
      duplicates: 1,
      uniqueJobs: 4,
      filtered: 1,
      modelCalls: 3,
      reused: 0,
      successful: 2,
      errors: 1,
      createdPreviews: 2,
    };
    expect(await run()).toEqual(first);
    const snapshot = async () => ({
      jobs: await db.job.findMany({ orderBy: { publishedAt: 'asc' } }),
      matches: await db.jobMatch.findMany({ orderBy: { id: 'asc' } }),
      previews: await db.notification.findMany({ orderBy: { id: 'asc' } }),
    });
    const before = await snapshot();
    expect(before.jobs).toHaveLength(4);
    const [a, b, c, d] = before.jobs;
    expect(before.matches).toHaveLength(3);
    expect(before.matches.some((m) => m.jobId === b.id)).toBe(false);
    expect(before.matches.find((m) => m.jobId === d.id)).toMatchObject({
      error: 'INVALID_JSON',
      score: null,
    });
    expect(before.previews).toHaveLength(2);
    for (const job of [a, c]) {
      const preview = before.previews.find((p) => p.jobId === job.id);
      expect(preview).toMatchObject({ userId: demoOwnerId, channel: 'LOCAL' });
      expect(preview?.text).toContain(job.originalUrl);
      expect(preview?.text).toContain('React, TypeScript');
    }
    expect(before.previews.find((p) => p.jobId === c.id)?.text).toContain(
      'Зарплата не указана',
    );
    expect(await run()).toEqual({
      ...first,
      inserted: 0,
      duplicates: 5,
      modelCalls: 0,
      reused: 3,
      createdPreviews: 0,
    });
    expect(await snapshot()).toEqual(before);
  } finally {
    await app.close();
  }
}, 60000);

describe('Himalayas local pipeline', () => {
  const module = Test.createTestingModule({ imports: [AppModule] });
  let app: Awaited<ReturnType<typeof module.compile>>;
  beforeAll(async () => {
    app = await module.compile();
  });
  afterAll(async () => {
    await app.close();
  });
  const offer = {
    guid: 'https://himalayas.app/companies/example/jobs/engineer',
    applicationLink: 'https://himalayas.app/example/apply?ref=test',
    title: 'Engineer',
    companyName: 'Example',
    description: 'React',
    timezoneRestrictions: [],
    locationRestrictions: ['Ukraine'],
    pubDate: 1704067200,
    expiryDate: 2051222400,
  };
  it('updates a job in place, clears withdrawn pay and ignores stale copies', async () => {
    const jobs = app.get(JobsService);
    const db = app.get(PrismaService);
    const [first, changed] = readHimalayasPage({
      jobs: [
        {
          ...offer,
          minSalary: 1000,
          currency: 'USD',
          salaryPeriod: 'fortnightly',
        },
        { ...offer, pubDate: offer.pubDate + 1, title: 'Updated' },
      ],
    }).jobs;
    const {
      jobIds: [id],
    } = await jobs.importHimalayas([first]);
    await jobs.importHimalayas([changed, first]);
    await jobs.importHimalayas([first]);
    expect(await db.job.findUniqueOrThrow({ where: { id } })).toMatchObject({
      title: 'Updated',
      salaryPeriod: null,
      salaryMin: null,
      salaryCurrency: null,
    });
  });

  it('reuses timestamp-only edits and invalidates dependent results on a content change', async () => {
    const jobs = app.get(JobsService);
    const analyze = app.get(MatchingService);
    const notes = app.get(NotificationsService);
    const input = { ...offer, guid: offer.guid + '-cache' };
    const sync = (version: number, description = 'React') =>
      jobs.importHimalayas(
        readHimalayasPage({
          jobs: [{ ...input, pubDate: input.pubDate + version, description }],
        }).jobs,
      );
    const {
      jobIds: [id],
    } = await sync(0);
    const first = await analyze.analyze(demoOwnerId, id);
    await notes.preview(demoOwnerId, first.match!.id);
    await sync(1);
    expect((await analyze.analyze(demoOwnerId, id)).modelCalled).toBe(false);
    expect((await sync(1, 'Conflicting')).conflicts).toBe(1);
    await sync(2, 'TypeScript');
    expect((await analyze.analyze(demoOwnerId, id)).modelCalled).toBe(true);
    expect(
      (await notes.listPreviews(demoOwnerId)).some((n) => n.jobId === id),
    ).toBe(false);
  });

  it('runs the Himalayas command twice without reanalysis or duplicate previews', async () => {
    const runCli = async () => {
      const { stdout } = await execute(process.execPath, [
        '-r',
        'ts-node/register',
        '-r',
        './test/e2e/himalayas-fetch.ts',
        'src/himalayas-pipeline.ts',
        '--q',
        'React',
      ]);
      return JSON.parse(stdout) as unknown;
    };
    expect(await runCli()).toMatchObject({
      received: 3,
      invalid: 1,
      duplicates: 1,
      inserted: 1,
      modelCalls: 1,
      createdPreviews: 1,
    });
    expect(await runCli()).toMatchObject({
      unchanged: 1,
      modelCalls: 0,
      reused: 1,
      createdPreviews: 0,
    });

    const journal = await app
      .get(NotificationsService)
      .listPreviews(demoOwnerId);
    const previews = journal.filter((n) =>
      n.text.includes('https://himalayas.app/apply?ref=original'),
    );
    expect(previews).toHaveLength(1);
    expect(previews[0].text).toContain('Himalayas · https://himalayas.app');
  }, 60000);

  it('does not delete a newer listing on a stale expired status', async () => {
    const listing = { ...offer, guid: offer.guid + '-stale-status' };
    const request = jest
      .fn()
      .mockResolvedValueOnce(Response.json({ jobs: [listing] }))
      .mockResolvedValueOnce(
        Response.json({
          job: {
            ...listing,
            pubDate: listing.pubDate - 2,
            expiryDate: listing.pubDate - 1,
          },
        }),
      );
    const result = await app
      .get(PipelineService)
      .runHimalayas(demoOwnerId, { q: 'React' }, request);
    expect(result).toMatchObject({
      removed: 0,
      unavailable: 1,
      createdPreviews: 0,
    });
    expect(
      await app.get(PrismaService).job.count({
        where: { source: 'himalayas', externalId: listing.guid },
      }),
    ).toBe(1);
  });

  it('keeps unavailable records, removes closed jobs and purges expired data even on a search error', async () => {
    const pipeline = app.get(PipelineService);
    const db = app.get(PrismaService);
    const run = (input: typeof offer, status: number) =>
      pipeline.runHimalayas(
        demoOwnerId,
        { q: 'React' },
        jest
          .fn()
          .mockResolvedValueOnce(Response.json({ jobs: [input] }))
          .mockResolvedValueOnce(
            status === 200
              ? Response.json({ job: input })
              : new Response(null, { status }),
          ),
      );
    const listing = { ...offer, guid: offer.guid + '-cleanup' };
    const where = { source: 'himalayas', externalId: listing.guid };
    const local = await db.job.count({ where: { source: 'local' } });
    expect(await run(listing, 200)).toMatchObject({ createdPreviews: 1 });
    await run(listing, 404);
    expect(await db.job.count({ where })).toBe(1);
    expect(await run(listing, 410)).toMatchObject({
      removed: 1,
      createdPreviews: 0,
    });
    expect(await db.job.count({ where })).toBe(0);
    expect(await run(listing, 200)).toMatchObject({
      inserted: 0,
      modelCalls: 0,
      createdPreviews: 0,
      suppressed: 1,
    });
    expect(
      await run({ ...listing, pubDate: listing.pubDate + 1 }, 200),
    ).toMatchObject({ inserted: 1, modelCalls: 1 });
    await db.job.updateMany({ where, data: { expiresAt: new Date(0) } });
    await expect(
      pipeline.runHimalayas(
        demoOwnerId,
        { q: 'React' },
        jest.fn().mockRejectedValue(new Error('offline')),
      ),
    ).rejects.toThrow('offline');
    expect(await db.job.count({ where })).toBe(0);
    expect(await run(listing, 200)).toMatchObject({
      inserted: 0,
      suppressed: 1,
    });
    expect(await db.job.count({ where: { source: 'local' } })).toBe(local);
  });

  it('keeps jobs on empty pages and honors only current expiry revisions', async () => {
    const pipeline = app.get(PipelineService);
    const db = app.get(PrismaService);
    const record = {
      ...offer,
      guid: offer.guid + '-expiry',
      locationRestrictions: ['Poland'],
    };
    const run = (jobs: unknown[]) =>
      pipeline.runHimalayas(
        demoOwnerId,
        { q: 'React' },
        jest.fn().mockResolvedValue(Response.json({ jobs })),
      );
    const where = { source: 'himalayas', externalId: record.guid };
    expect(await run([record])).toMatchObject({ filtered: 1, modelCalls: 0 });
    await run([]);
    await run([
      { ...record, pubDate: record.pubDate - 1, expiryDate: record.pubDate },
    ]);
    expect(await db.job.count({ where })).toBe(1);
    await run([
      {
        ...record,
        pubDate: record.pubDate + 1,
        expiryDate: record.pubDate + 2,
      },
    ]);
    expect(await db.job.count({ where })).toBe(0);
    expect(await run([record])).toMatchObject({ inserted: 0, suppressed: 1 });
  });

  it('remembers the newer revision reported closed by the status endpoint', async () => {
    const listing = { ...offer, guid: offer.guid + '-closed-version' };
    const closed = {
      ...listing,
      pubDate: listing.pubDate + 3,
      expiryDate: listing.pubDate + 4,
    };
    const request = jest
      .fn()
      .mockResolvedValueOnce(Response.json({ jobs: [listing] }))
      .mockResolvedValueOnce(Response.json({ job: closed }));
    const result = await app
      .get(PipelineService)
      .runHimalayas(demoOwnerId, { q: 'React' }, request);
    expect(result.removed).toBe(1);
    const page = readHimalayasPage({
      jobs: [{ ...listing, pubDate: listing.pubDate + 2 }],
    });
    expect(await app.get(JobsService).importHimalayas(page.jobs)).toMatchObject(
      { inserted: 0, suppressed: 1, jobIds: [] },
    );
  });

  it('remembers expiry even before the first insert and purges elapsed markers', async () => {
    const jobs = app.get(JobsService);
    const db = app.get(PrismaService);
    const guid = offer.guid + '-already-expired';
    const where = { externalId: guid };
    const [expired, older] = readHimalayasPage({
      jobs: [
        {
          ...offer,
          guid,
          pubDate: offer.pubDate + 2,
          expiryDate: offer.pubDate + 3,
        },
        { ...offer, guid },
      ],
    }).jobs;
    await jobs.importHimalayas([expired]);
    expect(await jobs.importHimalayas([older])).toMatchObject({
      inserted: 0,
      suppressed: 1,
    });
    await db.himalayasClosure.update({
      where,
      data: { retainUntil: new Date(0) },
    });
    await jobs.removeHimalayas();
    expect(await db.himalayasClosure.findUnique({ where })).toBeNull();
  });

  it('does not choose arbitrarily between conflicting copies on one page', async () => {
    const a = { ...offer, guid: offer.guid + '-conflict' };
    const page = readHimalayasPage({ jobs: [a, { ...a, title: 'Different' }] });
    expect(await app.get(JobsService).importHimalayas(page.jobs)).toMatchObject(
      { inserted: 0, conflicts: 1, jobIds: [] },
    );
  });

  it('makes no external request without a complete profile or the required pay period', async () => {
    const db = app.get(PrismaService);
    const pipeline = app.get(PipelineService);
    const request = jest.fn().mockResolvedValue(Response.json({ jobs: [] }));
    const other = await db.user.create({ data: {} });
    await expect(
      pipeline.runHimalayas(other.id, { q: 'React' }, request),
    ).rejects.toThrow('Missing profile or resume');
    expect(await app.get(NotificationsService).listPreviews(other.id)).toEqual(
      [],
    );
    expect(request).not.toHaveBeenCalled();
    const [database] = await db.$queryRaw<
      { name: string }[]
    >`SELECT current_database() AS name`;
    expect(database.name).toBe('jobpilot_test');
    await db.$executeRaw`ALTER TYPE "SalaryPeriod" RENAME VALUE 'FORTNIGHT' TO 'TEST_MISSING'`;
    try {
      await expect(
        pipeline.runHimalayas(demoOwnerId, { q: 'React' }, request),
      ).rejects.toThrow('FORTNIGHT');
      expect(request).not.toHaveBeenCalled();
    } finally {
      await db.$executeRaw`ALTER TYPE "SalaryPeriod" RENAME VALUE 'TEST_MISSING' TO 'FORTNIGHT'`;
    }
  });
});

it('updates only demo search settings from a local file and ignores repeated input', async () => {
  const app = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  try {
    const candidates = app.get(CandidateService);
    const before = await candidates.read(demoOwnerId);
    for (let i = 0; i < 2; i++)
      await execute('pnpm', [
        '--silent',
        'profile:local',
        'test/fixtures/preferences.json',
      ]);
    const after = await candidates.read(demoOwnerId);
    expect(after.resume).toEqual(before.resume);
    expect(after.profile).toMatchObject({
      version: before.profile!.version + 1,
      settings: { currentSkills: ['react', 'typescript', 'javascript'] },
    });
  } finally {
    await app.close();
  }
}, 30000);

it('explains invalid CLI preferences without printing values or unknown keys', async () => {
  const result = execute('pnpm', [
    '--silent',
    'profile:local',
    'test/fixtures/invalid-preferences.json',
  ]);
  await expect(result).rejects.toMatchObject({
    code: 1,
    stderr: expect.stringContaining(
      'commercialExperienceMonths: expected a non-negative integer',
    ),
  });
  await expect(result).rejects.toMatchObject({
    stderr: expect.stringContaining(
      'coreStack.frontend: Frontend stack required',
    ),
  });
  await expect(result).rejects.toMatchObject({
    stderr: expect.not.stringContaining('PRIVATE_'),
  });
}, 30000);
