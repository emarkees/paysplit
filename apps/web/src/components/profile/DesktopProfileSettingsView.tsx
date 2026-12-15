import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  ShieldAlert,
  Wallet as WalletIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  fetchSalaryAccountOverview,
  formatMinorNaira,
  provisionSalaryAccount,
  type SalaryAccountOverview,
} from '@/api/dashboard-api';
import {
  listWalletsWithRules,
  type WalletWithRule,
} from '@/api/destinations-api';
import {
  fetchNotificationPreferences,
  listInAppNotifications,
  updateNotificationPreferences,
  type OptionalNotificationPreferences,
} from '@/api/notifications-api';
import {
  formatCustomerAccountCode,
  updateCustomerDetails,
} from '@/api/profile-api';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { ChangePasswordModal } from '@/components/profile/ChangePasswordModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';
import { cn } from '@/lib/utils';
import {
  getIncomePlanningDraft,
  saveIncomePlanningDraft,
} from '@/pages/setup/setup-storage';

type NotificationTabId = 'push' | 'sms' | 'email';

const COUNTRY_OPTIONS = [
  { code: 'NG', dial: '+234', label: '+234' },
  { code: 'US', dial: '+1', label: '+1' },
  { code: 'GB', dial: '+44', label: '+44' },
  { code: 'GH', dial: '+233', label: '+233' },
];

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, index) => index + 1);

const WALLET_CARD_THEMES = [
  {
    bg: 'bg-gradient-to-r from-[#E6F9EC] via-[#F2FCF5] to-white border-[#D6F0DF]',
    iconBg: 'bg-[#16A34A] text-white',
    Icon: WalletIcon,
  },
  {
    bg: 'bg-gradient-to-r from-[#FFECE8] via-[#FFF5F3] to-white border-[#FADBD4]',
    iconBg: 'bg-[#F04438] text-white',
    Icon: Activity,
  },
  {
    bg: 'bg-gradient-to-r from-[#F2ECFF] via-[#F9F6FF] to-white border-[#E4D9FF]',
    iconBg: 'bg-[#7F56D9] text-white',
    Icon: ShieldAlert,
  },
];

const PROFILE_PHOTO_STORAGE_PREFIX = 'paysplit_profile_photo_preview:';

function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${day}th`;
  }
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

function formatMemberSince(isoDate?: string): string {
  if (!isoDate) {
    return 'Active Member';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Active Member';
  }
  return date.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function getSavedProfilePhoto(userId?: string): string | null {
  if (!userId) {
    return null;
  }
  try {
    return localStorage.getItem(`${PROFILE_PHOTO_STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

interface NotificationToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}

function NotificationToggleRow({
  label,
  description,
  checked,
  disabled,
  onToggle,
}: NotificationToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-slate-800">{label}</p>
        <p className="text-[11px] text-slate-400">{description}</p>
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

interface DesktopProfileSettingsViewProps {
  biometricsEnabled: boolean;
  onToggleBiometrics: () => void;
  onOpenDeleteAccount: () => void;
}

/**
 * Desktop (`md+`) Profile & Setting workspace matching Figma
 * `Web App design -> User Flow -> Profile & Setting` (`node-id=6184-45478`).
 */
export function DesktopProfileSettingsView({
  biometricsEnabled,
  onToggleBiometrics,
  onOpenDeleteAccount,
}: DesktopProfileSettingsViewProps) {
  const { user, refreshUser } = useAuth();
  const initialDraft = getIncomePlanningDraft();
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(() =>
    getSavedProfilePhoto(user?.id),
  );
  const [accountOverview, setAccountOverview] =
    useState<SalaryAccountOverview | null>(null);
  const [wallets, setWallets] = useState<WalletWithRule[]>([]);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);

  const [copiedId, setCopiedId] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  // Personal + Salary form fields
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [countryCode, setCountryCode] = useState(user?.countryCode ?? 'NG');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber ?? '');
  const [employerName, setEmployerName] = useState(initialDraft.employerName);
  const [monthlySalaryAmount, setMonthlySalaryAmount] = useState(
    initialDraft.monthlySalaryAmount,
  );
  const [expectedSalaryDay, setExpectedSalaryDay] = useState(() =>
    user?.expectedSalaryDay
      ? String(user.expectedSalaryDay)
      : initialDraft.expectedSalaryDay,
  );

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Notifications state
  const [notifTab, setNotifTab] = useState<NotificationTabId>('push');
  const [prefs, setPrefs] = useState<OptionalNotificationPreferences | null>(
    null,
  );
  const [isLoadingPrefs, setIsLoadingPrefs] = useState(true);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  // Security modal
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);

  const accountCode = formatCustomerAccountCode(user?.id);
  const fullName =
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'PaySplit User';
  const initials =
    `${user?.firstName?.[0] ?? 'P'}${user?.lastName?.[0] ?? ''}`.toUpperCase();
  const kycTierLabel = user?.kycStatus === 'approved' ? 'Tier 2' : 'Tier 1';
  const kycApproved = Boolean(
    user?.emailVerified && user?.kycStatus === 'approved',
  );

  const loadWorkspaceData = useCallback(async () => {
    setIsLoadingPrefs(true);
    try {
      const [overviewResult, walletList, prefsData, notifications] =
        await Promise.all([
          fetchSalaryAccountOverview().catch(() => null),
          listWalletsWithRules().catch(() => []),
          fetchNotificationPreferences().catch(() => null),
          listInAppNotifications().catch(() => []),
        ]);

      setAccountOverview(overviewResult);
      setWallets(walletList);
      setPrefs(prefsData?.optional ?? null);
      setHasUnreadNotifications(notifications.some((item) => !item.readAt));
    } finally {
      setIsLoadingPrefs(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    setPhotoDataUrl(getSavedProfilePhoto(user?.id));
    setFirstName(user?.firstName ?? '');
    setLastName(user?.lastName ?? '');
    setCountryCode(user?.countryCode ?? 'NG');
    setPhoneNumber(user?.phoneNumber ?? '');
    if (user?.expectedSalaryDay) {
      setExpectedSalaryDay(String(user.expectedSalaryDay));
    }
  }, [user]);

  async function handleCopyText(
    value: string,
    target: 'accountId' | 'accountNumber',
  ) {
    if (!value) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'accountId') {
        setCopiedId(true);
        window.setTimeout(() => setCopiedId(false), 1800);
      } else {
        setCopiedAccount(true);
        window.setTimeout(() => setCopiedAccount(false), 1800);
      }
    } catch {
      // Clipboard blocked in non-HTTPS environments.
    }
  }

  function handlePhotoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !user?.id) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        try {
          localStorage.setItem(
            `${PROFILE_PHOTO_STORAGE_PREFIX}${user.id}`,
            reader.result,
          );
        } catch {
          // Ignore storage quota errors for large avatars.
        }
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleProvisionAccount() {
    setProfileError(null);
    setIsProvisioning(true);
    try {
      const updated = await provisionSalaryAccount();
      setAccountOverview(updated);
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : 'Unable to provision salary account right now.',
      );
    } finally {
      setIsProvisioning(false);
    }
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);
    setProfileMessage(null);

    if (!firstName.trim() || !lastName.trim()) {
      setProfileError('First name and last name are required.');
      return;
    }

    const trimmedPhone = phoneNumber.trim();
    if (!trimmedPhone) {
      setProfileError('Phone number is required.');
      return;
    }

    let parsedPayday: number | undefined;
    if (expectedSalaryDay) {
      const numericDay = Number(expectedSalaryDay);
      if (!Number.isInteger(numericDay) || numericDay < 1 || numericDay > 31) {
        setProfileError('Expected payday must be between 1 and 31.');
        return;
      }
      parsedPayday = numericDay;
    }

    setIsSavingProfile(true);
    try {
      await updateCustomerDetails({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        countryCode,
        phoneNumber: trimmedPhone,
        ...(parsedPayday !== undefined
          ? { expectedSalaryDay: parsedPayday }
          : {}),
      });

      saveIncomePlanningDraft({
        employerName: employerName.trim(),
        monthlySalaryAmount: monthlySalaryAmount.trim(),
        expectedSalaryDay: expectedSalaryDay || '',
      });

      await refreshUser();
      setProfileMessage('Profile and income settings saved.');
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : 'Unable to update your profile settings right now.',
      );
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function applyPreferencePatch(
    patch: Partial<OptionalNotificationPreferences>,
  ) {
    if (!prefs || isSavingPrefs) {
      return;
    }

    const previous = prefs;
    const optimistic = { ...prefs, ...patch };
    setPrefs(optimistic);
    setPrefsError(null);
    setIsSavingPrefs(true);
    try {
      const updated = await updateNotificationPreferences(patch);
      setPrefs(updated.optional);
    } catch (err) {
      setPrefs(previous);
      setPrefsError(
        err instanceof Error
          ? err.message
          : 'Unable to save notification preference.',
      );
    } finally {
      setIsSavingPrefs(false);
    }
  }

  const salaryAccount = accountOverview?.account;

  return (
    <div className="hidden min-h-screen bg-[#FBFDFF] md:block">
      <WebTopNav
        activeTab={null}
        hasUnreadNotifications={hasUnreadNotifications}
      />

      <main className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-6 lg:px-9">
        {/* Page Header */}
        <div className="mb-5">
          <h1 className="text-[22px] font-semibold leading-tight text-slate-900">
            Profile &amp; Setting
          </h1>
          <nav
            aria-label="Breadcrumb"
            className="mt-1 flex items-center gap-1.5 text-[13px]"
          >
            <Link to="/dashboard" className="text-[#33A7F5] hover:underline">
              Dashboard
            </Link>
            <span className="text-slate-400">/</span>
            <span className="text-slate-400">Profile &amp; Setting</span>
          </nav>
        </div>

        {/* Outer Container Card */}
        <div className="rounded-[32px] border border-[#E4E4E4] bg-white p-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Sidebar Column (420px equiv) */}
            <div className="space-y-2.5 lg:col-span-4">
              {/* 1. Profile Identity Card */}
              <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                <div className="flex items-center gap-3.5">
                  {photoDataUrl ? (
                    <img
                      src={photoDataUrl}
                      alt={fullName}
                      className="size-14 shrink-0 rounded-full object-cover ring-2 ring-slate-100"
                    />
                  ) : (
                    <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#33A7F5] to-[#1D74D8] text-[18px] font-bold text-white ring-2 ring-sky-100">
                      {initials}
                    </div>
                  )}

                  <div className="min-w-0">
                    <h2 className="truncate text-[16px] font-semibold text-slate-900">
                      {fullName}
                    </h2>
                    <p className="text-[12px] font-medium text-slate-500">
                      {kycTierLabel}
                    </p>
                  </div>
                </div>

                <div className="mt-5 space-y-2.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Account ID:</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(accountCode, 'accountId')
                      }
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-900 hover:text-[#33A7F5]"
                    >
                      <span>{accountCode}</span>
                      {copiedId ? (
                        <Check className="size-3.5 text-[#12B76A]" />
                      ) : (
                        <Copy className="size-3.5 text-slate-500" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Member since:</span>
                    <span className="font-medium text-slate-900">
                      {formatMemberSince(user?.createdAt)}
                    </span>
                  </div>
                </div>

                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => photoInputRef.current?.click()}
                  className="mt-4 h-10 w-full rounded-[10px] border-[#33A7F5] text-[13px] font-medium text-[#33A7F5] hover:bg-sky-50"
                >
                  Change profile photo
                </Button>
              </section>

              {/* 2. Virtual Salary Account Details */}
              <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                <h3 className="text-[14px] font-semibold text-slate-900">
                  Account Details
                </h3>

                {salaryAccount?.accountNumber ? (
                  <div className="mt-3 rounded-[16px] border border-[#F2F4F7] bg-[#FCFCFD] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        Account Number:
                      </span>
                      <button
                        type="button"
                        aria-label="Copy salary account number"
                        onClick={() =>
                          void handleCopyText(
                            salaryAccount.accountNumber ?? '',
                            'accountNumber',
                          )
                        }
                        className="inline-flex size-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-900"
                      >
                        {copiedAccount ? (
                          <Check className="size-3.5 text-[#12B76A]" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </button>
                    </div>

                    <p className="mt-1 text-[24px] font-bold tracking-tight text-slate-900 tabular-nums">
                      {salaryAccount.accountNumber}
                    </p>

                    <div className="mt-3 space-y-2 text-[12px]">
                      <div>
                        <p className="text-[10px] text-slate-400">
                          Account Name
                        </p>
                        <p className="font-medium text-slate-800">
                          {salaryAccount.accountName || fullName}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] text-slate-400">Bank Name</p>
                        <p className="font-medium text-slate-800">
                          {salaryAccount.bankName
                            ? `${salaryAccount.bankName} / PaySplit`
                            : 'Providus Bank / PaySplit'}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 rounded-[16px] border border-dashed border-slate-200 bg-slate-50/70 p-4 text-[12px]">
                    <p className="font-medium text-slate-700">
                      No dedicated salary account provisioned yet.
                    </p>
                    <p className="mt-1 text-slate-500">
                      {kycApproved
                        ? 'Your KYC is approved. Generate your salary collection account now.'
                        : 'Complete KYC verification to unlock your dedicated PaySplit account.'}
                    </p>
                    {kycApproved ? (
                      <Button
                        type="button"
                        disabled={isProvisioning}
                        onClick={() => void handleProvisionAccount()}
                        className="mt-3 h-8 rounded-lg bg-[#33A7F5] px-3 text-[12px] font-semibold text-white hover:bg-[#2396e3]"
                      >
                        {isProvisioning
                          ? 'Provisioning...'
                          : 'Provision Account'}
                      </Button>
                    ) : (
                      <Button
                        asChild
                        variant="outline"
                        className="mt-3 h-8 rounded-lg border-[#33A7F5] px-3 text-[12px] font-medium text-[#33A7F5]"
                      >
                        <Link to="/onboarding/kyc">Verify Identity</Link>
                      </Button>
                    )}
                  </div>
                )}
              </section>

              {/* 3. Wallets Preview List */}
              <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-semibold text-slate-900">
                    Wallets
                  </h3>
                  <Link
                    to="/destinations?tab=wallet"
                    className="text-[12px] font-medium text-[#33A7F5] hover:underline"
                  >
                    See all
                  </Link>
                </div>

                {wallets.length === 0 ? (
                  <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-[12px] text-slate-400">
                    No wallets created yet.
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {wallets.slice(0, 3).map((wallet, index) => {
                      const theme =
                        WALLET_CARD_THEMES[index % WALLET_CARD_THEMES.length] ??
                        WALLET_CARD_THEMES[0];
                      const CardIcon = theme?.Icon ?? WalletIcon;

                      return (
                        <Link
                          key={wallet.id}
                          to={`/destinations/wallets/${wallet.id}`}
                          className={cn(
                            'flex items-center justify-between gap-3 rounded-2xl border p-3 transition-transform hover:scale-[1.01]',
                            theme?.bg,
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={cn(
                                'flex size-9 shrink-0 items-center justify-center rounded-xl',
                                theme?.iconBg,
                              )}
                            >
                              <CardIcon className="size-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold text-slate-900">
                                {wallet.name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {wallet.category}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="text-[14px] font-bold text-slate-900 tabular-nums">
                              {formatMinorNaira(wallet.availableBalanceMinor)}
                            </span>
                            <ChevronRight className="size-3.5 text-slate-400" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 4. Support Card */}
              <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                <h3 className="text-[14px] font-semibold text-slate-900">
                  Here to help
                </h3>
                <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                  Questions about your account? Our support team is available
                  around the clock.
                </p>
                <a
                  href="mailto:support@paysplit.app?subject=PaySplit%20Support%20Request"
                  className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#33A7F5] hover:underline"
                >
                  <span>Contact support</span>
                  <ArrowRight className="size-3.5" />
                </a>
              </section>
            </div>

            {/* Right Main Settings Stack (932px equiv) */}
            <div className="space-y-2.5 rounded-[24px] border border-[#E4E4E4] bg-[#F9F9F9] p-2.5 lg:col-span-8">
              <form
                onSubmit={handleSaveProfile}
                className="space-y-2.5"
                noValidate
              >
                {/* 1. Personal details */}
                <section className="rounded-[16px] border border-[#EAECF0] bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[14px] font-semibold text-slate-900">
                      Personal details
                    </h2>
                    <Button
                      type="submit"
                      disabled={isSavingProfile}
                      className="h-8 rounded-[8px] bg-[#33A7F5] px-3.5 text-[12px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                    >
                      {isSavingProfile ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="desktop-first-name"
                        className="text-[12px] text-slate-500"
                      >
                        First name
                      </Label>
                      <Input
                        id="desktop-first-name"
                        value={firstName}
                        onChange={(event) => setFirstName(event.target.value)}
                        className="h-10 rounded-[10px] border-[#E4E4E4] bg-white text-[13px]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="desktop-last-name"
                        className="text-[12px] text-slate-500"
                      >
                        Last name
                      </Label>
                      <Input
                        id="desktop-last-name"
                        value={lastName}
                        onChange={(event) => setLastName(event.target.value)}
                        className="h-10 rounded-[10px] border-[#E4E4E4] bg-white text-[13px]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="desktop-email"
                        className="text-[12px] text-slate-500"
                      >
                        Email address
                      </Label>
                      <Input
                        id="desktop-email"
                        value={user?.email ?? ''}
                        readOnly
                        disabled
                        className="h-10 rounded-[10px] border-[#E4E4E4] bg-slate-50 text-[13px] text-slate-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="desktop-phone"
                        className="text-[12px] text-slate-500"
                      >
                        Phone Number
                      </Label>
                      <div className="flex gap-2">
                        <select
                          aria-label="Country dial code"
                          value={countryCode}
                          onChange={(event) =>
                            setCountryCode(event.target.value)
                          }
                          className="h-10 rounded-[10px] border border-[#E4E4E4] bg-white px-2.5 text-[13px] text-slate-700 focus:border-[#33A7F5] focus:outline-none"
                        >
                          {COUNTRY_OPTIONS.map((option) => (
                            <option key={option.code} value={option.code}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <Input
                          id="desktop-phone"
                          type="tel"
                          placeholder="803 456 7890"
                          value={phoneNumber}
                          onChange={(event) =>
                            setPhoneNumber(event.target.value)
                          }
                          className="h-10 flex-1 rounded-[10px] border-[#E4E4E4] bg-white text-[13px]"
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* 2. Salary Income Source */}
                <section className="rounded-[16px] border border-[#EAECF0] bg-white p-5">
                  <h2 className="text-[14px] font-semibold text-slate-900">
                    Salary Income Source
                  </h2>

                  <div className="mt-4 space-y-4">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="desktop-employer"
                        className="text-[12px] text-slate-500"
                      >
                        Employer
                      </Label>
                      <Input
                        id="desktop-employer"
                        placeholder="e.g. Talent Nation"
                        value={employerName}
                        onChange={(event) =>
                          setEmployerName(event.target.value)
                        }
                        className="h-10 rounded-[10px] border-[#E4E4E4] bg-white text-[13px]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="desktop-salary-amount"
                          className="text-[12px] text-slate-500"
                        >
                          Monthly Salary Amount
                        </Label>
                        <div className="flex h-10 items-center overflow-hidden rounded-[10px] border border-[#E4E4E4] bg-white">
                          <span className="border-r border-[#EAECF0] bg-slate-50 px-3 py-2 text-[12px] font-medium text-slate-600">
                            NGN
                          </span>
                          <Input
                            id="desktop-salary-amount"
                            inputMode="decimal"
                            placeholder="₦850,000"
                            value={monthlySalaryAmount}
                            onChange={(event) =>
                              setMonthlySalaryAmount(event.target.value)
                            }
                            className="h-full border-0 bg-transparent text-[13px] shadow-none focus-visible:ring-0"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label
                          htmlFor="desktop-payday"
                          className="text-[12px] text-slate-500"
                        >
                          Expected Payday Day of Month
                        </Label>
                        <select
                          id="desktop-payday"
                          value={expectedSalaryDay}
                          onChange={(event) =>
                            setExpectedSalaryDay(event.target.value)
                          }
                          className="h-10 w-full rounded-[10px] border border-[#E4E4E4] bg-white px-3 text-[13px] text-slate-800 focus:border-[#33A7F5] focus:outline-none"
                        >
                          <option value="">Select day of month</option>
                          {DAYS_OF_MONTH.map((day) => (
                            <option key={day} value={String(day)}>
                              {formatOrdinalDay(day)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {profileError ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700"
                    >
                      {profileError}
                    </p>
                  ) : null}

                  {profileMessage ? (
                    <p
                      role="status"
                      className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-700"
                    >
                      {profileMessage}
                    </p>
                  ) : null}
                </section>
              </form>

              {/* 3. Notifications Card */}
              <section className="rounded-[16px] border border-[#EAECF0] bg-white p-5">
                <h2 className="text-[14px] font-semibold text-slate-900">
                  Notifications
                </h2>

                <div
                  role="tablist"
                  aria-label="Notification channels"
                  className="mt-3 inline-flex flex-wrap items-center rounded-[10px] border border-[#EAECF0] bg-[#F9FAFB] p-1"
                >
                  {(
                    [
                      { id: 'push', label: 'Push Notifications' },
                      { id: 'sms', label: 'SMS Alerts' },
                      { id: 'email', label: 'Email Notifications' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={notifTab === tab.id}
                      onClick={() => setNotifTab(tab.id)}
                      className={cn(
                        'rounded-[7px] px-3 py-1.5 text-[12px] transition-colors',
                        notifTab === tab.id
                          ? 'bg-white font-semibold text-[#33A7F5] shadow-xs'
                          : 'text-slate-500 hover:text-slate-900',
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {isLoadingPrefs ? (
                  <p className="py-6 text-[13px] text-slate-400">
                    Loading notification preferences...
                  </p>
                ) : prefs ? (
                  <div className="mt-3 divide-y divide-[#F2F4F7]">
                    {notifTab === 'push' ? (
                      <>
                        <NotificationToggleRow
                          label="Push Notifications"
                          description="Real-time split execution and salary arrival alerts."
                          checked={prefs.pushNotifications}
                          disabled={isSavingPrefs}
                          onToggle={() =>
                            void applyPreferencePatch({
                              pushNotifications: !prefs.pushNotifications,
                            })
                          }
                        />
                        <NotificationToggleRow
                          label="In-App Activity Feed Updates"
                          description="Highlight new split executions and wallet activity badges inside PaySplit."
                          checked={prefs.inAppUpdates}
                          disabled={isSavingPrefs}
                          onToggle={() =>
                            void applyPreferencePatch({
                              inAppUpdates: !prefs.inAppUpdates,
                            })
                          }
                        />
                      </>
                    ) : notifTab === 'sms' ? (
                      <NotificationToggleRow
                        label="SMS Salary & Split Alerts"
                        description="Text notifications whenever salary funds arrive or payouts settle."
                        checked={prefs.smsNotifications}
                        disabled={isSavingPrefs}
                        onToggle={() =>
                          void applyPreferencePatch({
                            smsNotifications: !prefs.smsNotifications,
                          })
                        }
                      />
                    ) : (
                      <>
                        <NotificationToggleRow
                          label="Salary Credit Confirmations"
                          description="Receive an email whenever your PaySplit salary account is credited."
                          checked={prefs.emailSalaryAlerts}
                          disabled={isSavingPrefs}
                          onToggle={() =>
                            void applyPreferencePatch({
                              emailSalaryAlerts: !prefs.emailSalaryAlerts,
                            })
                          }
                        />
                        <NotificationToggleRow
                          label="Split & Disbursement Receipts"
                          description="Get itemized transfer receipts for wallet and beneficiary splits."
                          checked={prefs.emailDisbursementReceipts}
                          disabled={isSavingPrefs}
                          onToggle={() =>
                            void applyPreferencePatch({
                              emailDisbursementReceipts:
                                !prefs.emailDisbursementReceipts,
                            })
                          }
                        />
                        <NotificationToggleRow
                          label="Monthly Allocation Summary"
                          description="Receive a monthly breakdown of salary splits and wallet balances."
                          checked={prefs.emailMonthlySummary}
                          disabled={isSavingPrefs}
                          onToggle={() =>
                            void applyPreferencePatch({
                              emailMonthlySummary: !prefs.emailMonthlySummary,
                            })
                          }
                        />
                      </>
                    )}
                  </div>
                ) : (
                  <p className="py-4 text-[12px] text-slate-400">
                    Notification preferences are temporarily unavailable.
                  </p>
                )}

                {prefsError ? (
                  <p role="alert" className="mt-2 text-[12px] text-red-600">
                    {prefsError}
                  </p>
                ) : null}
              </section>

              {/* 4. Security Card */}
              <section className="rounded-[16px] border border-[#EAECF0] bg-white p-5">
                <h2 className="text-[14px] font-semibold text-slate-900">
                  Security
                </h2>

                <div className="mt-3 divide-y divide-[#F2F4F7]">
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-3.5">
                    <div>
                      <p className="text-[13px] font-medium text-slate-900">
                        Password
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Protect your PaySplit login with a strong password
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setSecurityNotice(null);
                        setPasswordModalOpen(true);
                      }}
                      className="h-9 rounded-[10px] border-[#33A7F5] px-4 text-[12px] font-medium text-[#33A7F5] hover:bg-sky-50"
                    >
                      Change password
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                    <div>
                      <p className="text-[13px] font-medium text-slate-900">
                        Biometrics Quick Unlock
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Enable biometric preference on this browser
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={biometricsEnabled}
                      aria-label="Toggle biometrics preference"
                      onClick={onToggleBiometrics}
                      className={cn(
                        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
                        biometricsEnabled ? 'bg-[#33A7F5]' : 'bg-slate-200',
                      )}
                    >
                      <span
                        className={cn(
                          'inline-block size-5 rounded-full bg-white shadow-xs transition-transform',
                          biometricsEnabled
                            ? 'translate-x-5.5'
                            : 'translate-x-0.5',
                        )}
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 text-[12px]">
                    <div className="flex flex-wrap items-center gap-4">
                      <Link
                        to="/profile/two-factor"
                        className="font-medium text-slate-700 hover:text-[#33A7F5]"
                      >
                        2-Factor Authentication →
                      </Link>
                      <Link
                        to="/profile/devices"
                        className="font-medium text-slate-700 hover:text-[#33A7F5]"
                      >
                        Device Management →
                      </Link>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenDeleteAccount}
                      className="font-medium text-[#F04438] hover:underline"
                    >
                      Delete Account
                    </button>
                  </div>
                </div>

                {securityNotice ? (
                  <p
                    role="status"
                    className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700"
                  >
                    {securityNotice}
                  </p>
                ) : null}
              </section>
            </div>
          </div>
        </div>
      </main>

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onChanged={() =>
          setSecurityNotice('Password updated successfully.')
        }
      />
    </div>
  );
}
