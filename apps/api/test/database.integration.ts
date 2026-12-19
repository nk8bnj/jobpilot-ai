import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

it('reads the saved profile and resume', async () => {
  const app = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  try {
    const db = app.get(PrismaService);
    const settings = { skills: ['React'], remoteOnly: true };
    const text = 'Example candidate with React experience';
    const user = await db.user.create({
      data: {
        profiles: { create: { settings } },
        resumes: { create: { text } },
      },
    });

    const saved = await db.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { profiles: true, resumes: true },
    });
    expect(saved.profiles).toMatchObject([
      { userId: user.id, version: 1, settings },
    ]);
    expect(saved.resumes).toMatchObject([
      { userId: user.id, version: 1, text },
    ]);
    await expect(
      db.resume.create({ data: { userId: user.id, version: 1, text } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  } finally {
    await app.close();
  }
}, 30000);
