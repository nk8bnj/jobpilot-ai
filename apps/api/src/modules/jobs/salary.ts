import type { Job } from '../../../generated/prisma/client';
export const salarySelect = {
  salaryMin: true,
  salaryMax: true,
  salaryCurrency: true,
  salaryPeriod: true,
} as const;
export type Salary = Pick<Job, keyof typeof salarySelect>;
