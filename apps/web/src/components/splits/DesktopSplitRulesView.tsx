import { useMemo, useState } from 'react';
import {
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  formatMinorNaira,
  type DashboardSummaryData,
} from '@/api/dashboard-api';
import {
  formatSplitRuleValue,
  type SplitRuleFilter,
  type SplitRuleItem,
} from '@/api/split-rules-api';
import { formatLedgerDateTime } from '@/components/history/transaction-formatters';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const SEGMENT_HEX_COLORS = [
  '#33A7F5',
  '#14B8A6',
  '#111827',
  '#0E5A7A',
  '#1E3A8A',
  '#6366F1',
];

const STRIPE_OVERLAY =
  'repeating-linear-gradient(-45deg, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 4px, transparent 4px, transparent 8px)';

interface DesktopSplitRulesViewProps {
  allRules: SplitRuleItem[];
  visibleRules: SplitRuleItem[];
  dashboard: DashboardSummaryData | null;
  filter: 'all' | 'active' | 'paused';
  onFilterChange: (nextFilter: Extract<SplitRuleFilter, 'all' | 'active' | 'paused'>) => void;
  isLoading: boolean;
  errorMessage: string | null;
  mutatingRuleId: string | null;
  hasUnreadNotifications: boolean;
  onAddNewRule: () => void;
  onRunNowClick: () => void;
  onEditRule: (rule: SplitRuleItem) => void;
  onToggleRuleStatus: (rule: SplitRuleItem) => void;
  onDeleteRule: (rule: SplitRuleItem) => void;
}

function computeRuleSharePercent(
  rule: SplitRuleItem,
  salaryBaseMinor: bigint,
): number {
  if (rule.allocationMethod === 'percentage' && rule.percentageBps !== null) {
    return Math.max(0, rule.percentageBps / 100);
  }
  if (rule.fixedAmountMinor && salaryBaseMinor > 0n) {
    return (
      Number((BigInt(rule.fixedAmountMinor) * 10000n) / salaryBaseMinor) / 100
    );
  }
  return 0;
}

function computeMonthlyAllocatedMinor(
  rule: SplitRuleItem,
  salaryBaseMinor: bigint,
): bigint {
  if (rule.allocationMethod === 'fixed' && rule.fixedAmountMinor) {
    return BigInt(rule.fixedAmountMinor);
  }
  if (
    rule.allocationMethod === 'percentage' &&
    rule.percentageBps !== null &&
    salaryBaseMinor > 0n
  ) {
    return (salaryBaseMinor * BigInt(rule.percentageBps)) / 10000n;
  }
  return 0n;
}

/**
 * Desktop (`md+`) Split Rules workspace matching Figma `Web App design -> User Flow -> Split Rules`
 * (`node-id=6170-43030`) with summary allocation progress bar and `All Salary Rules` table.
 */
export function DesktopSplitRulesView({
  allRules,
  visibleRules,
  dashboard,
  filter,
  onFilterChange,
  isLoading,
  errorMessage,
  mutatingRuleId,
  hasUnreadNotifications,
  onAddNewRule,
  onRunNowClick,
  onEditRule,
  onToggleRuleStatus,
  onDeleteRule,
}: DesktopSplitRulesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const salaryReceivedMinor = dashboard?.summary.salaryReceivedMinor ?? '0';
  const salaryRemainingMinor = dashboard?.summary.salaryRemainingMinor ?? '0';
  const totalAllocatedMinor = dashboard?.summary.totalAllocatedMinor ?? '0';
  const salaryBaseMinor = BigInt(salaryReceivedMinor);

  const activeRules = useMemo(
    () => allRules.filter((rule) => rule.status === 'active'),
    [allRules],
  );

  const segments = useMemo(
    () =>
      activeRules.map((rule, index) => ({
        id: rule.id,
        name: rule.name,
        percent: computeRuleSharePercent(rule, salaryBaseMinor),
        colorHex:
          SEGMENT_HEX_COLORS[index % SEGMENT_HEX_COLORS.length] ?? '#33A7F5',
      })),
    [activeRules, salaryBaseMinor],
  );

  const rawPercent = segments.reduce((sum, item) => sum + item.percent, 0);
  const clampedPercent = Math.min(100, Math.round(rawPercent));
  const scaleFactor = rawPercent > 100 ? 100 / rawPercent : 1;

  const filteredRules = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return visibleRules;
    }
    return visibleRules.filter((rule) => {
      const target = `${rule.name} ${rule.destination?.name ?? ''}`.toLowerCase();
      return target.includes(query);
    });
  }, [searchQuery, visibleRules]);

  const allSelected =
    filteredRules.length > 0 &&
    filteredRules.every((rule) => selectedIds.includes(rule.id));

  function handleToggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredRules.map((rule) => rule.id));
    }
  }

  function handleToggleRow(ruleId: string) {
    setSelectedIds((prev) =>
      prev.includes(ruleId)
        ? prev.filter((item) => item !== ruleId)
        : [...prev, ruleId],
    );
  }

  return (
    <div className="hidden min-h-screen bg-[#FBFDFF] md:block">
      <WebTopNav
        activeTab="splits"
        hasUnreadNotifications={hasUnreadNotifications}
      />

      <main className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-6 lg:px-9">
        {/* Page Header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-semibold leading-tight text-slate-900">
              Split Rules
            </h1>
            <nav
              aria-label="Breadcrumb"
              className="mt-1 flex items-center gap-1.5 text-[13px]"
            >
              <Link to="/dashboard" className="text-[#33A7F5] hover:underline">
                Dashboard
              </Link>
              <span className="text-slate-400">/</span>
              <span className="text-slate-400">Split Rules</span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {dashboard?.eligibleToRunNow ? (
              <Button
                type="button"
                variant="outline"
                onClick={onRunNowClick}
                className="h-10 gap-1.5 rounded-[10px] border-[#DCEBF7] bg-sky-50/70 px-4 text-[14px] font-semibold text-[#33A7F5] shadow-none hover:bg-sky-100"
              >
                <Play className="size-3.5 fill-current" />
                Run Now
              </Button>
            ) : null}

            <Button
              type="button"
              onClick={onAddNewRule}
              className="h-10 gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
            >
              <Plus className="size-4" />
              Add New Rule
            </Button>
          </div>
        </div>

        {/* Outer Container Card */}
        <div className="space-y-4 rounded-[32px] border border-[#E4E4E4] bg-white p-4 pb-5">
          {/* Summary Allocation Card */}
          <section className="rounded-[20px] border border-[#DCEBF7] bg-gradient-to-br from-[#EDF6FD] via-[#F7FBFF] to-[#E9F4FD] p-5">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div>
                <p className="text-[12px] font-medium text-slate-500">
                  Monthly Salary Baseline
                </p>
                <p className="mt-1 text-[26px] font-bold tracking-tight text-slate-900 tabular-nums">
                  {formatMinorNaira(salaryReceivedMinor)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-8">
                <div>
                  <p className="text-[12px] font-medium text-slate-500">
                    Total Allocated
                  </p>
                  <p className="mt-1 text-[18px] font-bold text-slate-900 tabular-nums">
                    {formatMinorNaira(totalAllocatedMinor)}
                  </p>
                </div>

                <div>
                  <p className="text-[12px] font-medium text-slate-500">
                    Spend Account Remainder
                  </p>
                  <p className="mt-1 text-[18px] font-bold text-[#12B76A] tabular-nums">
                    {formatMinorNaira(salaryRemainingMinor)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between text-[12px]">
              <span className="text-slate-600">
                Allocation Progress:{' '}
                <strong className="font-semibold text-slate-900">
                  {clampedPercent}% of Salary
                </strong>
              </span>
              <span className="font-medium text-slate-500 tabular-nums">
                {formatMinorNaira(salaryRemainingMinor)} unallocated
              </span>
            </div>

            <div className="mt-2 flex h-5 w-full overflow-hidden rounded-[8px] bg-[#E4E7EC]">
              {segments.map((segment) =>
                segment.percent > 0 ? (
                  <div
                    key={segment.id}
                    style={{
                      width: `${segment.percent * scaleFactor}%`,
                      backgroundColor: segment.colorHex,
                      backgroundImage: STRIPE_OVERLAY,
                    }}
                    title={`${segment.name}: ${segment.percent.toFixed(1)}%`}
                    className="h-full transition-all"
                  />
                ) : null,
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-slate-600">
              {segments.slice(0, 6).map((segment) => (
                <span
                  key={segment.id}
                  className="inline-flex items-center gap-1.5"
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: segment.colorHex }}
                  />
                  <span>{segment.name}</span>
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-slate-300" />
                <span>Spend Balance</span>
              </span>
            </div>
          </section>

          {/* Rules Table Card */}
          <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-slate-900">
                All Salary Rules
              </h2>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    type="search"
                    aria-label="Search split rules"
                    placeholder="Search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    className="h-9 rounded-[10px] border-[#E4E4E4] bg-white pl-8 text-[13px] placeholder:text-slate-400"
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Filter split rules by status"
                  className="inline-flex items-center rounded-[10px] border border-[#EAECF0] bg-[#F9FAFB] p-1"
                >
                  {(['all', 'active', 'paused'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={filter === tab}
                      onClick={() => onFilterChange(tab)}
                      className={cn(
                        'rounded-[7px] px-3 py-1 text-[12px] capitalize transition-colors',
                        filter === tab
                          ? 'bg-white font-medium text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900',
                      )}
                    >
                      {tab}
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

            <div className="mt-4 overflow-x-auto">
              {isLoading ? (
                <p className="py-12 text-center text-[14px] text-slate-500">
                  Loading split rules...
                </p>
              ) : filteredRules.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-12 text-center">
                  <p className="text-[14px] font-medium text-slate-600">
                    No {filter === 'all' ? '' : filter} split rules found.
                  </p>
                  <p className="mt-1 text-[12px] text-slate-400">
                    Create a rule to automate salary distributions on every
                    payday.
                  </p>
                </div>
              ) : (
                <table className="w-full min-w-[780px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#EAECF0] bg-[#FCFCFD] text-[12px] font-medium text-slate-400">
                      <th className="w-10 px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all visible split rules"
                          checked={allSelected}
                          onChange={handleToggleSelectAll}
                          className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                        />
                      </th>
                      <th className="px-3 py-3 font-medium">Rule Name</th>
                      <th className="px-3 py-3 font-medium">Destination</th>
                      <th className="px-3 py-3 font-medium">Method</th>
                      <th className="px-3 py-3 font-medium">Date Created</th>
                      <th className="px-3 py-3 font-medium">
                        Allocated This Month
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F4F7]">
                    {filteredRules.map((rule) => {
                      const isMutating = mutatingRuleId === rule.id;
                      const monthlyAmount = computeMonthlyAllocatedMinor(
                        rule,
                        salaryBaseMinor,
                      );
                      const isPausedOrDraft = rule.status !== 'active';

                      return (
                        <tr
                          key={rule.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-3 py-3.5">
                            <input
                              type="checkbox"
                              aria-label={`Select ${rule.name}`}
                              checked={selectedIds.includes(rule.id)}
                              onChange={() => handleToggleRow(rule.id)}
                              className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                            />
                          </td>

                          <td className="px-3 py-3.5">
                            <div className="flex items-center gap-2">
                              <Link
                                to={`/split-rules/${rule.id}`}
                                className="font-medium text-slate-900 hover:text-[#33A7F5]"
                              >
                                {rule.name}
                              </Link>
                              {isPausedOrDraft ? (
                                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium capitalize text-amber-700">
                                  {rule.status}
                                </span>
                              ) : null}
                            </div>
                          </td>

                          <td className="px-3 py-3.5 text-slate-600">
                            {rule.destination?.name ?? 'Destination'}{' '}
                            <span className="text-slate-400">
                              (
                              {rule.destinationType === 'wallet'
                                ? 'wallet'
                                : 'beneficiary'}
                              )
                            </span>
                          </td>

                          <td className="px-3 py-3.5 font-medium text-slate-800 tabular-nums">
                            {formatSplitRuleValue(rule)}
                          </td>

                          <td className="px-3 py-3.5 text-slate-500">
                            {formatLedgerDateTime(rule.createdAt)}
                          </td>

                          <td className="px-3 py-3.5 font-semibold text-slate-900 tabular-nums">
                            {monthlyAmount > 0n
                              ? formatMinorNaira(monthlyAmount)
                              : '₦0'}
                          </td>

                          <td className="px-3 py-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => onToggleRuleStatus(rule)}
                                title={
                                  rule.status === 'active'
                                    ? 'Pause rule'
                                    : rule.status === 'paused'
                                      ? 'Resume rule'
                                      : 'Activate rule'
                                }
                                aria-label={
                                  rule.status === 'active'
                                    ? `Pause ${rule.name}`
                                    : `Resume ${rule.name}`
                                }
                                className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
                              >
                                {rule.status === 'active' ? (
                                  <Pause className="size-3.5" />
                                ) : (
                                  <Play className="size-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => onEditRule(rule)}
                                title="Edit rule"
                                aria-label={`Edit ${rule.name}`}
                                className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
                              >
                                <Pencil className="size-3.5" />
                              </button>

                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => onDeleteRule(rule)}
                                title="Delete rule"
                                aria-label={`Delete ${rule.name}`}
                                className="inline-flex size-8 items-center justify-center rounded-lg text-[#F04438] transition-colors hover:bg-red-50 disabled:opacity-40"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#F2F4F7] pt-3 text-[12px] text-slate-400">
              <span>
                Showing {filteredRules.length} of {allRules.length} activity
                entries
              </span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
