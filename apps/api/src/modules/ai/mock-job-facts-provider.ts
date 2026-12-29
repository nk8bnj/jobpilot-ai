import type { JobFactsInput, JobFactsProvider } from './job-facts';

function vacancy(description: string): JobFactsInput {
  return { title: 'Frontend Developer', company: 'Example Labs', description };
}
export const mockJobs = {
  stack: vacancy(
    'React and TypeScript required. Docker preferred. We use AWS.',
  ),
  alternatives: vacancy('React or Vue required.'),
  required: vacancy(
    'C1 required. 4+ years of professional experience required.',
  ),
  preferred: vacancy('C1 preferred.'),
  conflict: vacancy('Hybrid only.'),
  unknown: vacancy('Join our team.'),
  broken: vacancy('Malformed JSON scenario.'),
  invented: vacancy('Missing evidence scenario.'),
};
const empty = {
  technologies: [],
  experience: [],
  english: null,
  conditions: [],
  summary: {
    product: null,
    responsibilities: null,
    techStack: null,
    highlights: null,
  },
  direction: null,
  coreStack: [],
  industry: null,
  seniority: null,
  workMode: null,
  location: null,
  employmentTypes: null,
};
function answer(fields: object) {
  return JSON.stringify({ ...empty, ...fields });
}
const answers: Record<keyof typeof mockJobs, string> = {
  stack: answer({
    direction: { value: 'FRONTEND', evidence: 'Frontend Developer' },
    coreStack: [
      {
        area: 'frontend',
        skills: ['React'],
        evidence: 'React and TypeScript required.',
      },
    ],
    technologies: [
      {
        skills: ['React'],
        importance: 'required',
        evidence: 'React and TypeScript required.',
      },
      {
        skills: ['TS'],
        importance: 'required',
        evidence: 'React and TypeScript required.',
      },
      {
        skills: ['Docker'],
        importance: 'preferred',
        evidence: 'Docker preferred.',
      },
      { skills: ['AWS'], importance: 'unknown', evidence: 'We use AWS.' },
    ],
    summary: { ...empty.summary, techStack: 'React, TypeScript, Docker, AWS' },
  }),
  alternatives: answer({
    technologies: [
      {
        skills: ['React', 'Vue'],
        match: 'any',
        importance: 'required',
        evidence: 'React or Vue required.',
      },
    ],
  }),
  required: answer({
    english: {
      originalText: 'C1',
      level: 'C1',
      importance: 'required',
      evidence: 'C1 required.',
    },
    experience: [
      {
        type: 'general',
        minYears: 4,
        maxYears: null,
        importance: 'required',
        evidence: '4+ years of professional experience required.',
      },
    ],
  }),
  preferred: answer({
    english: {
      originalText: 'C1',
      level: 'C1',
      importance: 'preferred',
      evidence: 'C1 preferred.',
    },
  }),
  conflict: answer({ workMode: { value: 'HYBRID', evidence: 'Hybrid only.' } }),
  unknown: answer({}),
  broken: '{"technologies":',
  invented: answer({
    industry: { value: 'Finance', evidence: 'Fintech company' },
  }),
};
export class MockJobFactsProvider implements JobFactsProvider {
  extract(input: JobFactsInput): Promise<string> {
    for (const key of Object.keys(mockJobs) as (keyof typeof mockJobs)[]) {
      const job = mockJobs[key];
      if (
        job.company === input.company &&
        job.title === input.title &&
        job.description === input.description
      )
        return Promise.resolve(answers[key]);
    }
    return Promise.reject(new Error('No matching job fixture'));
  }
}
