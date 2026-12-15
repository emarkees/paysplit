import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ChevronRight,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  fetchDashboardSummary,
  formatMinorNaira,
  maskAccountDigits,
  type DashboardSummaryData,
} from '@/api/dashboard-api';
import {
  listTransactions,
  type TransactionRecord,
} from '@/api/history-api';
import {
  listInAppNotifications,
  type InAppNotification,
} from '@/api/notifications-api';
import { listBeneficiaries, listSplitRules } from '@/api/setup-api';
import {
  CashFlowChartCard,
  type CashFlowRange,
} from '@/components/dashboard/CashFlowChartCard';
import { CompleteSetupModal } from '@/components/dashboard/CompleteSetupModal';
import { DesktopDashboardView } from '@/components/dashboard/DesktopDashboardView';
import { SalaryAccountModal } from '@/components/dashboard/SalaryAccountModal';
import { SalaryPartitionCard } from '@/components/dashboard/SalaryPartitionCard';
import { WalletFormModal } from '@/components/destinations/WalletFormModal';
import { StatementExportModal } from '@/components/history/StatementExportModal';
import { AppBottomNav } from '@/components/layout/AppBottomNav';
import { useAuth } from '@/context/useAuth';

interface HomepageLocationState {
  setupCompletedMessage?: string;
}

function getDateRangeParams(range: CashFlowRange): {
  from: string;
  to: string;
} {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);

  if (range === '30d') {
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { from: start.toISOString().slice(0, 10), to };
  }

  if (range === '6m') {
    const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    return { from: start.toISOString().slice(0, 10), to };
  }

  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return { from: monthStart.toISOString().slice(0, 10), to };
}

function formatGreetingDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Main customer Homepage matching the Figma Homepage & Setup Progress overlays.
 * Uses the dark hero Frame 2147228524 (`#000000` -> `#121212` + `#33A7F5` radial glows),
 * Salary Account Balance card, Complete Onboarding banner, Salary Partition ring, and Cash Flow chart.
 */
export function HomepagePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const state = (location.state as HomepageLocationState | null) ?? {};

  const [range, setRange] = useState<CashFlowRange>('6m');
  const [dashboard, setDashboard] = useState<DashboardSummaryData | null>(null);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [transactionsTotal, setTransactionsTotal] = useState(0);
  const [rulesCount, setRulesCount] = useState(0);
  const [beneficiariesCount, setBeneficiariesCount] = useState(0);
  const [hideBalance, setHideBalance] = useState(false);
  const [mobileKpiIndex, setMobileKpiIndex] = useState(0);

  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [createWalletModalOpen, setCreateWalletModalOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadHomepageData = useCallback(async (selectedRange: CashFlowRange) => {
    setErrorMessage(null);
    const query = getDateRangeParams(selectedRange);

    try {
      const [
        dashResult,
        notificationsResult,
        rulesList,
        beneficiariesList,
        historyResult,
      ] = await Promise.all([
        fetchDashboardSummary(query),
        listInAppNotifications(),
        listSplitRules(),
        listBeneficiaries(),
        listTransactions({ page: 1, limit: 15 }),
      ]);

      setDashboard(dashResult);
      setNotifications(notificationsResult);
      setRulesCount(rulesList.length);
      setBeneficiariesCount(beneficiariesList.length);
      setTransactions(historyResult.transactions);
      setTransactionsTotal(historyResult.pagination.total);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load dashboard data right now.',
      );
    }
  }, []);

  useEffect(() => {
    void loadHomepageData(range);
  }, [loadHomepageData, range]);

  async function handleSignOut() {
    await signOut();
    navigate('/login', { replace: true });
  }

  const profileCompleted = Boolean(user?.countryCode && user?.phoneNumber);
  const kycApproved = Boolean(
    user?.emailVerified && user?.kycStatus === 'approved',
  );
  const setupCompleted =
    kycApproved &&
    rulesCount > 0 &&
    ((dashboard?.wallets.length ?? 0) > 0 || beneficiariesCount > 0);

  const setupPercent: 34 | 50 | 100 = !kycApproved
    ? 34
    : !setupCompleted
      ? 50
      : 100;

  const unreadNotifications = notifications.filter((item) => !item.readAt);
  const activeNotification = unreadNotifications[0] ?? null;

  const walletsSplitTotalMinor = (dashboard?.recentSplits ?? []).reduce(
    (sum, item) => sum + BigInt(item.allocatedToWalletsMinor || '0'),
    0n,
  );
  const beneficiariesSplitTotalMinor = (dashboard?.recentSplits ?? []).reduce(
    (sum, item) => sum + BigInt(item.transferredToBeneficiariesMinor || '0'),
    0n,
  );
  const remainderMinor = BigInt(
    dashboard?.summary.salaryRemainingMinor ?? '0',
  );
  const salaryReceivedMinor = BigInt(
    dashboard?.summary.salaryReceivedMinor ?? '0',
  );

  const initials =
    `${user?.firstName?.[0] ?? 'P'}${user?.lastName?.[0] ?? ''}`.toUpperCase();

  return (
    <>
      {/* Desktop Dashboard (`md+`) matching Figma `User Flow -> Dashboard` */}
      <div className="hidden md:block">
        <DesktopDashboardView
          user={user}
          dashboard={dashboard}
          unreadNotifications={unreadNotifications}
          transactions={transactions}
          transactionsTotal={transactionsTotal}
          rulesCount={rulesCount}
          setupPercent={setupPercent}
          kycApproved={kycApproved}
          hideBalance={hideBalance}
          onToggleBalance={() => setHideBalance((prev) => !prev)}
          range={range}
          onRangeChange={setRange}
          walletsSplitTotalMinor={walletsSplitTotalMinor}
          beneficiariesSplitTotalMinor={beneficiariesSplitTotalMinor}
          remainderMinor={remainderMinor}
          salaryReceivedMinor={salaryReceivedMinor}
          setupCompletedMessage={state.setupCompletedMessage}
          errorMessage={errorMessage}
          onOpenSetupModal={() => setSetupModalOpen(true)}
          onOpenAccountModal={() => setAccountModalOpen(true)}
          onOpenExportModal={() => setExportModalOpen(true)}
          onOpenCreateWalletModal={() => setCreateWalletModalOpen(true)}
        />
      </div>

      {/* Mobile PWA Dashboard (`< md`) */}
      <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] md:hidden">
        <div className="flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-x-clip bg-[#F7F7F7]">
        <div className="flex-1 pb-6">
          {/* Top Hero Section matching Figma Frame 2147228524 (`390x372`) */}
          <section className="relative overflow-hidden bg-[linear-gradient(180deg,#000000_0%,#121212_100%)] px-5 pb-16 pt-6 text-white">
            {/* Soft #33A7F5 radial glow accents from Figma Colors panel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 size-64 rounded-full bg-[radial-gradient(circle,rgba(51,167,245,0.38)_0%,rgba(51,167,245,0)_74.9%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-16 bottom-6 size-56 rounded-full bg-[radial-gradient(circle,rgba(51,167,245,0.22)_0%,rgba(51,167,245,0)_75%)]"
            />

            <header className="relative z-10 flex items-center justify-between">
              <Link
                to="/profile"
                aria-label="Open profile settings"
                className="flex items-center gap-3 rounded-xl py-0.5 pr-2 transition-opacity hover:opacity-90"
              >
                <div className="flex size-10 items-center justify-center rounded-full bg-[#33A7F5]/20 text-[14px] font-bold text-[#33A7F5] ring-1 ring-[#33A7F5]/40">
                  {initials}
                </div>
                <div>
                  <h1 className="text-[14px] font-bold text-white">
                    Hello, {user?.firstName ?? 'there'}!
                  </h1>
                  <p className="text-[11px] text-slate-400">
                    {formatGreetingDate(new Date())}
                  </p>
                </div>
              </Link>

              <div className="flex items-center gap-2">
                <Link
                  to="/notifications"
                  aria-label="Open notifications"
                  className="relative inline-flex size-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
                >
                  <Bell className="size-4" />
                  {unreadNotifications.length > 0 ? (
                    <span className="absolute right-2 top-2 size-2 rounded-full bg-[#33A7F5]" />
                  ) : null}
                </Link>

                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="inline-flex size-9 items-center justify-center rounded-full bg-white/10 text-slate-300 transition-colors hover:bg-white/20 hover:text-white"
                >
                  <LogOut className="size-4" />
                </button>
              </div>
            </header>

            {/* Latest Notification Bar — shown only when an unread notification exists */}
            {activeNotification ? (
              <Link
                to="/notifications"
                className="relative z-10 mt-5 block rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-xs transition-colors hover:bg-white/10"
              >
                <div className="flex items-center justify-between text-[14px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                    <Bell className="size-3.5 text-[#33A7F5]" />
                    <span>Notification</span>
                    <span className="ml-1 inline-flex items-center rounded-full bg-[#33A7F5]/20 px-2 py-0.5 text-[10px] font-semibold text-[#33A7F5]">
                      {unreadNotifications.length} new
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#33A7F5]">
                    <span>View</span>
                    <ChevronRight className="size-3.5" />
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs leading-[18px] text-slate-300">
                  {activeNotification.title}: {activeNotification.body}
                </p>
              </Link>
            ) : null}

          </section>

          {/* 4-Card Horizontal KPI Carousel overlapping the dark header boundary matching Figma Mobile Homepage */}
          <div className="relative z-10 -mt-11 px-5">
            <div
              onScroll={(event) => {
                const el = event.currentTarget;
                const idx = Math.round(
                  el.scrollLeft / Math.max(1, el.clientWidth * 0.85),
                );
                setMobileKpiIndex(Math.min(3, Math.max(0, idx)));
              }}
              className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1"
            >
              {/* Slide 1: Salary Account Balance */}
              <div className="w-[92%] shrink-0 snap-center rounded-2xl border border-[#E6F1FB] bg-white p-4 text-slate-900 shadow-sm">
                <span className="block text-[13px] font-medium text-slate-500">
                  Salary Account Balance
                </span>

                <div className="mt-1 flex items-center gap-2">
                  <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {hideBalance
                      ? '₦••••••'
                      : formatMinorNaira(
                        dashboard?.summary.salaryRemainingMinor ?? '0',
                      )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setHideBalance((prev) => !prev)}
                    aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
                    className="inline-flex size-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
                  >
                    {hideBalance ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="text-slate-500">
                    {dashboard?.salaryAccount
                      ? `${maskAccountDigits(dashboard.salaryAccount.accountNumber)} ${dashboard.salaryAccount.accountName}`
                      : 'Dedicated salary account not active'}
                  </span>

                  <button
                    type="button"
                    onClick={() => setAccountModalOpen(true)}
                    className="font-semibold text-[#33A7F5] hover:underline"
                  >
                    View Account Details
                  </button>
                </div>
              </div>

              {/* Slide 2: Split Allocation */}
              <Link
                to="/split-rules"
                className="flex w-[92%] shrink-0 snap-center flex-col justify-between rounded-2xl border border-[#E6F1FB] bg-gradient-to-br from-[#F4FAFF] to-white p-4 text-slate-900 shadow-sm"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-slate-500">
                  <span>Split Allocation</span>
                  <ChevronRight className="size-4 text-slate-400" />
                </div>
                <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {formatMinorNaira(
                    dashboard?.summary.totalAllocatedMinor ?? '0',
                  )}
                </p>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="text-slate-500">
                    {rulesCount} {rulesCount === 1 ? 'Split' : 'Splits'} running
                  </span>
                  <span className="font-semibold text-[#12B76A]">
                    {salaryReceivedMinor > 0n
                      ? `${Math.min(100, Math.round((Number(BigInt(dashboard?.summary.totalAllocatedMinor ?? '0')) / Number(salaryReceivedMinor)) * 100))}% of Salary`
                      : '0% of Salary'}
                  </span>
                </div>
              </Link>

              {/* Slide 3: Total in Wallets */}
              <Link
                to="/destinations?tab=wallet"
                className="flex w-[92%] shrink-0 snap-center flex-col justify-between rounded-2xl border border-[#E6F1FB] bg-white p-4 text-slate-900 shadow-sm"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-slate-500">
                  <span>Total in Wallets</span>
                  <ChevronRight className="size-4 text-slate-400" />
                </div>
                <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {formatMinorNaira(
                    dashboard?.summary.totalWalletBalanceMinor ?? '0',
                  )}
                </p>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="text-slate-500">Active wallets</span>
                  <span className="font-semibold text-slate-800">
                    {dashboard?.wallets.length ?? 0} Target{' '}
                    {(dashboard?.wallets.length ?? 0) === 1
                      ? 'wallet'
                      : 'wallets'}
                  </span>
                </div>
              </Link>

              {/* Slide 4: Expected Next Split Run */}
              <Link
                to="/analytics"
                className="flex w-[92%] shrink-0 snap-center flex-col justify-between rounded-2xl border border-[#E6F1FB] bg-white p-4 text-slate-900 shadow-sm"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-slate-500">
                  <span>Expected Next Split Run</span>
                  <ChevronRight className="size-4 text-slate-400" />
                </div>
                <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                  {dashboard?.schedule.nextExpectedSplitDate
                    ? new Date(
                      dashboard.schedule.nextExpectedSplitDate,
                    ).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                    : '-'}
                </p>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="text-slate-500">Fund Status:</span>
                  <span
                    className={
                      dashboard?.schedule.salaryStatusForPeriod === 'received'
                        ? 'rounded-full bg-[#ECFDF3] px-2 py-0.5 font-medium text-[#12B76A]'
                        : 'rounded-full bg-[#FEF3F2] px-2 py-0.5 font-medium text-[#F04438]'
                    }
                  >
                    {dashboard?.schedule.salaryStatusForPeriod === 'received'
                      ? 'Ready'
                      : 'Unavailable'}
                  </span>
                </div>
              </Link>
            </div>

            <div className="mt-2 flex justify-center gap-1">
              {[0, 1, 2, 3].map((dotIdx) => (
                <span
                  key={dotIdx}
                  className={
                    dotIdx === mobileKpiIndex
                      ? 'h-1 w-6 rounded-full bg-slate-900 transition-all'
                      : 'h-1 w-2.5 rounded-full bg-slate-300 transition-all'
                  }
                />
              ))}
            </div>
          </div>

          <div className="space-y-4 px-5 pt-4">
            {state.setupCompletedMessage ? (
              <div
                role="status"
                className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[14px] font-medium text-emerald-800"
              >
                {state.setupCompletedMessage}
              </div>
            ) : null}

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
              >
                {errorMessage}
              </div>
            ) : null}

            {/* Complete Onboarding Banner shown until 100% completed */}
            {setupPercent < 100 ? (
              <button
                type="button"
                onClick={() => setSetupModalOpen(true)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#CBE6FB] bg-[#F4FAFF] p-4 text-left shadow-xs transition-colors hover:bg-sky-50"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#33A7F5] shadow-2xs">
                    <ShieldCheck className="size-4" />
                  </span>
                  <div>
                    <p className="text-[14px] font-bold text-[#33A7F5]">
                      Complete Onboarding
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                      {!kycApproved
                        ? 'Verify your account to unlock splitting and get a dedicated account number.'
                        : 'Finish your Setup Checklist to configure income, wallets, and split rules.'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="size-4 shrink-0 text-[#33A7F5]" />
              </button>
            ) : null}

            <SalaryPartitionCard
              walletsTotalMinor={walletsSplitTotalMinor}
              beneficiariesTotalMinor={beneficiariesSplitTotalMinor}
              remainderMinor={remainderMinor}
              salaryReceivedMinor={salaryReceivedMinor}
            />

            <CashFlowChartCard
              salaryReceivedMinor={
                dashboard?.summary.salaryReceivedMinor ?? '0'
              }
              recentSplits={dashboard?.recentSplits ?? []}
              range={range}
              onRangeChange={setRange}
            />
          </div>
        </div>

        <AppBottomNav />
      </div>
    </div>

      <CompleteSetupModal
        open={setupModalOpen}
        percentComplete={setupPercent}
        profileCompleted={profileCompleted}
        kycApproved={kycApproved}
        setupCompleted={setupCompleted}
        onClose={() => setSetupModalOpen(false)}
      />

      <SalaryAccountModal
        open={accountModalOpen}
        kycApproved={kycApproved}
        profileCompleted={profileCompleted}
        onClose={() => setAccountModalOpen(false)}
        onProvisioned={() => {
          void loadHomepageData(range);
        }}
      />

      <StatementExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
      />

      <WalletFormModal
        open={createWalletModalOpen}
        onClose={() => setCreateWalletModalOpen(false)}
        onSaved={() => {
          setCreateWalletModalOpen(false);
          void loadHomepageData(range);
        }}
      />
    </>
  );
}
