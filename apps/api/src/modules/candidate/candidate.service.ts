import { Injectable } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';

const candidateSchema = z.strictObject({
  settings: z.strictObject({
    skills: z.array(z.string().trim().min(1)),
    remoteOnly: z.boolean(),
    country: z.string().trim().length(2).toUpperCase(),
  }),
  resume: z.string().trim().min(1),
});

const latest = { orderBy: { version: 'desc' }, take: 1 } as const;

@Injectable()
export class CandidateService {
  constructor(private readonly db: PrismaService) {}

  async read(ownerId: string) {
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: z.uuid().parse(ownerId) },
      select: { profiles: latest, resumes: latest },
    });
    return {
      profile: user.profiles[0] ?? null,
      resume: user.resumes[0] ?? null,
    };
  }

  async save(ownerId: string, input: unknown) {
    const id = z.uuid().parse(ownerId);
    const { settings, resume } = candidateSchema.parse(input);
    return this.db.$transaction(async (tx) => {
      // Serialize version allocation for concurrent writes by the same owner.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
      const { profiles, resumes } = await tx.user.findUniqueOrThrow({
        where: { id },
        select: { profiles: latest, resumes: latest },
      });
      const profile = profiles[0];
      if (!profile || !isDeepStrictEqual(profile.settings, settings)) {
        await tx.profile.create({
          data: { userId: id, version: (profile?.version ?? 0) + 1, settings },
        });
      }
      const previous = resumes[0];
      if (previous?.text !== resume) {
        await tx.resume.create({
          data: {
            userId: id,
            version: (previous?.version ?? 0) + 1,
            text: resume,
          },
        });
      }
    });
  }
}
