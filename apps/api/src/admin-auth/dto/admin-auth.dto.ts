import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const adminEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Please provide a valid email address'));

const adminPasswordSchema = z
  .string()
  .min(10, 'Admin password must be at least 10 characters long')
  .max(128, 'Admin password cannot exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(
    /[^A-Za-z0-9]/,
    'Password must include at least one special character',
  );

export const adminLoginSchema = z.strictObject({
  email: adminEmailSchema,
  password: z.string().min(1, 'Password is required'),
});

export class AdminLoginDto extends createZodDto(adminLoginSchema) {}

export const adminRefreshSchema = z.strictObject({
  refreshToken: z.string().trim().min(16, 'Refresh token is required'),
});

export class AdminRefreshDto extends createZodDto(adminRefreshSchema) {}

export const adminForgotPasswordSchema = z.strictObject({
  email: adminEmailSchema,
});

export class AdminForgotPasswordDto extends createZodDto(
  adminForgotPasswordSchema,
) {}

export const adminResetPasswordSchema = z
  .strictObject({
    token: z.string().trim().min(16, 'Reset token is invalid'),
    newPassword: adminPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm password is required'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirm password do not match',
    path: ['confirmPassword'],
  });

export class AdminResetPasswordDto extends createZodDto(
  adminResetPasswordSchema,
) {}

export const updateAdminProfileSchema = z
  .strictObject({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(100).optional(),
    phoneNumber: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{6,14}$/, 'Provide a valid phone number')
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.firstName !== undefined ||
      data.lastName !== undefined ||
      data.phoneNumber !== undefined,
    { message: 'At least one profile field must be provided' },
  );

export class UpdateAdminProfileDto extends createZodDto(
  updateAdminProfileSchema,
) {}

export const changeAdminPasswordSchema = z
  .strictObject({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: adminPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm password is required'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirm password do not match',
    path: ['confirmPassword'],
  });

export class ChangeAdminPasswordDto extends createZodDto(
  changeAdminPasswordSchema,
) {}
