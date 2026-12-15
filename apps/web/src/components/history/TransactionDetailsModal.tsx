import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileJson,
  Wallet,
  X,
} from 'lucide-react';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  downloadTransactionReceiptPdf,
  fetchTransactionReceiptJson,
  formatDestinationTypeLabel,
  formatTransactionCategoryTag,
  formatTransactionStatusLabel,
  isOutgoingTransaction,
  type TransactionReceiptJson,
  type TransactionRecord,
  type TransactionStatus,
  type TransactionType,
} from '@/api/history-api';
import {
  formatTransactionDestinationName,
  formatTransactionModalTimestamp,
  getLedgerStatusBadgeClass,
} from '@/components/history/transaction-formatters';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Color-coded circular icon matching Figma desktop ledger rows:
 * blue for wallet splits, red for external payouts, green for inflows/returns.
 */
export function LedgerDirectionIcon({ txType }: { txType: TransactionType }) {
  if (txType === 'wallet_allocation') {
    return (
      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-sky-50 text-[#33A7F5]">
        <Wallet className="size-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (txType === 'beneficiary_payout') {
    return (
      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#F04438]">
        <ArrowUpRight className="size-3.5" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[#12B76A]">
      <ArrowDownLeft className="size-3.5" aria-hidden="true" />
    </span>
  );
}

/**
 * Shared Figma status pill (`Success`, `Pending`, `Failed`, `Reversed`).
 */
export function LedgerStatusBadge({ status }: { status: TransactionStatus }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium',
        getLedgerStatusBadgeClass(status),
      )}
    >
      {formatTransactionStatusLabel(status)}
    </span>
  );
}

interface TransactionDetailsModalProps {
  transaction: TransactionRecord | null;
  onClose: () => void;
}

/**
 * Desktop Transaction Details modal (`480px` width) matching Figma `Transactions -> Modal`
 * (`node-id=6170-44388`), supporting live PDF & JSON receipt download.
 */
export function TransactionDetailsModal({
  transaction,
  onClose,
}: TransactionDetailsModalProps) {
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [receiptJson, setReceiptJson] = useState<TransactionReceiptJson | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!transaction) {
    return null;
  }

  const outgoing = isOutgoingTransaction(transaction.txType);
  const isPosted = transaction.status === 'posted';

  async function handleExportPdf() {
    if (!transaction) {
      return;
    }
    setErrorMessage(null);
    setIsDownloadingPdf(true);
    try {
      await downloadTransactionReceiptPdf(
        transaction.id,
        transaction.reference,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to export receipt PDF right now.',
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  async function handleToggleJson() {
    if (!transaction) {
      return;
    }
    if (receiptJson) {
      setReceiptJson(null);
      return;
    }
    setErrorMessage(null);
    try {
      const json = await fetchTransactionReceiptJson(transaction.id);
      setReceiptJson(json);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load receipt JSON.',
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Transaction Details"
    >
      <button
        type="button"
        aria-label="Close transaction details backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
      />

      <div className="relative z-10 w-full max-w-[480px] overflow-hidden rounded-[20px] border border-[#EAECF0] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F2F4F7] px-6 py-4">
          <h2 className="text-[18px] font-semibold text-slate-900">
            Transaction Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction details"
            className="inline-flex size-8 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          <div className="rounded-[16px] border border-[#EAECF0] bg-[#FCFCFD] p-5 text-center">
            <p className="text-[12px] font-medium text-slate-500">
              {outgoing ? 'Total Disbursed Amount' : 'Total Credited Amount'}
            </p>
            <p className="mt-1.5 text-[32px] font-bold tracking-tight text-slate-900 tabular-nums">
              {formatMinorNaira(transaction.amountMinor)}
            </p>
            <div className="mt-2 flex justify-center">
              <LedgerStatusBadge status={transaction.status} />
            </div>

            <dl className="mt-5 space-y-3 border-t border-[#EAECF0] pt-4 text-left text-[13px]">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Recipient / Destination</dt>
                <dd className="font-medium text-slate-900">
                  {formatTransactionDestinationName(transaction)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Destination Type</dt>
                <dd className="font-medium text-slate-900">
                  {formatDestinationTypeLabel(transaction.txType)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Category</dt>
                <dd className="font-medium text-slate-900">
                  {formatTransactionCategoryTag(transaction.txType)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Timestamp</dt>
                <dd className="font-medium text-slate-900">
                  {formatTransactionModalTimestamp(
                    transaction.postedAt ?? transaction.createdAt,
                  )}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Settlement Reference</dt>
                <dd className="font-mono text-[12px] font-medium text-slate-900">
                  Ref: {transaction.reference}
                </dd>
              </div>

              {BigInt(transaction.feeMinor || '0') > 0n ? (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-400">Fee</dt>
                  <dd className="font-medium text-slate-900">
                    {formatMinorNaira(transaction.feeMinor)}
                  </dd>
                </div>
              ) : null}

              {transaction.failureReason ? (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-400">Failure Reason</dt>
                  <dd className="text-right font-medium text-[#F04438]">
                    {transaction.failureReason}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          {errorMessage ? (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700"
            >
              {errorMessage}
            </p>
          ) : null}

          {receiptJson ? (
            <pre className="mt-3 max-h-40 overflow-auto rounded-xl border border-[#EAECF0] bg-slate-50 p-3 text-[11px] text-slate-700">
              {JSON.stringify(receiptJson, null, 2)}
            </pre>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#F2F4F7] px-6 py-4">
          {isPosted ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleToggleJson()}
                className="h-9 gap-1.5 rounded-[10px] border-[#EAECF0] px-3 text-[13px] font-medium text-slate-600 hover:bg-slate-50"
              >
                <FileJson className="size-3.5 text-[#33A7F5]" />
                {receiptJson ? 'Hide JSON' : 'Receipt JSON'}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isDownloadingPdf}
                onClick={() => void handleExportPdf()}
                className="h-9 gap-1.5 rounded-[10px] border-[#EAECF0] px-4 text-[13px] font-semibold text-slate-900 hover:bg-slate-50"
              >
                <Download className="size-3.5" />
                {isDownloadingPdf ? 'Exporting...' : 'Export'}
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-9 rounded-[10px] border-[#EAECF0] px-4 text-[13px] font-semibold text-slate-700"
            >
              Close
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
