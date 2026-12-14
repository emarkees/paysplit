import type { DashboardSummaryData } from '@/api/dashboard-api';
import { formatMinorNaira } from '@/api/dashboard-api';

export type CashFlowRange = 'month' | '30d' | '6m';

interface CashFlowChartCardProps {
  salaryReceivedMinor: string;
  recentSplits: DashboardSummaryData['recentSplits'];
  range: CashFlowRange;
  onRangeChange: (nextRange: CashFlowRange) => void;
}

interface MonthBucket {
  label: string;
  walletsMinor: bigint;
  beneficiariesMinor: bigint;
}

function buildChartBuckets(
  splits: DashboardSummaryData['recentSplits'],
): MonthBucket[] {
  const now = new Date();
  const buckets: MonthBucket[] = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const label = date.toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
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

    buckets.push({ label, walletsMinor, beneficiariesMinor });
  }

  return buckets;
}

/**
 * Displays the Figma "Salary Allocation & Split Cash Flow" bar comparison card
 * comparing internal Wallet allocations (blue) against Beneficiary payouts (dark).
 */
export function CashFlowChartCard({
  salaryReceivedMinor,
  recentSplits,
  range,
  onRangeChange,
}: CashFlowChartCardProps) {
  const buckets = buildChartBuckets(recentSplits);

  const maxMinor = buckets.reduce((max, item) => {
    const candidate =
      item.walletsMinor > item.beneficiariesMinor
        ? item.walletsMinor
        : item.beneficiariesMinor;
    return candidate > max ? candidate : max;
  }, 0n);

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Salary Allocation &amp; Split Cash Flow
          </h2>
          <p className="mt-1 text-lg font-bold tracking-tight text-slate-900">
            {formatMinorNaira(salaryReceivedMinor)}
          </p>
          <div className="mt-1.5 flex items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#33A7F5]" />
              Wallets
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-slate-900" />
              Recipient/Beneficiaries
            </span>
          </div>
        </div>

        <select
          aria-label="Cash flow period"
          value={range}
          onChange={(event) =>
            onRangeChange(event.target.value as CashFlowRange)
          }
          className="h-8 rounded-full border border-slate-200 bg-slate-50 px-3 text-[11px] font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
        >
          <option value="month">This Month</option>
          <option value="30d">Last 30 Days</option>
          <option value="6m">Last 6 Months</option>
        </select>
      </div>

      <div className="mt-6">
        <div className="relative grid h-36 grid-cols-6 items-center gap-2 border-b border-dashed border-slate-200 pb-2">
          {buckets.map((bucket) => {
            const walletPercent =
              maxMinor > 0n
                ? Math.max(
                    bucket.walletsMinor > 0n ? 12 : 4,
                    Math.round(
                      (Number(bucket.walletsMinor) / Number(maxMinor)) * 100,
                    ),
                  )
                : 6;
            const beneficiaryPercent =
              maxMinor > 0n
                ? Math.max(
                    bucket.beneficiariesMinor > 0n ? 12 : 4,
                    Math.round(
                      (Number(bucket.beneficiariesMinor) / Number(maxMinor)) *
                        100,
                    ),
                  )
                : 6;

            return (
              <div
                key={bucket.label}
                className="flex h-full flex-col items-center justify-end gap-1"
              >
                <div className="flex h-28 w-full items-end justify-center gap-1">
                  <div
                    style={{ height: `${walletPercent}%` }}
                    title={`Wallets: ${formatMinorNaira(bucket.walletsMinor)}`}
                    className="w-2.5 rounded-t-full bg-[#33A7F5] transition-all"
                  />
                  <div
                    style={{ height: `${beneficiaryPercent}%` }}
                    title={`Beneficiaries: ${formatMinorNaira(bucket.beneficiariesMinor)}`}
                    className="w-2.5 rounded-t-full bg-slate-900 transition-all"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-2 grid grid-cols-6 gap-2 text-center text-[10px] font-medium text-slate-500">
          {buckets.map((bucket) => (
            <span key={bucket.label}>{bucket.label}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
