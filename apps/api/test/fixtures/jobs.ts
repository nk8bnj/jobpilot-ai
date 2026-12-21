const a = {
  externalId: 'A',
  originalUrl: 'https://example.org/jobs/a?ref=local',
  title: 'React Developer',
  company: 'Example Studio',
  description: 'Build dashboards with React and TypeScript.',
  publishedAt: '2026-12-18T10:00:00Z',
  workMode: 'REMOTE',
  locationScope: 'RESTRICTED',
  countries: ['UA'],
  monthlySalaryUsd: 1500,
};

export const localJobs = [
  a,
  { ...a },
  {
    externalId: 'B',
    originalUrl: 'https://example.org/jobs/b',
    title: 'Frontend Developer',
    company: 'Example Labs',
    description: 'Work on React applications in our Warsaw office only.',
    publishedAt: '2026-12-18T11:00:00Z',
    workMode: 'OFFICE',
    locationScope: 'RESTRICTED',
    countries: ['PL'],
    city: 'Warsaw',
  },
  {
    originalUrl: 'https://example.org/jobs/c',
    title: 'UI Developer',
    company: 'Example Design',
    description: 'Build accessible React components with TypeScript.',
    publishedAt: '2026-12-18T12:00:00Z',
    workMode: 'REMOTE',
    locationScope: 'RESTRICTED',
    countries: ['UA'],
  },
  {
    externalId: 'D',
    originalUrl: 'https://example.org/jobs/d',
    title: 'Web Developer',
    company: 'Example Systems',
    description: 'Maintain a React and TypeScript client.',
    publishedAt: '2026-12-18T13:00:00Z',
    workMode: 'REMOTE',
    locationScope: 'RESTRICTED',
    countries: ['UA'],
    monthlySalaryUsd: 1600,
  },
];

export const invalidJob = { ...a, originalUrl: 'broken' };
