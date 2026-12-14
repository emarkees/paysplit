import { unwrapApiResult } from './api-error';
import { customerApi } from './client';
import type { components } from './schema';

export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'read';
export type UpdateNotificationPreferencesPayload =
  components['schemas']['UpdateNotificationPreferencesDto'];

export interface OptionalNotificationPreferences {
  emailSalaryAlerts: boolean;
  emailDisbursementReceipts: boolean;
  emailMonthlySummary: boolean;
  inAppUpdates: boolean;
  pushNotifications: boolean;
  smsNotifications: boolean;
}

export interface NotificationPreferencesData {
  optional: OptionalNotificationPreferences;
  mandatoryNotices: string[];
}

export interface InAppNotification {
  id: string;
  userId: string;
  channel: 'in_app' | 'email';
  eventType: string;
  title: string;
  body: string;
  status: NotificationStatus;
  readAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

/**
 * Lists recent in-app customer notifications.
 */
export async function listInAppNotifications(): Promise<InAppNotification[]> {
  const result = await customerApi.GET('/api/v1/notifications');
  const data = unwrapApiResult<{ notifications: InAppNotification[] }>(
    result,
    'Unable to load notifications.',
  );
  return data.notifications ?? [];
}

/**
 * Marks a single in-app notification as read.
 */
export async function markNotificationAsRead(
  notificationId: string,
): Promise<{ id: string; readAt: string }> {
  const result = await customerApi.PATCH('/api/v1/notifications/{id}/read', {
    params: { path: { id: notificationId } },
  });
  return unwrapApiResult<{ id: string; readAt: string }>(
    result,
    'Unable to mark notification as read.',
  );
}

/**
 * Marks all unread in-app notifications as read.
 */
export async function markAllNotificationsAsRead(): Promise<{ updated: boolean }> {
  const result = await customerApi.POST('/api/v1/notifications/read-all');
  return unwrapApiResult<{ updated: boolean }>(
    result,
    'Unable to mark notifications as read.',
  );
}

/**
 * Loads the customer's notification channel preferences (FR-24).
 */
export async function fetchNotificationPreferences(): Promise<NotificationPreferencesData> {
  const result = await customerApi.GET('/api/v1/notifications/preferences');
  return unwrapApiResult<NotificationPreferencesData>(
    result,
    'Unable to load notification preferences.',
  );
}

/**
 * Updates optional notification channels for push, SMS, and email alerts (FR-24).
 */
export async function updateNotificationPreferences(
  body: UpdateNotificationPreferencesPayload,
): Promise<NotificationPreferencesData> {
  const result = await customerApi.PATCH('/api/v1/notifications/preferences', {
    body,
  });
  return unwrapApiResult<NotificationPreferencesData>(
    result,
    'Unable to update notification preferences.',
  );
}
