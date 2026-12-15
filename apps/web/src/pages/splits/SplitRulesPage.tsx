import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  fetchDashboardSummary,
  type DashboardSummaryData,
} from '@/api/dashboard-api';
import {
  formatSplitRuleValue,
  listSplitRulesFiltered,
  type SplitRuleFilter,
  type SplitRuleItem,
} from '@/api/split-rules-api';
import { DestinationSuccessModal } from '@/components/destinations/DestinationSuccessModal';
import { AppBottomNav } from '@/components/layout/AppBottomNav';
import { AllocationProgressCard } from '@/components/splits/AllocationProgressCard';
import { RunNowPreviewModal } from '@/components/splits/RunNowPreviewModal';
import { SplitRuleFormModal } from '@/components/splits/SplitRuleFormModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Primary Split Rules tab (`/split-rules`) matching Figma's Allocation Progress
 * summary, All/Active/Paused filters, `+ Add New Rule` overlay, and Run Now execution.
 */
export function SplitRulesPage() {
  const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [allRules, setAllRules] = useState<SplitRuleItem[]>([]);
  const [visibleRules, setVisibleRules] = useState<SplitRuleItem[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummaryData | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [runNowOpen, setRunNowOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadRulesAndSummary = useCallback(
    async (selectedFilter: SplitRuleFilter) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const [allList, filteredList, dashResult] = await Promise.all([
          listSplitRulesFiltered('all'),
          selectedFilter === 'all'
            ? Promise.resolve(null)
            : listSplitRulesFiltered(selectedFilter),
          fetchDashboardSummary(),
        ]);

        setAllRules(allList);
        setVisibleRules(filteredList ?? allList);
        setDashboard(dashResult);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to load split rules right now.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadRulesAndSummary(filter);
  }, [filter, loadRulesAndSummary]);

  return (
    <div className="flex min-h-screen w-full justify-center bg-slate-100 sm:p-6">
      <div className="flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-hidden bg-slate-50 sm:min-h-[820px] sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-sm">
        <div className="flex flex-1 flex-col">
          <header className="border-b border-slate-200/70 bg-white px-5 pb-4 pt-6">
            <h1 className="text-center text-[20px] font-semibold leading-[28px] text-slate-900">
              Split Rules
            </h1>
          </header>

          <main className="flex flex-1 flex-col gap-5 px-5 py-5">
            <AllocationProgressCard
              rules={allRules}
              salaryReceivedMinor={
                dashboard?.summary.salaryReceivedMinor ?? '0'
              }
              salaryRemainingMinor={
                dashboard?.summary.salaryRemainingMinor ?? '0'
              }
              totalAllocatedMinor={
                dashboard?.summary.totalAllocatedMinor ?? '0'
              }
              eligibleToRunNow={Boolean(dashboard?.eligibleToRunNow)}
              onRunNowClick={() => setRunNowOpen(true)}
            />

            <section className="space-y-3">
              <h2 className="text-[14px] font-bold text-slate-900">Salary Rules</h2>

              <div className="flex items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Filter split rules by status"
                  className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1"
                >
                  {(['all', 'active', 'paused'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={filter === tab}
                      onClick={() => setFilter(tab)}
                      className={cn(
                        'rounded-lg px-2.5 py-1 text-[14px] font-medium capitalize transition-colors',
                        filter === tab
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-500 hover:text-slate-900',
                      )}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                  className="h-9 gap-1 rounded-xl bg-[#33A7F5] px-3 text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                >
                  <Plus className="size-3.5" />
                  Add New Rule
                </Button>
              </div>

              {isLoading ? (
                <p className="py-10 text-center text-[14px] text-slate-500">
                  Loading split rules...
                </p>
              ) : errorMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
                >
                  {errorMessage}
                </div>
              ) : visibleRules.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-[14px] text-slate-500">
                  No {filter === 'all' ? '' : filter} split rules configured
                  yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleRules.map((rule) => (
                    <Link
                      key={rule.id}
                      to={`/split-rules/${rule.id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs transition-colors hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-[14px] font-bold text-slate-900">
                            {rule.name}
                          </p>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            P{rule.priority}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {rule.destination?.name ?? 'Destination'} •{' '}
                          {rule.destinationType === 'wallet'
                            ? 'Wallet'
                            : 'Bank Account'}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right">
                          <Badge
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-medium shadow-none',
                              rule.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-50'
                                : rule.status === 'paused'
                                  ? 'bg-amber-50 text-amber-700 hover:bg-amber-50'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-100',
                            )}
                          >
                            {rule.allocationMethod === 'fixed'
                              ? `Fixed • ${formatSplitRuleValue(rule)}`
                              : `Pct • ${formatSplitRuleValue(rule)}`}
                          </Badge>
                        </div>
                        <ChevronRight className="size-4 text-slate-400" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </main>
        </div>

        <AppBottomNav />
      </div>

      <SplitRuleFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          setSuccessOpen(true);
          void loadRulesAndSummary(filter);
        }}
      />

      <RunNowPreviewModal
        open={runNowOpen}
        onClose={() => setRunNowOpen(false)}
        onExecuted={() => {
          void loadRulesAndSummary(filter);
        }}
      />

      <DestinationSuccessModal
        open={successOpen}
        title="Split Rule Created"
        description="Your split rule has been created successfully!"
        onClose={() => setSuccessOpen(false)}
      />
    </div>
  );
}
