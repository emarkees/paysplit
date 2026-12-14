import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const positiveMinorAmountSchema = z
  .union([
    z.number().int().positive(),
    z
      .string()
      .trim()
      .regex(/^[1-9]\d*$/, 'Amount must be a positive integer in minor units'),
  ])
  .transform((val) => BigInt(val));

export const createSplitRuleSchema = z
  .strictObject({
    name: z.string().trim().min(1, 'Rule name is required').max(120),
    destinationType: z.enum(['wallet', 'beneficiary']),
    destinationId: z.uuid('Valid destinationId is required'),
    allocationMethod: z.enum(['fixed', 'percentage']),
    fixedAmountMinor: positiveMinorAmountSchema.optional(),
    percentageBps: z
      .number()
      .int()
      .min(1, 'Percentage must be at least 1 basis point (0.01%)')
      .max(10000, 'Percentage cannot exceed 10000 basis points (100%)')
      .optional(),
    priority: z.number().int().min(1).max(10),
    activate: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.allocationMethod === 'fixed') {
      if (data.fixedAmountMinor === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['fixedAmountMinor'],
          message: 'fixedAmountMinor is required when allocationMethod is fixed',
        });
      }
      if (data.percentageBps !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['percentageBps'],
          message: 'percentageBps must not be set for fixed allocation rules',
        });
      }
    }

    if (data.allocationMethod === 'percentage') {
      if (data.percentageBps === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['percentageBps'],
          message:
            'percentageBps is required when allocationMethod is percentage',
        });
      }
      if (data.fixedAmountMinor !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['fixedAmountMinor'],
          message:
            'fixedAmountMinor must not be set for percentage allocation rules',
        });
      }
    }
  });

export class CreateSplitRuleDto extends createZodDto(createSplitRuleSchema) {}

export const updateSplitRuleSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120).optional(),
    allocationMethod: z.enum(['fixed', 'percentage']).optional(),
    fixedAmountMinor: positiveMinorAmountSchema.optional(),
    percentageBps: z.number().int().min(1).max(10000).optional(),
    priority: z.number().int().min(1).max(10).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.name === undefined &&
      data.allocationMethod === undefined &&
      data.fixedAmountMinor === undefined &&
      data.percentageBps === undefined &&
      data.priority === undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one field must be provided to update a split rule',
      });
    }

    if (data.allocationMethod === 'fixed' && !data.fixedAmountMinor) {
      ctx.addIssue({
        code: 'custom',
        path: ['fixedAmountMinor'],
        message: 'fixedAmountMinor is required when switching to fixed',
      });
    }

    if (data.allocationMethod === 'percentage' && !data.percentageBps) {
      ctx.addIssue({
        code: 'custom',
        path: ['percentageBps'],
        message: 'percentageBps is required when switching to percentage',
      });
    }
  });

export class UpdateSplitRuleDto extends createZodDto(updateSplitRuleSchema) {}

export const runNowSplitSchema = z.strictObject({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, 'idempotencyKey must be at least 8 characters')
    .max(120)
    .optional(),
});

export class RunNowSplitDto extends createZodDto(runNowSplitSchema) {}

export const moveWalletToSalarySchema = z.strictObject({
  amountMinor: positiveMinorAmountSchema,
  idempotencyKey: z
    .string()
    .trim()
    .min(8, 'idempotencyKey must be at least 8 characters')
    .max(120)
    .optional(),
});

export class MoveWalletToSalaryDto extends createZodDto(
  moveWalletToSalarySchema,
) {}
