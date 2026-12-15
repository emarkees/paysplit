import { useState, type FormEvent } from 'react';
import { Download, X } from 'lucide-react';
import { downloadStatementFile } from '@/api/history-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface StatementExportModalProps {
  open: boolean;
  onClose: () => void;
}

function getDefaultMonthBounds(): { from: string; to: string } {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
  const to = now.toISOString().slice(0, 10);
  return { from, to };
}

/**
 * Bottom-sheet / modal opened from History's `Export` button to download
 * reconciled CSV or PDF statements (`GET /api/v1/statements`).
 */
export function StatementExportModal({
  open,
  onClose,
}: StatementExportModalProps) {
  const defaults = getDefaultMonthBounds();
  const [format, setFormat] = useState<'csv' | 'pdf'>('pdf');
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  async function handleExport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!from || !to) {
      setErrorMessage('Please select both From and To dates.');
      return;
    }

    if (from > to) {
      setErrorMessage('"From" date cannot be after "To" date.');
      return;
    }

    setIsExporting(true);
    try {
      await downloadStatementFile({ format, from, to });
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to download statement right now.',
      );
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export Statement"
    >
      <div className="relative w-full max-w-[430px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-xl sm:rounded-3xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close export dialog"
          className="absolute right-4 top-4 inline-flex size-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
        >
          <X className="size-4" />
        </button>

        <h2 className="text-[20px] font-semibold leading-[28px] text-slate-900">
          Export Account Statement
        </h2>
        <p className="mt-1 text-[14px] text-slate-500">
          Download a reconciled CSV or PDF statement for any date range.
        </p>

        <form onSubmit={handleExport} className="mt-5 space-y-4" noValidate>
          <div className="grid grid-cols-2 gap-2">
            {(['pdf', 'csv'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setFormat(option)}
                className={cn(
                  'h-10 rounded-xl border text-[14px] font-semibold uppercase transition-colors',
                  format === option
                    ? 'border-[#33A7F5] bg-sky-50 text-[#33A7F5]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                )}
              >
                {option} Statement
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="statement-from" className="text-[14px] text-slate-700">
                From
              </Label>
              <Input
                id="statement-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-[14px]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="statement-to" className="text-[14px] text-slate-700">
                To
              </Label>
              <Input
                id="statement-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-[14px]"
                required
              />
            </div>
          </div>

          {errorMessage ? (
            <p role="alert" className="text-[14px] text-red-600">
              {errorMessage}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={isExporting}
            className="h-12 w-full gap-2 rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
          >
            <Download className="size-4" />
            {isExporting
              ? 'Generating Statement...'
              : `Download ${format.toUpperCase()}`}
          </Button>
        </form>
      </div>
    </div>
  );
}
