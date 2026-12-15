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

const SLICE_HEX_COLORS = [
  '#33A7F5',
  '#14B8A6',
  '#111827',
  '#0E5A7A',
  '#1E3A8A',
  '#6366F1',
];

const STRIPE_OVERLAY =
  'repeating-linear-gradient(-45deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 4px, transparent 4px, transparent 8px)';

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
 * Matches Figma mobile "Allocation Progress" summary card with icy blue tint,
 * diagonal-striped multi-segment bar, legend, 2x2 white metric cards, and Run Now CTA.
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
    colorHex: SLICE_HEX_COLORS[index % SLICE_HEX_COLORS.length] ?? '#33A7F5',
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
    <section className="rounded-3xl border border-[#DCEBF7] bg-gradient-to-br from-[#EDF6FD] via-[#F7FBFF] to-[#E9F4FD] p-4 shadow-xs">
      <div className="flex items-center justify-between text-[13px]">
        <span className="font-semibold text-slate-900">
          Allocation Progress
        </span>
        <span className="font-semibold text-slate-800">
          {clampedTotalPercent}% of Salary
        </span>
      </div>

      {/* Striped multi-color allocation progress bar */}
      <div className="mt-2.5 flex h-4 w-full overflow-hidden rounded-lg bg-[#E4E7EC]">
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

      {/* Legend */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
        {segments.slice(0, 4).map((segment) => (
          <span key={segment.id} className="inline-flex items-center gap-1.5">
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

      {/* 2x2 White Mini-Cards Grid matching Figma Mobile Split Rules */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-3">
          <p className="text-[10px] text-slate-500">Monthly Salary Baseline</p>
          <p className="mt-1 text-[14px] font-bold text-slate-900 tabular-nums">
            {formatMinorNaira(salaryReceivedMinor)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EAECF0] bg-white p-3">
          <p className="text-[10px] text-slate-500">Spend Account Remainder</p>
          <p className="mt-1 text-[14px] font-bold text-[#12B76A] tabular-nums">
            {formatMinorNaira(salaryRemainingMinor)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EAECF0] bg-white p-3">
          <p className="text-[10px] text-slate-500">Total Allocated</p>
          <p className="mt-1 text-[14px] font-bold text-slate-900 tabular-nums">
            {formatMinorNaira(totalAllocatedMinor)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EAECF0] bg-white p-3">
          <p className="text-[10px] text-slate-500">Total Unallocated</p>
          <p className="mt-1 text-[14px] font-bold text-slate-900 tabular-nums">
            {formatMinorNaira(salaryRemainingMinor)}
          </p>
        </div>
      </div>

      {eligibleToRunNow ? (
        <Button
          type="button"
          size="sm"
          onClick={onRunNowClick}
          className={cn(
            'mt-3 h-9 w-full gap-1.5 rounded-xl bg-[#33A7F5] text-[13px] font-semibold text-white shadow-none hover:bg-[#2396e3]',
          )}
        >
          <Play className="size-3.5 fill-current" />
          Run Manual Split Now
        </Button>
      ) : null}
    </section>
  );
}
