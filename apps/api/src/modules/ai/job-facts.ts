import { technology } from '../technology';
import {
  EmploymentType,
  WorkMode,
  Seniority,
} from '../../../generated/prisma/enums';
import { z } from 'zod';

export interface JobFactsInput {
  title: string;
  company: string;
  description: string;
}

export interface JobFactsProvider {
  extract(input: JobFactsInput): Promise<string>;
}

export class JobFactsService {
  constructor(private readonly provider: JobFactsProvider) {}

  async analyze({ title, company, description }: JobFactsInput) {
    let raw: string;
    try {
      raw = await this.provider.extract({ title, company, description });
    } catch {
      return { status: 'FAILED', error: 'PROVIDER_ERROR' } as const;
    }
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      return { status: 'FAILED', error: 'INVALID_JSON' } as const;
    }
    const result = schema({ title, description }).safeParse(value);
    if (!result.success)
      return { status: 'FAILED', error: 'INVALID_RESPONSE' } as const;
    return { status: 'SUCCESS', data: result.data } as const;
  }
}

const text = z.string().trim().min(1);
const importance = z.enum(['required', 'preferred', 'unknown']);

function requireMatch<T extends { skills: string[]; match?: 'all' | 'any' }>(
  group: T,
  ctx: z.RefinementCtx,
) {
  if (group.skills.length > 1 && !group.match) {
    ctx.addIssue({
      code: 'custom',
      message: 'Multiple skills require an explicit match',
    });
    return z.NEVER;
  }
  return { ...group, match: group.match ?? ('all' as const) };
}

function uniqueGroups<
  T extends {
    skills: string[];
    match: string;
    importance?: string;
    area?: string;
  },
>(groups: T[]) {
  const seen = new Set<string>();
  return groups.filter(({ skills, match, importance, area }) => {
    const key = JSON.stringify([
      importance,
      area,
      skills.length === 1 ? 'all' : match,
      [...skills].sort(),
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function schema({
  title,
  description,
}: Pick<JobFactsInput, 'title' | 'description'>) {
  const evidence = text.refine(
    (quote) => description.includes(quote) || title.includes(quote),
  );
  const fact = <T extends z.ZodType>(value: T) =>
    z.strictObject({ value, evidence }).nullable();
  const group = {
    skills: z
      .array(text.transform((skill) => technology(skill).id))
      .min(1)
      .refine((ids) => new Set(ids).size === ids.length),
    match: z.enum(['all', 'any']).optional(),
    evidence,
  };
  return z.strictObject({
    technologies: z
      .array(z.strictObject({ ...group, importance }).transform(requireMatch))
      .transform(uniqueGroups),
    coreStack: z
      .array(
        z
          .strictObject({ ...group, area: z.enum(['frontend', 'backend']) })
          .transform(requireMatch),
      )
      .transform(uniqueGroups),
    direction: fact(
      z.enum(['FRONTEND', 'FULL_STACK', 'BACKEND', 'DEVOPS', 'AI_AUTOMATION']),
    ),
    industry: fact(text),
    seniority: fact(z.array(z.enum(Seniority)).min(1)),
    workMode: fact(z.enum(WorkMode)),
    location: fact(text),
    employmentTypes: fact(z.array(z.enum(EmploymentType)).min(1)),
    experience: z.array(experienceRequirement(evidence)),
    english: englishRequirement(evidence).nullable(),
    conditions: z.array(
      z.strictObject({
        category: z.enum([
          'education',
          'certification',
          'work_permit',
          'travel',
          'schedule',
          'timezone_overlap',
          'assignment',
          'language',
          'contract',
          'relocation',
          'weekends',
          'on_call',
          'other',
        ]),
        description: text,
        importance,
        evidence,
      }),
    ),
    summary,
  });
}

function experienceRequirement(evidence: z.ZodString) {
  const years = z.number().nonnegative().nullable();
  const range = { minYears: years, maxYears: years, importance, evidence };
  return z
    .discriminatedUnion('type', [
      z.strictObject({ ...range, type: z.literal('general') }),
      z.strictObject({
        ...range,
        type: z.literal('technology'),
        subject: text.transform((skill) => technology(skill).id),
      }),
      z.strictObject({ ...range, type: z.literal('industry'), subject: text }),
    ])
    .refine(({ minYears, maxYears }) =>
      minYears === null
        ? maxYears !== null
        : maxYears === null || minYears <= maxYears,
    );
}

const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'unknown'] as const;
const englishLevels = new Map<string, (typeof levels)[number]>([
  ['elementary', 'A2'],
  ['pre-intermediate', 'B1'],
  ['intermediate', 'B1'],
  ['upper-intermediate', 'B2'],
  ['advanced', 'C1'],
  ['fluent english', 'C1'],
  ['excellent english', 'C1'],
  ['professional working proficiency', 'C1'],
  ['proficiency', 'C2'],
  ['native', 'C2'],
  ['bilingual', 'C2'],
  ['native / bilingual', 'C2'],
]);

const cefr = z.enum(levels);
function englishLevel(original: string, evidence: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, ' ');
  const term = normalize(original);
  const quote = normalize(evidence);
  // Limit context to levels attached to English, not other languages in the quote.
  const explicit = quote.match(
    /\b([abc][12])\b[\s:()-]*english\b|\benglish\b(?: level)?[\s:()-]*\b([abc][12])\b/,
  );
  const code =
    explicit?.[1] ?? explicit?.[2] ?? term.match(/\b[abc][12]\b/)?.[0];
  if (code) return cefr.parse(code.toUpperCase());
  // Prefer a complete phrase over a fragment such as "proficiency".
  const label = term.replace(/ (?:in )?english$/, '');
  const matches = [...englishLevels.keys()].filter((phrase) => {
    if (phrase === term) return true;
    if (phrase === 'proficiency') return false;
    if (phrase === label) return true;
    return phrase.split(/[ -]/).includes(term) && quote.includes(phrase);
  });
  const longest = matches.sort((a, b) => b.length - a.length)[0];
  return englishLevels.get(longest) ?? 'unknown';
}

function englishRequirement(evidence: z.ZodString) {
  return z
    .strictObject({
      level: cefr,
      originalText: text,
      importance,
      evidence,
    })
    .refine((item) => item.evidence.includes(item.originalText))
    .transform((item, ctx) => {
      const level = englishLevel(item.originalText, item.evidence);
      if (item.level !== 'unknown' && item.level !== level)
        ctx.addIssue({ code: 'custom', message: 'Unsupported English level' });
      return { ...item, level };
    });
}

const russianText = text.regex(/[а-яё]/i).nullable();
const summary = z
  .strictObject({
    product: russianText,
    responsibilities: russianText,
    techStack: text.nullable(),
    highlights: russianText,
  })
  .refine((parts) => Array.from(Object.values(parts).join('')).length <= 600);
export type JobFacts = z.output<ReturnType<typeof schema>>;

// Call after validation with comparable source values (null for missing data).
export function resolveFact<T extends string | string[]>(
  source: T | null,
  text: { value: T; evidence: string } | null,
) {
  const value = text?.value ?? source;
  const conflict =
    source !== null && text !== null && !sameValue(source, text.value);
  return { source, text, value, conflict };
}
function sameValue(a: string | string[], b: string | string[]) {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return (
    new Set(a).size === new Set(b).size && a.every((item) => b.includes(item))
  );
}
