import { MockJobFactsProvider, mockJobs } from './mock-job-facts-provider';
import { JobFactsService, resolveFact } from './job-facts';

const job = {
  title: 'Frontend',
  company: 'Example',
  description: 'React or Vue required.',
};

it('sends only public vacancy fields and rejects malformed JSON', async () => {
  const extract = jest.fn().mockResolvedValue('{"score":');
  const input = { ...job, resume: 'private', profile: {}, ownerId: 'private' };
  expect(await new JobFactsService({ extract }).analyze(input)).toEqual({
    status: 'FAILED',
    error: 'INVALID_JSON',
  });
  expect(extract).toHaveBeenCalledWith(job);
});

const summary = {
  product: null,
  responsibilities: null,
  techStack: null,
  highlights: null,
};
const empty = {
  technologies: [],
  experience: [],
  english: null,
  conditions: [],
  summary,
  direction: null,
  coreStack: [],
  industry: null,
  seniority: null,
  workMode: null,
  location: null,
  employmentTypes: null,
};
function analyze(fields: object, description = job.description) {
  return new JobFactsService({
    extract: () => Promise.resolve(JSON.stringify({ ...empty, ...fields })),
  }).analyze({ ...job, description });
}
it('accepts missing information but rejects unsolicited fields', async () => {
  expect(await analyze({})).toEqual({ status: 'SUCCESS', data: empty });
  expect(await analyze({ score: 100 })).toEqual({
    status: 'FAILED',
    error: 'INVALID_RESPONSE',
  });
});
it('keeps alternatives together and checks quotes against vacancy text', async () => {
  const group = {
    skills: ['react', 'vue'],
    importance: 'required',
    match: 'any',
    evidence: job.description,
  };
  const fields = {
    technologies: [group],
    direction: { value: 'FRONTEND', evidence: job.title },
    coreStack: [
      {
        area: 'frontend',
        skills: group.skills,
        match: 'any',
        evidence: group.evidence,
      },
    ],
  };
  expect(await analyze(fields)).toMatchObject({
    status: 'SUCCESS',
    data: fields,
  });
  expect(await analyze(fields, 'React only')).toMatchObject({
    error: 'INVALID_RESPONSE',
  });
});
const experience = {
  type: 'general',
  minYears: 3,
  maxYears: 5,
  importance: 'required',
  evidence: '3–5 years',
};
it('keeps general, technology and industry experience separate', async () => {
  const fields = {
    experience: [
      experience,
      {
        ...experience,
        type: 'technology',
        subject: 'react',
        maxYears: null,
        evidence: '3+ years React',
      },
      {
        ...experience,
        type: 'industry',
        subject: 'finance',
        importance: 'preferred',
        evidence: '3–5 years finance preferred',
      },
    ],
  };
  expect(
    await analyze(
      fields,
      '3–5 years, 3+ years React, 3–5 years finance preferred',
    ),
  ).toMatchObject({ status: 'SUCCESS', data: fields });
});
it.each([
  { minYears: -1 },
  { minYears: 6 },
  { type: 'technology' },
  { minYears: null, maxYears: null },
])('rejects bad experience %j', async (patch) => {
  expect(
    await analyze(
      { experience: [{ ...experience, ...patch }] },
      experience.evidence,
    ),
  ).toMatchObject({ error: 'INVALID_RESPONSE' });
});
it.each([
  ['Fluent English', 'C1'],
  ['Excellent English', 'C1'],
  ['Professional working proficiency', 'C1'],
  ['Upper-Intermediate', 'B2'],
  ['Good English', 'unknown'],
  ['C1', 'C1'],
])('maps %s on the backend', async (originalText, level) => {
  const english = {
    level: 'unknown',
    importance: 'preferred',
    originalText,
    evidence: originalText + ' preferred',
  };
  expect(await analyze({ english }, english.evidence)).toMatchObject({
    status: 'SUCCESS',
    data: { english: { ...english, level } },
  });
});
it.each(['C3', 'B2'])(
  'rejects invalid or unsupported model level %s',
  async (level) => {
    const english = {
      level,
      importance: 'required',
      originalText: 'C1',
      evidence: 'C1 required',
    };
    expect(await analyze({ english }, english.evidence)).toMatchObject({
      error: 'INVALID_RESPONSE',
    });
  },
);
it('accepts extra conditions and enforces the combined summary limit', async () => {
  const conditions = [
    {
      category: 'travel',
      description: 'Командировки',
      importance: 'required',
      evidence: 'Travel required',
    },
  ];
  const fields = {
    conditions,
    summary: { ...summary, product: 'Я'.repeat(595), techStack: 'React' },
  };
  expect(await analyze(fields, 'Travel required')).toMatchObject({
    status: 'SUCCESS',
    data: fields,
  });
  expect(
    await analyze(
      { ...fields, summary: { ...fields.summary, highlights: 'Я' } },
      'Travel required',
    ),
  ).toMatchObject({ error: 'INVALID_RESPONSE' });
});
it.each([
  { summary: undefined },
  { summary: { ...summary, score: 1 } },
  { summary: { ...summary, product: 'English only' } },
  { workMode: { value: 'HOME', evidence: job.title } },
])('rejects invalid structure %j', async (fields) => {
  expect(await analyze(fields)).toMatchObject({ error: 'INVALID_RESPONSE' });
});
describe('offline provider', () => {
  const service = new JobFactsService(new MockJobFactsProvider());
  it.each([
    [
      mockJobs.stack,
      {
        technologies: [
          { skills: ['react'], importance: 'required' },
          { skills: ['typescript'], importance: 'required' },
          { skills: ['docker'], importance: 'preferred' },
          { skills: ['aws'], importance: 'unknown' },
        ],
      },
    ],
    [
      mockJobs.alternatives,
      { technologies: [{ match: 'any', skills: ['react', 'vue'] }] },
    ],
    [
      mockJobs.required,
      {
        english: { level: 'C1', importance: 'required' },
        experience: [{ minYears: 4 }],
      },
    ],
    [mockJobs.preferred, { english: { level: 'C1', importance: 'preferred' } }],
    [mockJobs.unknown, empty],
  ])('validates the fixture %j', async (input, data) => {
    expect(await service.analyze(input)).toMatchObject({
      status: 'SUCCESS',
      data,
    });
  });
  it('fails safely for damaged, invented and unrecognized answers', async () => {
    expect(await service.analyze(mockJobs.broken)).toEqual({
      status: 'FAILED',
      error: 'INVALID_JSON',
    });
    expect(await service.analyze(mockJobs.invented)).toEqual({
      status: 'FAILED',
      error: 'INVALID_RESPONSE',
    });
    expect(
      await service.analyze({ ...mockJobs.stack, description: 'Changed' }),
    ).toEqual({ status: 'FAILED', error: 'PROVIDER_ERROR' });
  });
});
it('prefers verified text and preserves conflicting source metadata', async () => {
  const result = await new JobFactsService(new MockJobFactsProvider()).analyze(
    mockJobs.conflict,
  );
  if (result.status !== 'SUCCESS') throw new Error(result.error);
  const fact = result.data.workMode;
  expect(resolveFact('REMOTE', fact)).toEqual({
    source: 'REMOTE',
    text: fact,
    value: 'HYBRID',
    conflict: true,
  });
  expect(resolveFact('HYBRID', fact)).toMatchObject({ conflict: false });
  expect(resolveFact(null, fact)).toMatchObject({
    value: 'HYBRID',
    conflict: false,
  });
  expect(resolveFact('REMOTE', null)).toMatchObject({
    value: 'REMOTE',
    conflict: false,
  });
  expect(resolveFact(null, null)).toMatchObject({
    value: null,
    conflict: false,
  });
  expect(
    resolveFact(['CONTRACT', 'FULL_TIME'], {
      value: ['FULL_TIME', 'CONTRACT'],
      evidence: 'Both',
    }),
  ).toMatchObject({ conflict: false });
});
it('checks evidence against the original even if the provider modifies its input', async () => {
  const service = new JobFactsService({
    extract(input) {
      input.description = 'Invented';
      return Promise.resolve(
        JSON.stringify({
          ...empty,
          industry: { value: 'Tech', evidence: 'Invented' },
        }),
      );
    },
  });
  expect(await service.analyze(job)).toEqual({
    status: 'FAILED',
    error: 'INVALID_RESPONSE',
  });
});

it.each([
  ['C1 English', 'C1 English required', 'C1'],
  ['proficiency', 'Professional working proficiency', 'C1'],
  ['Intermediate', 'Upper-Intermediate English', 'B2'],
  ['Fluent English', 'Fluent English (B2)', 'B2'],
  ['Good English', 'Good English and German C1', 'unknown'],
  ['English', 'English C1 and German B2', 'C1'],
  ['C1', 'C1/C2', 'C1'],
  ['English', 'English B20', 'unknown'],
])('interprets "%s" within "%s"', async (originalText, evidence, level) => {
  const english = {
    level: 'unknown',
    originalText,
    evidence,
    importance: 'required',
  };
  expect(await analyze({ english }, evidence)).toMatchObject({
    status: 'SUCCESS',
    data: { english: { level } },
  });
});
it.each(['technologies', 'coreStack'])(
  'requires explicit match for multiple skills in %s',
  async (field) => {
    const group = {
      skills: ['React', 'Vue'],
      evidence: job.description,
      ...(field === 'technologies'
        ? { importance: 'required' }
        : { area: 'frontend' }),
    };
    expect(await analyze({ [field]: [group] })).toEqual({
      status: 'FAILED',
      error: 'INVALID_RESPONSE',
    });
    for (const match of ['all', 'any']) {
      expect(await analyze({ [field]: [{ ...group, match }] })).toMatchObject({
        status: 'SUCCESS',
        data: { [field]: [{ match }] },
      });
    }
  },
);
it('deduplicates normalized groups without merging distinct rules or stack areas', async () => {
  const evidence = 'React, ReactJS, Vue and Docker';
  const react = {
    skills: ['React'],
    importance: 'required',
    evidence: 'React',
  };
  const pair = {
    skills: ['React', 'Vue'],
    match: 'any',
    importance: 'required',
    evidence,
  };
  const stack = { skills: ['React'], area: 'frontend', evidence };
  const result = await analyze(
    {
      technologies: [
        react,
        { ...react, skills: ['ReactJS'], evidence: 'ReactJS' },
        { ...react, skills: ['Docker'], evidence: 'Docker' },
        pair,
        { ...pair, skills: ['Vue', 'ReactJS'] },
        { ...pair, match: 'all' },
        { ...pair, importance: 'preferred' },
      ],
      coreStack: [
        stack,
        { ...stack, skills: ['ReactJS'] },
        { ...stack, area: 'backend' },
      ],
    },
    evidence,
  );
  expect(result).toMatchObject({
    status: 'SUCCESS',
    data: {
      technologies: [
        { skills: ['react'], evidence: 'React', match: 'all' },
        { skills: ['docker'] },
        { skills: ['react', 'vue'], match: 'any' },
        { match: 'all' },
        { importance: 'preferred' },
      ],
      coreStack: [{ area: 'frontend' }, { area: 'backend' }],
    },
  });
});

it.each([
  ['Alternative English wording', 'unknown'],
  ['Non-native English', 'unknown'],
  ['English proficiency', 'unknown'],
  ['Professional working proficiency in English', 'C1'],
  ['Advanced English (B2)', 'B2'],
])('avoids partial dictionary matches in %s', async (originalText, level) => {
  const english = {
    level: 'unknown',
    originalText,
    evidence: originalText,
    importance: 'required',
  };
  expect(await analyze({ english }, originalText)).toMatchObject({
    status: 'SUCCESS',
    data: { english: { level } },
  });
});
