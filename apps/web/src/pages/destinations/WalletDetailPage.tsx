import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  ChevronRight,
  MoreVertical,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  deleteWallet,
  formatRuleAllocationValue,
  getWalletDetail,
  type WalletDetailData,
} from '@/api/destinations-api';
import {
  formatTransactionCategoryTag,
  formatTransactionStatusLabel,
  isOutgoingTransaction,
  type TransactionRecord,
  type TransactionType,
} from '@/api/history-api';
import { listInAppNotifications } from '@/api/notifications-api';
import { MoveWalletFundsModal } from '@/components/destinations/MoveWalletFundsModal';
import { WalletFormModal } from '@/components/destinations/WalletFormModal';
import {
  formatLedgerDateTime,
  formatTransactionDestinationName,
  getLedgerAmountColorClass,
  groupByMonthSection,
} from '@/components/history/transaction-formatters';
import {
  LedgerDirectionIcon,
  LedgerStatusBadge,
  TransactionDetailsModal,
} from '@/components/history/TransactionDetailsModal';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const DARK_STRIPED_BAR =
  'repeating-linear-gradient(-45deg, #27272A 0px, #27272A 5px, #111827 5px, #111827 10px)';

function formatShortDate(isoDate?: string | null): string {
  if (!isoDate) {
    return '—';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Wallet Details page matching Figma "Wallet - Details" (`Available Balance`,
 * `Linked Rule`, `Recent Activity`, and `Edit / Move / Delete` Actions menu).
 */
export function WalletDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<WalletDetailData | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'allocated' | 'moved'>('all');
  const [activeTransaction, setActiveTransaction] =
    useState<TransactionRecord | null>(null);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    if (!id) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [result, notifications] = await Promise.all([
        getWalletDetail(id),
        listInAppNotifications().catch(() => []),
      ]);
      setDetail(result);
      setHasUnreadNotifications(notifications.some((item) => !item.readAt));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load Wallet details.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  const filteredDesktopActivity = useMemo(() => {
    const entries = detail?.recentActivity ?? [];
    const query = historySearch.trim().toLowerCase();
    return entries.filter((item) => {
      if (historyFilter === 'allocated' && item.txType !== 'wallet_allocation') {
        return false;
      }
      if (historyFilter === 'moved' && item.txType !== 'wallet_to_salary') {
        return false;
      }
      if (!query) {
        return true;
      }
      return `${item.reference} ${item.description}`.toLowerCase().includes(query);
    });
  }, [detail?.recentActivity, historyFilter, historySearch]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  async function handleDelete() {
    if (!detail) {
      return;
    }

    setMenuOpen(false);
    setErrorMessage(null);
    setIsDeleting(true);
    try {
      await deleteWallet(detail.id);
      navigate('/destinations?tab=wallet', { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to delete Wallet.',
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const goalProgress = Math.min(
    100,
    Math.max(0, detail?.targetProgressPercent ?? 0),
  );

  return (
    <>
      {/* Desktop Wallet Detail View */}
      <div className="hidden min-h-screen bg-[#FBFDFF] md:block">
        <WebTopNav
          activeTab="destinations"
          hasUnreadNotifications={hasUnreadNotifications}
        />

        <main className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-6 lg:px-9">
          <div className="mb-5">
            <h1 className="text-[22px] font-semibold leading-tight text-slate-900">
              Destinations
            </h1>
            <nav
              aria-label="Breadcrumb"
              className="mt-1 flex items-center gap-1.5 text-[13px]"
            >
              <Link to="/dashboard" className="text-[#33A7F5] hover:underline">
                Dashboard
              </Link>
              <span className="text-slate-400">/</span>
              <Link
                to="/destinations?tab=wallet"
                className="text-[#33A7F5] hover:underline"
              >
                Destinations
              </Link>
              <span className="text-slate-400">/</span>
              <span className="text-slate-400">
                {detail?.name ?? 'Wallet Details'}
              </span>
            </nav>
          </div>

          <div className="space-y-5 rounded-[32px] border border-[#E4E4E4] bg-white p-5">
            {isLoading ? (
              <p className="py-16 text-center text-[14px] text-slate-500">
                Loading Wallet details...
              </p>
            ) : errorMessage && !detail ? (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
              >
                {errorMessage}
              </div>
            ) : detail ? (
              <>
                {/* Top Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('/destinations?tab=wallet')}
                      aria-label="Back to Wallets"
                      className="inline-flex size-9 items-center justify-center rounded-full border border-[#EAECF0] bg-white text-slate-700 hover:bg-slate-50"
                    >
                      <ArrowLeft className="size-4" />
                    </button>
                    <h2 className="text-[18px] font-semibold text-slate-900">
                      {detail.name}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditOpen(true)}
                      className="h-9 gap-1.5 rounded-[10px] border-[#EAECF0] px-3.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="size-3.5" />
                      Edit Wallet
                    </Button>

                    <Button
                      type="button"
                      onClick={() => setMoveOpen(true)}
                      className="h-9 gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                    >
                      <ArrowRightLeft className="size-3.5" />
                      Move
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={isDeleting}
                      onClick={() => void handleDelete()}
                      aria-label={`Delete ${detail.name}`}
                      className="h-9 gap-1.5 rounded-[10px] border-red-100 px-3 text-[13px] font-medium text-[#F04438] hover:bg-red-50"
                    >
                      <Trash2 className="size-3.5" />
                      {isDeleting ? 'Deleting...' : 'Delete'}
                    </Button>
                  </div>
                </div>

                {errorMessage ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[13px] text-red-700"
                  >
                    {errorMessage}
                  </div>
                ) : null}

                {/* 4 KPI Cards */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-[20px] border border-[#DCEBF7] bg-gradient-to-br from-[#EDF6FD] via-[#F7FBFF] to-white p-5">
                    <div className="flex items-center justify-between text-[13px] font-medium text-slate-600">
                      <span>Available Balance</span>
                      <ChevronRight className="size-4 text-slate-400" />
                    </div>
                    <p className="mt-3 text-[24px] font-bold tracking-tight text-slate-900 tabular-nums">
                      {formatMinorNaira(detail.availableBalanceMinor)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Available in wallet
                    </p>
                  </div>

                  <div className="rounded-[20px] border border-[#DCEBF7] bg-gradient-to-br from-[#EDF6FD] via-[#F7FBFF] to-white p-5">
                    <div className="flex items-center justify-between text-[13px] font-medium text-slate-600">
                      <span>Total Allocated</span>
                      <ChevronRight className="size-4 text-slate-400" />
                    </div>
                    <p className="mt-3 text-[24px] font-bold tracking-tight text-slate-900 tabular-nums">
                      {formatMinorNaira(detail.totalAllocatedMinor)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Cumulative salary split
                    </p>
                  </div>

                  <div className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                    <div className="flex items-center justify-between text-[13px] font-medium text-slate-600">
                      <span>Total Moved back</span>
                      <ChevronRight className="size-4 text-slate-400" />
                    </div>
                    <p className="mt-3 text-[24px] font-bold tracking-tight text-slate-900 tabular-nums">
                      {formatMinorNaira(detail.totalMovedToSalaryMinor)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Transferred to main salary
                    </p>
                  </div>

                  <div className="flex flex-col justify-between rounded-[20px] border border-[#DCEBF7] bg-gradient-to-br from-[#EDF6FD] via-[#F7FBFF] to-white p-5">
                    <div className="text-[13px] font-medium text-slate-600">
                      Goal Progress Target
                    </div>
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">
                          {detail.targetAmountMinor
                            ? `Target: ${formatMinorNaira(detail.targetAmountMinor)}`
                            : 'No target amount'}
                        </span>
                        {detail.targetAmountMinor ? (
                          <span className="font-semibold text-slate-800">
                            {Math.round(goalProgress)}%
                          </span>
                        ) : null}
                      </div>
                      <div className="relative mt-2 h-4 w-full rounded-full bg-white">
                        <div
                          style={{
                            width: `${detail.targetAmountMinor ? goalProgress : 0}%`,
                            backgroundImage: DARK_STRIPED_BAR,
                          }}
                          className="h-full rounded-full transition-all"
                        />
                        {detail.targetAmountMinor && goalProgress > 0 ? (
                          <span
                            style={{
                              left: `calc(${Math.min(97, Math.max(3, goalProgress))}% - 10px)`,
                            }}
                            aria-hidden="true"
                            className="absolute top-1/2 size-5 -translate-y-1/2 rounded-full border-2 border-slate-500 bg-gradient-to-br from-white to-slate-200 shadow-sm"
                          />
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Linked Rule Strip */}
                <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                  <h3 className="text-[14px] font-semibold text-slate-900">
                    Linked Rule
                  </h3>

                  {detail.linkedRule ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] text-slate-400">
                          Allocation Method/Value
                        </p>
                        <p className="mt-0.5 text-[20px] font-bold text-slate-900">
                          {formatRuleAllocationValue(detail.linkedRule)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-4">
                        <span className="text-[12px] text-slate-400">
                          Last Modified: {formatShortDate(detail.updatedAt)}
                        </span>
                        <Button
                          asChild
                          variant="outline"
                          className="h-9 gap-1.5 rounded-[10px] border-[#DCEBF7] bg-sky-50/60 px-4 text-[13px] font-semibold text-[#33A7F5] hover:bg-sky-100"
                        >
                          <Link to="/split-rules">
                            <RefreshCw className="size-3.5" />
                            Reconfigure Rule
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
                      <p className="text-[13px] text-slate-500">
                        No split rule linked to this Wallet yet.
                      </p>
                      <Button
                        asChild
                        variant="outline"
                        className="h-9 rounded-[10px] border-[#DCEBF7] bg-sky-50/60 px-4 text-[13px] font-semibold text-[#33A7F5] hover:bg-sky-100"
                      >
                        <Link to="/split-rules">Create Split Rule</Link>
                      </Button>
                    </div>
                  )}
                </section>

                {/* Wallet Transaction History */}
                <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-[15px] font-semibold text-slate-900">
                      Wallet Transaction History
                    </h3>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative w-[220px]">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                        <Input
                          type="search"
                          aria-label="Search wallet transactions"
                          placeholder="Search"
                          value={historySearch}
                          onChange={(event) =>
                            setHistorySearch(event.target.value)
                          }
                          className="h-9 rounded-[10px] border-[#E4E4E4] bg-white pl-8 text-[13px] placeholder:text-slate-400"
                        />
                      </div>

                      <div
                        role="tablist"
                        aria-label="Filter wallet transactions"
                        className="inline-flex items-center rounded-[10px] border border-[#EAECF0] bg-[#F9FAFB] p-1"
                      >
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'allocated', label: 'Allocated' },
                            { id: 'moved', label: 'Moved' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={historyFilter === tab.id}
                            onClick={() => setHistoryFilter(tab.id)}
                            className={cn(
                              'rounded-[7px] px-3 py-1 text-[12px] transition-colors',
                              historyFilter === tab.id
                                ? 'bg-white font-medium text-slate-900 shadow-xs'
                                : 'text-slate-500 hover:text-slate-900',
                            )}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    {filteredDesktopActivity.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center text-[13px] text-slate-400">
                        No activity recorded for this Wallet yet.
                      </div>
                    ) : (
                      <table className="w-full min-w-[760px] text-left text-[13px]">
                        <thead>
                          <tr className="border-b border-[#EAECF0] bg-[#FCFCFD] text-[12px] font-medium text-slate-400">
                            <th className="px-3 py-3 font-medium">Reference</th>
                            <th className="px-3 py-3 font-medium">
                              Destination
                            </th>
                            <th className="px-3 py-3 font-medium">Category</th>
                            <th className="px-3 py-3 font-medium">Date</th>
                            <th className="px-3 py-3 font-medium">Status</th>
                            <th className="px-3 py-3 text-right font-medium">
                              Amount
                            </th>
                            <th className="w-10 px-3 py-3" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2F4F7]">
                          {filteredDesktopActivity.map((item) => {
                            const txType = (item.txType ||
                              'wallet_allocation') as TransactionType;
                            const outgoing = isOutgoingTransaction(txType);
                            const txRecord: TransactionRecord = {
                              id: item.transactionId,
                              reference: item.reference,
                              txType,
                              status: item.status,
                              description: item.description,
                              amountMinor: item.amountMinor,
                              feeMinor: '0',
                              currency: item.currency,
                              source: 'Salary Account',
                              destination: detail.name,
                              providerReference: null,
                              failureReason: null,
                              isTestMode: false,
                              postedAt: item.postedAt,
                              createdAt: item.createdAt,
                            };

                            return (
                              <tr
                                key={item.transactionId}
                                onClick={() => setActiveTransaction(txRecord)}
                                className="cursor-pointer transition-colors hover:bg-slate-50/80"
                              >
                                <td className="px-3 py-3.5 font-mono text-[12px] text-slate-600">
                                  {item.reference}
                                </td>
                                <td className="px-3 py-3.5">
                                  <div className="flex items-center gap-2.5">
                                    <LedgerDirectionIcon txType={txType} />
                                    <span className="font-medium text-slate-900">
                                      {item.description || detail.name}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-3 py-3.5">
                                  <span className="inline-flex rounded-[6px] border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                                    {formatTransactionCategoryTag(txType)}
                                  </span>
                                </td>
                                <td className="px-3 py-3.5 text-slate-500">
                                  {formatLedgerDateTime(
                                    item.postedAt ?? item.createdAt,
                                  )}
                                </td>
                                <td className="px-3 py-3.5">
                                  <LedgerStatusBadge status={item.status} />
                                </td>
                                <td
                                  className={cn(
                                    'px-3 py-3.5 text-right font-semibold tabular-nums',
                                    getLedgerAmountColorClass(txType),
                                  )}
                                >
                                  {outgoing ? '-' : ''}
                                  {formatMinorNaira(item.amountMinor)}
                                </td>
                                <td className="px-3 py-3.5 text-right">
                                  <ChevronRight className="inline size-4 text-slate-400" />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>
              </>
            ) : null}
          </div>
        </main>
      </div>

      {/* Mobile Wallet Detail View */}
      <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] sm:items-center sm:p-6 md:hidden">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-[#F7F7F7] px-5 pb-8 pt-6 sm:min-h-[800px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:bg-white sm:shadow-sm">
        <header className="relative flex min-h-10 items-center justify-center">
          <button
            type="button"
            onClick={() => navigate('/destinations?tab=wallet')}
            aria-label="Back to Wallets"
            className="absolute left-0 inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="size-4" />
          </button>

          <h1 className="text-[20px] font-semibold leading-[28px] text-slate-900">
            {detail?.name ?? 'Wallet Details'}
          </h1>

          {detail ? (
            <div className="absolute right-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Wallet actions"
                className="inline-flex size-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/60"
              >
                <MoreVertical className="size-4" />
              </button>

              {menuOpen ? (
                <div className="absolute right-0 top-10 z-30 w-28 rounded-2xl border border-[#E5F6FF] bg-white py-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setEditOpen(true);
                    }}
                    className="block w-full px-4 py-2 text-left text-[14px] font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setMoveOpen(true);
                    }}
                    className="block w-full px-4 py-2 text-left text-[14px] font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Move
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => void handleDelete()}
                    className="block w-full px-4 py-2 text-left text-[14px] font-medium text-[#F04438] hover:bg-red-50"
                  >
                    {isDeleting ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </header>

        <div className="mt-6 flex-1 space-y-5">
          {isLoading ? (
            <p className="py-12 text-center text-[14px] text-slate-500">
              Loading Wallet details...
            </p>
          ) : errorMessage && !detail ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : detail ? (
            <>
              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
                >
                  {errorMessage}
                </div>
              ) : null}

              {/* Available Balance Hero Card */}
              <div className="rounded-2xl border border-[#DCEBF7] bg-gradient-to-br from-[#EAF5FE] via-[#F5FAFF] to-white p-5 shadow-xs">
                <p className="text-[14px] font-medium text-slate-500">
                  Available Balance
                </p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                  {formatMinorNaira(detail.availableBalanceMinor)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Available in Wallet • {detail.category}
                </p>
              </div>

              {/* Linked Rule Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
                <h2 className="text-[14px] font-bold text-slate-900">
                  Linked Rule
                </h2>

                {detail.linkedRule ? (
                  <>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Allocation Method/Value</span>
                      <span>
                        Last Modified: {formatShortDate(detail.updatedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {formatRuleAllocationValue(detail.linkedRule)}
                    </p>
                    <Button
                      asChild
                      variant="outline"
                      className="mt-3 h-10 w-full gap-1.5 rounded-xl border-[#CBE6FB] bg-[#EBF6FE] text-[15px] font-semibold text-[#33A7F5] hover:bg-[#DCEFFE]"
                    >
                      <Link to="/split-rules">
                        <RefreshCw className="size-3.5" />
                        Reconfigure Rule
                      </Link>
                    </Button>
                  </>
                ) : (
                  <div className="mt-2 space-y-3">
                    <p className="text-[14px] text-slate-500">
                      No split rule linked to this Wallet yet.
                    </p>
                    <Button
                      asChild
                      variant="outline"
                      className="h-10 w-full gap-1.5 rounded-xl border-[#CBE6FB] bg-[#EBF6FE] text-[15px] font-semibold text-[#33A7F5] hover:bg-[#DCEFFE]"
                    >
                      <Link
                        to="/onboarding/setup/split-rule"
                        state={{ createdWalletId: detail.id }}
                      >
                        Create Split Rule
                      </Link>
                    </Button>
                  </div>
                )}
              </div>

              {/* Recent Activity Section */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] font-bold text-slate-900">
                    Recent Activity
                  </h2>
                  <Link
                    to={`/destinations/activities?walletId=${detail.id}`}
                    className="text-[14px] font-medium text-[#33A7F5] hover:underline"
                  >
                    See all
                  </Link>
                </div>

                {detail.recentActivity.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-center text-[14px] text-slate-400">
                    No activity recorded for this Wallet yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {groupByMonthSection(detail.recentActivity).map(
                      ([month, rows]) => (
                        <div key={month} className="space-y-2">
                          <h3 className="text-[13px] font-medium text-slate-500">
                            {month}
                          </h3>
                          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                            {rows.map((item) => {
                              const txType = item.txType as TransactionType;
                              const outgoing =
                                item.entryType === 'debit' ||
                                isOutgoingTransaction(txType);

                              return (
                                <Link
                                  key={item.transactionId}
                                  to={`/history/${item.transactionId}`}
                                  className="flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-slate-50/70"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <LedgerDirectionIcon txType={txType} />
                                    <div className="min-w-0">
                                      <p className="truncate text-[14px] font-semibold text-slate-900">
                                        {formatTransactionDestinationName({
                                          destination: item.description,
                                          description: item.description,
                                        })}
                                      </p>
                                      <p className="text-[11px] text-slate-400">
                                        {formatShortDate(item.createdAt)}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="shrink-0 text-right">
                                    <p
                                      className={cn(
                                        'text-[14px] font-bold',
                                        outgoing
                                          ? 'text-[#F04438]'
                                          : 'text-[#12B76A]',
                                      )}
                                    >
                                      {outgoing ? '-' : '+'}
                                      {formatMinorNaira(item.amountMinor)}
                                    </p>
                                    <span className="text-[10px] font-medium text-[#12B76A]">
                                      {formatTransactionStatusLabel(
                                        item.status,
                                      )}
                                    </span>
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </main>
      </div>

      {detail ? (
        <>
          <WalletFormModal
            open={editOpen}
            initialWallet={detail}
            onClose={() => setEditOpen(false)}
            onSaved={() => {
              setEditOpen(false);
              void loadWallet();
            }}
          />

          <MoveWalletFundsModal
            open={moveOpen}
            walletId={detail.id}
            walletName={detail.name}
            availableBalanceMinor={detail.availableBalanceMinor}
            onClose={() => setMoveOpen(false)}
            onMoved={() => void loadWallet()}
          />
        </>
      ) : null}

      <TransactionDetailsModal
        transaction={activeTransaction}
        onClose={() => setActiveTransaction(null)}
      />
    </>
  );
}
