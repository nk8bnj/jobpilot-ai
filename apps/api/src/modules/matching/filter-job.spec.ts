import { profileSettingsSchema } from '../candidate/profile-settings';
import { filterJob } from './filter-job';

const profile = {
  skills: ['React'],
  remoteOnly: true,
  country: 'UA',
  minMonthlySalaryUsd: 1500,
};
const job = {
  workMode: 'REMOTE',
  country: 'UA',
  monthlySalaryUsd: 1500,
} as const;

it('accepts the minimum and ignores salary thresholds when unset', () => {
  expect(filterJob(profile, job)).toEqual({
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
    filterJob(legacy, { ...job, workMode: 'OFFICE', monthlySalaryUsd: 1 })
      .eligible,
  ).toBe(true);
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
    filterJob(profile, {
      ...job,
      workMode: 'HYBRID',
      country: null,
      monthlySalaryUsd: 1499,
    }),
  ).toEqual({
    status: 'REJECTED',
    eligible: false,
    reasons: ['REMOTE_REQUIRED', 'SALARY_BELOW_MINIMUM', 'COUNTRY_UNKNOWN'],
  });
  expect(filterJob(profile, { ...job, country: 'PL' }).reasons).toEqual([
    'COUNTRY_MISMATCH',
  ]);
});

it('holds jobs with unknown required conditions', () => {
  expect(filterJob(profile, { ...job, workMode: null, country: null })).toEqual(
    {
      status: 'INCOMPLETE',
      eligible: false,
      reasons: ['WORK_MODE_UNKNOWN', 'COUNTRY_UNKNOWN'],
    },
  );
});

it('allows an undisclosed salary only under the soft rule', () => {
  const hidden = { ...job, monthlySalaryUsd: null };
  expect(filterJob(profile, hidden)).toEqual({
    status: 'INCOMPLETE',
    eligible: true,
    reasons: ['SALARY_UNKNOWN'],
  });
  expect(filterJob({ ...profile, requireSalary: true }, hidden).eligible).toBe(
    false,
  );
});
