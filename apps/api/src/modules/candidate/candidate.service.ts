import { Injectable } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';
import {
  profileSettingsSchema,
  type ProfileSettings,
} from './profile-settings';

const candidateSchema = z.strictObject({
  settings: profileSettingsSchema,
  resume: z.string().trim().min(1),
});

const latest = { orderBy: { version: 'desc' }, take: 1 } as const;

// Compare membership without changing the user's display order.
function comparable(settings: ProfileSettings) {
  return {
    ...settings,
    technologyLabels: undefined,
    currentSkills: new Set(settings.currentSkills),
    growthSkills: new Set(settings.growthSkills),
    employmentTypes: new Set(settings.employmentTypes),
    excludedIndustries: new Set(settings.excludedIndustries),
    coreStack: {
      frontend: new Set(settings.coreStack?.frontend),
      backend: new Set(settings.coreStack?.backend),
    },
  };
}

function samePreferences(saved: unknown, next: ProfileSettings) {
  const previous = profileSettingsSchema.safeParse(saved);
  return (
    previous.success &&
    isDeepStrictEqual(comparable(previous.data), comparable(next))
  );
}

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
    return this.persist(id, settings, resume);
  }

  async saveSettings(ownerId: string, input: unknown) {
    return this.persist(
      z.uuid().parse(ownerId),
      profileSettingsSchema.parse(input),
    );
  }

  private persist(id: string, settings: ProfileSettings, resume?: string) {
    return this.db.$transaction(async (tx) => {
      // Serialize version allocation for concurrent writes by the same owner.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
      const { profiles, resumes } = await tx.user.findUniqueOrThrow({
        where: { id },
        select: {
          profiles: latest,
          resumes: resume === undefined ? false : latest,
        },
      });
      const profile = profiles[0];
      if (!profile || !samePreferences(profile.settings, settings)) {
        await tx.profile.create({
          data: { userId: id, version: (profile?.version ?? 0) + 1, settings },
        });
      }
      if (resume === undefined) return;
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
