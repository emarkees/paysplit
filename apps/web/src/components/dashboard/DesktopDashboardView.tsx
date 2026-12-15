import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  formatMinorNaira,
  maskAccountDigits,
  type DashboardSummaryData,
} from '@/api/dashboard-api';
import {
  formatTransactionCategoryTag,
  formatTransactionStatusLabel,
  isOutgoingTransaction,
  type TransactionRecord,
} from '@/api/history-api';
import type { InAppNotification } from '@/api/notifications-api';
import type { CustomerUser } from '@/api/auth-api';
import {
  CashFlowChartCard,
  type CashFlowRange,
} from '@/components/dashboard/CashFlowChartCard';
import { SalaryPartitionCard } from '@/components/dashboard/SalaryPartitionCard';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type ActivityFilter = 'all' | 'wallets' | 'beneficiaries';

interface DesktopDashboardViewProps {
  user: CustomerUser | null;
  dashboard: DashboardSummaryData | null;
  unreadNotifications: InAppNotification[];
  transactions: TransactionRecord[];
  transactionsTotal: number;
  rulesCount: number;
  setupPercent: 34 | 50 | 100;
  kycApproved: boolean;
  hideBalance: boolean;
  onToggleBalance: () => void;
  range: CashFlowRange;
  onRangeChange: (nextRange: CashFlowRange) => void;
  walletsSplitTotalMinor: bigint;
  beneficiariesSplitTotalMinor: bigint;
  remainderMinor: bigint;
  salaryReceivedMinor: bigint;
  setupCompletedMessage?: string;
  errorMessage: string | null;
  onOpenSetupModal: () => void;
  onOpenAccountModal: () => void;
  onOpenExportModal: () => void;
  onOpenCreateWalletModal: () => void;
}

const WALLET_CARD_THEMES = [
  {
    bg: 'bg-gradient-to-r from-[#E6F9EC] via-[#F2FCF5] to-white border-[#D6F0DF]',
    iconBg: 'bg-[#16A34A] text-white',
    Icon: Wallet,
  },
  {
    bg: 'bg-gradient-to-r from-[#FFECE8] via-[#FFF5F3] to-white border-[#FADBD4]',
    iconBg: 'bg-[#F04438] text-white',
    Icon: ShieldCheck,
  },
  {
    bg: 'bg-gradient-to-r from-[#F2ECFF] via-[#F9F6FF] to-white border-[#E4D9FF]',
    iconBg: 'bg-[#7F56D9] text-white',
    Icon: TrendingUp,
  },
];

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return 'Good Morning';
  }
  if (hour < 17) {
    return 'Good Afternoon';
  }
  return 'Good Evening';
}

function formatLongDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatSplitDateLabel(rawDate: string | null | undefined): string {
  if (!rawDate) {
    return '-';
  }
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Desktop (`md+`) Dashboard matching Figma `Web App design -> User Flow -> Dashboard`
 * (`node-id=6101-33314`), supporting both populated and empty-onboarding states cleanly.
 */
export function DesktopDashboardView({
  user,
  dashboard,
  unreadNotifications,
  transactions,
  transactionsTotal,
  rulesCount,
  setupPercent,
  kycApproved,
  hideBalance,
  onToggleBalance,
  range,
  onRangeChange,
  walletsSplitTotalMinor,
  beneficiariesSplitTotalMinor,
  remainderMinor,
  salaryReceivedMinor,
  setupCompletedMessage,
  errorMessage,
  onOpenSetupModal,
  onOpenAccountModal,
  onOpenExportModal,
  onOpenCreateWalletModal,
}: DesktopDashboardViewProps) {
  const navigate = useNavigate();
  const [notifIndex, setNotifIndex] = useState(0);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [activitySearch, setActivitySearch] = useState('');

  const featuredNotifications = unreadNotifications.slice(0, 3);
  const activeNotif =
    featuredNotifications[
      Math.min(notifIndex, Math.max(0, featuredNotifications.length - 1))
    ] ?? null;

  const totalAllocatedMinor = BigInt(
    dashboard?.summary.totalAllocatedMinor ?? '0',
  );
  const allocationRatePercent =
    salaryReceivedMinor > 0n
      ? Math.round((Number(totalAllocatedMinor) / Number(salaryReceivedMinor)) * 100)
      : 0;

  const filteredTransactions = useMemo(() => {
    const query = activitySearch.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (
          activityFilter === 'wallets' &&
          tx.txType !== 'wallet_allocation' &&
          tx.txType !== 'wallet_to_salary'
        ) {
          return false;
        }
        if (
          activityFilter === 'beneficiaries' &&
          tx.txType !== 'beneficiary_payout'
        ) {
          return false;
        }
        if (!query) {
          return true;
        }
        return (
          tx.destination.toLowerCase().includes(query) ||
          tx.description.toLowerCase().includes(query) ||
          tx.reference.toLowerCase().includes(query)
        );
      })
      .slice(0, 5);
  }, [activityFilter, activitySearch, transactions]);

  const fundStatusLabel =
    remainderMinor > 0n || dashboard?.schedule.salaryStatusForPeriod === 'received'
      ? 'Available'
      : dashboard?.schedule.salaryStatusForPeriod === 'awaited'
        ? 'Awaited'
        : 'Unavailable';

  const fundStatusBadgeClass =
    fundStatusLabel === 'Available'
      ? 'bg-emerald-50 text-emerald-700'
      : fundStatusLabel === 'Awaited'
        ? 'bg-amber-50 text-amber-700'
        : 'bg-[#FEE4E2] text-[#D92D20]';

  const displayName = user?.firstName?.trim() || 'there';

  return (
    <div className="min-h-screen w-full bg-[#FBFDFF]">
      <WebTopNav
        activeTab="dashboard"
        hasUnreadNotifications={unreadNotifications.length > 0}
      />

      {/* Dark Overview Hero Banner (`#000000` -> `#121212` + `#33A7F5` radial glows) */}
      <section className="relative overflow-hidden bg-[linear-gradient(180deg,#000000_0%,#121212_100%)] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 size-80 rounded-full bg-[radial-gradient(circle,rgba(51,167,245,0.34)_0%,rgba(51,167,245,0)_74%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 left-[18%] size-72 rounded-full bg-[radial-gradient(circle,rgba(51,167,245,0.22)_0%,rgba(51,167,245,0)_72%)]"
        />

        <div className="relative z-10 mx-auto flex min-h-[250px] w-full max-w-[1440px] flex-col justify-end px-6 pb-7 pt-10 lg:px-9">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h1 className="text-[28px] font-semibold tracking-tight text-white">
                {getTimeGreeting()}, {displayName}!
              </h1>
              <p className="mt-1 text-[13px] text-slate-300/80">
                {formatLongDate(new Date())}
              </p>
            </div>

            {/* Frosted Glass Notification Card — shown ONLY when unread notifications exist */}
            {activeNotif ? (
              <div className="w-full max-w-[300px] rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                    <Bell className="size-3.5 text-[#33A7F5]" aria-hidden="true" />
                    Notification
                  </span>
                  <Link
                    to="/notifications"
                    className="inline-flex items-center gap-0.5 font-medium text-[#85CAF9] hover:underline"
                  >
                    <span>View</span>
                    <ChevronRight className="size-3.5" />
                  </Link>
                </div>

                <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-slate-200/90">
                  {activeNotif.title}: {activeNotif.body}
                </p>

                {featuredNotifications.length > 1 ? (
                  <div className="mt-3 flex items-center gap-1.5">
                    {featuredNotifications.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`View notification ${idx + 1}`}
                        onClick={() => setNotifIndex(idx)}
                        className={cn(
                          'h-1 cursor-pointer rounded-full transition-all',
                          idx === notifIndex
                            ? 'w-5 bg-[#33A7F5]'
                            : 'w-2.5 bg-white/30 hover:bg-white/50',
                        )}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Right Action Buttons: Export & + Create Wallet */}
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={onOpenExportModal}
                className="h-11 rounded-[10px] border-white/20 bg-white/5 px-4 text-[14px] font-medium text-white hover:bg-white/10 hover:text-white"
              >
                <Upload className="mr-2 size-4" aria-hidden="true" />
                Export
              </Button>

              <Button
                type="button"
                onClick={onOpenCreateWalletModal}
                className="h-11 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
              >
                <Plus className="mr-1.5 size-4" aria-hidden="true" />
                Create Wallet
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Optional Setup Complete / Error Banner */}
      <div className="mx-auto w-full max-w-[1440px] px-6 lg:px-9">
        {setupCompletedMessage ? (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-[14px] font-medium text-emerald-800"
          >
            {setupCompletedMessage}
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-5 py-3 text-[14px] text-red-700"
          >
            {errorMessage}
          </div>
        ) : null}

        {/* Complete Onboarding Banner (Empty / Incomplete State matching Figma) */}
        {setupPercent < 100 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-200 bg-[#F4FAFF] px-5 py-4">
            <div className="flex items-center gap-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#33A7F5] shadow-xs">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[14px] font-semibold text-slate-900">
                  Complete Onboarding ({setupPercent}%)
                </p>
                <p className="text-[13px] text-[#475467]">
                  {!kycApproved
                    ? 'Verify your account to unlock splitting and get a dedicated account number.'
                    : 'Finish your Setup Checklist to configure salary income, vaults, and split rules.'}
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={onOpenSetupModal}
              className="h-10 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
            >
              Complete Onboarding &rarr;
            </Button>
          </div>
        ) : null}
      </div>

      {/* 4-Column KPI Overview Row (`1440px` container) */}
      <section className="mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-4 px-6 py-5 lg:grid-cols-4 lg:gap-5 lg:px-9">
        {/* Card 1: Salary Account Balance */}
        <div className="flex flex-col justify-between py-2 pr-2">
          <p className="text-[13px] font-medium text-slate-500">
            Salary Account Balance
          </p>

          <div className="mt-2 flex items-center gap-2.5">
            <p className="text-[28px] font-bold tracking-tight text-slate-900">
              {hideBalance
                ? '₦••••••'
                : formatMinorNaira(
                  dashboard?.summary.salaryRemainingMinor ?? '0',
                )}
            </p>
            <button
              type="button"
              onClick={onToggleBalance}
              aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
              className="inline-flex size-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              {hideBalance ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
            <span className="text-slate-500">
              {dashboard?.salaryAccount
                ? `${maskAccountDigits(dashboard.salaryAccount.accountNumber)} ${dashboard.salaryAccount.accountName}`
                : 'No virtual account yet'}
            </span>
            <button
              type="button"
              onClick={onOpenAccountModal}
              className="cursor-pointer font-medium text-[#33A7F5] hover:underline"
            >
              View Account Details
            </button>
          </div>
        </div>

        {/* Card 2: Split Allocation */}
        <Link
          to="/split-rules"
          className="flex flex-col justify-between rounded-[20px] border border-[#E6F1FB] bg-gradient-to-br from-[#F4FAFF] to-white p-5 transition-colors hover:border-[#ADDDFB]"
        >
          <div className="flex items-center justify-between text-[13px] font-medium text-slate-500">
            <span>Split Allocation</span>
            <ChevronRight className="size-4 text-slate-400" />
          </div>

          <p className="mt-2 text-[24px] font-bold tracking-tight text-slate-900">
            {formatMinorNaira(totalAllocatedMinor)}
          </p>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px]">
            <span className="text-slate-400">
              {rulesCount} {rulesCount === 1 ? 'Split' : 'Splits'} running
            </span>
            <span className="font-semibold text-[#12B76A]">
              &uarr; {allocationRatePercent}% of Salary
            </span>
          </div>
        </Link>

        {/* Card 3: Total in Wallets */}
        <Link
          to="/destinations"
          className="flex flex-col justify-between rounded-[20px] border border-[#E6F1FB] bg-gradient-to-br from-[#F4FAFF] to-white p-5 transition-colors hover:border-[#ADDDFB]"
        >
          <div className="flex items-center justify-between text-[13px] font-medium text-slate-500">
            <span>Total in Wallets</span>
            <ChevronRight className="size-4 text-slate-400" />
          </div>

          <p className="mt-2 text-[24px] font-bold tracking-tight text-slate-900">
            {formatMinorNaira(dashboard?.summary.totalWalletBalanceMinor ?? '0')}
          </p>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px]">
            <span className="text-slate-400">Active wallets</span>
            <span className="font-medium text-slate-700">
              {dashboard?.wallets.length ?? 0}{' '}
              {(dashboard?.wallets.length ?? 0) === 1
                ? 'Target wallet'
                : 'Target wallets'}
            </span>
          </div>
        </Link>

        {/* Card 4: Expected Next Split Run */}
        <Link
          to="/split-rules"
          className="flex flex-col justify-between rounded-[20px] border border-[#E6F1FB] bg-gradient-to-br from-[#F4FAFF] to-white p-5 transition-colors hover:border-[#ADDDFB]"
        >
          <div className="flex items-center justify-between text-[13px] font-medium text-slate-500">
            <span>Expected Next Split Run</span>
            <ChevronRight className="size-4 text-slate-400" />
          </div>

          <p className="mt-2 text-[24px] font-bold tracking-tight text-slate-900">
            {formatSplitDateLabel(dashboard?.schedule.nextExpectedSplitDate)}
          </p>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px]">
            <span className="text-slate-400">Fund Status:</span>
            <span
              className={cn(
                'rounded-md px-2 py-0.5 text-[11px] font-medium',
                fundStatusBadgeClass,
              )}
            >
              {fundStatusLabel}
            </span>
          </div>
        </Link>
      </section>

      {/* Main Dashboard Panels Outer Rounded Shell (`1400px`, `rounded-[32px]`) */}
      <main className="mx-auto w-full max-w-[1400px] px-4 pb-12 lg:px-5">
        <div className="space-y-4 rounded-[32px] border border-[#E4E4E4] bg-white p-4 pb-5 shadow-xs">
          {/* Charts Row: Cash Flow (left 2/3) + Salary Partition Gauge (right 1/3) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.7fr_1fr]">
            <CashFlowChartCard
              desktopDiverging
              salaryReceivedMinor={
                dashboard?.summary.salaryReceivedMinor ?? '0'
              }
              recentSplits={dashboard?.recentSplits ?? []}
              range={range}
              onRangeChange={onRangeChange}
            />

            <SalaryPartitionCard
              headerInsideCard
              walletsTotalMinor={walletsSplitTotalMinor}
              beneficiariesTotalMinor={beneficiariesSplitTotalMinor}
              remainderMinor={remainderMinor}
              salaryReceivedMinor={salaryReceivedMinor}
            />
          </div>

          {/* Bottom Row: Recent Activity & Splits (left) + Wallets List (right) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.7fr_1fr]">
            {/* Recent Activity & Splits */}
            <section className="flex flex-col justify-between rounded-[20px] border border-[#EAECF0] bg-white p-5 shadow-xs">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[15px] font-semibold text-slate-900">
                    Recent Activity &amp; Splits
                  </h2>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={activitySearch}
                        onChange={(event) =>
                          setActivitySearch(event.target.value)
                        }
                        placeholder="Search"
                        aria-label="Search recent activity"
                        className="h-8 w-40 rounded-[8px] border border-slate-200 bg-white pl-8 pr-2.5 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#33A7F5] focus:outline-none"
                      />
                    </div>

                    <div className="inline-flex rounded-[8px] border border-slate-200 bg-[#F9FAFB] p-0.5 text-[12px]">
                      {(
                        [
                          { id: 'all', label: 'All Transactions' },
                          { id: 'wallets', label: 'Wallets' },
                          { id: 'beneficiaries', label: 'Beneficiaries' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActivityFilter(tab.id)}
                          className={cn(
                            'cursor-pointer rounded-[6px] px-2.5 py-1 font-medium transition-colors',
                            activityFilter === tab.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-500 hover:text-slate-800',
                          )}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {filteredTransactions.length === 0 ? (
                  <div className="flex min-h-[150px] flex-col items-center justify-center py-8 text-center">
                    <p className="text-[14px] font-semibold text-slate-700">
                      No activity yet
                    </p>
                    <p className="mt-1 text-[12px] text-slate-400">
                      Salary credits and automatic splits will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[540px] border-collapse text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-slate-100 text-[12px] font-medium text-slate-400">
                          <th className="py-2.5 pr-3 font-medium">
                            Destination / Rule
                          </th>
                          <th className="px-3 py-2.5 font-medium">Category</th>
                          <th className="px-3 py-2.5 font-medium">Date</th>
                          <th className="px-3 py-2.5 font-medium">Status</th>
                          <th className="px-3 py-2.5 text-right font-medium">
                            Amount
                          </th>
                          <th className="w-6 py-2.5" aria-label="Details" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredTransactions.map((tx) => {
                          const outgoing = isOutgoingTransaction(tx.txType);
                          return (
                            <tr
                              key={tx.id}
                              className="transition-colors hover:bg-slate-50/80"
                            >
                              <td className="py-3 pr-3">
                                <Link
                                  to={`/history/${tx.id}`}
                                  className="flex items-center gap-2.5 font-medium text-slate-800 hover:text-[#33A7F5]"
                                >
                                  <span
                                    className={cn(
                                      'flex size-7 shrink-0 items-center justify-center rounded-full',
                                      outgoing
                                        ? 'bg-sky-50 text-[#33A7F5]'
                                        : 'bg-emerald-50 text-emerald-600',
                                    )}
                                  >
                                    {outgoing ? (
                                      <ArrowUpRight className="size-3.5" />
                                    ) : (
                                      <ArrowDownLeft className="size-3.5" />
                                    )}
                                  </span>
                                  <span className="truncate">
                                    {tx.destination || tx.description}
                                  </span>
                                </Link>
                              </td>

                              <td className="px-3 py-3">
                                <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                  {formatTransactionCategoryTag(tx.txType)}
                                </span>
                              </td>

                              <td className="px-3 py-3 text-[12px] text-slate-500">
                                {formatSplitDateLabel(
                                  tx.postedAt ?? tx.createdAt,
                                )}
                              </td>

                              <td className="px-3 py-3">
                                <span
                                  className={cn(
                                    'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                                    tx.status === 'posted'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : tx.status === 'failed'
                                        ? 'bg-red-50 text-red-700'
                                        : 'bg-amber-50 text-amber-700',
                                  )}
                                >
                                  {formatTransactionStatusLabel(tx.status)}
                                </span>
                              </td>

                              <td
                                className={cn(
                                  'px-3 py-3 text-right font-semibold',
                                  outgoing
                                    ? 'text-[#33A7F5]'
                                    : 'text-emerald-600',
                                )}
                              >
                                {outgoing ? '-' : '+'}
                                {formatMinorNaira(tx.amountMinor)}
                              </td>

                              <td className="py-3 text-right">
                                <Link
                                  to={`/history/${tx.id}`}
                                  aria-label={`View receipt for ${tx.reference}`}
                                  className="inline-flex size-6 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                >
                                  <ChevronRight className="size-4" />
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[12px]">
                <span className="text-slate-400">
                  Showing {filteredTransactions.length} of {transactionsTotal}{' '}
                  activity entries
                </span>
                <Link
                  to="/history"
                  className="inline-flex items-center gap-0.5 font-medium text-[#33A7F5] hover:underline"
                >
                  <span>View Full Ledger</span>
                  <ChevronRight className="size-3.5" />
                </Link>
              </div>
            </section>

            {/* Right Wallets Summary Card */}
            <section className="flex flex-col justify-between rounded-[20px] border border-[#EAECF0] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-slate-900">
                  Wallets
                </h2>
                <Link
                  to="/destinations"
                  aria-label="View all wallets"
                  className="inline-flex size-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <ChevronRight className="size-4" />
                </Link>
              </div>

              {(dashboard?.wallets.length ?? 0) === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <p className="text-[14px] font-semibold text-slate-800">
                    No wallet yet
                  </p>
                  <p className="mt-1 max-w-[200px] text-[12px] text-slate-400">
                    You have no wallet to display yet. Create a wallet.
                  </p>
                  <Button
                    type="button"
                    onClick={onOpenCreateWalletModal}
                    className="mt-4 h-9 rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                  >
                    Create Wallet
                  </Button>
                </div>
              ) : (
                <div className="mt-4 flex flex-1 flex-col gap-3">
                  {dashboard?.wallets.slice(0, 3).map((wallet, index) => {
                    const theme =
                      WALLET_CARD_THEMES[index % WALLET_CARD_THEMES.length] ??
                      WALLET_CARD_THEMES[0];
                    const WalletIcon = theme?.Icon ?? Wallet;

                    return (
                      <button
                        key={wallet.id}
                        type="button"
                        onClick={() =>
                          navigate(`/destinations/wallets/${wallet.id}`)
                        }
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-transform hover:scale-[1.01]',
                          theme?.bg,
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              'flex size-10 shrink-0 items-center justify-center rounded-xl',
                              theme?.iconBg,
                            )}
                          >
                            <WalletIcon className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-slate-900">
                              {wallet.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {wallet.category}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 text-[15px] font-bold text-slate-900">
                          {formatMinorNaira(wallet.availableBalanceMinor)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
