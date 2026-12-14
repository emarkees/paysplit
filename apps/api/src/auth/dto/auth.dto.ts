import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password cannot exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(
    /[^A-Za-z0-9]/,
    'Password must include at least one special character',
  );

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Please provide a valid email address'));

export const registerSchema = z
  .strictObject({
    firstName: z.string().trim().min(1, 'First name is required').max(100),
    lastName: z.string().trim().min(1, 'Last name is required').max(100),
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm password is required'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Password and confirm password do not match',
    path: ['confirmPassword'],
  });

export class RegisterDto extends createZodDto(registerSchema) {}

export const verifyEmailSchema = z.strictObject({
  email: emailSchema.optional(),
  token: z
    .string()
    .trim()
    .refine(
      (value) => /^\d{6}$/.test(value) || value.length >= 16,
      'Enter the 6-digit verification code from your email',
    ),
});

export class VerifyEmailDto extends createZodDto(verifyEmailSchema) {}

export const resendVerificationSchema = z.strictObject({
  email: emailSchema,
});

export class ResendVerificationDto extends createZodDto(
  resendVerificationSchema,
) {}

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export class LoginDto extends createZodDto(loginSchema) {}

export const refreshTokenSchema = z.strictObject({
  refreshToken: z.string().trim().min(16, 'Refresh token is required'),
});

export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}

export const forgotPasswordSchema = z.strictObject({
  email: emailSchema,
});

export class ForgotPasswordDto extends createZodDto(forgotPasswordSchema) {}

export const resetPasswordSchema = z
  .strictObject({
    email: emailSchema.optional(),
    token: z
      .string()
      .trim()
      .refine(
        (value) => /^\d{6}$/.test(value) || value.length >= 16,
        'Enter the 6-digit reset code from your email',
      ),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm password is required'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirm password do not match',
    path: ['confirmPassword'],
  });

export class ResetPasswordDto extends createZodDto(resetPasswordSchema) {}

export function normalizeCountryPhone(
  countryCode: string,
  rawPhone: string,
): string | null {
  const cleaned = rawPhone.replace(/[\s()-]/g, '');
  if (countryCode === 'NG') {
    if (/^\+234[789][01]\d{8}$/.test(cleaned)) {
      return cleaned;
    }
    if (/^234[789][01]\d{8}$/.test(cleaned)) {
      return `+${cleaned}`;
    }
    if (/^0[789][01]\d{8}$/.test(cleaned)) {
      return `+234${cleaned.slice(1)}`;
    }
    return null;
  }

  return /^\+[1-9]\d{6,14}$/.test(cleaned) ? cleaned : null;
}

export const setupProfileSchema = z
  .strictObject({
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Country code must be a 2-letter ISO code'),
    phoneNumber: z.string().trim().min(7).max(24),
  })
  .superRefine((data, ctx) => {
    if (!normalizeCountryPhone(data.countryCode, data.phoneNumber)) {
      ctx.addIssue({
        code: 'custom',
        path: ['phoneNumber'],
        message:
          data.countryCode === 'NG'
            ? 'Enter a valid Nigerian phone number (e.g. +2348012345678 or 08012345678)'
            : 'Enter a valid international phone number in E.164 format (e.g. +447911123456)',
      });
    }
  });

export class SetupProfileDto extends createZodDto(setupProfileSchema) {}

export const expectedSalaryDateSchema = z.strictObject({
  expectedSalaryDay: z
    .number()
    .int()
    .min(1, 'Expected salary day must be between 1 and 31')
    .max(31, 'Expected salary day must be between 1 and 31'),
});

export class ExpectedSalaryDateDto extends createZodDto(
  expectedSalaryDateSchema,
) {}

export const updateCustomerProfileSchema = z
  .strictObject({
    firstName: z.string().trim().min(1, 'First name is required').max(100).optional(),
    lastName: z.string().trim().min(1, 'Last name is required').max(100).optional(),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Country code must be a 2-letter ISO code')
      .optional(),
    phoneNumber: z.string().trim().min(7).max(24).optional(),
    expectedSalaryDay: z
      .number()
      .int()
      .min(1, 'Expected salary day must be between 1 and 31')
      .max(31, 'Expected salary day must be between 1 and 31')
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    const hasField =
      data.firstName !== undefined ||
      data.lastName !== undefined ||
      data.countryCode !== undefined ||
      data.phoneNumber !== undefined ||
      data.expectedSalaryDay !== undefined;
    if (!hasField) {
      ctx.addIssue({
        code: 'custom',
        message: 'Provide at least one profile field to update.',
      });
    }

    if (
      (data.countryCode !== undefined && data.phoneNumber === undefined) ||
      (data.phoneNumber !== undefined && data.countryCode === undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['phoneNumber'],
        message: 'Provide both country code and phone number together.',
      });
      return;
    }

    if (data.countryCode && data.phoneNumber) {
      if (!normalizeCountryPhone(data.countryCode, data.phoneNumber)) {
        ctx.addIssue({
          code: 'custom',
          path: ['phoneNumber'],
          message:
            data.countryCode === 'NG'
              ? 'Enter a valid Nigerian phone number (e.g. +2348012345678 or 08012345678)'
              : 'Enter a valid international phone number in E.164 format (e.g. +447911123456)',
        });
      }
    }
  });

export class UpdateCustomerProfileDto extends createZodDto(
  updateCustomerProfileSchema,
) {}

export const changePasswordSchema = z
  .strictObject({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.confirmPassword !== undefined &&
      data.confirmPassword !== data.newPassword
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'New password and confirm password do not match',
      });
    }
    if (data.currentPassword === data.newPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: 'New password must be different from your current password',
      });
    }
  });

export class ChangePasswordDto extends createZodDto(changePasswordSchema) {}

export const deleteAccountSchema = z.strictObject({
  currentPassword: z.string().min(1, 'Current password is required'),
});

export class DeleteAccountDto extends createZodDto(deleteAccountSchema) {}
