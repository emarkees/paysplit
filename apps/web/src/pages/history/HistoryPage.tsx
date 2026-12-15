import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Send,
  Upload,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  formatTransactionStatusLabel,
  isOutgoingTransaction,
  listTransactions,
  type TransactionRecord,
  type TransactionType,
} from '@/api/history-api';
import { listInAppNotifications } from '@/api/notifications-api';
import { DesktopTransactionsView } from '@/components/history/DesktopTransactionsView';
import { StatementExportModal } from '@/components/history/StatementExportModal';
import { AppBottomNav } from '@/components/layout/AppBottomNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type HistoryFilterTab = 'all' | 'wallets' | 'transfer';

function mapTabToTxType(tab: HistoryFilterTab): TransactionType | undefined {
  if (tab === 'wallets') {
    return 'wallet_allocation';
  }
  if (tab === 'transfer') {
    return 'beneficiary_payout';
  }
  return undefined;
}

function formatMonthHeading(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Earlier';
  }
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatRowDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatRowTitle(tx: TransactionRecord): string {
  if (tx.destination.startsWith('Wallet: ')) {
    return tx.destination.slice('Wallet: '.length);
  }
  if (tx.destination && tx.destination !== 'External') {
    return tx.destination;
  }
  return tx.description;
}

function TransactionIconBadge({ txType }: { txType: TransactionType }) {
  if (txType === 'wallet_allocation') {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
        <Send className="size-4" />
      </span>
    );
  }

  if (txType === 'beneficiary_payout') {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-500">
        <ArrowUpRight className="size-4" />
      </span>
    );
  }

  if (txType === 'salary_receipt') {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#33A7F5]">
        <ArrowDownLeft className="size-4" />
      </span>
    );
  }

  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
      <Wallet className="size-4" />
    </span>
  );
}

/**
 * Transaction History list, search/category filters, Empty State, and Export flow
 * matching the 3 Figma History screens (`media_1797251041027_eb1e931d.png`).
 */
export function HistoryPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeTab, setActiveTab] = useState<HistoryFilterTab>('all');
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalEntries, setTotalEntries] = useState(0);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    listInAppNotifications()
      .then((list) => {
        if (active) {
          setHasUnreadNotifications(list.some((item) => !item.readAt));
        }
      })
      .catch(() => {
        // Non-blocking notification indicator check.
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchPage = useCallback(
    async (targetPage: number, append: boolean) => {
      setErrorMessage(null);
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      try {
        const result = await listTransactions({
          page: targetPage,
          limit: 10,
          ...(debouncedQuery ? { q: debouncedQuery } : {}),
          ...(mapTabToTxType(activeTab)
            ? { txType: mapTabToTxType(activeTab) }
            : {}),
        });

        setTransactions((prev) =>
          append ? [...prev, ...result.transactions] : result.transactions,
        );
        setPage(result.pagination.page);
        setTotalPages(Math.max(1, result.pagination.totalPages));
        setTotalEntries(result.pagination.total);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to load transaction history.',
        );
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [activeTab, debouncedQuery],
  );

  useEffect(() => {
    void fetchPage(1, false);
  }, [fetchPage]);

  // Group transactions cleanly by Month + Year (`January 2025`, `December 2024`).
  const groupedByMonth = new Map<string, TransactionRecord[]>();
  for (const tx of transactions) {
    const label = formatMonthHeading(tx.createdAt);
    const list = groupedByMonth.get(label) ?? [];
    list.push(tx);
    groupedByMonth.set(label, list);
  }

  return (
    <>
      <DesktopTransactionsView
        transactions={transactions}
        totalEntries={totalEntries}
        page={page}
        totalPages={totalPages}
        activeTab={activeTab}
        searchInput={searchInput}
        isLoading={isLoading}
        errorMessage={errorMessage}
        hasUnreadNotifications={hasUnreadNotifications}
        onSearchChange={setSearchInput}
        onTabChange={setActiveTab}
        onPageChange={(targetPage) => void fetchPage(targetPage, false)}
        onOpenExportModal={() => setExportOpen(true)}
      />

      <div className="flex min-h-screen w-full justify-center bg-slate-100 sm:p-6 md:hidden">
      <div className="flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-hidden bg-slate-50 sm:min-h-[820px] sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-sm">
        <div className="flex flex-1 flex-col">
          {/* Search & Filters Header */}
          <header className="border-b border-slate-200/70 bg-white px-5 pb-4 pt-6">
            <h1 className="sr-only">Transaction History</h1>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                aria-label="Search transactions"
                placeholder="Search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                className="h-11 rounded-full border-slate-200 bg-slate-50/70 pl-10 text-[14px] text-slate-900 placeholder:text-slate-400 focus-visible:bg-white"
              />
            </div>

            <div className="mt-3.5 flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Filter transactions by type"
                className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'wallets', label: 'Wallets' },
                    { id: 'transfer', label: 'Transfer' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'rounded-lg px-3 py-1 text-[14px] font-medium transition-colors',
                      activeTab === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800',
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <Button
                type="button"
                size="sm"
                onClick={() => setExportOpen(true)}
                className="h-9 gap-1.5 rounded-xl bg-[#33A7F5] px-3.5 text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
              >
                <Upload className="size-3.5" />
                Export
              </Button>
            </div>
          </header>

          {/* Main Transaction List or Empty State */}
          <main className="flex flex-1 flex-col px-5 py-4">
            {isLoading ? (
              <p className="py-16 text-center text-[14px] text-slate-500">
                Loading transactions...
              </p>
            ) : errorMessage ? (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
              >
                {errorMessage}
              </div>
            ) : transactions.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <div
                  aria-hidden="true"
                  className="mb-4 flex flex-col items-center gap-1.5 opacity-70"
                >
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
                    <span className="size-2.5 rounded-full bg-slate-300" />
                    <span className="h-1.5 w-12 rounded-full bg-slate-200" />
                  </div>
                  <div className="-ml-6 flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 shadow-xs">
                    <span className="size-2.5 rounded-full bg-slate-700" />
                    <span className="h-1.5 w-14 rounded-full bg-slate-300" />
                  </div>
                  <div className="ml-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
                    <span className="size-2.5 rounded-full bg-slate-300" />
                    <span className="h-1.5 w-10 rounded-full bg-slate-200" />
                  </div>
                </div>
                <p className="text-[14px] font-medium text-slate-400">
                  No Transaction Yet
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {Array.from(groupedByMonth.entries()).map(([month, rows]) => (
                  <section key={month} className="space-y-2.5">
                    <h2 className="text-[14px] font-medium text-slate-500">
                      {month}
                    </h2>

                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                      {rows.map((tx) => {
                        const outgoing = isOutgoingTransaction(tx.txType);
                        const statusLabel = formatTransactionStatusLabel(
                          tx.status,
                        );

                        return (
                          <Link
                            key={tx.id}
                            to={`/history/${tx.id}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-slate-50/70"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <TransactionIconBadge txType={tx.txType} />
                              <div className="min-w-0">
                                <p className="truncate text-[14px] font-semibold text-slate-900">
                                  {formatRowTitle(tx)}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {formatRowDate(tx.createdAt)}
                                </p>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <p
                                className={cn(
                                  'text-[14px] font-bold',
                                  outgoing
                                    ? 'text-red-500'
                                    : 'text-emerald-600',
                                )}
                              >
                                {outgoing ? '-' : '+'}
                                {formatMinorNaira(tx.amountMinor)}
                              </p>
                              <span
                                className={cn(
                                  'mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                                  tx.status === 'posted'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : tx.status === 'failed'
                                      ? 'bg-red-50 text-red-600'
                                      : 'bg-amber-50 text-amber-700',
                                )}
                              >
                                {statusLabel}
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {page < totalPages ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoadingMore}
                    onClick={() => void fetchPage(page + 1, true)}
                    className="h-10 w-full rounded-xl text-[14px] font-semibold"
                  >
                    {isLoadingMore ? 'Loading more...' : 'Load more'}
                  </Button>
                ) : null}
              </div>
            )}
          </main>
        </div>

        <AppBottomNav />
      </div>
      </div>

      <StatementExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
      />
    </>
  );
}
