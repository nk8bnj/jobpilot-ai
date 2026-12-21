import { jobSchema } from './job.schema';

const job = {
  originalUrl: 'https://example.org/jobs/1',
  company: 'Example',
  title: 'Developer',
  description: 'Build dashboards.',
};

it('parses metadata without requiring a publication date', () => {
  const input = {
    ...job,
    locationScope: 'RESTRICTED',
    countries: ['UA', 'PL'],
    utcOffsets: [-12, 5.75, 14],
    employmentType: 'FULL_TIME',
    seniority: ['MID', 'SENIOR'],
    sourceUpdatedAt: '2026-12-01T10:00:00+02:00',
    expiresAt: '2027-01-01T00:00:00Z',
  };
  expect(jobSchema.parse(input)).toEqual({
    ...input,
    sourceUpdatedAt: new Date(input.sourceUpdatedAt),
    expiresAt: new Date(input.expiresAt),
  });
});

it('rejects the retired country field even when it agrees with countries', () => {
  expect(jobSchema.safeParse({ ...job, country: 'UA' }).success).toBe(false);
  expect(
    jobSchema.safeParse({
      ...job,
      country: 'UA',
      locationScope: 'RESTRICTED',
      countries: ['UA'],
    }).success,
  ).toBe(false);
});

it('distinguishes missing geography from worldwide eligibility', () => {
  expect(jobSchema.parse(job)).toMatchObject({
    locationScope: 'UNKNOWN',
    countries: [],
    utcOffsets: [],
    seniority: [],
  });
  expect(jobSchema.parse({ ...job, locationScope: 'WORLDWIDE' })).toMatchObject(
    {
      locationScope: 'WORLDWIDE',
      countries: [],
    },
  );
});

it.each([
  { locationScope: 'RESTRICTED', countries: [] },
  { locationScope: 'WORLDWIDE', countries: ['UA'] },
  { locationScope: 'UNKNOWN', countries: ['UA'] },
  { countries: ['UA'] },
  { locationScope: 'RESTRICTED', countries: ['ZZ'] },
  { locationScope: 'RESTRICTED', countries: ['ua'] },
  { locationScope: 'RESTRICTED', countries: ['UA', 'UA'] },
  { locationScope: 'EUROPE' },
  { utcOffsets: [-13] },
  { utcOffsets: [15] },
  { seniority: ['Mid-level'] },
  { employmentType: 'Full Time' },
  { sourceUpdatedAt: 'yesterday' },
  { expiresAt: 123 },
])('rejects invalid metadata %j', (fields) => {
  expect(jobSchema.safeParse({ ...job, ...fields }).success).toBe(false);
});
