import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

it('GET /health returns the API status', async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication();

  try {
    await app.init();
    await request(app.getHttpServer()).get('/health').expect(200, {
      status: 'ok',
    });
  } finally {
    await app.close();
  }
});
