import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const WALLET_CATEGORIES = [
  'Savings',
  'Emergency',
  'Rent',
  'Bills',
  'Education',
  'Travel',
  'Investment',
  'Other',
] as const;

const positiveMinorAmountSchema = z
  .union([
    z.number().int().positive(),
    z.string().trim().regex(/^[1-9]\d*$/, 'Amount must be a positive integer in minor units'),
  ])
  .transform((val) => BigInt(val));

export const createWalletSchema = z.strictObject({
  name: z.string().trim().min(1, 'Wallet name is required').max(120),
  category: z.enum(WALLET_CATEGORIES),
  targetAmountMinor: positiveMinorAmountSchema.optional(),
  description: z.string().trim().max(500).optional(),
});

export class CreateWalletDto extends createZodDto(createWalletSchema) {}

export const updateWalletSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120).optional(),
    category: z.enum(WALLET_CATEGORIES).optional(),
    targetAmountMinor: positiveMinorAmountSchema.nullable().optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.category !== undefined ||
      data.targetAmountMinor !== undefined ||
      data.description !== undefined,
    { message: 'At least one wallet field must be provided' },
  );

export class UpdateWalletDto extends createZodDto(updateWalletSchema) {}
