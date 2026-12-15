import { useCallback, useEffect, useState } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  listActiveDeviceSessions,
  logoutAllCustomerDevices,
  revokeDeviceSession,
  type ActiveDeviceSession,
} from '@/api/profile-api';
import { ProfileSubpageShell } from '@/components/profile/ProfileSubpageShell';
import { useAuth } from '@/context/useAuth';

function formatLastSeen(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Recent';
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Active sessions & device revocation screen matching Figma Screen 4 ("Device Management").
 */
export function DeviceManagementPage() {
  const navigate = useNavigate();
  const { signOut } = useAuth();

  const [sessions, setSessions] = useState<ActiveDeviceSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyFamilyId, setBusyFamilyId] = useState<string | null>(null);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const list = await listActiveDeviceSessions();
      setSessions(list);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load active devices right now.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handleRevokeDevice(session: ActiveDeviceSession) {
    setErrorMessage(null);
    setBusyFamilyId(session.familyId);
    try {
      await revokeDeviceSession(session.familyId);
      if (session.isCurrent) {
        await signOut();
        navigate('/login', { replace: true });
        return;
      }
      setSessions((prev) =>
        prev.filter((item) => item.familyId !== session.familyId),
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to revoke that device.',
      );
    } finally {
      setBusyFamilyId(null);
    }
  }

  async function handleLogoutAllDevices() {
    setErrorMessage(null);
    setIsLoggingOutAll(true);
    try {
      await logoutAllCustomerDevices();
      await signOut();
      navigate('/login', { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to sign out all devices right now.',
      );
    } finally {
      setIsLoggingOutAll(false);
    }
  }

  return (
    <ProfileSubpageShell title="Device Management" backTo="/profile">
      <div className="space-y-4">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((item) => (
              <div
                key={item}
                className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-[14px] text-slate-500">
            No active refresh sessions were found for your account.
          </div>
        ) : (
          <div className="space-y-3">
            {sessions.map((session, index) => (
              <div
                key={session.familyId}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                    {index + 1}
                  </span>

                  <div className="flex items-center gap-2">
                    {session.isCurrent ? (
                      <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                        Active Now
                      </span>
                    ) : null}

                    <button
                      type="button"
                      disabled={busyFamilyId === session.familyId}
                      onClick={() => void handleRevokeDevice(session)}
                      aria-label={`Sign out ${session.deviceName}`}
                      className="inline-flex size-7 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-slate-900">
                      {session.deviceName}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {session.ipAddress}
                    </p>
                  </div>

                  <p className="shrink-0 text-[11px] text-slate-400">
                    Last seen: {formatLastSeen(session.lastActiveAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {errorMessage ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[14px] text-red-700"
          >
            {errorMessage}
          </p>
        ) : null}

        {sessions.length > 0 ? (
          <button
            type="button"
            disabled={isLoggingOutAll}
            onClick={handleLogoutAllDevices}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-50 text-[14px] font-semibold text-red-600 transition-colors hover:bg-red-100 disabled:opacity-60"
          >
            <LogOut className="size-4" />
            <span>
              {isLoggingOutAll
                ? 'Signing Out All Devices...'
                : 'Log Out All Devices'}
            </span>
          </button>
        ) : null}
      </div>
    </ProfileSubpageShell>
  );
}
