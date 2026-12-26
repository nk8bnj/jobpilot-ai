import { Prisma } from '../../../generated/prisma/client';
import { formatPreview } from './preview';

const job = {
  title: 'React Developer',
  company: 'Example Studio',
  workMode: 'REMOTE',
  salaryMin: new Prisma.Decimal(1500),
  salaryMax: new Prisma.Decimal(1500),
  salaryCurrency: 'USD',
  salaryPeriod: 'MONTH',
  originalUrl: 'https://example.org/jobs/a?ref=local',
} as const;

it('includes the reason and original link', () => {
  expect(formatPreview(job, ['React', 'TypeScript'])).toBe(
    'React Developer · Example Studio · удалённо\nСовпадения: React, TypeScript.\nЗарплата: 1500 USD в месяц.\nhttps://example.org/jobs/a?ref=local',
  );
});

it('marks missing salary without inventing a work mode', () => {
  expect(
    formatPreview(
      {
        ...job,
        workMode: null,
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        salaryPeriod: null,
      },
      ['React'],
    ),
  ).toBe(
    'React Developer · Example Studio\nСовпадения: React.\nЗарплата не указана.\nhttps://example.org/jobs/a?ref=local',
  );
});

it('shows original yearly pay and monthly equivalent', () => {
  expect(
    formatPreview(
      {
        ...job,
        salaryMin: new Prisma.Decimal(24000),
        salaryMax: new Prisma.Decimal(36000),
        salaryPeriod: 'YEAR',
      },
      [],
    ),
  ).toContain(
    'Зарплата: 24000–36000 USD в год.\nЭквивалент: 2000–3000 USD в месяц.',
  );
});

it('shows one-sided offers and explains uncertainty only when flagged', () => {
  const offer = {
    ...job,
    salaryMin: new Prisma.Decimal(15.5),
    salaryMax: null,
    salaryCurrency: 'EUR',
    salaryPeriod: 'HOUR' as const,
  };
  expect(
    formatPreview(offer, ['React'], ['SALARY_CURRENCY_UNSUPPORTED']),
  ).toContain('от 15.5 EUR в час.\nСравнить с месячным минимумом невозможно.');
  expect(formatPreview(offer, ['React'])).not.toContain('минимумом');
  expect(formatPreview({ ...job, salaryMin: null }, ['React'])).toContain(
    'до 1500 USD в месяц.',
  );
  expect(
    formatPreview(
      { ...job, salaryMax: null },
      ['React'],
      ['SALARY_RANGE_INCOMPLETE'],
    ),
  ).toContain('Верхняя граница зарплаты неизвестна.');
});

it('marks rounded annual estimates and preserves the exact original cap', () => {
  const offer = {
    ...job,
    salaryMin: null,
    salaryMax: new Prisma.Decimal('17999.99'),
    salaryPeriod: 'YEAR' as const,
  };
  expect(formatPreview(offer, ['React'])).toContain(
    'до 17999.99 USD в год.\nЭквивалент: ≈ до 1500 USD в месяц.',
  );
});

it('shows fortnightly pay in its original units', () => {
  expect(
    formatPreview({ ...job, salaryPeriod: 'FORTNIGHT' }, ['React']),
  ).toContain('1500 USD за две недели.');
});
