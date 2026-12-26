import type { Job, FilterDecision } from '../../../generated/prisma/client';
import type { ProfileSettings } from '../candidate/profile-settings';
import type { Salary } from '../jobs/salary';

type Conditions = Salary &
  Pick<
    Job,
    'workMode' | 'locationScope' | 'countries' | 'utcOffsets' | 'expiresAt'
  >;

function checkLocation(
  profile: ProfileSettings,
  job: Conditions,
  failures: string[],
  missing: string[],
) {
  if (job.locationScope === 'UNKNOWN') missing.push('COUNTRY_UNKNOWN');
  if (
    job.locationScope === 'RESTRICTED' &&
    !job.countries.includes(profile.country)
  )
    failures.push('COUNTRY_MISMATCH');

  if (job.utcOffsets.length) {
    if (profile.standardUtcOffset === undefined)
      missing.push('TIMEZONE_UNKNOWN');
    else if (!job.utcOffsets.includes(profile.standardUtcOffset))
      failures.push('TIMEZONE_MISMATCH');
  }
}

export function filterJob(
  profile: ProfileSettings,
  job: Conditions,
  now: Date,
): Pick<FilterDecision, 'status' | 'reasons' | 'eligible'> {
  const failures: string[] = [];
  const missing: string[] = [];

  if (job.expiresAt !== null && job.expiresAt <= now)
    failures.push('JOB_EXPIRED');

  if (profile.remoteOnly) {
    if (job.workMode === null) missing.push('WORK_MODE_UNKNOWN');
    else if (job.workMode !== 'REMOTE') failures.push('REMOTE_REQUIRED');
  }

  checkLocation(profile, job, failures, missing);

  const allowIncomplete = !profile.requireSalary && missing.length === 0;
  const reason = salaryReason(job, profile.minMonthlySalaryUsd);
  if (reason === 'SALARY_BELOW_MINIMUM') failures.push(reason);
  else if (reason) missing.push(reason);
  return decide(failures, missing, allowIncomplete);
}

function salaryReason(job: Salary, minimum?: number) {
  if (job.salaryMin === null && job.salaryMax === null) return 'SALARY_UNKNOWN';
  if (minimum === undefined) return;
  if (job.salaryCurrency !== 'USD') return 'SALARY_CURRENCY_UNSUPPORTED';
  if (job.salaryPeriod !== 'MONTH' && job.salaryPeriod !== 'YEAR')
    return 'SALARY_PERIOD_UNSUPPORTED';
  const threshold = job.salaryPeriod === 'YEAR' ? minimum * 12 : minimum;
  return compareRange(job, threshold);
}

function compareRange(job: Salary, threshold: number) {
  if (job.salaryMax === null) {
    if (job.salaryMin?.lt(threshold)) return 'SALARY_RANGE_INCOMPLETE';
  } else if (job.salaryMax.lt(threshold)) return 'SALARY_BELOW_MINIMUM';
}

function decide(
  failures: string[],
  missing: string[],
  eligible: boolean,
): Pick<FilterDecision, 'status' | 'reasons' | 'eligible'> {
  if (failures.length) {
    return {
      status: 'REJECTED',
      reasons: [...failures, ...missing],
      eligible: false,
    };
  }
  if (missing.length) {
    return { status: 'INCOMPLETE', reasons: missing, eligible };
  }
  return { status: 'MATCH', reasons: ['FILTERS_PASSED'], eligible: true };
}
