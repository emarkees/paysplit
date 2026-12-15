import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MoreVertical,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  activateSplitRule,
  deleteSplitRule,
  formatSplitRuleValue,
  getSplitRuleDetail,
  pauseSplitRule,
  resumeSplitRule,
  type SplitRuleDetailResponse,
} from '@/api/split-rules-api';
import { SplitRuleFormModal } from '@/components/splits/SplitRuleFormModal';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime())
    ? isoDate
    : date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
}

/**
 * Split Rule Details screen matching Figma "Salary Rules - Details" and its
 * `Edit / Pause (or Resume / Activate) / Delete` Actions menu.
 */
export function SplitRuleDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState<SplitRuleDetailResponse | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await getSplitRuleDetail(id);
      setData(response);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load split rule.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleStatusAction() {
    if (!data) {
      return;
    }

    setMenuOpen(false);
    setErrorMessage(null);
    setIsMutating(true);
    try {
      if (data.rule.status === 'active') {
        await pauseSplitRule(data.rule.id);
      } else if (data.rule.status === 'paused') {
        await resumeSplitRule(data.rule.id);
      } else {
        await activateSplitRule(data.rule.id);
      }
      await loadDetail();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to update split rule status.',
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDelete() {
    if (!data) {
      return;
    }

    setMenuOpen(false);
    setErrorMessage(null);
    setIsMutating(true);
    try {
      await deleteSplitRule(data.rule.id);
      navigate('/split-rules', { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to delete split rule.',
      );
    } finally {
      setIsMutating(false);
    }
  }

  const rule = data?.rule ?? null;

  const statusActionLabel =
    rule?.status === 'active'
      ? 'Pause'
      : rule?.status === 'paused'
        ? 'Resume'
        : 'Activate';

  return (
    <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] sm:items-center sm:p-6">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-[#F7F7F7] px-5 pb-8 pt-6 sm:min-h-[780px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:bg-white sm:shadow-sm">
        <header className="relative flex min-h-10 items-center justify-center">
          <button
            type="button"
            onClick={() => navigate('/split-rules')}
            aria-label="Back to Split Rules"
            className="absolute left-0 inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="size-4" />
          </button>

          <h1 className="text-[20px] font-semibold leading-[28px] text-slate-900">
            Details
          </h1>

          {rule ? (
            <div className="absolute right-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Rule actions"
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
                    disabled={isMutating}
                    onClick={() => void handleStatusAction()}
                    className="block w-full px-4 py-2 text-left text-[14px] font-medium text-slate-800 hover:bg-slate-50"
                  >
                    {statusActionLabel}
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => void handleDelete()}
                    className="block w-full px-4 py-2 text-left text-[14px] font-medium text-[#F04438] hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </header>

        <div className="mt-6 flex-1 space-y-5">
          {isLoading ? (
            <p className="py-12 text-center text-[14px] text-slate-500">
              Loading split rule details...
            </p>
          ) : errorMessage && !rule ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : rule ? (
            <>
              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
                >
                  {errorMessage}
                </div>
              ) : null}

              {rule.nonOperationalReason ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[14px] text-amber-800">
                  {rule.nonOperationalReason}
                </div>
              ) : null}

              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
                <Badge
                  variant="secondary"
                  className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium capitalize text-slate-700"
                >
                  {rule.allocationMethod === 'percentage'
                    ? 'Percentage'
                    : 'Fixed Amount'}
                </Badge>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <span className="text-2xl font-bold tracking-tight text-slate-900">
                    {formatSplitRuleValue(rule)}
                  </span>

                  <Badge
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize shadow-none',
                      rule.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-50'
                        : rule.status === 'paused'
                          ? 'bg-amber-50 text-amber-700 hover:bg-amber-50'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-100',
                    )}
                  >
                    {rule.status}
                  </Badge>
                </div>

                <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-[14px]">
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-400">Rule Name</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {rule.name}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-400">Destination</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {rule.destinationType === 'wallet'
                        ? 'Wallet'
                        : 'Beneficiary Account'}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-400">Condition / Recipient</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {rule.destination?.name ?? '—'} (Priority {rule.priority})
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-400">Method</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {formatSplitRuleValue(rule)}
                    </dd>
                  </div>
                </dl>
              </div>

              <section className="space-y-2.5">
                <h2 className="text-[14px] font-bold text-slate-900">
                  Rule Execution History
                </h2>

                {data && data.executionHistory.length > 0 ? (
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                    {data.executionHistory.map((item) => {
                      const skipped = item.status.includes('skipped');
                      return (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 px-4 py-3 text-[14px]"
                        >
                          <div className="flex items-start gap-2.5">
                            {skipped ? (
                              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                            ) : (
                              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                            )}
                            <div>
                              <p className="font-semibold capitalize text-slate-900">
                                {item.status.replace(/_/g, ' ')}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {formatShortDate(item.createdAt)}
                              </p>
                              {item.failureReason ? (
                                <p className="mt-0.5 text-[11px] text-amber-700">
                                  {item.failureReason}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          <span className="shrink-0 font-bold text-slate-900">
                            {formatMinorNaira(
                              skipped
                                ? item.requestedAmountMinor
                                : item.executedAmountMinor,
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-center text-[14px] text-slate-400">
                    No executions recorded for this rule yet.
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </main>

      {rule ? (
        <SplitRuleFormModal
          open={editOpen}
          initialRule={rule}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            void loadDetail();
          }}
        />
      ) : null}
    </div>
  );
}
