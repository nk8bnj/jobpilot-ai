import { z } from 'zod';

export const profileSettingsSchema = z.strictObject({
  skills: z.array(z.string().trim().min(1)),
  remoteOnly: z.boolean(),
  country: z.string().trim().length(2).toUpperCase(),
  minMonthlySalaryUsd: z.int32().positive().optional(),
  requireSalary: z.boolean().optional(),
});

export type ProfileSettings = z.infer<typeof profileSettingsSchema>;
