import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';

interface SalaryPartitionCardProps {
  walletsTotalMinor: bigint;
  beneficiariesTotalMinor: bigint;
  remainderMinor: bigint;
  salaryReceivedMinor: bigint;
  /** Desktop dashboard places the card header inside the white bordered container. */
  headerInsideCard?: boolean;
  /** Optional custom action link label (`See rules`, `Edit rule`). */
  headerActionLabel?: string;
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number,
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeClockwiseArc(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number,
): string {
  const start = polarToCartesian(cx, cy, radius, startDeg);
  const end = polarToCartesian(cx, cy, radius, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Displays the Figma "Salary Partition" card with header above the white card,
 * open-bottom horseshoe gauge (`#33A7F5` Wallets arc + `#111827` Beneficiaries arc),
 * inner dashed remainder circle, and vertical bar footer links.
 */
export function SalaryPartitionCard({
  walletsTotalMinor,
  beneficiariesTotalMinor,
  remainderMinor,
  salaryReceivedMinor,
  headerInsideCard = false,
  headerActionLabel,
}: SalaryPartitionCardProps) {
  const denominator =
    salaryReceivedMinor > 0n
      ? salaryReceivedMinor
      : walletsTotalMinor + beneficiariesTotalMinor + remainderMinor;

  const hasFunds = denominator > 0n;

  const leftPercent =
    hasFunds && remainderMinor >= 0n
      ? Math.round((Number(remainderMinor) / Number(denominator)) * 100)
      : 0;

  const allocatedTotal = walletsTotalMinor + beneficiariesTotalMinor;
  const walletProgress =
    walletsTotalMinor > 0n && allocatedTotal > 0n
      ? Math.max(
        0.3,
        Math.min(1, Number(walletsTotalMinor) / Number(allocatedTotal) * 1.4),
      )
      : 0;
  const beneficiaryProgress =
    beneficiariesTotalMinor > 0n && allocatedTotal > 0n
      ? Math.max(
        0.3,
        Math.min(
          1,
          Number(beneficiariesTotalMinor) / Number(allocatedTotal) * 1.4,
        ),
      )
      : 0;

  const cx = 100;
  const cy = 96;
  const gaugeRadius = 74;
  const innerDashRadius = 59;

  // Left half sweeps bottom-left (138deg) clockwise toward top-center (263deg).
  const leftStart = 138;
  const leftEnd = 263;
  const leftActiveEnd = leftStart + (leftEnd - leftStart) * walletProgress;

  // Right half sweeps top-center (277deg) clockwise toward bottom-right (402deg).
  const rightStart = 277;
  const rightEnd = 402;
  const rightActiveEnd = rightStart + (rightEnd - rightStart) * beneficiaryProgress;

  const headerRow = (
    <div className="flex items-center justify-between px-0.5">
      <h2 className="text-[14px] font-semibold text-slate-900 md:text-[15px]">
        Salary Partition
      </h2>
      <Link
        to="/split-rules"
        className="inline-flex items-center gap-0.5 text-[14px] font-medium text-[#33A7F5] hover:underline"
      >
        <span>
          {headerActionLabel ?? (headerInsideCard ? 'See rules' : 'See Rules')}
        </span>
        <ChevronRight className="size-3.5" />
      </Link>
    </div>
  );

  return (
    <section className={headerInsideCard ? 'h-full' : 'space-y-2.5'}>
      {!headerInsideCard ? headerRow : null}

      <div
        className={
          headerInsideCard
            ? 'flex h-full flex-col justify-between rounded-[20px] border border-[#EAECF0] bg-white p-5 shadow-xs'
            : 'rounded-3xl border border-slate-200/80 bg-white px-5 pb-5 pt-4 shadow-xs'
        }
      >
        {headerInsideCard ? headerRow : null}
        <div className="flex flex-col items-center">
          <div className="relative flex h-[176px] w-[200px] items-center justify-center">
            <svg className="size-full" viewBox="0 0 200 180" aria-hidden="true">
              {/* Inner dashed ring framing Spend Account Remainder */}
              <circle
                cx={cx}
                cy={cy}
                r={innerDashRadius}
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />

              {/* Subtle base horseshoe tracks */}
              <path
                d={describeClockwiseArc(cx, cy, gaugeRadius, leftStart, leftEnd)}
                fill="none"
                stroke="#D6EDFD"
                strokeWidth="11"
                strokeLinecap="round"
              />
              <path
                d={describeClockwiseArc(cx, cy, gaugeRadius, rightStart, rightEnd)}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="11"
                strokeLinecap="round"
              />

              {/* Active Wallets arc (#33A7F5) */}
              {walletProgress > 0 ? (
                <path
                  d={describeClockwiseArc(
                    cx,
                    cy,
                    gaugeRadius,
                    leftStart,
                    leftActiveEnd,
                  )}
                  fill="none"
                  stroke="#33A7F5"
                  strokeWidth="11"
                  strokeLinecap="round"
                />
              ) : null}

              {/* Active Beneficiaries arc (#111827) */}
              {beneficiaryProgress > 0 ? (
                <path
                  d={describeClockwiseArc(
                    cx,
                    cy,
                    gaugeRadius,
                    rightStart,
                    rightActiveEnd,
                  )}
                  fill="none"
                  stroke="#111827"
                  strokeWidth="11"
                  strokeLinecap="round"
                />
              ) : null}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pt-1 text-center">
              <span className="max-w-[92px] text-[10px] font-medium leading-tight text-slate-700">
                {headerInsideCard ? 'Salary Remaining' : 'Spend Account Remainder'}
              </span>
              <span className="mt-1 text-[20px] font-bold tracking-tight text-slate-950">
                {formatMinorNaira(remainderMinor)}
              </span>
              <span
                className={
                  headerInsideCard
                    ? 'mt-0.5 text-[11px] font-medium text-[#12B76A]'
                    : 'mt-0.5 text-[10px] font-medium text-slate-500'
                }
              >
                {headerInsideCard
                  ? `${leftPercent}% Left`
                  : `${leftPercent}% Left for Living`}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-3 pt-1">
          <Link
            to="/destinations?tab=wallet"
            className="flex items-center justify-between gap-2 rounded-xl px-1.5 py-1 transition-colors hover:bg-slate-50"
          >
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-8 w-1 shrink-0 rounded-full bg-[#33A7F5]"
              />
              <div>
                <p className="text-[14px] font-bold text-slate-900">
                  {formatMinorNaira(walletsTotalMinor)}
                </p>
                <p className="text-[11px] text-slate-500">Wallets</p>
              </div>
            </div>
            <ChevronRight className="size-3.5 shrink-0 text-slate-400" />
          </Link>

          <Link
            to="/destinations?tab=beneficiary"
            className="flex items-center justify-between gap-2 rounded-xl px-1.5 py-1 transition-colors hover:bg-slate-50"
          >
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-8 w-1 shrink-0 rounded-full bg-[#111827]"
              />
              <div>
                <p className="text-[14px] font-bold text-slate-900">
                  {formatMinorNaira(beneficiariesTotalMinor)}
                </p>
                <p className="text-[11px] text-slate-500">Beneficiaries</p>
              </div>
            </div>
            <ChevronRight className="size-3.5 shrink-0 text-slate-400" />
          </Link>
        </div>
      </div>
    </section>
  );
}
