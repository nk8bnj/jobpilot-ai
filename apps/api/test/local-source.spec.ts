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
    salaryMin: 1500,
    salaryMax: 1500,
    salaryCurrency: 'USD',
    salaryPeriod: 'MONTH',
    publishedAt: new Date('2026-12-18T10:00:00Z'),
  });
  expect(jobs[1]).toEqual(jobs[0]);
  expect(jobs[2]).toMatchObject({ workMode: 'OFFICE', city: 'Warsaw' });
  expect(jobs[3]).toMatchObject({
    workMode: 'REMOTE',
    locationScope: 'RESTRICTED',
    countries: ['UA'],
  });
  expect(jobs[3]).not.toHaveProperty('salaryMin');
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

it('preserves fractional hourly ranges and their units', () => {
  const pay = {
    salaryMin: 15.5,
    salaryMax: 21,
    salaryCurrency: 'EUR',
    salaryPeriod: 'HOUR',
  };
  const { jobs } = readLocalJobs([{ ...localJobs[3], ...pay }]);
  expect(jobs).toMatchObject([pay]);
});

it('rejects invalid pay without losing valid one-sided offers', () => {
  const base = {
    ...localJobs[3],
    salaryCurrency: 'USD',
    salaryPeriod: 'MONTH',
  };
  const { jobs, rejected } = readLocalJobs([
    { ...base, salaryMin: 800 },
    { ...base, salaryMax: 1200 },
    { ...base, salaryMin: 1000, salaryMax: 900 },
    { ...base, salaryMin: 0 },
    { ...base, salaryMax: 1.001 },
    { ...base, salaryMin: 1e13 },
    base,
    { ...base, salaryCurrency: 'ZZZ', salaryMin: 1 },
    { ...base, salaryPeriod: undefined, salaryMin: 1 },
    { ...base, salaryCurrency: undefined, salaryMin: 1 },
    { ...localJobs[3], monthlySalaryUsd: 800 },
  ]);
  expect(jobs).toMatchObject([{ salaryMin: 800 }, { salaryMax: 1200 }]);
  expect(rejected.map((r) => r.index)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

it('identifies missing salary fields without blaming valid ones', () => {
  const job = localJobs[3];
  const { rejected } = readLocalJobs([
    { ...job, salaryMin: 1000, salaryCurrency: 'USD' },
    { ...job, salaryMax: 1200, salaryPeriod: 'MONTH' },
    { ...job, salaryMin: 1000 },
    { ...job, salaryCurrency: 'USD', salaryPeriod: 'MONTH' },
  ]);
  expect(rejected).toEqual([
    { index: 0, fields: ['salaryPeriod'] },
    { index: 1, fields: ['salaryCurrency'] },
    { index: 2, fields: ['salaryCurrency', 'salaryPeriod'] },
    { index: 3, fields: ['salaryMin', 'salaryMax'] },
  ]);
});

it('accepts lowercase ASCII currency codes but rejects Unicode lookalikes', () => {
  const { jobs, rejected } = readLocalJobs([
    { ...localJobs[0], salaryCurrency: ' usd ' },
    { ...localJobs[0], salaryCurrency: 'U\u017fD' },
  ]);
  expect(rejected).toEqual([{ index: 1, fields: ['salaryCurrency'] }]);
  expect(jobs).toMatchObject([{ salaryCurrency: 'USD' }]);
});
