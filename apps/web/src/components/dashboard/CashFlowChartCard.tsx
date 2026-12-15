import { useState } from 'react';
import type { DashboardSummaryData } from '@/api/dashboard-api';
import { formatMinorNaira } from '@/api/dashboard-api';
import { cn } from '@/lib/utils';

export type CashFlowRange = 'month' | '30d' | '6m';

interface CashFlowChartCardProps {
  salaryReceivedMinor: string;
  recentSplits: DashboardSummaryData['recentSplits'];
  range: CashFlowRange;
  onRangeChange: (nextRange: CashFlowRange) => void;
  /** Desktop layout uses the Figma diverging chart (`Wallets` upward, `Beneficiaries` downward). */
  desktopDiverging?: boolean;
}

interface MonthBucket {
  label: string;
  fullLabel: string;
  walletsMinor: bigint;
  beneficiariesMinor: bigint;
}

function buildChartBuckets(
  splits: DashboardSummaryData['recentSplits'],
  bucketCount: number,
): MonthBucket[] {
  const now = new Date();
  const buckets: MonthBucket[] = [];

  for (let offset = bucketCount - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const label = date.toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
    });
    const fullLabel = date.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    let walletsMinor = 0n;
    let beneficiariesMinor = 0n;

    for (const split of splits) {
      if (split.createdAt.slice(0, 7) === key) {
        walletsMinor += BigInt(split.allocatedToWalletsMinor || '0');
        beneficiariesMinor += BigInt(
          split.transferredToBeneficiariesMinor || '0',
        );
      }
    }

    buckets.push({ label, fullLabel, walletsMinor, beneficiariesMinor });
  }

  return buckets;
}

/**
 * Displays the Figma "Salary Allocation & Split Cash Flow" chart comparing
 * internal Wallet allocations (`#33A7F5`) against Beneficiary payouts (`#111827`).
 */
export function CashFlowChartCard({
  salaryReceivedMinor,
  recentSplits,
  range,
  onRangeChange,
  desktopDiverging = false,
}: CashFlowChartCardProps) {
  const colCount = desktopDiverging ? 8 : 6;
  const buckets = buildChartBuckets(recentSplits, colCount);
  const [selectedIndex, setSelectedIndex] = useState<number>(() =>
    Math.max(0, buckets.length - 1),
  );

  const maxMinor = buckets.reduce((max, item) => {
    const candidate =
      item.walletsMinor > item.beneficiariesMinor
        ? item.walletsMinor
        : item.beneficiariesMinor;
    return candidate > max ? candidate : max;
  }, 0n);

  const clampedIndex = Math.min(selectedIndex, Math.max(0, buckets.length - 1));
  const activeBucket = buckets[clampedIndex];

  return (
    <section
      className={cn(
        'flex h-full flex-col justify-between border bg-white p-5 shadow-xs',
        desktopDiverging
          ? 'rounded-[20px] border-[#EAECF0]'
          : 'rounded-3xl border-slate-200/80',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            className={cn(
              'text-slate-700',
              desktopDiverging
                ? 'text-[15px] font-medium'
                : 'text-[14px] font-bold text-slate-900',
            )}
          >
            Salary Allocation &amp; Split Cash Flow
          </h2>
          <div className="mt-1 flex items-baseline gap-2.5">
            <p
              className={cn(
                'font-bold tracking-tight text-slate-900',
                desktopDiverging ? 'text-[28px]' : 'text-xl',
              )}
            >
              {formatMinorNaira(salaryReceivedMinor)}
            </p>
            {BigInt(salaryReceivedMinor || '0') > 0n ? (
              <span className="text-[12px] font-medium text-[#12B76A]">
                +100%{' '}
                <span className="font-normal text-slate-400">
                  in selected window
                </span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[12px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#33A7F5]" />
            Wallets
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-slate-900" />
            {desktopDiverging ? 'Beneficiaries' : 'Recipient/Beneficiaries'}
          </span>

          <select
            aria-label="Cash flow period"
            value={range}
            onChange={(event) =>
              onRangeChange(event.target.value as CashFlowRange)
            }
            className="h-8 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
          >
            <option value="month">This Month</option>
            <option value="30d">Last 30 Days</option>
            <option value="6m">Last 6 Months</option>
          </select>
        </div>
      </div>

      {/* Diverging Bar Stage (`Wallets` above dashed baseline, `Beneficiaries` below) */}
      <div className="relative mt-6">
        <div
          className={cn(
            'relative grid gap-2',
            desktopDiverging ? 'h-[220px] grid-cols-8' : 'h-[190px] grid-cols-6',
          )}
        >
          {/* Dashed ₦0 baseline across center */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-300"
          />

          {buckets.map((bucket, index) => {
            const isSelected = index === clampedIndex;
            const walletPct =
              maxMinor > 0n && bucket.walletsMinor > 0n
                ? Math.max(
                  12,
                  Math.round(
                    (Number(bucket.walletsMinor) / Number(maxMinor)) * 92,
                  ),
                )
                : 4;
            const beneficiaryPct =
              maxMinor > 0n && bucket.beneficiariesMinor > 0n
                ? Math.max(
                  12,
                  Math.round(
                    (Number(bucket.beneficiariesMinor) / Number(maxMinor)) * 92,
                  ),
                )
                : 4;
            const barWidthClass = desktopDiverging ? 'w-9' : 'w-6';

            return (
              <button
                key={bucket.label}
                type="button"
                onClick={() => setSelectedIndex(index)}
                aria-label={`${bucket.fullLabel}: Wallets ${formatMinorNaira(bucket.walletsMinor)}, Beneficiaries ${formatMinorNaira(bucket.beneficiariesMinor)}`}
                className="group relative flex h-full cursor-pointer flex-col items-center focus-visible:outline-none"
              >
                {/* Top half: Wallets (#33A7F5) */}
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    style={{ height: `${walletPct}%` }}
                    className={cn(
                      barWidthClass,
                      'rounded-t-[10px] border-t-2 border-[#33A7F5] transition-all',
                      isSelected
                        ? 'bg-gradient-to-b from-[#33A7F5] to-[#5CB9F7]'
                        : 'bg-gradient-to-b from-[#33A7F5]/18 to-transparent group-hover:from-[#33A7F5]/30',
                    )}
                  />
                </div>

                {/* Bottom half: Beneficiaries (#111827) */}
                <div className="flex w-full flex-1 items-start justify-center">
                  <div
                    style={{ height: `${beneficiaryPct}%` }}
                    className={cn(
                      barWidthClass,
                      'rounded-b-[10px] border-b-2 border-slate-900 transition-all',
                      isSelected
                        ? 'bg-[#111827]'
                        : 'bg-gradient-to-t from-slate-900/12 to-transparent group-hover:from-slate-900/20',
                    )}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Month Summary Pill */}
        {activeBucket ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2 text-[12px]">
            <span className="font-medium text-slate-600">
              {activeBucket.fullLabel}
            </span>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                <span className="size-2 rounded-full bg-[#33A7F5]" />+
                {formatMinorNaira(activeBucket.walletsMinor)}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                <span className="size-2 rounded-full bg-slate-900" />-
                {formatMinorNaira(activeBucket.beneficiariesMinor)}
              </span>
            </div>
          </div>
        ) : null}

        <div
          className={cn(
            'mt-2 grid gap-2 text-center text-[10px] font-medium text-slate-400',
            desktopDiverging ? 'grid-cols-8 text-[11px]' : 'grid-cols-6',
          )}
        >
          {buckets.map((bucket, index) => (
            <span
              key={bucket.label}
              className={
                index === clampedIndex ? 'font-semibold text-slate-800' : ''
              }
            >
              {bucket.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
