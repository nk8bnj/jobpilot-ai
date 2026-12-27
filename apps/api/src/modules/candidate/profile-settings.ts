import { z } from 'zod';
import { EmploymentType } from '../../../generated/prisma/enums';
import { countryCode } from '../country-code';
import { utcOffset } from '../utc-offset';
import { technologyNormalizer } from '../technology';

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

const technologies = z.array(z.string().trim().min(1));

export const profileSettingsSchema = z
  .strictObject({
    technologyLabels: technologies.optional(),
    currentSkills: technologies.min(1),
    commercialExperienceMonths: z.int32().nonnegative(),
    directions: z.partialRecord(
      z.enum(['FRONTEND', 'FULL_STACK', 'BACKEND', 'DEVOPS', 'AI_AUTOMATION']),
      z.enum(['HIGH', 'MEDIUM', 'LOW']),
    ),
    coreStack: z
      .strictObject({
        frontend: technologies.optional(),
        backend: technologies.optional(),
      })
      .optional(),
    maxEnglishLevel: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).optional(),
    employmentTypes: z
      .array(z.enum(EmploymentType))
      .transform(unique)
      .optional(),
    growthSkills: technologies.optional(),
    excludedIndustries: z
      .array(z.string().trim().min(1))
      .transform(unique)
      .optional(),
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
  })
  .refine(({ directions }) => Object.keys(directions).length > 0, {
    path: ['directions'],
    message: 'Select at least one direction',
  })
  .refine(
    ({ directions, coreStack }) =>
      !(directions.FRONTEND || directions.FULL_STACK) ||
      Boolean(coreStack?.frontend?.length),
    { path: ['coreStack', 'frontend'], message: 'Frontend stack required' },
  )
  .refine(
    ({ directions, coreStack }) =>
      !directions.BACKEND || Boolean(coreStack?.backend?.length),
    { path: ['coreStack', 'backend'], message: 'Backend stack required' },
  )
  .transform((settings) => {
    // Zod has already cloned and validated the input.
    const { ids, unknown } = technologyNormalizer(settings.technologyLabels);
    settings.currentSkills = ids(settings.currentSkills);
    const stack = settings.coreStack;
    if (stack?.frontend) stack.frontend = ids(stack.frontend);
    if (stack?.backend) stack.backend = ids(stack.backend);
    if (settings.growthSkills)
      settings.growthSkills = ids(settings.growthSkills);
    if (unknown.size) settings.technologyLabels = [...unknown.values()];
    else delete settings.technologyLabels;
    return settings;
  });

export type ProfileSettings = z.infer<typeof profileSettingsSchema>;
