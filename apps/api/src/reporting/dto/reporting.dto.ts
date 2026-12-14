import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const dashboardQuerySchema = z.strictObject({
  from: z.string().regex(isoDateRegex, 'from must be YYYY-MM-DD').optional(),
  to: z.string().regex(isoDateRegex, 'to must be YYYY-MM-DD').optional(),
});

export class DashboardQueryDto extends createZodDto(dashboardQuerySchema) {}

export const transactionHistoryQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  txType: z
    .enum([
      'salary_receipt',
      'wallet_allocation',
      'wallet_to_salary',
      'beneficiary_payout',
      'fee',
      'refund',
      'reversal',
    ])
    .optional(),
  status: z.enum(['pending', 'posted', 'failed', 'reversed']).optional(),
  walletId: z.uuid().optional(),
  beneficiaryId: z.uuid().optional(),
  from: z.string().regex(isoDateRegex, 'from must be YYYY-MM-DD').optional(),
  to: z.string().regex(isoDateRegex, 'to must be YYYY-MM-DD').optional(),
});

export class TransactionHistoryQueryDto extends createZodDto(
  transactionHistoryQuerySchema,
) {}

export const statementQuerySchema = z.strictObject({
  format: z.enum(['csv', 'pdf']).default('csv'),
  from: z.string().regex(isoDateRegex, 'from must be YYYY-MM-DD'),
  to: z.string().regex(isoDateRegex, 'to must be YYYY-MM-DD'),
});

export class StatementQueryDto extends createZodDto(statementQuerySchema) {}

export const receiptQuerySchema = z.strictObject({
  format: z.enum(['json', 'pdf']).default('json'),
});

export class ReceiptQueryDto extends createZodDto(receiptQuerySchema) {}
