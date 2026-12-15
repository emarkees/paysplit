import { Play } from 'lucide-react';
import { formatMinorNaira } from '@/api/dashboard-api';
import type { SplitRuleItem } from '@/api/split-rules-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AllocationProgressCardProps {
  rules: SplitRuleItem[];
  salaryReceivedMinor: string;
  salaryRemainingMinor: string;
  totalAllocatedMinor: string;
  eligibleToRunNow: boolean;
  onRunNowClick: () => void;
}

const SLICE_COLORS = [
  'bg-[#33A7F5]',
  'bg-blue-700',
  'bg-sky-400',
  'bg-slate-900',
  'bg-indigo-500',
];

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

/**
 * Matches Figma's "Allocation Progress" summary card with a multi-segment rule
 * breakdown bar, legend, 2x2 balance grid, and optional manual Run Now action.
 */
export function AllocationProgressCard({
  rules,
  salaryReceivedMinor,
  salaryRemainingMinor,
  totalAllocatedMinor,
  eligibleToRunNow,
  onRunNowClick,
}: AllocationProgressCardProps) {
  const activeRules = rules.filter((item) => item.status === 'active');
  const salaryBase = BigInt(salaryReceivedMinor || '0');

  const segments = activeRules.map((rule, index) => ({
    id: rule.id,
    name: rule.name,
    percent: computeRuleSharePercent(rule, salaryBase),
    colorClass: SLICE_COLORS[index % SLICE_COLORS.length] ?? 'bg-[#33A7F5]',
  }));

  const rawAllocatedPercent = segments.reduce(
    (sum, item) => sum + item.percent,
    0,
  );
  const clampedTotalPercent = Math.min(100, Math.round(rawAllocatedPercent));

  // Scale slice widths proportionally if rules exceed 100% of salary.
  const scaleFactor =
    rawAllocatedPercent > 100 ? 100 / rawAllocatedPercent : 1;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between text-[14px]">
        <span className="font-semibold text-slate-900">
          Allocation Progress
        </span>
        <span className="font-semibold text-slate-600">
          {clampedTotalPercent}% of Salary
        </span>
      </div>

      {/* Multi-color allocation progress bar */}
      <div className="mt-2.5 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200">
        {segments.map((segment) =>
          segment.percent > 0 ? (
            <div
              key={segment.id}
              style={{ width: `${segment.percent * scaleFactor}%` }}
              title={`${segment.name}: ${segment.percent.toFixed(1)}%`}
              className={cn('h-full transition-all', segment.colorClass)}
            />
          ) : null,
        )}
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[10px] text-slate-600">
        {segments.slice(0, 4).map((segment) => (
          <span key={segment.id} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', segment.colorClass)} />
            {segment.name}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-slate-300" />
          Spent Balance
        </span>
      </div>

      {/* 2x2 Financial Summary Grid */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
          <p className="text-[10px] text-slate-500">Main Account Balance</p>
          <p className="mt-1 text-[14px] font-bold text-slate-900">
            {formatMinorNaira(salaryReceivedMinor)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
          <p className="text-[10px] text-slate-500">Spend Account Remainder</p>
          <p className="mt-1 text-[14px] font-bold text-emerald-600">
            {formatMinorNaira(salaryRemainingMinor)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
          <p className="text-[10px] text-slate-500">Total Allocated</p>
          <p className="mt-1 text-[14px] font-bold text-slate-900">
            {formatMinorNaira(totalAllocatedMinor)}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
          <p className="text-[10px] text-slate-500">Manual Split</p>
          <Button
            type="button"
            size="sm"
            onClick={onRunNowClick}
            disabled={!eligibleToRunNow}
            className="mt-1 h-7 w-full gap-1 rounded-lg bg-[#33A7F5] px-2 text-[11px] font-semibold text-white shadow-none hover:bg-[#2396e3] disabled:bg-slate-200 disabled:text-slate-500"
          >
            <Play className="size-3 fill-current" />
            Run Now
          </Button>
        </div>
      </div>
    </section>
  );
}
