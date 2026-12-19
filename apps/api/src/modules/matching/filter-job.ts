import type { Job, FilterDecision } from '../../../generated/prisma/client';
import type { ProfileSettings } from '../candidate/profile-settings';

type Conditions = Pick<Job, 'workMode' | 'country' | 'monthlySalaryUsd'>;

export function filterJob(
  profile: ProfileSettings,
  job: Conditions,
): Pick<FilterDecision, 'status' | 'reasons' | 'eligible'> {
  const failures: string[] = [];
  const missing: string[] = [];

  if (profile.remoteOnly) {
    if (job.workMode === null) missing.push('WORK_MODE_UNKNOWN');
    else if (job.workMode !== 'REMOTE') failures.push('REMOTE_REQUIRED');
  }

  if (job.country === null) missing.push('COUNTRY_UNKNOWN');
  else if (job.country !== profile.country) failures.push('COUNTRY_MISMATCH');

  if (job.monthlySalaryUsd === null) missing.push('SALARY_UNKNOWN');
  else if (
    profile.minMonthlySalaryUsd !== undefined &&
    job.monthlySalaryUsd < profile.minMonthlySalaryUsd
  ) {
    failures.push('SALARY_BELOW_MINIMUM');
  }

  if (failures.length) {
    return {
      status: 'REJECTED',
      reasons: [...failures, ...missing],
      eligible: false,
    };
  }
  if (missing.length) {
    const eligible =
      !profile.requireSalary &&
      missing.every((reason) => reason === 'SALARY_UNKNOWN');
    return { status: 'INCOMPLETE', reasons: missing, eligible };
  }
  return { status: 'MATCH', reasons: ['FILTERS_PASSED'], eligible: true };
}
