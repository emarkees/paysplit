import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('PaySplit API Security & Bootstrap (e2e)', () => {
  let app: INestApplication<App> | undefined;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/v1/health returns 200 with security headers and x-request-id', async () => {
    const res = await request(app!.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(res.body.status).toBe('ok');
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('preserves valid incoming x-request-id and replaces unsafe ones', async () => {
    const validId = 'req-trace-12345678';
    const validRes = await request(app!.getHttpServer())
      .get('/api/v1/health')
      .set('x-request-id', validId)
      .expect(200);
    expect(validRes.headers['x-request-id']).toBe(validId);

    const unsafeRes = await request(app!.getHttpServer())
      .get('/api/v1/health')
      .set('x-request-id', 'bad id with spaces / <script>')
      .expect(200);
    expect(unsafeRes.headers['x-request-id']).not.toContain('<script>');
  });

  it('allows configured CORS origin and omits CORS header for disallowed origins', async () => {
    const allowed = await request(app!.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const blocked = await request(app!.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example.com')
      .expect(200);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('applies rate-limit headers on API endpoints and returns standardized error envelope on unknown routes', async () => {
    const okRes = await request(app!.getHttpServer())
      .get('/api/v1')
      .expect(200);

    expect(okRes.body.service).toBe('PaySplit API');
    expect(okRes.headers['x-ratelimit-limit']).toBe('100');
    expect(okRes.headers['x-ratelimit-remaining']).toBeDefined();

    const notFoundRes = await request(app!.getHttpServer())
      .get('/api/v1/does-not-exist')
      .expect(404);

    expect(notFoundRes.body.success).toBe(false);
    expect(notFoundRes.body.error.code).toBe('NOT_FOUND');
    expect(notFoundRes.body.error.requestId).toBeDefined();
  });

  it('serves OpenAPI specification at /docs-json', async () => {
    const res = await request(app!.getHttpServer())
      .get('/docs-json')
      .expect(200);

    expect(res.body.openapi).toBeDefined();
    expect(res.body.info.title).toBe('PaySplit API');
    expect(res.body.paths['/api/v1/health']).toBeDefined();
    expect(res.body.paths['/api/v1/health/ready']).toBeDefined();
  });
});
