import { JobsService } from '../src/modules/jobs/jobs.service';
import { readLocalJobs } from '../src/modules/sources/local-source';
import { localJobs } from './fixtures/jobs';
import { CandidateService } from '../src/modules/candidate/candidate.service';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

it('reads the saved profile and resume', async () => {
  const app = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  try {
    const db = app.get(PrismaService);
    const settings = { skills: ['React'], remoteOnly: true };
    const text = 'Example candidate with React experience';
    const user = await db.user.create({
      data: {
        profiles: { create: { settings } },
        resumes: { create: { text } },
      },
    });

    const saved = await db.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { profiles: true, resumes: true },
    });
    expect(saved.profiles).toMatchObject([
      { userId: user.id, version: 1, settings },
    ]);
    expect(saved.resumes).toMatchObject([
      { userId: user.id, version: 1, text },
    ]);
    await expect(
      db.resume.create({ data: { userId: user.id, version: 1, text } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  } finally {
    await app.close();
  }
}, 30000);

it('keeps a single demo profile and resume across restarts and isolates owners', async () => {
  const app = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  try {
    const db = app.get(PrismaService);
    const candidates = app.get(CandidateService);
    const owner = '79d5c462-b998-4c0b-889d-f44720a1d931';
    const saved = await candidates.read(owner);
    expect(saved.profile).toMatchObject({
      version: 1,
      settings: {
        skills: ['React', 'TypeScript'],
        remoteOnly: true,
        country: 'UA',
      },
    });
    expect(saved.resume).toMatchObject({
      version: 1,
      text: expect.stringContaining('React and TypeScript'),
    });

    const other = await db.user.create({ data: {} });
    expect(await candidates.read(other.id)).toEqual({
      profile: null,
      resume: null,
    });
    const input = {
      settings: { skills: ['Vue'], remoteOnly: false, country: 'PL' },
      resume: 'Example Vue developer',
    };
    await expect(
      candidates.save(other.id, { ...input, userId: owner }),
    ).rejects.toThrow();
    await candidates.save(other.id, input);
    await candidates.save(other.id, { ...input, resume: 'Updated example' });
    const updated = await candidates.read(other.id);
    expect(updated.profile).toMatchObject({
      userId: other.id,
      version: 1,
      settings: input.settings,
    });
    expect(updated.resume).toMatchObject({
      userId: other.id,
      version: 2,
      text: 'Updated example',
    });
    expect(await candidates.read(owner)).toEqual(saved);
  } finally {
    await app.close();
  }
}, 30000);

it('imports five jobs twice and keeps four original records', async () => {
  const app = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  try {
    const db = app.get(PrismaService);
    const service = app.get(JobsService);
    const { jobs } = readLocalJobs(localJobs);
    const [a, , , c] = jobs;
    expect(await service.importJobs(jobs)).toEqual({
      inserted: 4,
      duplicates: 1,
    });
    expect(await service.importJobs(jobs)).toEqual({
      inserted: 0,
      duplicates: 5,
    });
    expect(await db.job.count({ where: { source: 'local' } })).toBe(4);

    expect(
      await service.importJobs([
        { ...a, originalUrl: 'https://example.org/new-location' },
        {
          ...c,
          originalUrl: 'https://EXAMPLE.org/jobs/c?utm_source=test#about',
        },
      ]),
    ).toEqual({ inserted: 0, duplicates: 2 });

    for (const job of [a, c]) {
      const saved = await db.job.findFirstOrThrow({
        where: { source: job.source, originalUrl: job.originalUrl },
      });
      expect(saved).toMatchObject({
        ...job,
        externalId: job.externalId ?? null,
        monthlySalaryUsd: job.monthlySalaryUsd ?? null,
      });
    }
    expect(
      await service.importJobs([
        { ...a, externalId: 'another-id' },
        { ...c, originalUrl: c.originalUrl + '?id=2' },
        { ...a, source: 'other' },
        { ...c, source: 'other' },
      ]),
    ).toEqual({ inserted: 4, duplicates: 0 });
  } finally {
    await app.close();
  }
}, 30000);

it('prevents duplicates during concurrent imports', async () => {
  const app = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  try {
    const service = app.get(JobsService);
    const jobs = readLocalJobs(localJobs).jobs.map((job) => ({
      ...job,
      source: 'concurrent',
    }));
    const results = await Promise.all([
      service.importJobs(jobs),
      service.importJobs(jobs),
    ]);
    expect(results[0].inserted + results[1].inserted).toBe(4);
    expect(
      await app
        .get(PrismaService)
        .job.count({ where: { source: 'concurrent' } }),
    ).toBe(4);
  } finally {
    await app.close();
  }
}, 30000);
