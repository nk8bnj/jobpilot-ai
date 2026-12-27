import { profileSettingsSchema } from './profile-settings';

const settings = {
  currentSkills: ['react'],
  remoteOnly: true,
  commercialExperienceMonths: 0,
  directions: { FRONTEND: 'HIGH' },
  coreStack: { frontend: ['react'] },
};

it.each(['ZZ', '12', 'UK', 'USA', '', 'ſs'])(
  'rejects invalid country "%s"',
  (country) => {
    expect(
      profileSettingsSchema.safeParse({ ...settings, country }).success,
    ).toBe(false);
  },
);

it('normalizes the candidate country before validating its ISO code', () => {
  expect(
    profileSettingsSchema.parse({ ...settings, country: ' ua ' }).country,
  ).toBe('UA');
});

const base = { ...settings, country: 'UA' };
it.each([
  { directions: {} },
  { directions: { QA: 'HIGH' } },
  { directions: { FRONTEND: 'TOP' } },
  { coreStack: undefined },
  { directions: { FULL_STACK: 'HIGH' }, coreStack: { frontend: [] } },
  { directions: { FRONTEND: 'HIGH', BACKEND: 'LOW' } },
  { currentSkills: [] },
  { commercialExperienceMonths: -1 },
  { commercialExperienceMonths: 1.5 },
  { skills: ['React'] },
  { schemaVersion: 2 },
])('rejects invalid preferences %j', (change) => {
  expect(profileSettingsSchema.safeParse({ ...base, ...change }).success).toBe(
    false,
  );
});
it('allows DevOps and AI Automation without a stack and accepts optional filters', () => {
  const input = {
    ...base,
    coreStack: undefined,
    directions: { DEVOPS: 'HIGH', AI_AUTOMATION: 'LOW' },
    maxEnglishLevel: 'B2',
    employmentTypes: ['CONTRACT', 'FULL_TIME'],
    growthSkills: ['docker'],
    excludedIndustries: ['FinTech'],
  };
  expect(profileSettingsSchema.parse(input)).toEqual(input);
});

it('normalizes aliases and deduplicates each technology list independently', () => {
  const parsed = profileSettingsSchema.parse({
    ...base,
    directions: { FULL_STACK: 'MEDIUM', BACKEND: 'LOW' },
    coreStack: {
      frontend: ['React.js', 'ReactJS', 'Next JS'],
      backend: ['Node.js', ' nest.JS '],
    },
    currentSkills: [
      ' TS ',
      'TypeScript',
      'Postgres',
      'React Query',
      'C',
      'C++',
      'React Native',
      'Java',
      'JS',
    ],
    growthSkills: [
      'K8s',
      'CI-CD',
      'Amazon   Web Services',
      'Bun',
      'bun',
      'NestJS',
    ],
  });
  expect(parsed).toMatchObject({
    coreStack: { frontend: ['react', 'nextjs'], backend: ['nodejs', 'nestjs'] },
    currentSkills: [
      'typescript',
      'postgresql',
      'tanstack-query',
      'c',
      'c++',
      'react native',
      'java',
      'javascript',
    ],
    growthSkills: ['kubernetes', 'cicd', 'aws', 'bun', 'nestjs'],
  });
  expect(profileSettingsSchema.parse(parsed)).toEqual(parsed);
});

it('preserves original labels for unknown technologies when reading stored settings', () => {
  const saved = profileSettingsSchema.parse({
    ...base,
    currentSkills: ['Bun', 'C++', 'React.js'],
  });
  expect(saved).toMatchObject({
    currentSkills: ['bun', 'c++', 'react'],
    technologyLabels: ['Bun', 'C++'],
  });
  expect(profileSettingsSchema.parse(saved)).toEqual(saved);
});

it('keeps a disabled stack and requires only the active backend stack', () => {
  const input = {
    ...base,
    directions: { BACKEND: 'HIGH' },
    coreStack: { backend: ['nodejs'], frontend: ['react'] },
  };
  expect(profileSettingsSchema.parse(input)).toEqual(input);
});
it.each([
  { maxEnglishLevel: 'B3' },
  { employmentTypes: ['FULLTIME'] },
  { excludedIndustries: [' '] },
  { currentSkills: [' '] },
  { directions: { BACKEND: 'MEDIUM' }, coreStack: { backend: [] } },
])('rejects unsupported input %j', (change) => {
  expect(profileSettingsSchema.safeParse({ ...base, ...change }).success).toBe(
    false,
  );
});
