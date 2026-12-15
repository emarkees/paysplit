import { useCallback, useEffect, useState } from 'react';
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
  type OptionalNotificationPreferences,
} from '@/api/notifications-api';
import { ProfileSubpageShell } from '@/components/profile/ProfileSubpageShell';
import { cn } from '@/lib/utils';

interface ToggleCardProps {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}

function PreferenceToggleRow({
  label,
  description,
  checked,
  disabled,
  onToggle,
}: ToggleCardProps) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-2xs">
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-slate-900">{label}</p>
        <p className="mt-0.5 text-[11px] text-slate-500">{description}</p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60',
          checked ? 'bg-[#33A7F5]' : 'bg-slate-200',
        )}
      >
        <span
          className={cn(
            'inline-block size-5 rounded-full bg-white shadow-xs transition-transform',
            checked ? 'translate-x-5.5' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  );
}

/**
 * Notification channel toggles matching Figma Screen 2 ("Notification Preference").
 */
export function NotificationPreferencesPage() {
  const [prefs, setPrefs] = useState<OptionalNotificationPreferences | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadPreferences = useCallback(async () => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const data = await fetchNotificationPreferences();
      setPrefs(data.optional);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load notification preferences.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPreferences();
  }, [loadPreferences]);

  async function applyUpdate(
    patch: Partial<OptionalNotificationPreferences>,
  ) {
    if (!prefs || isSaving) {
      return;
    }

    const previous = prefs;
    const optimistic = { ...prefs, ...patch };
    setPrefs(optimistic);
    setErrorMessage(null);
    setIsSaving(true);

    try {
      const updated = await updateNotificationPreferences(patch);
      setPrefs(updated.optional);
    } catch (err) {
      setPrefs(previous);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to save notification preference.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  const emailAllEnabled = Boolean(
    prefs &&
    (prefs.emailSalaryAlerts ||
      prefs.emailDisbursementReceipts ||
      prefs.emailMonthlySummary),
  );

  return (
    <ProfileSubpageShell title="Notification" backTo="/profile">
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-16 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : prefs ? (
        <div className="space-y-3">
          <PreferenceToggleRow
            label="Push Notification"
            description="Real-time split execution and in-app salary alerts"
            checked={prefs.pushNotifications}
            disabled={isSaving}
            onToggle={() =>
              void applyUpdate({
                pushNotifications: !prefs.pushNotifications,
                inAppUpdates: !prefs.pushNotifications,
              })
            }
          />

          <PreferenceToggleRow
            label="SMS Notification"
            description="Text alerts when salary deposits arrive"
            checked={prefs.smsNotifications}
            disabled={isSaving}
            onToggle={() =>
              void applyUpdate({
                smsNotifications: !prefs.smsNotifications,
              })
            }
          />

          <PreferenceToggleRow
            label="Email Notification"
            description="Salary confirmations, disbursement receipts, and monthly summaries"
            checked={emailAllEnabled}
            disabled={isSaving}
            onToggle={() => {
              const next = !emailAllEnabled;
              void applyUpdate({
                emailSalaryAlerts: next,
                emailDisbursementReceipts: next,
                emailMonthlySummary: next,
              });
            }}
          />

          <div className="rounded-2xl border border-slate-200/70 bg-white/80 p-3.5 text-[11px] leading-relaxed text-slate-500">
            Mandatory security alerts, KYC verification updates, and failed
            transfer notices remain enabled to protect your account.
          </div>
        </div>
      ) : null}

      {errorMessage ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[14px] text-red-700"
        >
          {errorMessage}
        </p>
      ) : null}
    </ProfileSubpageShell>
  );
}
