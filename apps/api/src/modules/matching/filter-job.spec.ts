import { profileSettingsSchema } from '../candidate/profile-settings';
import { filterJob } from './filter-job';

const now = new Date('2026-12-21T12:00:00Z');
const profile = {
  skills: ['React'],
  remoteOnly: true,
  country: 'UA',
  minMonthlySalaryUsd: 1500,
};
const job: Parameters<typeof filterJob>[1] = {
  expiresAt: null,
  workMode: 'REMOTE',
  locationScope: 'RESTRICTED',
  countries: ['UA'],
  utcOffsets: [],
  monthlySalaryUsd: 1500,
};

it('accepts the minimum and ignores salary thresholds when unset', () => {
  expect(filterJob(profile, job, now)).toEqual({
    status: 'MATCH',
    eligible: true,
    reasons: ['FILTERS_PASSED'],
  });
  const legacy = profileSettingsSchema.parse({
    skills: [],
    remoteOnly: false,
    country: 'ua',
  });
  expect(
    filterJob(legacy, { ...job, workMode: 'OFFICE', monthlySalaryUsd: 1 }, now)
      .eligible,
  ).toBe(true);
});

it('accepts a fractional standard UTC offset', () => {
  const settings = { ...profile, standardUtcOffset: 5.75 };
  expect(profileSettingsSchema.parse(settings)).toEqual(settings);
});

it('rejects offsets outside the supported range', () => {
  for (const standardUtcOffset of [-13, 15]) {
    expect(
      profileSettingsSchema.safeParse({ ...profile, standardUtcOffset })
        .success,
    ).toBe(false);
  }
});

it('accepts a candidate from any listed country', () => {
  const multi = { ...job, countries: ['PL', 'UA'] };
  expect(filterJob(profile, multi, now)).toEqual({
    status: 'MATCH',
    eligible: true,
    reasons: ['FILTERS_PASSED'],
  });
});

it('allows worldwide jobs without restrictions for a legacy profile', () => {
  expect(
    filterJob(
      profile,
      { ...job, locationScope: 'WORLDWIDE', countries: [] },
      now,
    ).eligible,
  ).toBe(true);
});

it('holds restricted hours when the profile has no offset', () => {
  expect(
    filterJob(
      profile,
      { ...job, utcOffsets: [2, 3], monthlySalaryUsd: null },
      now,
    ),
  ).toEqual({
    status: 'INCOMPLETE',
    eligible: false,
    reasons: ['TIMEZONE_UNKNOWN', 'SALARY_UNKNOWN'],
  });
});

it('rejects a worldwide job outside the allowed UTC offsets', () => {
  expect(
    filterJob(
      { ...profile, standardUtcOffset: 2 },
      { ...job, locationScope: 'WORLDWIDE', countries: [], utcOffsets: [-5] },
      now,
    ),
  ).toEqual({
    status: 'REJECTED',
    eligible: false,
    reasons: ['TIMEZONE_MISMATCH'],
  });
});

it.each([0, 2, 5.75])(
  'accepts an allowed worldwide offset %p',
  (standardUtcOffset) => {
    expect(
      filterJob(
        { ...profile, standardUtcOffset },
        {
          ...job,
          locationScope: 'WORLDWIDE',
          countries: [],
          utcOffsets: [-1, standardUtcOffset],
        },
        now,
      ).status,
    ).toBe('MATCH');
  },
);

it('rejects a job at the exact expiry instant', () => {
  expect(filterJob(profile, { ...job, expiresAt: new Date(now) }, now)).toEqual(
    {
      status: 'REJECTED',
      eligible: false,
      reasons: ['JOB_EXPIRED'],
    },
  );
});

it('allows a job one millisecond before expiry', () => {
  const expiresAt = new Date(now.getTime() + 1);
  expect(filterJob(profile, { ...job, expiresAt }, now).status).toBe('MATCH');
});

it('validates salary preferences', () => {
  expect(() =>
    profileSettingsSchema.parse({ ...profile, minMonthlySalaryUsd: -1 }),
  ).toThrow();
  expect(() =>
    profileSettingsSchema.parse({ ...profile, requireSalary: 'false' }),
  ).toThrow();
});

it('keeps a known mismatch even with missing data', () => {
  expect(
    filterJob(
      profile,
      {
        ...job,
        workMode: 'HYBRID',
        locationScope: 'UNKNOWN',
        countries: [],
        monthlySalaryUsd: 1499,
      },
      now,
    ),
  ).toEqual({
    status: 'REJECTED',
    eligible: false,
    reasons: ['REMOTE_REQUIRED', 'SALARY_BELOW_MINIMUM', 'COUNTRY_UNKNOWN'],
  });
  expect(
    filterJob(profile, { ...job, countries: ['PL', 'DE'] }, now).reasons,
  ).toEqual(['COUNTRY_MISMATCH']);
});

it('holds jobs with unknown required conditions', () => {
  expect(
    filterJob(
      profile,
      {
        ...job,
        workMode: null,
        locationScope: 'UNKNOWN',
        countries: [],
      },
      now,
    ),
  ).toEqual({
    status: 'INCOMPLETE',
    eligible: false,
    reasons: ['WORK_MODE_UNKNOWN', 'COUNTRY_UNKNOWN'],
  });
});

it('allows an undisclosed salary only under the soft rule', () => {
  const hidden = { ...job, monthlySalaryUsd: null };
  expect(filterJob(profile, hidden, now)).toEqual({
    status: 'INCOMPLETE',
    eligible: true,
    reasons: ['SALARY_UNKNOWN'],
  });
  expect(
    filterJob({ ...profile, requireSalary: true }, hidden, now).eligible,
  ).toBe(false);
});
