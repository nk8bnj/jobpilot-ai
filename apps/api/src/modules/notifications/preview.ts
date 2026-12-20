import type { Job } from '../../../generated/prisma/client';

type PreviewJob = Pick<
  Job,
  'title' | 'company' | 'workMode' | 'monthlySalaryUsd' | 'originalUrl'
>;

const modes = { REMOTE: 'удалённо', OFFICE: 'офис', HYBRID: 'гибрид' };

export function formatPreview(job: PreviewJob, matches: string[]): string {
  const heading = [job.title, job.company];
  if (job.workMode) heading.push(modes[job.workMode]);
  return [
    heading.join(' · '),
    `Совпадения: ${matches.join(', ')}.`,
    job.monthlySalaryUsd === null
      ? 'Зарплата не указана.'
      : `Зарплата: ${job.monthlySalaryUsd} USD в месяц.`,
    job.originalUrl,
  ].join('\n');
}
