import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play, X } from 'lucide-react';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  executeManualRunNow,
  fetchRunNowPreview,
  type RunNowPreviewResponse,
} from '@/api/split-rules-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface RunNowPreviewModalProps {
  open: boolean;
  onClose: () => void;
  onExecuted: () => void;
}

/**
 * Confirmation modal displaying live priority evaluation from
 * `GET /api/v1/splits/run-now/preview` before executing `POST /api/v1/splits/run-now`.
 */
export function RunNowPreviewModal({
  open,
  onClose,
  onExecuted,
}: RunNowPreviewModalProps) {
  const [preview, setPreview] = useState<RunNowPreviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    let active = true;
    async function loadPreview() {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const result = await fetchRunNowPreview();
        if (active) {
          setPreview(result);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to preview manual split.',
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadPreview();
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) {
    return null;
  }

  async function handleConfirmRun() {
    setErrorMessage(null);
    setIsRunning(true);
    try {
      await executeManualRunNow();
      onExecuted();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to execute split rules right now.',
      );
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Run Split Now Preview"
    >
      <div className="relative max-h-[90vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-xl sm:rounded-3xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Run Now preview"
          className="absolute right-4 top-4 inline-flex size-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
        >
          <X className="size-4" />
        </button>

        <h2 className="text-[20px] font-semibold leading-[28px] text-slate-900">
          Preview Manual Split (Run Now)
        </h2>
        <p className="mt-1 text-[14px] text-slate-500">
          Rules are evaluated strictly in priority order (1 = highest).
        </p>

        <div className="mt-5 space-y-4">
          {isLoading ? (
            <p className="py-10 text-center text-[14px] text-slate-500">
              Calculating split allocations...
            </p>
          ) : errorMessage ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-[14px] text-red-700"
            >
              {errorMessage}
            </p>
          ) : preview ? (
            <>
              <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-[14px]">
                <div>
                  <p className="text-[10px] text-slate-500">Available Funds</p>
                  <p className="font-bold text-slate-900">
                    {formatMinorNaira(preview.availableFundsMinor)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">
                    Projected Remainder
                  </p>
                  <p className="font-bold text-emerald-600">
                    {formatMinorNaira(preview.projectedRemainingMinor)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {preview.items.map((item) => (
                  <div
                    key={item.ruleId}
                    className={cn(
                      'flex items-start justify-between gap-2 rounded-xl border p-3 text-[14px]',
                      item.wouldExecute
                        ? 'border-slate-200 bg-white'
                        : 'border-amber-200 bg-amber-50/60',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {item.wouldExecute ? (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">
                          P{item.priority} • {item.ruleName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.wouldExecute
                            ? `Allocates to ${item.destinationType}`
                            : item.skipReason ?? 'Skipped (insufficient funds)'}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 font-bold text-slate-900">
                      {item.wouldExecute
                        ? formatMinorNaira(item.expectedAmountMinor)
                        : formatMinorNaira(item.requestedAmountMinor)}
                    </span>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                disabled={!preview.eligibleToRun || isRunning}
                onClick={() => void handleConfirmRun()}
                className="h-12 w-full gap-1.5 rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
              >
                <Play className="size-4 fill-current" />
                {isRunning ? 'Executing Split...' : 'Confirm & Run Split'}
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
