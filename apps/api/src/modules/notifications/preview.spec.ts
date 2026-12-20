import { formatPreview } from './preview';

const job = {
  title: 'React Developer',
  company: 'Example Studio',
  workMode: 'REMOTE',
  monthlySalaryUsd: 1500,
  originalUrl: 'https://example.org/jobs/a?ref=local',
} as const;

it('includes the reason and original link', () => {
  expect(formatPreview(job, ['React', 'TypeScript'])).toBe(
    'React Developer · Example Studio · удалённо\nСовпадения: React, TypeScript.\nЗарплата: 1500 USD в месяц.\nhttps://example.org/jobs/a?ref=local',
  );
});

it('marks missing salary without inventing a work mode', () => {
  expect(
    formatPreview({ ...job, workMode: null, monthlySalaryUsd: null }, [
      'React',
    ]),
  ).toBe(
    'React Developer · Example Studio\nСовпадения: React.\nЗарплата не указана.\nhttps://example.org/jobs/a?ref=local',
  );
});
