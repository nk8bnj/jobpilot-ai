import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { CandidateService } from '../src/modules/candidate/candidate.service';
import { demoOwnerId as id } from '../src/modules/candidate/demo-owner';

async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    if (app.get(ConfigService).get('NODE_ENV') === 'production') {
      throw new Error('Demo data is disabled in production');
    }
    const db = app.get(PrismaService);
    const candidates = app.get(CandidateService);
    await db.user.upsert({ where: { id }, create: { id }, update: {} });
    const { profile, resume } = await candidates.read(id);
    if (!profile && !resume) {
      await candidates.save(id, {
        settings: {
          skills: ['React', 'TypeScript'],
          remoteOnly: true,
          country: 'UA',
        },
        resume:
          'Fictional frontend developer based in Ukraine. Built a dashboard using React and TypeScript.',
      });
    }
    console.log('Demo candidate:', id);
  } finally {
    await app.close();
  }
}

void seed();
