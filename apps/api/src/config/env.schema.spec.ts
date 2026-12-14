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

    const gmailParsed = validateEnv({
      ...validEnv,
      EMAIL_PROVIDER: 'gmail',
      GMAIL_USER: 'paysplit@gmail.com',
      GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
    });
    expect(gmailParsed.EMAIL_PROVIDER).toBe('gmail');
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
