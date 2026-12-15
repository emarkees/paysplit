import { validateEnv } from './env.schema';

describe('validateEnv', () => {
  const validEnv = {
    NODE_ENV: 'test',
    PORT: '4000',
    CORS_ORIGINS: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/paysplit',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    ADMIN_JWT_ACCESS_SECRET: 'c'.repeat(32),
    PII_ENCRYPTION_KEY: '0123456789abcdef'.repeat(4),
  };

  it('accepts valid environment configuration and applies defaults', () => {
    const parsed = validateEnv(validEnv);
    expect(parsed.PORT).toBe(4000);
    expect(parsed.THROTTLE_LIMIT).toBe(100);
    expect(parsed.TRUST_PROXY).toBe(false);

    const resendParsed = validateEnv({
      ...validEnv,
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_test_key',
      PAYMENT_PROVIDER: 'hepaid',
      HEPAID_SECRET_KEY: 'hp_test_sk_example',
      DOJAH_PUBLIC_KEY: 'prod_pk_example',
    });
    expect(resendParsed.EMAIL_PROVIDER).toBe('resend');
    expect(resendParsed.PAYMENT_PROVIDER).toBe('hepaid');
    expect(resendParsed.HEPAID_BASE_URL).toBe(
      'https://hepaid-be-dev-14573850302.europe-west1.run.app/v1',
    );
    expect(resendParsed.DOJAH_PUBLIC_KEY).toBe('prod_pk_example');
    expect(resendParsed.DOJAH_FACE_MATCH_THRESHOLD).toBe(80);
    expect(resendParsed.ZEPTOMAIL_API_URL).toBe(
      'https://api.zeptomail.com/v1.1/email',
    );

    const zeptoParsed = validateEnv({
      ...validEnv,
      EMAIL_PROVIDER: 'zeptomail',
      ZEPTOMAIL_TOKEN: 'zepto_test_token',
    });
    expect(zeptoParsed.EMAIL_PROVIDER).toBe('zeptomail');
    expect(zeptoParsed.ZEPTOMAIL_TOKEN).toBe('zepto_test_token');
  });

  it('fails fast when required secrets or encryption key are invalid', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        JWT_ACCESS_SECRET: 'too-short',
        PII_ENCRYPTION_KEY: 'not-hex',
      }),
    ).toThrow('Invalid environment configuration');
  });
});
