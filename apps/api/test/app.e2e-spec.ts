import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('PaySplit API Security, Auth & KYC (e2e)', () => {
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

  it('rejects unauthenticated requests and customer tokens on admin routes', async () => {
    const unauthCustomer = await request(app!.getHttpServer())
      .get('/api/v1/auth/me')
      .expect(401);
    expect(unauthCustomer.body.error.code).toBe('AUTH_TOKEN_MISSING');

    const unauthKyc = await request(app!.getHttpServer())
      .get('/api/v1/kyc/eligibility-check')
      .expect(401);
    expect(unauthKyc.body.error.code).toBe('AUTH_TOKEN_MISSING');

    await request(app!.getHttpServer()).get('/api/v1/salary-account').expect(401);
    await request(app!.getHttpServer()).get('/api/v1/wallets').expect(401);
    await request(app!.getHttpServer()).get('/api/v1/beneficiaries').expect(401);
    await request(app!.getHttpServer()).get('/api/v1/split-rules').expect(401);
    await request(app!.getHttpServer()).post('/api/v1/splits/run-now').expect(401);
    await request(app!.getHttpServer()).get('/api/v1/splits/executions').expect(401);
    await request(app!.getHttpServer()).get('/api/v1/notifications').expect(401);
    await request(app!.getHttpServer()).get('/api/v1/notifications/preferences').expect(401);
    await request(app!.getHttpServer()).get('/api/v1/dashboard').expect(401);
    await request(app!.getHttpServer()).get('/api/v1/transactions').expect(401);
    await request(app!.getHttpServer())
      .get('/api/v1/statements?format=csv&from=2026-01-01&to=2026-01-31')
      .expect(401);
    await request(app!.getHttpServer()).get('/api/v1/account/export').expect(401);

    const jwt = new JwtService();
    const customerSignedToken = await jwt.signAsync(
      {
        sub: '00000000-0000-0000-0000-000000000001',
        email: 'user@example.com',
        tokenType: 'customer',
        emailVerified: true,
        kycStatus: 'approved',
      },
      { secret: process.env.JWT_ACCESS_SECRET },
    );

    const adminAttempt = await request(app!.getHttpServer())
      .get('/api/v1/admin/profile')
      .set('Authorization', `Bearer ${customerSignedToken}`)
      .expect(401);
    expect(adminAttempt.body.error.code).toBe('ADMIN_TOKEN_INVALID');

    await request(app!.getHttpServer())
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${customerSignedToken}`)
      .expect(401);

    await request(app!.getHttpServer())
      .post('/api/v1/admin/salary-pay-ins')
      .set('Authorization', `Bearer ${customerSignedToken}`)
      .send({
        userId: '11111111-1111-4111-8111-111111111111',
        amountMinor: 5000000,
      })
      .expect(401);
  });

  it('rejects invalid registration payloads via strict ZodValidationPipe before touching DB', async () => {
    const res = await request(app!.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Adeyemi',
        lastName: 'Olusola',
        email: 'not-an-email',
        password: 'weak',
        confirmPassword: 'other',
        kycStatus: 'approved',
      })
      .expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.error.requestId).toBeDefined();
  });

  it('rejects KYC webhook calls with invalid HMAC signature', async () => {
    const res = await request(app!.getHttpServer())
      .post('/api/v1/webhooks/kyc/sandbox_nigeria')
      .set('x-kyc-signature', 'invalid-signature')
      .send({
        eventId: 'evt_bad',
        providerReference: 'sbx_ng_123',
        status: 'approved',
      })
      .expect(401);

    expect(res.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
  });

  it('rejects payment webhook calls with invalid HMAC signature', async () => {
    const res = await request(app!.getHttpServer())
      .post('/api/v1/webhooks/payments')
      .set('x-payment-signature', 'invalid-signature')
      .send({
        eventId: 'pay_evt_bad',
        eventType: 'salary_credit',
        providerReference: 'ref_bad',
        accountNumber: '9912345678',
        amountMinor: '60000000',
      })
      .expect(401);

    expect(res.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
  });

  it('serves OpenAPI specification with auth, admin, and kyc endpoints at /docs-json', async () => {
    const res = await request(app!.getHttpServer())
      .get('/docs-json')
      .expect(200);

    expect(res.body.openapi).toBeDefined();
    expect(res.body.info.title).toBe('PaySplit API');
    expect(res.body.paths['/api/v1/health']).toBeDefined();
    expect(res.body.paths['/api/v1/health/ready']).toBeDefined();
    expect(res.body.paths['/api/v1/auth/register']).toBeDefined();
    expect(res.body.paths['/api/v1/auth/login']).toBeDefined();
    expect(res.body.paths['/api/v1/kyc/verify-identity']).toBeDefined();
    expect(res.body.paths['/api/v1/kyc/liveness']).toBeDefined();
    expect(res.body.paths['/api/v1/admin/auth/login']).toBeDefined();
    expect(res.body.paths['/api/v1/admin/profile']).toBeDefined();
    expect(res.body.paths['/api/v1/salary-account']).toBeDefined();
    expect(res.body.paths['/api/v1/salary-account/provision']).toBeDefined();
    expect(res.body.paths['/api/v1/wallets']).toBeDefined();
    expect(res.body.paths['/api/v1/beneficiaries']).toBeDefined();
    expect(res.body.paths['/api/v1/beneficiaries/banks']).toBeDefined();
    expect(res.body.paths['/api/v1/beneficiaries/lookup']).toBeDefined();
    expect(res.body.paths['/api/v1/split-rules']).toBeDefined();
    expect(res.body.paths['/api/v1/splits/run-now/preview']).toBeDefined();
    expect(res.body.paths['/api/v1/splits/run-now']).toBeDefined();
    expect(res.body.paths['/api/v1/splits/executions']).toBeDefined();
    expect(res.body.paths['/api/v1/wallets/{id}/move-to-salary']).toBeDefined();
    expect(res.body.paths['/api/v1/webhooks/payments']).toBeDefined();
    expect(res.body.paths['/api/v1/notifications']).toBeDefined();
    expect(res.body.paths['/api/v1/notifications/preferences']).toBeDefined();
    expect(res.body.paths['/api/v1/dashboard']).toBeDefined();
    expect(res.body.paths['/api/v1/transactions']).toBeDefined();
    expect(res.body.paths['/api/v1/transactions/{id}/receipt']).toBeDefined();
    expect(res.body.paths['/api/v1/statements']).toBeDefined();
    expect(res.body.paths['/api/v1/account/export']).toBeDefined();
    expect(res.body.paths['/api/v1/admin/overview']).toBeDefined();
    expect(res.body.paths['/api/v1/admin/users']).toBeDefined();
    expect(res.body.paths['/api/v1/admin/salary-transactions']).toBeDefined();
    expect(res.body.paths['/api/v1/admin/salary-pay-ins']).toBeDefined();
    expect(res.body.paths['/api/v1/admin/audit-logs']).toBeDefined();
  });
});
