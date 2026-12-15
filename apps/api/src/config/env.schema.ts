import { z } from 'zod';

const booleanFromEnv = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_NAME: z.string().trim().min(1).default('PaySplit API'),
  APP_WEB_URL: z.string().trim().url().default('http://localhost:5173'),

  CORS_ORIGINS: z
    .string()
    .trim()
    .min(1, 'CORS_ORIGINS must specify at least one allowed origin'),

  DATABASE_URL: z
    .string()
    .trim()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (val) =>
        val.startsWith('postgres://') || val.startsWith('postgresql://'),
      'DATABASE_URL must be a valid PostgreSQL connection string',
    ),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default('15m'),

  JWT_REFRESH_SECRET: z
    .string()
    .min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default('7d'),

  ADMIN_JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'ADMIN_JWT_ACCESS_SECRET must be at least 32 characters'),
  ADMIN_JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default('15m'),

  PII_ENCRYPTION_KEY: z
    .string()
    .regex(
      /^[0-9a-fA-F]{64}$/,
      'PII_ENCRYPTION_KEY must be a 64-character hex string (32 bytes for AES-256-GCM)',
    ),

  THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60000),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
  AUTH_THROTTLE_LIMIT: z.coerce.number().int().positive().default(10),

  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  TRUST_PROXY: booleanFromEnv,
  ENABLE_BACKGROUND_JOBS: booleanFromEnv,
  ENABLE_SWAGGER: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),

  // Email Provider
  EMAIL_PROVIDER: z
    .enum(['console', 'resend', 'zeptomail'])
    .default('console'),
  EMAIL_FROM: z
    .string()
    .trim()
    .min(1)
    .default('PaySplit <no-reply@paysplit.local>'),
  RESEND_API_KEY: z.string().trim().optional(),
  ZEPTOMAIL_API_URL: z
    .string()
    .trim()
    .url()
    .default('https://api.zeptomail.com/v1.1/email'),
  ZEPTOMAIL_TOKEN: z.string().trim().optional(),

  // KYC & Liveness Providers (Scope Appendix A & B)
  KYC_NIGERIA_PROVIDER: z
    .enum(['sandbox', 'dojah', 'smile_id', 'prembly'])
    .default('sandbox'),
  KYC_INTERNATIONAL_PROVIDER: z
    .enum(['sandbox', 'stripe_identity', 'persona', 'didit'])
    .default('sandbox'),
  KYC_WEBHOOK_SECRET: z.string().trim().optional(),
  DOJAH_BASE_URL: z
    .string()
    .trim()
    .url()
    .default('https://sandbox.dojah.io'),
  DOJAH_APP_ID: z.string().trim().optional(),
  DOJAH_PRIVATE_KEY: z.string().trim().optional(),
  DOJAH_PUBLIC_KEY: z.string().trim().optional(),
  DOJAH_FACE_MATCH_THRESHOLD: z.coerce
    .number()
    .int()
    .min(50)
    .max(100)
    .default(80),

  // Payment Providers (Scope Appendix A & B)
  PAYMENT_PROVIDER: z.enum(['sandbox', 'paystack', 'hepaid']).default('sandbox'),
  PAYMENT_WEBHOOK_SECRET: z.string().trim().optional(),
  WALLET_TO_SALARY_SUPPORTED: booleanFromEnv,
  PAYSTACK_BASE_URL: z
    .string()
    .trim()
    .url()
    .default('https://api.paystack.co'),
  PAYSTACK_SECRET_KEY: z.string().trim().optional(),
  PAYSTACK_WEBHOOK_SECRET: z.string().trim().optional(),
  HEPAID_BASE_URL: z
    .string()
    .trim()
    .url()
    .default('https://hepaid-be-dev-14573850302.europe-west1.run.app/v1'),
  HEPAID_SECRET_KEY: z.string().trim().optional(),
  HEPAID_WEBHOOK_SECRET: z.string().trim().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): AppEnv {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}
