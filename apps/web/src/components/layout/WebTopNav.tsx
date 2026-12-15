import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Copy,
  Search,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  fetchSalaryAccountOverview,
  type SalaryAccountOverview,
} from '@/api/dashboard-api';
import { PaySplitLogo } from '@/components/onboarding/PaySplitLogo';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/useAuth';
import { cn } from '@/lib/utils';

export type WebNavTab =
  | 'dashboard'
  | 'history'
  | 'destinations'
  | 'splits'
  | 'analytics';

interface WebTopNavProps {
  activeTab?: WebNavTab | null;
  hasUnreadNotifications?: boolean;
}

const NAV_ITEMS: Array<{ id: WebNavTab; label: string; to: string }> = [
  { id: 'dashboard', label: 'Dashboard', to: '/dashboard' },
  { id: 'history', label: 'Transactions', to: '/history' },
  { id: 'destinations', label: 'Destination', to: '/destinations' },
  { id: 'splits', label: 'Split Rules', to: '/split-rules' },
  { id: 'analytics', label: 'Analytics', to: '/analytics' },
];

/**
 * Shared desktop top navigation bar (`1440px` shell) with Figma Profile Popover
 * (`400px` modal) and Sign-Out Confirmation modal (`400px`).
 * Hidden below `md` where mobile pages keep their bottom navigation and compact headers.
 */
export function WebTopNav({
  activeTab = 'dashboard',
  hasUnreadNotifications = false,
}: WebTopNavProps) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [accountOverview, setAccountOverview] =
    useState<SalaryAccountOverview | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const firstName = user?.firstName?.trim() || 'Account';
  const fullName =
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || firstName;
  const initial = firstName.charAt(0).toUpperCase();
  const kycTierLabel = user?.kycStatus === 'approved' ? 'Tier 2' : 'Tier 1';

  useEffect(() => {
    if (!profileModalOpen) {
      return;
    }

    let active = true;
    async function loadAccount() {
      try {
        const result = await fetchSalaryAccountOverview();
        if (active) {
          setAccountOverview(result);
        }
      } catch {
        // Non-blocking fallback when salary account has not been provisioned yet.
      }
    }

    void loadAccount();
    return () => {
      active = false;
    };
  }, [profileModalOpen]);

  async function handleCopyAccountNumber(accountNumber: string) {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS environments.
    }
  }

  async function handleConfirmSignOut() {
    setIsSigningOut(true);
    try {
      await signOut();
      setSignOutConfirmOpen(false);
      navigate('/login', { replace: true });
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 hidden border-b border-[#E4E4E4] bg-white md:block">
        <div className="mx-auto flex h-[64px] w-full max-w-[1440px] items-center justify-between px-6 lg:px-9">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
          >
            <PaySplitLogo variant="circle" className="size-7 shrink-0" />
            <span className="text-[18px] font-semibold tracking-tight text-slate-900">
              Paysplit
            </span>
          </Link>

          <nav
            aria-label="Desktop workspace navigation"
            className="flex h-full items-center gap-7 lg:gap-9"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = item.id === activeTab;
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className={cn(
                    'inline-flex h-full items-center border-b-2 text-[14px] transition-colors',
                    isActive
                      ? 'border-[#33A7F5] font-medium text-slate-900'
                      : 'border-transparent font-normal text-slate-500 hover:text-slate-900',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/history"
              aria-label="Search transactions"
              className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <Search className="size-4" aria-hidden="true" />
            </Link>

            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <Bell className="size-4" aria-hidden="true" />
              {hasUnreadNotifications ? (
                <span className="absolute right-2 top-2 size-2 rounded-full bg-[#33A7F5]" />
              ) : null}
            </Link>

            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              aria-label="Open account menu"
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white pl-1 pr-3 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-[#33A7F5]/15 text-[12px] font-semibold text-[#1F6493]">
                {initial}
              </span>
              <span>{firstName}</span>
              <ChevronDown className="size-3.5 text-slate-400" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Account Summary Popover Modal matching Figma `Modal` (400×418) */}
      {profileModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Account summary"
          className="fixed inset-0 z-50 hidden items-center justify-center bg-black/45 p-6 backdrop-blur-[2px] md:flex"
        >
          <div className="w-full max-w-[400px] overflow-hidden rounded-[20px] bg-white p-6 shadow-[0_8px_8px_-4px_rgba(16,24,40,0.04),0_20px_24px_-4px_rgba(16,24,40,0.10)]">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-full bg-[#33A7F5]/15 text-[15px] font-bold text-[#1F6493]">
                  {initial}
                </span>
                <div>
                  <p className="text-[16px] font-semibold text-slate-900">
                    {fullName}
                  </p>
                  <p className="text-[13px] text-slate-500">{kycTierLabel}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Close account modal"
                className="inline-flex size-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <p className="text-[12px] text-slate-400">Account Number:</p>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="text-[24px] font-semibold tracking-tight text-slate-900">
                    {accountOverview?.account?.accountNumber ?? 'Not assigned'}
                  </p>
                  {accountOverview?.account?.accountNumber ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyAccountNumber(
                          accountOverview.account?.accountNumber ?? '',
                        )
                      }
                      aria-label="Copy salary account number"
                      className="inline-flex size-8 items-center justify-center rounded-lg text-emerald-600 transition-colors hover:bg-emerald-50"
                    >
                      {copiedAccount ? (
                        <Check className="size-4" />
                      ) : (
                        <Copy className="size-4" />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>

              <div>
                <p className="text-[12px] text-slate-400">Account Name:</p>
                <p className="mt-0.5 text-[15px] font-medium text-slate-800">
                  {accountOverview?.account?.accountName ?? fullName}
                </p>
              </div>

              <div>
                <p className="text-[12px] text-slate-400">Bank Name:</p>
                <p className="mt-0.5 text-[15px] font-medium text-slate-800">
                  {accountOverview?.account?.bankName ?? 'Complete KYC to provision'}
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setProfileModalOpen(false);
                  setSignOutConfirmOpen(true);
                }}
                className="h-12 rounded-[12px] border-[#D0D5DD] bg-white text-[16px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Log Out
              </Button>

              <Button
                type="button"
                onClick={() => {
                  setProfileModalOpen(false);
                  navigate('/profile');
                }}
                className="h-12 rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
              >
                View Profile
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Sign Out Confirmation Modal matching Figma `Sign out of Paysplit?` (400×225) */}
      {signOutConfirmOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-dialog-title"
          className="fixed inset-0 z-50 hidden items-center justify-center bg-black/50 p-6 backdrop-blur-[2px] md:flex"
        >
          <div className="w-full max-w-[400px] rounded-[20px] bg-white p-6 shadow-[0_8px_8px_-4px_rgba(16,24,40,0.04),0_20px_24px_-4px_rgba(16,24,40,0.10)]">
            <h2
              id="signout-dialog-title"
              className="text-[20px] font-semibold text-slate-900"
            >
              Sign out of Paysplit?
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#475467]">
              If you sign out you&apos;ll need to sign in again to access your
              account.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5">
              <Button
                type="button"
                variant="outline"
                disabled={isSigningOut}
                onClick={() => setSignOutConfirmOpen(false)}
                className="h-12 rounded-[12px] border-[#D0D5DD] bg-white text-[16px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Button>

              <Button
                type="button"
                disabled={isSigningOut}
                onClick={() => void handleConfirmSignOut()}
                className="h-12 rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
              >
                {isSigningOut ? 'Signing out...' : 'Sign out'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
