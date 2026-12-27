import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';
import { salarySelect } from '../jobs/salary';
import { formatPreview } from './preview';

@Injectable()
export class NotificationsService {
  constructor(private readonly db: PrismaService) {}

  async preview(ownerId: string, matchId: string) {
    const userId = z.uuid().parse(ownerId);
    return this.db.$transaction(async (tx) => {
      // Serialize the version check and insertion with CandidateService.save.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const match = await tx.jobMatch.findFirst({
        where: {
          id: z.uuid().parse(matchId),
          error: null,
          score: { not: null },
          matches: { isEmpty: false },
          decision: { eligible: true, profile: { userId } },
          resume: { userId },
        },
        select: {
          id: true,
          jobId: true,
          matches: true,
          profileId: true,
          resumeId: true,
          decision: {
            select: {
              reasons: true,
              job: {
                select: {
                  source: true,
                  expiresAt: true,
                  title: true,
                  company: true,
                  workMode: true,
                  ...salarySelect,
                  originalUrl: true,
                },
              },
            },
          },
        },
      });
      if (
        !match ||
        (match.decision.job.expiresAt &&
          match.decision.job.expiresAt <= new Date())
      )
        return 'skipped';
      const latest = {
        orderBy: { version: 'desc' },
        take: 1,
        select: { id: true },
      } as const;
      const owner = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { profiles: latest, resumes: latest },
      });
      if (
        owner.profiles[0]?.id !== match.profileId ||
        owner.resumes[0]?.id !== match.resumeId
      )
        return 'skipped';

      const { count } = await tx.notification.createMany({
        data: [
          {
            userId,
            jobId: match.jobId,
            matchId: match.id,
            channel: 'LOCAL',
            text: formatPreview(
              match.decision.job,
              match.matches,
              match.decision.reasons,
            ),
          },
        ],
        skipDuplicates: true,
      });
      return count ? 'created' : 'duplicate';
    });
  }

  listPreviews(ownerId: string) {
    return this.db.notification.findMany({
      where: { userId: z.uuid().parse(ownerId), channel: 'LOCAL' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }
}
