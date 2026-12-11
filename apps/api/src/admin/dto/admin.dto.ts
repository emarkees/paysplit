import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const positiveMinorAmountSchema = z
  .union([
    z.number().int().positive(),
    z
      .string()
      .trim()
      .regex(/^[1-9]\d*$/, 'Amount must be a positive integer in minor units'),
  ])
  .transform((val) => BigInt(val));

export const adminUsersQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  kycStatus: z
    .enum([
      'not_started',
      'in_progress',
      'pending_review',
      'action_required',
      'approved',
      'rejected',
      're_verification_required',
    ])
    .optional(),
  eligibleForPayIn: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
});

export class AdminUsersQueryDto extends createZodDto(adminUsersQuerySchema) {}

export const adminSalaryTransactionsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  userId: z.uuid().optional(),
  status: z
    .enum([
      'pending',
      'confirmed',
      'split_in_progress',
      'split_completed',
      'failed',
      'reversed',
    ])
    .optional(),
  isTestMode: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  from: z.string().regex(isoDateRegex).optional(),
  to: z.string().regex(isoDateRegex).optional(),
});

export class AdminSalaryTransactionsQueryDto extends createZodDto(
  adminSalaryTransactionsQuerySchema,
) {}

export const adminInitiatePayInSchema = z.strictObject({
  userId: z.uuid('Valid userId is required'),
  amountMinor: positiveMinorAmountSchema,
  idempotencyKey: z
    .string()
    .trim()
    .min(8, 'idempotencyKey must be at least 8 characters')
    .max(120)
    .optional(),
});

export class AdminInitiatePayInDto extends createZodDto(
  adminInitiatePayInSchema,
) {}

export const adminAuditLogsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  actorType: z.enum(['customer', 'admin', 'system', 'webhook']).optional(),
  action: z.string().trim().max(120).optional(),
});

export class AdminAuditLogsQueryDto extends createZodDto(
  adminAuditLogsQuerySchema,
) {}
