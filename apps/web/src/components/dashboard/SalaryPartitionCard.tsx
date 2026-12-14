import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';

interface SalaryPartitionCardProps {
  walletsTotalMinor: bigint;
  beneficiariesTotalMinor: bigint;
  remainderMinor: bigint;
  salaryReceivedMinor: bigint;
}

/**
 * Displays the Figma "Salary Partition" circular radial donut summary
 * (`#D6EDFD` base ring, `#33A7F5` Wallets arc, dark `#111827` Beneficiaries arc).
 */
export function SalaryPartitionCard({
  walletsTotalMinor,
  beneficiariesTotalMinor,
  remainderMinor,
  salaryReceivedMinor,
}: SalaryPartitionCardProps) {
  const denominator =
    salaryReceivedMinor > 0n
      ? salaryReceivedMinor
      : walletsTotalMinor + beneficiariesTotalMinor + remainderMinor;

  const hasFunds = denominator > 0n;

  const walletRatio = hasFunds
    ? Number((walletsTotalMinor * 1000n) / denominator) / 1000
    : 0;
  const beneficiaryRatio = hasFunds
    ? Number((beneficiariesTotalMinor * 1000n) / denominator) / 1000
    : 0;

  const leftPercent =
    hasFunds && remainderMinor >= 0n
      ? Math.round((Number(remainderMinor) / Number(denominator)) * 100)
      : 0;

  // Ring geometry
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const walletLength = walletRatio * circumference;
  const beneficiaryLength = beneficiaryRatio * circumference;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">Salary Partition</h2>
        <Link
          to="/split-rules"
          className="inline-flex items-center gap-0.5 text-xs font-medium text-[#33A7F5] hover:underline"
        >
          <span>See Rules</span>
          <ChevronRight className="size-3.5" />
        </Link>
      </div>

      <div className="mt-5 flex flex-col items-center">
        <div className="relative flex size-44 items-center justify-center">
          <svg className="-rotate-90 size-full" viewBox="0 0 156 156">
            {/* Base track matching Figma Ellipse 19 (`#D6EDFD` in light mode) */}
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke="#D6EDFD"
              strokeWidth="12"
            />
            {walletLength > 0 ? (
              <circle
                cx="78"
                cy="78"
                r={radius}
                fill="none"
                stroke="#33A7F5"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={`${walletLength} ${circumference}`}
              />
            ) : null}
            {beneficiaryLength > 0 ? (
              <circle
                cx="78"
                cy="78"
                r={radius}
                fill="none"
                stroke="#111827"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={`${beneficiaryLength} ${circumference}`}
                strokeDashoffset={-walletLength}
              />
            ) : null}
          </svg>

          <div className="absolute flex flex-col items-center px-3 text-center">
            <span className="text-[11px] leading-tight text-slate-500">
              Spent Account Remainder
            </span>
            <span className="mt-1 text-xl font-bold tracking-tight text-slate-900">
              {formatMinorNaira(remainderMinor)}
            </span>
            {hasFunds ? (
              <span className="mt-0.5 text-[10px] font-medium text-slate-500">
                {leftPercent}% Left to Split
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 divide-x divide-slate-200 rounded-2xl border border-slate-100 bg-slate-50/70 py-3">
        <Link
          to="/destinations"
          className="flex items-center justify-between px-4 transition-colors hover:text-[#33A7F5]"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">
              {formatMinorNaira(walletsTotalMinor)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Wallets</p>
          </div>
          <ChevronRight className="size-3.5 text-slate-400" />
        </Link>

        <Link
          to="/destinations"
          className="flex items-center justify-between px-4 transition-colors hover:text-[#33A7F5]"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">
              {formatMinorNaira(beneficiariesTotalMinor)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Beneficiaries</p>
          </div>
          <ChevronRight className="size-3.5 text-slate-400" />
        </Link>
      </div>
    </section>
  );
}
