import { z } from 'zod';

const facts = z.array(z.string().trim().min(1));
const analysisSchema = z.strictObject({
  score: z.int().min(0).max(100),
  matches: facts,
  gaps: facts,
  unknowns: facts,
});

export function parseAnalysis(raw: string) {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { error: 'INVALID_JSON' } as const;
  }
  const result = analysisSchema.safeParse(value);
  if (!result.success) return { error: 'INVALID_RESPONSE' } as const;
  return { error: null, data: result.data } as const;
}
