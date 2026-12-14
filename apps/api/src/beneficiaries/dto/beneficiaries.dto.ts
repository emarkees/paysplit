import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const BENEFICIARY_CATEGORIES = [
  'Family',
  'Personal',
  'Rent',
  'Utilities',
  'Education',
  'Bills',
  'Other',
] as const;

export const lookupBankAccountSchema = z.strictObject({
  bankCode: z.string().trim().min(2).max(32),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Account number must be 10 digits'),
});

export class LookupBankAccountDto extends createZodDto(
  lookupBankAccountSchema,
) {}

export const createBeneficiarySchema = z.strictObject({
  name: z.string().trim().min(1, 'Beneficiary name is required').max(120),
  category: z.enum(BENEFICIARY_CATEGORIES),
  bankName: z.string().trim().min(2, 'Bank name is required').max(120),
  bankCode: z.string().trim().min(2, 'Bank code is required').max(32),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Account number must be 10 digits'),
  narration: z.string().trim().max(200).optional(),
});

export class CreateBeneficiaryDto extends createZodDto(
  createBeneficiarySchema,
) {}

export const updateBeneficiarySchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120).optional(),
    category: z.enum(BENEFICIARY_CATEGORIES).optional(),
    bankName: z.string().trim().min(2).max(120).optional(),
    bankCode: z.string().trim().min(2).max(32).optional(),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{10}$/, 'Account number must be 10 digits')
      .optional(),
    narration: z.string().trim().max(200).nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.category !== undefined ||
      data.bankName !== undefined ||
      data.bankCode !== undefined ||
      data.accountNumber !== undefined ||
      data.narration !== undefined,
    { message: 'At least one beneficiary field must be provided' },
  );

export class UpdateBeneficiaryDto extends createZodDto(
  updateBeneficiarySchema,
) {}
