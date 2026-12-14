import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const updateNotificationPreferencesSchema = z
  .strictObject({
    emailSalaryAlerts: z.boolean().optional(),
    emailDisbursementReceipts: z.boolean().optional(),
    emailMonthlySummary: z.boolean().optional(),
    inAppUpdates: z.boolean().optional(),
    pushNotifications: z.boolean().optional(),
    smsNotifications: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.emailSalaryAlerts !== undefined ||
      data.emailDisbursementReceipts !== undefined ||
      data.emailMonthlySummary !== undefined ||
      data.inAppUpdates !== undefined ||
      data.pushNotifications !== undefined ||
      data.smsNotifications !== undefined,
    { message: 'At least one notification preference must be provided' },
  );

export class UpdateNotificationPreferencesDto extends createZodDto(
  updateNotificationPreferencesSchema,
) {}
