import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  formatTransactionCategoryTag,
  isOutgoingTransaction,
  type TransactionRecord,
} from '@/api/history-api';
import {
  formatLedgerDateTime,
  formatTransactionDestinationName,
  getLedgerAmountColorClass,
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

export type DesktopHistoryTab = 'all' | 'wallets' | 'transfer';

interface DesktopTransactionsViewProps {
  transactions: TransactionRecord[];
  totalEntries: number;
  page: number;
  totalPages: number;
  activeTab: DesktopHistoryTab;
  searchInput: string;
  isLoading: boolean;
  errorMessage: string | null;
  hasUnreadNotifications: boolean;
  onSearchChange: (nextQuery: string) => void;
  onTabChange: (tab: DesktopHistoryTab) => void;
  onPageChange: (targetPage: number) => void;
  onOpenExportModal: () => void;
}

function buildPaginationItems(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 6) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) {
    pages.push('ellipsis');
  }

  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }

  if (end < totalPages - 1) {
    pages.push('ellipsis');
  }

  pages.push(totalPages);
  return pages;
}

/**
 * Reusable desktop Transactions table + modal + pagination component matching Figma
 * `Transactions` (`node-id=6170-44387` & `6170-44388`).
 */
export function DesktopTransactionsView({
  transactions,
  totalEntries,
  page,
  totalPages,
  activeTab,
  searchInput,
  isLoading,
  errorMessage,
  hasUnreadNotifications,
  onSearchChange,
  onTabChange,
  onPageChange,
  onOpenExportModal,
}: DesktopTransactionsViewProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTransaction, setActiveTransaction] =
    useState<TransactionRecord | null>(null);

  const pageNumbers = useMemo(
    () => buildPaginationItems(page, totalPages),
    [page, totalPages],
  );

  const allSelected =
    transactions.length > 0 &&
    transactions.every((tx) => selectedIds.includes(tx.id));

  function handleToggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(transactions.map((tx) => tx.id));
    }
  }

  function handleToggleRow(txId: string) {
    setSelectedIds((prev) =>
      prev.includes(txId)
        ? prev.filter((item) => item !== txId)
        : [...prev, txId],
    );
  }

  return (
    <div className="hidden min-h-screen bg-[#FBFDFF] md:block">
      <WebTopNav
        activeTab="history"
        hasUnreadNotifications={hasUnreadNotifications}
      />

      <main className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-6 lg:px-9">
        {/* Page Header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-semibold leading-tight text-slate-900">
              Transactions
            </h1>
            <nav
              aria-label="Breadcrumb"
              className="mt-1 flex items-center gap-1.5 text-[13px]"
            >
              <Link to="/dashboard" className="text-[#33A7F5] hover:underline">
                Dashboard
              </Link>
              <span className="text-slate-400">/</span>
              <span className="text-slate-400">Transactions</span>
            </nav>
          </div>

          <Button
            type="button"
            onClick={onOpenExportModal}
            className="h-10 gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
          >
            <Upload className="size-4" />
            Export Statement CSV
          </Button>
        </div>

        {/* Outer Container Card */}
        <div className="rounded-[32px] border border-[#E4E4E4] bg-white p-4 pb-5">
          <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
            {/* Table Filter Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-slate-900">
                Transaction &amp; Splits History
              </h2>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    type="search"
                    aria-label="Search transactions"
                    placeholder="Search"
                    value={searchInput}
                    onChange={(event) => onSearchChange(event.target.value)}
                    className="h-9 rounded-[10px] border-[#E4E4E4] bg-white pl-8 text-[13px] placeholder:text-slate-400"
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Filter transactions by destination type"
                  className="inline-flex items-center rounded-[10px] border border-[#EAECF0] bg-[#F9FAFB] p-1"
                >
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'wallets', label: 'Wallet' },
                      { id: 'transfer', label: 'Beneficiary' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.id}
                      onClick={() => onTabChange(tab.id)}
                      className={cn(
                        'rounded-[7px] px-3 py-1 text-[12px] transition-colors',
                        activeTab === tab.id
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

            {errorMessage ? (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[13px] text-red-700"
              >
                {errorMessage}
              </div>
            ) : null}

            {/* Ledger Table */}
            <div className="mt-4 overflow-x-auto">
              {isLoading ? (
                <p className="py-14 text-center text-[14px] text-slate-500">
                  Loading transactions...
                </p>
              ) : transactions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-14 text-center">
                  <p className="text-[14px] font-medium text-slate-600">
                    No Transaction Yet
                  </p>
                  <p className="mt-1 text-[12px] text-slate-400">
                    Salary receipts, wallet allocations, and beneficiary payouts
                    will appear here.
                  </p>
                </div>
              ) : (
                <table className="w-full min-w-[820px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#EAECF0] bg-[#FCFCFD] text-[12px] font-medium text-slate-400">
                      <th className="w-10 px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all transactions on page"
                          checked={allSelected}
                          onChange={handleToggleSelectAll}
                          className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                        />
                      </th>
                      <th className="px-3 py-3 font-medium">Reference</th>
                      <th className="px-3 py-3 font-medium">Destination</th>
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
                    {transactions.map((tx) => {
                      const outgoing = isOutgoingTransaction(tx.txType);

                      return (
                        <tr
                          key={tx.id}
                          onClick={() => setActiveTransaction(tx)}
                          className="cursor-pointer transition-colors hover:bg-slate-50/80"
                        >
                          <td
                            className="px-3 py-3.5"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select transaction ${tx.reference}`}
                              checked={selectedIds.includes(tx.id)}
                              onChange={() => handleToggleRow(tx.id)}
                              className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                            />
                          </td>

                          <td className="px-3 py-3.5 font-mono text-[12px] font-medium text-slate-600">
                            {tx.reference}
                          </td>

                          <td className="px-3 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <LedgerDirectionIcon txType={tx.txType} />
                              <span className="font-medium text-slate-900">
                                {formatTransactionDestinationName(tx)}
                              </span>
                            </div>
                          </td>

                          <td className="px-3 py-3.5">
                            <span className="inline-flex rounded-[6px] border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                              {formatTransactionCategoryTag(tx.txType)}
                            </span>
                          </td>

                          <td className="px-3 py-3.5 text-slate-500">
                            {formatLedgerDateTime(tx.postedAt ?? tx.createdAt)}
                          </td>

                          <td className="px-3 py-3.5">
                            <LedgerStatusBadge status={tx.status} />
                          </td>

                          <td
                            className={cn(
                              'px-3 py-3.5 text-right font-semibold tabular-nums',
                              getLedgerAmountColorClass(tx.txType),
                            )}
                          >
                            {outgoing ? '-' : ''}
                            {formatMinorNaira(tx.amountMinor)}
                          </td>

                          <td className="px-3 py-3.5 text-right">
                            <button
                              type="button"
                              aria-label={`View transaction ${tx.reference}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setActiveTransaction(tx);
                              }}
                              className="inline-flex size-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800"
                            >
                              <ChevronRight className="size-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Pagination Footer */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F2F4F7] pt-3.5 text-[12px]">
              <span className="text-slate-400">
                Showing {transactions.length} of{' '}
                {totalEntries.toLocaleString('en-US')} activity entries
              </span>

              {totalPages > 1 ? (
                <nav
                  aria-label="Transactions pagination"
                  className="flex items-center gap-1"
                >
                  <button
                    type="button"
                    disabled={page <= 1 || isLoading}
                    onClick={() => onPageChange(page - 1)}
                    aria-label="Previous page"
                    className="inline-flex size-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" />
                  </button>

                  {pageNumbers.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-slate-400"
                      >
                        ...
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        disabled={isLoading}
                        onClick={() => onPageChange(item)}
                        aria-current={page === item ? 'page' : undefined}
                        className={cn(
                          'inline-flex size-7 items-center justify-center rounded-full text-[12px] font-medium transition-colors',
                          page === item
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100',
                        )}
                      >
                        {item}
                      </button>
                    ),
                  )}

                  <button
                    type="button"
                    disabled={page >= totalPages || isLoading}
                    onClick={() => onPageChange(page + 1)}
                    aria-label="Next page"
                    className="inline-flex size-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </nav>
              ) : null}
            </div>
          </section>
        </div>
      </main>

      <TransactionDetailsModal
        transaction={activeTransaction}
        onClose={() => setActiveTransaction(null)}
      />
    </div>
  );
}
