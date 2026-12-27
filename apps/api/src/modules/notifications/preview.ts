import type { Job } from '../../../generated/prisma/client';
import type { Salary } from '../jobs/salary';

type PreviewJob = Salary & { source?: string } & Pick<
    Job,
    'title' | 'company' | 'workMode' | 'originalUrl'
  >;

const modes = { REMOTE: 'удалённо', OFFICE: 'офис', HYBRID: 'гибрид' };

export function formatPreview(
  job: PreviewJob,
  matches: string[],
  reasons: readonly string[] = [],
): string {
  const heading = [job.title, job.company];
  if (job.workMode) heading.push(modes[job.workMode]);
  return [
    heading.join(' · '),
    `Совпадения: ${matches.join(', ')}.`,
    ...salaryLines(job, reasons),
    ...(job.source === 'himalayas'
      ? ['Himalayas · https://himalayas.app']
      : []),
    job.originalUrl,
  ].join('\n');
}

const periods = {
  HOUR: 'в час',
  DAY: 'в день',
  WEEK: 'в неделю',
  FORTNIGHT: 'за две недели',
  MONTH: 'в месяц',
  YEAR: 'в год',
};

function range(min: Salary['salaryMin'], max: Salary['salaryMax']) {
  if (!min) return 'до ' + max;
  if (!max) return 'от ' + min;
  return min.eq(max) ? min.toString() : min + '–' + max;
}

function salaryLines(job: Salary, reasons: readonly string[]) {
  const { salaryMin: min, salaryMax: max, salaryPeriod, salaryCurrency } = job;
  if (!salaryPeriod) return ['Зарплата не указана.'];
  const lines = [
    `Зарплата: ${range(min, max)} ${salaryCurrency} ${periods[salaryPeriod]}.`,
  ];
  if (salaryPeriod === 'YEAR' && salaryCurrency === 'USD') {
    lines.push(monthlyEquivalent(job));
  }
  if (reasons.includes('SALARY_RANGE_INCOMPLETE'))
    lines.push('Верхняя граница зарплаты неизвестна.');
  if (
    reasons.includes('SALARY_CURRENCY_UNSUPPORTED') ||
    reasons.includes('SALARY_PERIOD_UNSUPPORTED')
  )
    lines.push('Сравнить с месячным минимумом невозможно.');
  return lines;
}

function monthlyEquivalent({ salaryMin, salaryMax }: Salary) {
  const low = salaryMin?.div(12);
  const high = salaryMax?.div(12);
  const approx = [low, high].some((value) => value && value.dp() > 2);
  const amounts = range(low?.toDP(2) ?? null, high?.toDP(2) ?? null);
  return `Эквивалент: ${approx ? '≈ ' : ''}${amounts} USD в месяц.`;
}
