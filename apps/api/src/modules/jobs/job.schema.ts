import { z } from 'zod';
import {
  EmploymentType,
  LocationScope,
  Seniority,
  WorkMode,
} from '../../../generated/prisma/enums';
import { countryCode } from '../country-code';
import { utcOffset } from '../utc-offset';

const text = z.string().trim().min(1);
const date = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const jobSchema = z
  .strictObject({
    externalId: text.optional(),
    originalUrl: z.httpUrl(),
    company: text,
    title: text,
    description: text,
    publishedAt: date.optional(),
    sourceUpdatedAt: date.optional(),
    expiresAt: date.optional(),
    workMode: z.enum(WorkMode).optional(),
    locationScope: z.enum(LocationScope).default(LocationScope.UNKNOWN),
    countries: z
      .array(countryCode)
      .refine(
        (values) => new Set(values).size === values.length,
        'Duplicate country codes',
      )
      .default([]),
    utcOffsets: z.array(utcOffset).default([]),
    seniority: z.array(z.enum(Seniority)).default([]),
    employmentType: z.enum(EmploymentType).optional(),
    city: text.optional(),
    monthlySalaryUsd: z.int32().positive().optional(),
  })
  .refine(
    ({ locationScope, countries }) =>
      locationScope === LocationScope.RESTRICTED
        ? countries.length > 0
        : countries.length === 0,
    {
      path: ['countries'],
      message: 'Only RESTRICTED jobs require a non-empty country list',
    },
  );

export type JobInput = z.output<typeof jobSchema>;
