import { useState, type ReactNode } from 'react';
import {
  Bell,
  Check,
  ChevronRight,
  Copy,
  KeyRound,
  Landmark,
  LogOut,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  formatCustomerAccountCode,
  getBiometricUnlockEnabled,
  setBiometricUnlockEnabled,
} from '@/api/profile-api';
import { tokenStorage } from '@/api/token-storage';
import { DeleteAccountModal } from '@/components/profile/DeleteAccountModal';
import { DesktopProfileSettingsView } from '@/components/profile/DesktopProfileSettingsView';
import { ProfileSubpageShell } from '@/components/profile/ProfileSubpageShell';
import { useAuth } from '@/context/useAuth';
import { cn } from '@/lib/utils';

interface SettingsRowProps {
  to: string;
  icon: ReactNode;
  label: string;
  subtitle?: string;
}

function SettingsRowLink({ to, icon, label, subtitle }: SettingsRowProps) {
  return (
    <Link
      to={to}
      className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50"
    >
      <div className="flex items-center gap-3">
        <span className="inline-flex size-8 items-center justify-center rounded-xl bg-[#EBF6FE] text-[#33A7F5]">
          {icon}
        </span>
        <div>
          <p className="text-[14px] font-medium text-slate-900">{label}</p>
          {subtitle ? (
            <p className="text-[11px] text-slate-500">{subtitle}</p>
          ) : null}
        </div>
      </div>
      <ChevronRight className="size-4 shrink-0 text-slate-400" />
    </Link>
  );
}

/**
 * Customer Profile & Settings hub matching Figma Screen 1 ("Profile/settings").
 */
export function ProfilePage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const [copiedId, setCopiedId] = useState(false);
  const [biometricsEnabled, setBiometricsEnabled] = useState(() =>
    getBiometricUnlockEnabled(user?.id),
  );
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [biometricsNotice, setBiometricsNotice] = useState<string | null>(null);

  const accountCode = formatCustomerAccountCode(user?.id);
  const fullName =
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'PaySplit User';
  const initials =
    `${user?.firstName?.[0] ?? 'P'}${user?.lastName?.[0] ?? ''}`.toUpperCase();

  async function handleCopyAccountId() {
    try {
      await navigator.clipboard.writeText(accountCode);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts.
    }
  }

  async function handleToggleBiometrics() {
    if (!user?.id) {
      return;
    }
    const nextValue = !biometricsEnabled;
    setBiometricsEnabled(nextValue);
    setBiometricUnlockEnabled(user.id, nextValue);
    setBiometricsNotice(
      nextValue
        ? 'Biometric device preference enabled for this browser.'
        : 'Biometric device preference turned off.',
    );
  }

  async function handleLogout() {
    await signOut();
    navigate('/login', { replace: true });
  }

  async function handleAccountClosed() {
    setDeleteModalOpen(false);
    tokenStorage.clearRememberedCustomer();
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <>
      <DesktopProfileSettingsView
        biometricsEnabled={biometricsEnabled}
        onToggleBiometrics={() => void handleToggleBiometrics()}
        onOpenDeleteAccount={() => setDeleteModalOpen(true)}
      />

      <div className="md:hidden">
        <ProfileSubpageShell title="Profile" backTo="/dashboard">
      <div className="space-y-5">
        {/* Identity summary card matching Figma top Profile card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/profile/details"
              className="flex min-w-0 flex-1 items-center gap-3.5"
            >
              <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#33A7F5] to-[#1D74D8] text-[14px] font-bold text-white ring-2 ring-amber-200">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-slate-900">
                  {fullName}
                </p>
                <p className="truncate text-[14px] text-slate-500">
                  {user?.email ?? ''}
                </p>
              </div>
            </Link>

            <Link
              to="/profile/details"
              aria-label="Edit profile details"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <ChevronRight className="size-4" />
            </Link>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="text-[14px] text-slate-500">
              <span>Account ID: </span>
              <span className="font-semibold text-slate-800">{accountCode}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyAccountId}
              aria-label="Copy account ID"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100"
            >
              {copiedId ? (
                <>
                  <Check className="size-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 text-[#33A7F5]" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Main section */}
        <section className="space-y-2">
          <h2 className="px-1 text-[14px] font-medium text-slate-400">Main</h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
            <SettingsRowLink
              to="/profile/account-details"
              icon={<Landmark className="size-4" />}
              label="Account Details"
            />
            <SettingsRowLink
              to="/profile/notifications"
              icon={<Bell className="size-4" />}
              label="Notification Preference"
            />
          </div>
        </section>

        {/* Security section */}
        <section className="space-y-2">
          <h2 className="px-1 text-[14px] font-medium text-slate-400">Security</h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
            <SettingsRowLink
              to="/profile/change-password"
              icon={<KeyRound className="size-4" />}
              label="Change Password"
            />
            <SettingsRowLink
              to="/profile/two-factor"
              icon={<ShieldCheck className="size-4" />}
              label="2 Factor Authentication"
            />
            <SettingsRowLink
              to="/profile/devices"
              icon={<Smartphone className="size-4" />}
              label="Device Management"
            />

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className="inline-flex size-8 items-center justify-center rounded-xl bg-[#EBF6FE] text-[#33A7F5]">
                  <ScanFace className="size-4" />
                </span>
                <span className="text-[14px] font-medium text-slate-900">
                  Biometrics
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={biometricsEnabled}
                aria-label="Toggle biometrics preference"
                onClick={handleToggleBiometrics}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
                  biometricsEnabled ? 'bg-[#33A7F5]' : 'bg-slate-200',
                )}
              >
                <span
                  className={cn(
                    'inline-block size-5 rounded-full bg-white shadow-xs transition-transform',
                    biometricsEnabled ? 'translate-x-5.5' : 'translate-x-0.5',
                  )}
                />
              </button>
            </div>
          </div>

          {biometricsNotice ? (
            <p className="px-1 text-[11px] text-slate-500">{biometricsNotice}</p>
          ) : null}
        </section>

        {/* Actions section */}
        <section className="space-y-2">
          <h2 className="px-1 text-[14px] font-medium text-slate-400">Actions</h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-red-50/60"
            >
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <LogOut className="size-4" />
              </span>
              <span className="text-[14px] font-medium text-red-600">Logout</span>
            </button>

            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-red-50/60"
            >
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <Trash2 className="size-4" />
              </span>
              <span className="text-[14px] font-medium text-red-600">
                Delete Account
              </span>
            </button>
          </div>
        </section>
      </div>

      <DeleteAccountModal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onAccountClosed={handleAccountClosed}
      />
    </ProfileSubpageShell>
      </div>
    </>
  );
}
