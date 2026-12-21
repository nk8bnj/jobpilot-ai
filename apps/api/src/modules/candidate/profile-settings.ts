import { z } from 'zod';
import { countryCode } from '../country-code';
import { utcOffset } from '../utc-offset';

export const profileSettingsSchema = z.strictObject({
  skills: z.array(z.string().trim().min(1)),
  remoteOnly: z.boolean(),
  standardUtcOffset: utcOffset.optional(),
  country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/)
    .toUpperCase()
    .pipe(countryCode),
  minMonthlySalaryUsd: z.int32().positive().optional(),
  requireSalary: z.boolean().optional(),
});

export type ProfileSettings = z.infer<typeof profileSettingsSchema>;
