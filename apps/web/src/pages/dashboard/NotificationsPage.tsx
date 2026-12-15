import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  listInAppNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type InAppNotification,
} from '@/api/notifications-api';
import { cn } from '@/lib/utils';

type NotificationFilter = 'all' | 'unread' | 'read';

function formatNotificationGroupLabel(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Earlier';
  }

  const now = new Date();
  const todayKey = now.toDateString();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  if (date.toDateString() === todayKey) {
    return 'Today';
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getIndicatorColorClass(notification: InAppNotification): string {
  if (notification.eventType.includes('failed')) {
    return 'bg-red-500';
  }
  if (notification.readAt) {
    return 'bg-slate-300';
  }
  return 'bg-[#33A7F5]';
}

/**
 * In-app Notifications inbox matching Figma Screen 6 ("Notifications").
 * Supports All / Unread / Read filters, date groupings, and read-state syncing.
 */
export function NotificationsPage() {
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const list = await listInAppNotifications();
      setNotifications(list);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load notifications.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function handleMarkRead(item: InAppNotification) {
    if (item.readAt) {
      return;
    }

    try {
      const updated = await markNotificationAsRead(item.id);
      setNotifications((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: 'read', readAt: updated.readAt }
            : entry,
        ),
      );
    } catch {
      // Keep UI responsive; ignore transient failures.
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsAsRead();
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((entry) =>
          entry.readAt ? entry : { ...entry, status: 'read', readAt: nowIso },
        ),
      );
    } catch {
      // Ignore transient errors.
    }
  }

  const filteredNotifications = notifications.filter((item) => {
    if (filter === 'unread') {
      return !item.readAt;
    }
    if (filter === 'read') {
      return Boolean(item.readAt);
    }
    return true;
  });

  // Preserve chronological group insertion order (`Today`, `Yesterday`, older dates).
  const groupedNotifications = new Map<string, InAppNotification[]>();
  for (const item of filteredNotifications) {
    const label = formatNotificationGroupLabel(item.createdAt);
    const existing = groupedNotifications.get(label) ?? [];
    existing.push(item);
    groupedNotifications.set(label, existing);
  }

  const hasUnread = notifications.some((item) => !item.readAt);

  return (
    <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] sm:items-center sm:p-6">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-[#F7F7F7] px-6 pb-8 pt-6 sm:min-h-[780px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:bg-white sm:shadow-sm">
        <header className="relative flex min-h-10 items-center justify-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="absolute left-0 inline-flex size-10 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-700 shadow-2xs transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="size-4" />
          </button>

          <h1 className="text-[20px] font-semibold leading-[28px] text-slate-900">
            Notifications
          </h1>

          {hasUnread ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              aria-label="Mark all notifications as read"
              className="absolute right-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#33A7F5] hover:bg-sky-50"
            >
              <CheckCheck className="size-3.5" />
              Read all
            </button>
          ) : null}
        </header>

        <div
          role="tablist"
          aria-label="Filter notifications"
          className="mt-5 inline-flex self-start rounded-xl border border-slate-200 bg-slate-100/80 p-1"
        >
          {(['all', 'unread', 'read'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filter === tab}
              onClick={() => setFilter(tab)}
              className={cn(
                'rounded-lg px-3.5 py-1 text-[13px] font-medium capitalize transition-colors',
                filter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800',
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="mt-5 flex-1 space-y-5 overflow-y-auto">
          {isLoading ? (
            <p className="py-12 text-center text-[14px] text-slate-500">
              Loading notifications...
            </p>
          ) : errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : groupedNotifications.size === 0 ? (
            <p className="py-12 text-center text-[14px] text-slate-500">
              No {filter === 'all' ? '' : filter} notifications yet.
            </p>
          ) : (
            Array.from(groupedNotifications.entries()).map(([group, items]) => (
              <section key={group} className="space-y-2.5">
                <h2 className="text-[14px] font-medium text-slate-500">{group}</h2>

                <div className="space-y-2.5">
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleMarkRead(item)}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors',
                        item.readAt
                          ? 'border-slate-100 bg-white'
                          : 'border-sky-100 bg-sky-50/40 hover:bg-sky-50',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-1.5 size-2.5 shrink-0 rounded-full',
                          getIndicatorColorClass(item),
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold text-slate-900">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-5 text-slate-500">
                          {item.body}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
