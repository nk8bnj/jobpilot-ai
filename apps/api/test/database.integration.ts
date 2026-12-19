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

it('stores local jobs with their original URLs and missing values', async () => {
  const app = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  try {
    const db = app.get(PrismaService);
    const { jobs } = readLocalJobs(localJobs);
    const [a, , , c] = jobs;
    for (const job of [a, c]) {
      const { id } = await db.job.create({ data: job });
      const saved = await db.job.findUniqueOrThrow({ where: { id } });
      expect(saved).toMatchObject({
        ...job,
        externalId: job.externalId ?? null,
        monthlySalaryUsd: job.monthlySalaryUsd ?? null,
      });
    }
  } finally {
    await app.close();
  }
}, 30000);
