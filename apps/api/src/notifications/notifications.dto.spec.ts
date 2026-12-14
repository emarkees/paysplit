import { updateNotificationPreferencesSchema } from './dto/notifications.dto';

describe('Notifications DTOs', () => {
  it('validates partial optional preference updates and rejects empty or unknown keys', () => {
    expect(
      updateNotificationPreferencesSchema.safeParse({
        emailMonthlySummary: false,
        pushNotifications: true,
        smsNotifications: false,
      }).success,
    ).toBe(true);

    expect(updateNotificationPreferencesSchema.safeParse({}).success).toBe(
      false,
    );

    expect(
      updateNotificationPreferencesSchema.safeParse({
        emailMonthlySummary: false,
        disableSecurityAlerts: true,
      }).success,
    ).toBe(false);
  });
});
