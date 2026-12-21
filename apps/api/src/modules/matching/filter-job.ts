import type { Job, FilterDecision } from '../../../generated/prisma/client';
import type { ProfileSettings } from '../candidate/profile-settings';

type Conditions = Pick<
  Job,
  | 'workMode'
  | 'locationScope'
  | 'countries'
  | 'utcOffsets'
  | 'monthlySalaryUsd'
  | 'expiresAt'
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

  if (job.monthlySalaryUsd === null) missing.push('SALARY_UNKNOWN');
  else if (
    profile.minMonthlySalaryUsd !== undefined &&
    job.monthlySalaryUsd < profile.minMonthlySalaryUsd
  ) {
    failures.push('SALARY_BELOW_MINIMUM');
  }

  return decide(failures, missing, profile.requireSalary);
}

function decide(
  failures: string[],
  missing: string[],
  requireSalary = false,
): Pick<FilterDecision, 'status' | 'reasons' | 'eligible'> {
  if (failures.length) {
    return {
      status: 'REJECTED',
      reasons: [...failures, ...missing],
      eligible: false,
    };
  }
  if (missing.length) {
    const eligible =
      !requireSalary && missing.every((reason) => reason === 'SALARY_UNKNOWN');
    return { status: 'INCOMPLETE', reasons: missing, eligible };
  }
  return { status: 'MATCH', reasons: ['FILTERS_PASSED'], eligible: true };
}
