import { Test } from '@nestjs/testing';
import { ZodError } from 'zod';
import { CandidateService } from '../candidate/candidate.service';
import { JobsService } from '../jobs/jobs.service';
import { MatchingService } from '../matching/matching.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PipelineService } from './pipeline.service';

it.each(['local', 'himalayas', 'himalayas with country'])(
  'rejects obsolete settings before %s side effects',
  async (mode) => {
    const jobs = {
      importJobs: jest.fn().mockResolvedValue({ jobIds: [] }),
      assertHimalayasSchema: jest.fn(),
      removeHimalayas: jest.fn(),
      importHimalayas: jest.fn().mockResolvedValue({ jobIds: [] }),
    };
    const request = jest.fn().mockResolvedValue(Response.json({ jobs: [] }));
    const profile = {
      settings: { skills: ['React'], country: 'UA', remoteOnly: true },
    };
    const app = await Test.createTestingModule({
      providers: [
        PipelineService,
        {
          provide: CandidateService,
          useValue: { read: async () => ({ profile, resume: {} }) },
        },
        { provide: JobsService, useValue: jobs },
        { provide: MatchingService, useValue: {} },
        { provide: NotificationsService, useValue: {} },
      ],
    }).compile();
    try {
      const pipeline = app.get(PipelineService);
      const run =
        mode === 'local'
          ? pipeline.runLocal('owner', [])
          : pipeline.runHimalayas(
              'owner',
              { q: 'React', country: mode === 'himalayas' ? undefined : 'UA' },
              request,
            );
      await expect(run).rejects.toThrow(ZodError);
      expect(jobs.importJobs).not.toHaveBeenCalled();
      expect(jobs.removeHimalayas).not.toHaveBeenCalled();
      expect(jobs.importHimalayas).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  },
);
