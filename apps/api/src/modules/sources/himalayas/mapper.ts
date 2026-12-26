import { z } from 'zod';
import { jobSchema, type JobInput } from '../../jobs/job.schema';
import { pageSchema, listingSchema } from './schema';

type Listing = z.output<typeof listingSchema>;
const periods = {
  hourly: 'HOUR',
  weekly: 'WEEK',
  fortnightly: 'FORTNIGHT',
  monthly: 'MONTH',
  annual: 'YEAR',
} as const;
function salary(job: Listing) {
  if (job.minSalary == null && job.maxSalary == null) return {};
  return {
    salaryMin: job.minSalary ?? undefined,
    salaryMax: job.maxSalary ?? undefined,
    salaryCurrency: job.currency ?? undefined,
    salaryPeriod:
      job.salaryPeriod === null ? undefined : periods[job.salaryPeriod],
  };
}

const levels = new Map<string, JobInput['seniority'][number]>([
  ['Entry-level', 'ENTRY'],
  ['Mid-level', 'MID'],
  ['Senior', 'SENIOR'],
  ['Executive', 'EXECUTIVE'],
]);
const employment = new Map<string, JobInput['employmentType']>([
  ['Full Time', 'FULL_TIME'],
  ['Part Time', 'PART_TIME'],
  ['Contractor', 'CONTRACT'],
  ['Temporary', 'TEMPORARY'],
  ['Intern', 'INTERNSHIP'],
  ['Volunteer', 'VOLUNTEER'],
]);

function mapListing(job: Listing): z.input<typeof jobSchema> {
  return {
    ...salary(job),
    ...job.locationRestrictions,
    utcOffsets: job.timezoneRestrictions,
    seniority: [
      ...new Set(job.seniority?.map((level) => levels.get(level) ?? 'OTHER')),
    ],
    employmentType:
      job.employmentType == null
        ? undefined
        : (employment.get(job.employmentType) ?? 'OTHER'),
    externalId: job.guid,
    originalUrl: job.applicationLink,
    title: job.title,
    company: job.companyName,
    description: job.description,
    workMode: 'REMOTE',
    sourceUpdatedAt: job.pubDate,
    expiresAt: job.expiryDate,
  };
}

const mappedJob = listingSchema.transform(mapListing).pipe(jobSchema);

export function readHimalayasPage(input: unknown) {
  const page = pageSchema.safeParse(input);
  if (!page.success) throw new Error('Invalid Himalayas page');
  const jobs: (JobInput & { source: 'himalayas' })[] = [];
  const rejected: { index: number; fields: string[] }[] = [];
  page.data.jobs.forEach((record, index) => {
    const result = mappedJob.safeParse(record);
    if (result.success) jobs.push({ ...result.data, source: 'himalayas' });
    else
      rejected.push({
        index,
        fields: result.error.issues.map(
          (issue) => issue.path.join('.') || 'record',
        ),
      });
  });
  return { jobs, rejected };
}
