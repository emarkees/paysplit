import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, FileJson } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  downloadTransactionReceiptPdf,
  fetchTransactionReceiptJson,
  formatDestinationTypeLabel,
  formatTransactionCategoryTag,
  formatTransactionStatusLabel,
  getTransactionDetail,
  type TransactionReceiptJson,
  type TransactionRecord,
} from '@/api/history-api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function formatDetailTimestamp(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }

  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return `${datePart} at ${timePart}`;
}

/**
 * Single Transaction Details screen matching Figma Screen 3 ("History - Details").
 * Displays settlement reference, destination, timestamp, destination type,
 * plus PDF/JSON receipt download when `status === 'posted'`.
 */
export function TransactionDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<TransactionRecord | null>(null);
  const [receiptJson, setReceiptJson] =
    useState<TransactionReceiptJson | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [copiedReference, setCopiedReference] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      return;
    }

    let active = true;
    async function loadDetail() {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const result = await getTransactionDetail(id);
        if (active) {
          setDetail(result);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to load transaction details.',
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadDetail();
    return () => {
      active = false;
    };
  }, [id]);

  async function handleDownloadPdf() {
    if (!detail) {
      return;
    }

    setErrorMessage(null);
    setIsDownloadingPdf(true);
    try {
      await downloadTransactionReceiptPdf(detail.id, detail.reference);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to download PDF receipt right now.',
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  async function handleToggleJsonReceipt() {
    if (!detail) {
      return;
    }
    if (receiptJson) {
      setReceiptJson(null);
      return;
    }

    setErrorMessage(null);
    try {
      const json = await fetchTransactionReceiptJson(detail.id);
      setReceiptJson(json);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load JSON receipt.',
      );
    }
  }

  async function handleCopyReference(reference: string) {
    try {
      await navigator.clipboard.writeText(reference);
      setCopiedReference(true);
      window.setTimeout(() => setCopiedReference(false), 1800);
    } catch {
      setCopiedReference(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] sm:items-center sm:p-6">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-[#F7F7F7] px-6 pb-8 pt-6 sm:min-h-[780px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:bg-white sm:shadow-sm">
        <header className="relative flex min-h-10 items-center justify-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="absolute left-0 inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="size-4" />
          </button>

          <h1 className="text-[20px] font-semibold leading-[28px] text-slate-900">
            Details
          </h1>
        </header>

        <div className="mt-6 flex-1 space-y-5">
          {isLoading ? (
            <p className="py-12 text-center text-[14px] text-slate-500">
              Loading transaction details...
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
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
                <Badge
                  variant="secondary"
                  className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                >
                  {formatTransactionCategoryTag(detail.txType)}
                </Badge>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <span className="text-2xl font-bold tracking-tight text-slate-900">
                    {formatMinorNaira(detail.amountMinor)}
                  </span>

                  <Badge
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-medium shadow-none',
                      detail.status === 'posted'
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-50'
                        : detail.status === 'failed'
                          ? 'bg-red-50 text-red-600 hover:bg-red-50'
                          : 'bg-amber-50 text-amber-700 hover:bg-amber-50',
                    )}
                  >
                    {formatTransactionStatusLabel(detail.status)}
                  </Badge>
                </div>

                <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-[14px]">
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-400">Settlement Reference</dt>
                    <dd className="flex items-center justify-end gap-1.5 text-right font-medium text-slate-900">
                      <span>Ref: {detail.reference}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopyReference(detail.reference)}
                        aria-label="Copy settlement reference"
                        className="inline-flex size-6 items-center justify-center rounded-md text-[#33A7F5] transition-colors hover:bg-sky-50"
                      >
                        {copiedReference ? (
                          <Check className="size-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </button>
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-400">Recipient/Destination</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {detail.destination}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-400">Time Stamp</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {formatDetailTimestamp(detail.postedAt ?? detail.createdAt)}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-400">Destination Type</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {formatDestinationTypeLabel(detail.txType)}
                    </dd>
                  </div>

                  {BigInt(detail.feeMinor || '0') > 0n ? (
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-slate-400">Fee</dt>
                      <dd className="text-right font-medium text-slate-900">
                        {formatMinorNaira(detail.feeMinor)}
                      </dd>
                    </div>
                  ) : null}

                  {detail.failureReason ? (
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-slate-400">Failure Reason</dt>
                      <dd className="text-right font-medium text-red-600">
                        {detail.failureReason}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>

              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
                >
                  {errorMessage}
                </div>
              ) : null}

              {detail.status === 'posted' ? (
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleToggleJsonReceipt()}
                    className="h-11 gap-1.5 rounded-xl border-slate-200 text-[14px] font-semibold"
                  >
                    <FileJson className="size-4 text-[#33A7F5]" />
                    {receiptJson ? 'Hide Receipt' : 'View Receipt'}
                  </Button>

                  <Button
                    type="button"
                    disabled={isDownloadingPdf}
                    onClick={() => void handleDownloadPdf()}
                    className="h-11 gap-1.5 rounded-xl bg-[#33A7F5] text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                  >
                    <Download className="size-4" />
                    {isDownloadingPdf ? 'Downloading...' : 'Download PDF'}
                  </Button>
                </div>
              ) : null}

              {receiptJson ? (
                <pre className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[11px] leading-relaxed text-slate-700">
                  {JSON.stringify(receiptJson, null, 2)}
                </pre>
              ) : null}
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}
