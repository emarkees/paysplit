import { Bell, ChevronDown, ChevronRight, Plus, Search, Upload } from 'lucide-react';
import { PaySplitLogo } from '@/components/onboarding/PaySplitLogo';

const CASH_FLOW_BARS = [
  { label: 'Dec 01', vault: 46, bill: 32 },
  { label: 'Dec 03', vault: 72, bill: 40 },
  { label: 'Dec 05', vault: 56, bill: 28 },
  { label: 'Dec 07', vault: 84, bill: 45 },
  { label: 'Dec 09', vault: 64, bill: 34 },
];

/**
 * Angled space-gray MacBook Pro mockup displaying the PaySplit web dashboard preview,
 * matching the right hero visual of the Figma Landing Page frame (`node-id=6418-11594`).
 */
export function LandingMacbookMockup() {
  return (
    <div
      aria-label="PaySplit web dashboard preview on MacBook Pro"
      className="relative mx-auto w-full max-w-[790px] select-none lg:mx-0 lg:ml-auto"
    >
      {/* Perspective Screen Assembly */}
      <div className="relative mx-auto w-[96%] origin-bottom transition-transform duration-500 lg:[transform:perspective(1700px)_rotateY(-11deg)_rotateX(3deg)]">
        {/* Outer Aluminum Lid Bezel */}
        <div className="relative overflow-hidden rounded-t-[20px] border-[6px] border-[#1f2329] bg-[#0a0c10] p-[2px] shadow-[0_28px_70px_-18px_rgba(0,0,0,0.9),0_0_55px_-20px_rgba(51,167,245,0.28)] sm:border-[8px] sm:rounded-t-[24px]">
          {/* Camera Notch */}
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-0 z-20 flex h-3.5 w-20 -translate-x-1/2 items-center justify-center rounded-b-md bg-[#0a0c10]"
          >
            <span className="size-1.5 rounded-full bg-[#1f2937] ring-1 ring-white/10" />
          </div>

          {/* Inner Bright Screen Canvas */}
          <div className="overflow-hidden rounded-t-[14px] bg-[#F5F7FA] text-slate-900">
            {/* App Top Bar */}
            <div className="flex items-center justify-between border-b border-slate-200/80 bg-white px-4 py-2.5 text-[10px] sm:px-5 sm:text-[11px]">
              <div className="flex items-center gap-1.5">
                <PaySplitLogo variant="circle" className="size-4" />
                <span className="font-semibold text-slate-900">Paysplit</span>
              </div>

              <div className="hidden items-center gap-4 text-slate-500 sm:flex">
                <span className="border-b-2 border-[#33A7F5] pb-1 font-medium text-slate-900">
                  Dashboard
                </span>
                <span>Transactions</span>
                <span>My Wallet</span>
                <span>Split Rules</span>
              </div>

              <div className="flex items-center gap-2.5 text-slate-500">
                <Search className="size-3" aria-hidden="true" />
                <Bell className="size-3" aria-hidden="true" />
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex size-4 items-center justify-center rounded-full bg-[#33A7F5]/15 text-[9px] font-semibold text-[#1F6493]">
                    P
                  </span>
                  <span className="font-medium text-slate-700">Paul</span>
                </span>
              </div>
            </div>

            {/* Dark Hero Header Inside Dashboard */}
            <div className="relative bg-gradient-to-br from-[#06111c] via-[#071829] to-[#0a1d30] px-4 pb-10 pt-4 text-white sm:px-5 sm:pb-12 sm:pt-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_55%_10%,rgba(51,167,245,0.22),transparent_55%)]"
              />

              <div className="relative flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[14px] font-semibold tracking-tight sm:text-[17px]">
                    Good Afternoon, Paul!
                  </p>
                  <p className="text-[9px] text-slate-300/80 sm:text-[10px]">
                    Saturday, December 25th, 2025
                  </p>
                </div>

                {/* Floating Glassmorphic Notification Preview */}
                <div className="hidden max-w-[195px] rounded-xl border border-white/15 bg-white/10 p-2.5 backdrop-blur-md md:block">
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-white">
                      <Bell className="size-2.5 text-[#33A7F5]" aria-hidden="true" />
                      Notification
                    </span>
                    <span className="text-[#85CAF9]">View &gt;</span>
                  </div>
                  <p className="mt-1 text-[8px] leading-relaxed text-slate-200/85">
                    Salary split rules are configured and ready for your next credit.
                  </p>
                  <div className="mt-1.5 flex items-center gap-1">
                    <span className="h-1 w-3 rounded-full bg-[#33A7F5]" />
                    <span className="size-1 rounded-full bg-white/30" />
                    <span className="size-1 rounded-full bg-white/30" />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2.5 py-1.5 text-[9px] font-medium text-white">
                    <Upload className="size-2.5" aria-hidden="true" />
                    Export
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#33A7F5] px-2.5 py-1.5 text-[9px] font-medium text-white">
                    <Plus className="size-2.5" aria-hidden="true" />
                    Create Wallet
                  </span>
                </div>
              </div>
            </div>

            {/* Overlapping 4 KPI Cards Row */}
            <div className="-mt-7 px-4 pb-4 sm:px-5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
                  <p className="text-[8px] font-medium text-slate-500">
                    Unallocated Balance
                  </p>
                  <p className="mt-1 text-[13px] font-bold text-slate-900 sm:text-[15px]">
                    ₦850,000
                  </p>
                  <p className="mt-1.5 truncate text-[7px] text-slate-400">
                    Direct deposit via Access Bank PLC{' '}
                    <span className="text-[#33A7F5]">Configure</span>
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
                  <div className="flex items-center justify-between text-[8px] font-medium text-slate-500">
                    <span>Split Allocation</span>
                    <ChevronRight className="size-2.5" aria-hidden="true" />
                  </div>
                  <p className="mt-1 text-[13px] font-bold text-slate-900 sm:text-[15px]">
                    ₦612,500
                  </p>
                  <p className="mt-1.5 flex items-center justify-between text-[7px]">
                    <span className="text-slate-400">Allocation Rate</span>
                    <span className="font-semibold text-[#34C759]">
                      ↑ 72% of Salary
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
                  <div className="flex items-center justify-between text-[8px] font-medium text-slate-500">
                    <span>Total in Vaults</span>
                    <ChevronRight className="size-2.5" aria-hidden="true" />
                  </div>
                  <p className="mt-1 text-[13px] font-bold text-slate-900 sm:text-[15px]">
                    ₦1,610,000
                  </p>
                  <p className="mt-1.5 flex items-center justify-between text-[7px]">
                    <span className="text-slate-400">Active Vaults</span>
                    <span className="font-medium text-slate-700">
                      4 Target Pockets
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
                  <div className="flex items-center justify-between text-[8px] font-medium text-slate-500">
                    <span>Next Split Run</span>
                    <ChevronRight className="size-2.5" aria-hidden="true" />
                  </div>
                  <p className="mt-1 text-[13px] font-bold text-slate-900 sm:text-[15px]">
                    Nov 25, 2026
                  </p>
                  <p className="mt-1.5 flex items-center justify-between text-[7px]">
                    <span className="text-slate-400">Fund Status</span>
                    <span className="font-semibold text-[#FF383C]">
                      Unavailable
                    </span>
                  </p>
                </div>
              </div>

              {/* Bottom Cash Flow & Salary Partition Row */}
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-[1.55fr_1fr]">
                {/* Cash Flow Card */}
                <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[8px] font-medium text-slate-500">
                        Salary Allocation &amp; Split Cash Flow
                      </p>
                      <p className="text-[12px] font-bold text-slate-900">
                        ₦850,000
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-[7px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span className="size-1.5 rounded-full bg-[#33A7F5]" />
                        Savings Vaults
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="size-1.5 rounded-full bg-slate-900" />
                        Transfers &amp; Bills
                      </span>
                      <span className="inline-flex items-center gap-0.5 rounded border border-slate-200 px-1.5 py-0.5 text-slate-600">
                        Dec 01 - Dec 09
                        <ChevronDown className="size-2" aria-hidden="true" />
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex h-20 items-end justify-between gap-2 px-2">
                    {CASH_FLOW_BARS.map((bar) => (
                      <div
                        key={bar.label}
                        className="flex flex-1 flex-col items-center gap-1"
                      >
                        <div className="flex h-14 w-full items-end justify-center gap-1">
                          <div
                            className="w-2 rounded-t bg-[#33A7F5]"
                            style={{ height: `${bar.vault}%` }}
                          />
                          <div
                            className="w-2 rounded-t bg-slate-900"
                            style={{ height: `${bar.bill}%` }}
                          />
                        </div>
                        <span className="text-[7px] text-slate-400">
                          {bar.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Salary Partition Gauge Card */}
                <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm">
                  <div className="flex items-center justify-between text-[8px]">
                    <span className="font-medium text-slate-700">
                      Salary Partition
                    </span>
                    <span className="text-[#33A7F5]">Edit rule &gt;</span>
                  </div>

                  <div className="mt-2 flex flex-col items-center justify-center">
                    <div className="relative flex size-24 items-center justify-center">
                      <svg
                        viewBox="0 0 100 100"
                        aria-hidden="true"
                        className="size-full"
                      >
                        <path
                          d="M 20 77 A 42 42 0 1 1 80 77"
                          fill="none"
                          stroke="#E2E8F0"
                          strokeWidth="7"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 20 77 A 42 42 0 0 1 48 8"
                          fill="none"
                          stroke="#33A7F5"
                          strokeWidth="7"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 52 8 A 42 42 0 0 1 80 77"
                          fill="none"
                          stroke="#111827"
                          strokeWidth="7"
                          strokeLinecap="round"
                        />
                        <circle
                          cx="50"
                          cy="50"
                          r="32"
                          fill="none"
                          stroke="#CBD5E1"
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-[6px] text-slate-500">
                          Spend Account Remainder
                        </span>
                        <span className="text-[11px] font-bold text-slate-900">
                          ₦237,500
                        </span>
                        <span className="text-[6px] text-slate-400">
                          28% Left for Living
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Space-Gray Aluminum Hinge & Lower Chassis Lip */}
      <div className="relative z-10 mx-auto w-full">
        <div className="mx-auto h-3.5 w-[98%] rounded-b-[14px] bg-gradient-to-b from-[#40464f] via-[#282d34] to-[#171a1f] shadow-[0_14px_30px_rgba(0,0,0,0.85)] sm:h-4">
          <div className="mx-auto h-1.5 w-24 rounded-b-md bg-[#111317]" />
        </div>
      </div>
    </div>
  );
}
