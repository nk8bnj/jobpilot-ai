import { jobSchema, type JobInput } from '../jobs/job.schema';

export function readLocalJobs(records: readonly unknown[]) {
  const jobs: (JobInput & { source: string })[] = [];
  const rejected: { index: number; fields: string[] }[] = [];

  records.forEach((record, index) => {
    const result = jobSchema.safeParse(record);
    if (result.success) {
      jobs.push({ source: 'local', ...result.data });
    } else {
      rejected.push({
        index,
        fields: result.error.issues.map(
          (issue) => issue.path.join('.') || 'record',
        ),
      });
    }
  });

  return { jobs, rejected };
}
