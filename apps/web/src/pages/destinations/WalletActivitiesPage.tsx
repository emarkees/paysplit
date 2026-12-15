import { useCallback, useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Search } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  formatTransactionStatusLabel,
  isOutgoingTransaction,
  listTransactions,
  type TransactionRecord,
} from '@/api/history-api';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type ActivityFilter = 'all' | 'money_in' | 'money_out';

function formatMonthHeading(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime())
    ? 'Earlier'
    : date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
}

/**
 * All Wallet / Destination Activities page matching Figma's "All Activities" screen
 * (`Search` + `All` / `Money In` / `Money Out` tabs + month-grouped activity rows).
 */
export function WalletActivitiesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const walletId = searchParams.get('walletId') ?? undefined;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput]);

  const loadActivities = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await listTransactions({
        limit: 50,
        ...(debouncedQuery ? { q: debouncedQuery } : {}),
        ...(filter === 'money_in' ? { txType: 'wallet_allocation' } : {}),
        ...(filter === 'money_out' ? { txType: 'wallet_to_salary' } : {}),
      });

      const items = walletId
        ? response.transactions.filter(
          (tx) =>
            tx.destination.includes('Wallet') ||
            tx.source.includes('Wallet'),
        )
        : response.transactions;

      setTransactions(items);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load activities.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [debouncedQuery, filter, walletId]);

  useEffect(() => {
    void loadActivities();
  }, [loadActivities]);

  const grouped = new Map<string, TransactionRecord[]>();
  for (const tx of transactions) {
    const label = formatMonthHeading(tx.createdAt);
    const list = grouped.get(label) ?? [];
    list.push(tx);
    grouped.set(label, list);
  }

  return (
    <div className="flex min-h-screen w-full justify-center bg-slate-50 sm:items-center sm:p-6">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-white px-5 pb-8 pt-6 sm:min-h-[780px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-sm">
        <header className="relative flex min-h-10 items-center justify-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="absolute left-0 inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="size-4" />
          </button>

          <h1 className="text-[20px] font-semibold leading-[28px] text-slate-900">
            Details
          </h1>
        </header>

        <div className="mt-5 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              aria-label="Search activities"
              placeholder="Search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              className="h-11 rounded-full border-slate-200 bg-slate-50/70 pl-10 text-[14px] focus-visible:bg-white"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter activities"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'money_in', label: 'Money In' },
                { id: 'money_out', label: 'Money Out' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'rounded-lg px-3 py-1 text-[14px] font-medium transition-colors',
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex-1 space-y-5 overflow-y-auto">
          {isLoading ? (
            <p className="py-12 text-center text-[14px] text-slate-500">
              Loading activity...
            </p>
          ) : errorMessage ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-[14px] text-red-700"
            >
              {errorMessage}
            </p>
          ) : grouped.size === 0 ? (
            <p className="py-12 text-center text-[14px] text-slate-400">
              No activity found for this filter.
            </p>
          ) : (
            Array.from(grouped.entries()).map(([month, rows]) => (
              <section key={month} className="space-y-2.5">
                <h2 className="text-[14px] font-medium text-slate-500">{month}</h2>
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                  {rows.map((tx) => {
                    const outgoing = isOutgoingTransaction(tx.txType);
                    return (
                      <Link
                        key={tx.id}
                        to={`/history/${tx.id}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-slate-50"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              'flex size-9 shrink-0 items-center justify-center rounded-xl',
                              outgoing
                                ? 'bg-red-50 text-red-500'
                                : 'bg-emerald-50 text-emerald-600',
                            )}
                          >
                            {outgoing ? (
                              <ArrowUpRight className="size-4" />
                            ) : (
                              <ArrowDownLeft className="size-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-slate-900">
                              {tx.destination || tx.description}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatShortDate(tx.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p
                            className={cn(
                              'text-[14px] font-bold',
                              outgoing ? 'text-red-500' : 'text-emerald-600',
                            )}
                          >
                            {outgoing ? '-' : '+'}
                            {formatMinorNaira(tx.amountMinor)}
                          </p>
                          <span className="text-[10px] font-medium text-emerald-600">
                            {formatTransactionStatusLabel(tx.status)}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
