import { compile } from 'html-to-text';
import { locations, offsets } from './geography';
import { z } from 'zod';

export const pageSchema = z.object({ jobs: z.array(z.unknown()) });
const seconds = z
  .int()
  .min(0)
  .max(253402300799)
  .transform((value) => new Date(value * 1000).toISOString());

const plainText = compile({
  wordwrap: false,
  selectors: [
    { selector: 'img', format: 'skip' },
    { selector: 'a', options: { ignoreHref: true } },
    { selector: 'script', format: 'skip' },
    { selector: 'style', format: 'skip' },
  ],
});

const description = z.string().transform((html, ctx) => {
  try {
    return plainText(html);
  } catch {
    ctx.addIssue({ code: 'custom', message: 'Cannot convert description' });
    return z.NEVER;
  }
});

const listing = z.object({
  minSalary: z.number().nullish(),
  maxSalary: z.number().nullish(),
  currency: z.string().nullish(),
  salaryPeriod: z
    .enum(['hourly', 'weekly', 'fortnightly', 'monthly', 'annual'])
    .default('annual')
    .nullable(),
  locationRestrictions: locations,
  timezoneRestrictions: offsets,
  seniority: z.array(z.string()).nullish(),
  employmentType: z.string().nullish(),
  guid: z.string().trim().min(1),
  title: z.string(),
  companyName: z.string(),
  description,
  applicationLink: z
    .url({ protocol: /^https$/ })
    .refine((value) => !/\s/.test(value)),
  pubDate: seconds,
  expiryDate: seconds,
});

export const listingSchema = z.preprocess((record) => {
  if (!record || typeof record !== 'object' || Array.isArray(record))
    return record;
  if (
    ('minSalary' in record && record.minSalary != null) ||
    ('maxSalary' in record && record.maxSalary != null)
  )
    return record;
  return { ...record, currency: undefined, salaryPeriod: undefined };
}, listing);
