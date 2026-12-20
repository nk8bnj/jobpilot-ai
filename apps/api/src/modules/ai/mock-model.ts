import { Injectable } from '@nestjs/common';
import type { Job } from '../../../generated/prisma/client';

type Requirements = Pick<Job, 'source' | 'externalId' | 'description'>;

@Injectable()
export class MockModel {
  analyze(job: Requirements, resume: string): string {
    if (job.source === 'local' && job.externalId === 'D') return '{"score":';

    // Synthetic scoring for local fixtures only.
    const skills = ['React', 'TypeScript'].filter((skill) =>
      job.description.includes(skill),
    );
    const matches = skills.filter((skill) => resume.includes(skill));
    const unknowns = skills.filter((skill) => !resume.includes(skill));
    return JSON.stringify({
      score: skills.length
        ? Math.round((100 * matches.length) / skills.length)
        : 0,
      matches,
      gaps: [],
      unknowns,
    });
  }
}
