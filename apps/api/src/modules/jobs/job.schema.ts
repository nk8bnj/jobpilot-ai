import { z } from 'zod';
import {
  EmploymentType,
  LocationScope,
  Seniority,
  SalaryPeriod,
  WorkMode,
} from '../../../generated/prisma/enums';
import { countryCode } from '../country-code';
import { utcOffset } from '../utc-offset';

const currencies = new Set(Intl.supportedValuesOf('currency'));
const amount = z
  .number()
  .positive()
  .lt(1e13)
  .refine(
    (value) => /^\d+(\.\d{1,2})?$/.test(String(value)),
    'Expected at most two decimal places',
  )
  .optional();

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
    salaryMin: amount,
    salaryMax: amount,
    salaryCurrency: z
      .string()
      .trim()
      .refine(
        (code) =>
          /^[A-Za-z]{3}$/.test(code) && currencies.has(code.toUpperCase()),
        'Unsupported currency code',
      )
      .toUpperCase()
      .optional(),
    salaryPeriod: z.enum(SalaryPeriod).optional(),
  })
  .superRefine((job, ctx) => {
    const hasAmount =
      job.salaryMin !== undefined || job.salaryMax !== undefined;
    if (
      !hasAmount &&
      job.salaryCurrency === undefined &&
      job.salaryPeriod === undefined
    )
      return;

    if (!hasAmount) {
      for (const field of ['salaryMin', 'salaryMax']) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Provide at least one salary bound',
        });
      }
    }
    for (const field of ['salaryCurrency', 'salaryPeriod'] as const) {
      if (job[field] === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Required for disclosed salary',
        });
      }
    }
  })
  .refine(
    ({ salaryMin, salaryMax }) =>
      salaryMin === undefined ||
      salaryMax === undefined ||
      salaryMin <= salaryMax,
    { path: ['salaryMax'], message: 'Maximum cannot be below minimum' },
  )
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
