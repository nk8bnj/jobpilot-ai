import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/database/prisma.service';
import { demoOwnerId } from '../../src/modules/candidate/demo-owner';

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
