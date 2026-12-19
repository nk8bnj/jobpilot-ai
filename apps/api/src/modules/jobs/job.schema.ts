import { z } from 'zod';

const text = z.string().trim().min(1);

export const jobSchema = z.strictObject({
  externalId: text.optional(),
  originalUrl: z.httpUrl(),
  company: text,
  title: text,
  description: text,
  publishedAt: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value)),
  workMode: z.enum(['REMOTE', 'OFFICE', 'HYBRID']).optional(),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  city: text.optional(),
  monthlySalaryUsd: z.int32().positive().optional(),
});

export type JobInput = z.output<typeof jobSchema>;
