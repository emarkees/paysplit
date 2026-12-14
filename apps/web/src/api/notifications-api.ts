import { unwrapApiResult } from './api-error';
import { customerApi } from './client';

export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'read';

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
