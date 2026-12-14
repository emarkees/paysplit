process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.APP_WEB_URL = 'http://localhost:5173';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.DATABASE_URL =
  'postgresql://postgres:postgres@localhost:5432/paysplit_test';
process.env.JWT_ACCESS_SECRET = 'test-customer-access-secret-min-32-chars';
process.env.JWT_REFRESH_SECRET = 'test-customer-refresh-secret-min-32-chars';
process.env.ADMIN_JWT_ACCESS_SECRET = 'test-admin-access-secret-min-32-chars';
process.env.PII_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.KYC_WEBHOOK_SECRET = 'test-kyc-webhook-secret';
process.env.PAYMENT_WEBHOOK_SECRET = 'test-payment-webhook-secret';
process.env.WALLET_TO_SALARY_SUPPORTED = 'true';
process.env.ENABLE_BACKGROUND_JOBS = 'false';
