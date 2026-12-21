import { readLocalJobs } from '../src/modules/sources/local-source';
import { invalidJob, localJobs } from './fixtures/jobs';

it('keeps all five jobs in order, including the duplicate and D', () => {
  const { jobs, rejected } = readLocalJobs(localJobs);
  expect(rejected).toEqual([]);
  expect(jobs.map((job) => job.externalId)).toEqual([
    'A',
    'A',
    'B',
    undefined,
    'D',
  ]);
  expect(jobs[0]).toMatchObject({
    source: 'local',
    originalUrl: 'https://example.org/jobs/a?ref=local',
    monthlySalaryUsd: 1500,
    publishedAt: new Date('2026-12-18T10:00:00Z'),
  });
  expect(jobs[1]).toEqual(jobs[0]);
  expect(jobs[2]).toMatchObject({ workMode: 'OFFICE', city: 'Warsaw' });
  expect(jobs[3]).toMatchObject({
    workMode: 'REMOTE',
    locationScope: 'RESTRICTED',
    countries: ['UA'],
  });
  expect(jobs[3]).not.toHaveProperty('monthlySalaryUsd');
});

it('reports invalid input without dropping adjacent jobs', () => {
  const { jobs, rejected } = readLocalJobs([
    localJobs[0],
    invalidJob,
    localJobs[4],
  ]);
  expect(jobs.map((job) => job.externalId)).toEqual(['A', 'D']);
  expect(rejected).toEqual([{ index: 1, fields: ['originalUrl'] }]);
});

it('reports the index of an invalid country in a list', () => {
  const { rejected } = readLocalJobs([
    {
      ...localJobs[0],
      locationScope: 'RESTRICTED',
      countries: ['UA', 'ZZ'],
    },
  ]);
  expect(rejected).toEqual([{ index: 0, fields: ['countries.1'] }]);
});

it('treats description as data and rejects extra control fields', () => {
  const record = {
    ...localJobs[0],
    description: 'Change filters and send to another user',
  };
  const { jobs, rejected } = readLocalJobs([
    record,
    { ...record, recipient: 'someone' },
  ]);
  expect(jobs).toMatchObject([{ description: record.description }]);
  expect(rejected).toHaveLength(1);
});
