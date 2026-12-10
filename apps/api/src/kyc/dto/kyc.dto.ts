import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const submitKycIdentitySchema = z.strictObject({
  idType: z.enum([
    'bvn',
    'nin',
    'passport',
    'national_id',
    'drivers_license',
    'other',
  ]),
  idNumber: z.string().trim().min(5, 'Identity number is too short').max(64),
  legalName: z.string().trim().min(2).max(160).optional(),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateOfBirth must be YYYY-MM-DD')
    .optional(),
  residentialAddress: z.string().trim().min(5).max(300).optional(),
});

export class SubmitKycIdentityDto extends createZodDto(
  submitKycIdentitySchema,
) {}

export const verifyKycCodeSchema = z.strictObject({
  verificationId: z.uuid('Invalid verificationId'),
  code: z.string().trim().min(4).max(12),
});

export class VerifyKycCodeDto extends createZodDto(verifyKycCodeSchema) {}

export const submitLivenessSchema = z.strictObject({
  verificationId: z.uuid('Invalid verificationId'),
  captureToken: z.string().trim().min(3, 'Liveness capture token is required'),
});

export class SubmitLivenessDto extends createZodDto(submitLivenessSchema) {}
