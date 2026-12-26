import { readHimalayasPage } from './mapper';

it('distinguishes empty results from a broken page', () => {
  expect(readHimalayasPage({ jobs: [], totalCount: 54 })).toEqual({
    jobs: [],
    rejected: [],
  });
  expect(() => readHimalayasPage({ jobs: null })).toThrow(
    'Invalid Himalayas page',
  );
});
const offer = {
  guid: 'a',
  companyName: 'Example',
  title: 'Engineer',
  applicationLink: 'https://himalayas.app/example?x=1',
  description: 'Build software',
  timezoneRestrictions: [],
  pubDate: 1704067200,
  expiryDate: 1735689600,
};

it('maps only trusted fields and keeps valid neighbours in source order', () => {
  const { jobs, rejected } = readHimalayasPage({
    jobs: [
      { ...offer, source: 'override', recipient: 'no' },
      null,
      { ...offer, guid: ' ' },
      { ...offer, applicationLink: 'http://example.org' },
      { ...offer, guid: 'b' },
    ],
  });
  expect(rejected.map((r) => r.index)).toEqual([1, 2, 3]);
  expect(jobs).toMatchObject([
    {
      source: 'himalayas',
      externalId: 'a',
      company: 'Example',
      originalUrl: offer.applicationLink,
      workMode: 'REMOTE',
      sourceUpdatedAt: new Date('2024-01-01'),
      expiresAt: new Date('2025-01-01'),
    },
    { externalId: 'b' },
  ]);
  expect(jobs[0]).not.toHaveProperty('publishedAt');
  expect(jobs[0]).not.toHaveProperty('recipient');
});
it('keeps paragraph and list text without executable or remote content', () => {
  const description =
    '<p>Linux &amp; Docker</p><style>hidden</style><script>bad()</script><img src="https://example.org/logo"><ul><li>Git</li><li>CI</li></ul>';
  const result = readHimalayasPage({
    jobs: [
      { ...offer, description },
      { ...offer, description: '<script>bad()</script>' },
    ],
  });
  expect(result.jobs[0].description).toMatch(
    /^Linux & Docker\n+[^\w]*Git\n[^\w]*CI$/,
  );
  expect(result.rejected).toEqual([{ index: 1, fields: ['description'] }]);
});
it('preserves one-sided pay and defaults only missing periods to annual', () => {
  const paid = { ...offer, minSalary: 1200, maxSalary: null, currency: 'usd' };
  const { jobs, rejected } = readHimalayasPage({
    jobs: [
      paid,
      {
        ...paid,
        minSalary: null,
        maxSalary: 1800,
        salaryPeriod: 'fortnightly',
      },
      { ...paid, minSalary: null, currency: 'EUR' },
      { ...paid, salaryPeriod: 'decade' },
      { ...paid, currency: null },
      ...['weekly', 'hourly', 'monthly', 'annual'].map((salaryPeriod) => ({
        ...paid,
        salaryPeriod,
      })),
    ],
  });
  expect(rejected.map((r) => r.index)).toEqual([3, 4]);
  expect(jobs.map((j) => j.salaryPeriod)).toEqual([
    'YEAR',
    'FORTNIGHT',
    undefined,
    'WEEK',
    'HOUR',
    'MONTH',
    'YEAR',
  ]);
  expect(jobs[0]).toMatchObject({ salaryMin: 1200, salaryCurrency: 'USD' });
  expect(jobs[1].salaryMax).toBe(1800);
  expect(jobs[2].salaryCurrency).toBeUndefined();
});
it('preserves hiring restrictions and never broadens unknown countries', () => {
  const places = [
    undefined,
    [],
    ['Ukraine', 'Poland', 'UA', 'Kosovo'],
    ['Congo', 'Turkey'],
    ['Kosovo'],
    ['Ukraine', 'Atlantis'],
  ];
  const { jobs, rejected } = readHimalayasPage({
    jobs: places.map((locationRestrictions) => ({
      ...offer,
      locationRestrictions,
    })),
  });
  expect(jobs.map((j) => [j.locationScope, j.countries])).toEqual([
    ['UNKNOWN', []],
    ['WORLDWIDE', []],
    ['RESTRICTED', ['UA', 'PL']],
    ['RESTRICTED', ['CG', 'TR']],
  ]);
  expect(rejected.map((r) => r.index)).toEqual([4, 5]);
});
it('recognizes all source offsets by value and preserves a narrower set', () => {
  const all = [
    -11, -10, -9.5, -9, -8, -7, -6, -5, -4, -3.5, -3, -2, -1, 0, 1, 2, 3, 3.5,
    4, 4.5, 5, 5.5, 5.75, 6, 6.5, 7, 8, 8.75, 9, 9.5, 10, 10.5, 11, 12, 12.75,
    13, 14,
  ];
  const restricted = [-12, ...all.slice(1)];
  const { jobs, rejected } = readHimalayasPage({
    jobs: [[...all].reverse(), [2, 5.75], restricted, [15], undefined].map(
      (timezoneRestrictions) => ({ ...offer, timezoneRestrictions }),
    ),
  });
  expect(jobs.map((j) => j.utcOffsets)).toEqual([[], [2, 5.75], restricted]);
  expect(rejected.map((r) => r.index)).toEqual([3, 4]);
});
it('maps seniority and employment without assuming an unsupported level', () => {
  const { jobs } = readHimalayasPage({
    jobs: [
      {
        ...offer,
        seniority: [
          'Entry-level',
          'Mid-level',
          'Manager',
          'Director',
          'Executive',
          'Senior',
        ],
        employmentType: 'Contractor',
      },
      { ...offer, employmentType: 'Intern' },
    ],
  });
  expect(jobs).toMatchObject([
    {
      seniority: ['ENTRY', 'MID', 'OTHER', 'EXECUTIVE', 'SENIOR'],
      employmentType: 'CONTRACT',
    },
    { employmentType: 'INTERNSHIP' },
  ]);
});
it('ignores pay metadata without amounts and isolates invalid dates', () => {
  const hidden = {
    ...offer,
    minSalary: null,
    maxSalary: null,
    currency: 'USD',
    salaryPeriod: null,
  };
  const result = readHimalayasPage({
    jobs: [
      hidden,
      { ...offer, expiryDate: 1735689600000 },
      { ...offer, pubDate: -1 },
    ],
  });
  expect(result.rejected).toEqual([
    { index: 1, fields: ['expiryDate'] },
    { index: 2, fields: ['pubDate'] },
  ]);
  expect(result.jobs[0]).not.toHaveProperty('salaryPeriod');
});

it('isolates a converter exception to the affected description', () => {
  jest.isolateModules(() => {
    const html =
      jest.requireActual<typeof import('html-to-text')>('html-to-text');
    const convert = html.compile();
    const spy = jest.spyOn(html, 'compile').mockReturnValue((text) => {
      if (text === 'broken') throw new Error('private failure');
      return convert(text);
    });
    try {
      const mapper = jest.requireActual<typeof import('./mapper')>('./mapper');
      const result = mapper.readHimalayasPage({
        jobs: [
          offer,
          { ...offer, guid: 'b', description: 'broken' },
          { ...offer, guid: 'c' },
        ],
      });
      expect(result.jobs.map((job) => job.externalId)).toEqual(['a', 'c']);
      expect(result.rejected).toEqual([{ index: 1, fields: ['description'] }]);
    } finally {
      spy.mockRestore();
    }
  });
});

it('validates currency and period only for disclosed amounts', () => {
  const hidden = {
    ...offer,
    minSalary: null,
    maxSalary: null,
    salaryPeriod: 'unknown',
    currency: 123,
  };
  const { jobs, rejected } = readHimalayasPage({
    jobs: [
      hidden,
      { ...hidden, minSalary: 1000, currency: 'USD' },
      { ...hidden, maxSalary: 2000, salaryPeriod: 'monthly' },
      { ...hidden, minSalary: 0, currency: 'USD', salaryPeriod: 'monthly' },
    ],
  });
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).not.toHaveProperty('salaryCurrency');
  expect(jobs[0]).not.toHaveProperty('salaryPeriod');
  expect(rejected).toEqual([
    { index: 1, fields: ['salaryPeriod'] },
    { index: 2, fields: ['currency'] },
    { index: 3, fields: ['salaryMin'] },
  ]);
});
