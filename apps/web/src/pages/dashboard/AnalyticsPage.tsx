import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  fetchDashboardSummary,
  formatMinorNaira,
  type DashboardSummaryData,
} from '@/api/dashboard-api';
import {
  listTransactions,
  type TransactionRecord,
} from '@/api/history-api';
import { listInAppNotifications } from '@/api/notifications-api';
import { listSplitRulesFiltered } from '@/api/split-rules-api';
import {
  CashFlowChartCard,
  type CashFlowRange,
} from '@/components/dashboard/CashFlowChartCard';
import { SalaryPartitionCard } from '@/components/dashboard/SalaryPartitionCard';
import { StatementExportModal } from '@/components/history/StatementExportModal';
import { AppBottomNav } from '@/components/layout/AppBottomNav';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { Button } from '@/components/ui/button';

function getDateRangeParams(range: CashFlowRange): {
  from: string;
  to: string;
} {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);

  if (range === '30d') {
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { from: start.toISOString().slice(0, 10), to };
  }

  if (range === '6m') {
    const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    return { from: start.toISOString().slice(0, 10), to };
  }

  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  return { from: monthStart.toISOString().slice(0, 10), to };
}

/**
 * Analytics overview (`/analytics`) matching Figma `Web App design -> User Flow -> Analytics`
 * (`node-id=6211-49392`) using live customer ledger, split execution, and wallet goal data.
 */
export function AnalyticsPage() {
  const navigate = useNavigate();

  const [range, setRange] = useState<CashFlowRange>('6m');
  const [dashboard, setDashboard] = useState<DashboardSummaryData | null>(null);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [rulesCount, setRulesCount] = useState(0);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAnalytics = useCallback(async (selectedRange: CashFlowRange) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const rangeParams = getDateRangeParams(selectedRange);
      const [dashResult, txResult, rulesList, notifications] =
        await Promise.all([
          fetchDashboardSummary(rangeParams),
          listTransactions({
            page: 1,
            limit: 100,
            from: rangeParams.from,
            to: rangeParams.to,
          }),
          listSplitRulesFiltered('all'),
          listInAppNotifications().catch(() => []),
        ]);

      setDashboard(dashResult);
      setTransactions(txResult.transactions);
      setRulesCount(rulesList.length);
      setHasUnreadNotifications(notifications.some((item) => !item.readAt));
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load analytics metrics right now.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics(range);
  }, [loadAnalytics, range]);

  const salaryReceivedMinor = BigInt(
    dashboard?.summary.salaryReceivedMinor ?? '0',
  );
  const totalDistributedMinor = BigInt(
    dashboard?.summary.totalAllocatedMinor ?? '0',
  );
  const salaryRemainingMinor = BigInt(
    dashboard?.summary.salaryRemainingMinor ?? '0',
  );

  const salaryReceipts = transactions.filter(
    (tx) => tx.txType === 'salary_receipt',
  );
  const postedReceipts = salaryReceipts.filter(
    (tx) => tx.status === 'posted',
  );
  const confirmedInflowMinor =
    salaryReceivedMinor > 0n
      ? salaryReceivedMinor
      : postedReceipts.reduce(
        (sum, tx) => sum + BigInt(tx.amountMinor || '0'),
        0n,
      );
  const settledInflowPercent =
    salaryReceipts.length > 0
      ? Math.round((postedReceipts.length / salaryReceipts.length) * 100)
      : confirmedInflowMinor > 0n
        ? 100
        : 0;

  const distributionRatioPercent =
    confirmedInflowMinor > 0n
      ? Math.min(
        100,
        Math.round(
          (Number(totalDistributedMinor) / Number(confirmedInflowMinor)) * 100,
        ),
      )
      : 0;

  const recentSplits = dashboard?.recentSplits ?? [];
  const settledSplitsCount = recentSplits.filter(
    (split) =>
      split.status === 'completed' ||
      split.status === 'posted' ||
      split.status === 'settled',
  ).length;
  const heldOrFailedCount = recentSplits.filter(
    (split) => split.status === 'failed' || split.status === 'held',
  ).length;
  const skippedCount = recentSplits.filter(
    (split) => split.status === 'skipped' || split.status === 'partial',
  ).length;
  const executionSuccessRate =
    recentSplits.length > 0
      ? Math.round((settledSplitsCount / recentSplits.length) * 100)
      : 0;

  const targetedWallets = (dashboard?.wallets ?? []).filter((w) =>
    Boolean(w.targetAmountMinor),
  );
  const metTargetsCount = targetedWallets.filter(
    (w) => (w.targetProgressPercent ?? 0) >= 100,
  ).length;
  const monthlyTargetAttainment =
    targetedWallets.length > 0
      ? Math.round(
        targetedWallets.reduce(
          (sum, w) =>
            sum + Math.min(100, Math.max(0, w.targetProgressPercent ?? 0)),
          0,
        ) / targetedWallets.length,
      )
      : 0;

  const recentSplitWalletTotal = recentSplits.reduce(
    (sum, item) => sum + BigInt(item.allocatedToWalletsMinor || '0'),
    0n,
  );
  const recentSplitBeneficiaryTotal = recentSplits.reduce(
    (sum, item) => sum + BigInt(item.transferredToBeneficiariesMinor || '0'),
    0n,
  );
  const walletsSplitTotalMinor =
    recentSplitWalletTotal > 0n || recentSplitBeneficiaryTotal > 0n
      ? recentSplitWalletTotal
      : totalDistributedMinor;
  const beneficiariesSplitTotalMinor =
    recentSplitWalletTotal > 0n || recentSplitBeneficiaryTotal > 0n
      ? recentSplitBeneficiaryTotal
      : 0n;

  const kpiCards = [
    {
      title: 'Total Confirmed Inflow',
      value: formatMinorNaira(confirmedInflowMinor),
      leftNote: `From ${salaryReceipts.length} incoming ${salaryReceipts.length === 1 ? 'payment' : 'payments'}`,
      rightNote: `${settledInflowPercent}% Settled`,
      to: '/history',
    },
    {
      title: 'Total Funds Distributed',
      value: formatMinorNaira(totalDistributedMinor),
      leftNote: 'Automated across all rules',
      rightNote: `${distributionRatioPercent}% ratio`,
      to: '/split-rules',
    },
    {
      title: 'Rule Execution Success',
      value: `${executionSuccessRate}%`,
      leftNote: `${heldOrFailedCount} held • ${skippedCount} condition skips`,
      rightNote: `${settledSplitsCount} Settled`,
      to: '/split-rules',
    },
    {
      title: 'Monthly Target Attainment',
      value: `${monthlyTargetAttainment}%`,
      leftNote: `${rulesCount} total monthly ${rulesCount === 1 ? 'rule' : 'rules'} configured`,
      rightNote: `${metTargetsCount} of ${targetedWallets.length} Met`,
      to: '/destinations?tab=wallet',
    },
  ];

  return (
    <>
      {/* Desktop Analytics View */}
      <div className="hidden min-h-screen bg-[#FBFDFF] md:block">
        <WebTopNav
          activeTab="analytics"
          hasUnreadNotifications={hasUnreadNotifications}
        />

        <main className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-6 lg:px-9">
          {/* Header Row */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-semibold leading-tight text-slate-900">
                Analytics
              </h1>
              <nav
                aria-label="Breadcrumb"
                className="mt-1 flex items-center gap-1.5 text-[13px]"
              >
                <Link to="/dashboard" className="text-[#33A7F5] hover:underline">
                  Dashboard
                </Link>
                <span className="text-slate-400">/</span>
                <span className="text-slate-400">Analytics</span>
              </nav>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => setExportOpen(true)}
              className="h-10 gap-2 rounded-[10px] border-[#E4E4E4] bg-white px-4 text-[14px] font-medium text-slate-700 shadow-none hover:bg-slate-50"
            >
              <Upload className="size-4" />
              Export
            </Button>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          {/* 4-Column KPI Row */}
          <section className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {kpiCards.map((card) => (
              <Link
                key={card.title}
                to={card.to}
                className="flex flex-col justify-between rounded-[20px] border border-[#EAECF0] bg-white p-5 shadow-xs transition-colors hover:border-[#ADDDFB]"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-slate-500">
                  <span>{card.title}</span>
                  <ChevronRight className="size-4 text-slate-400" />
                </div>

                <p className="mt-3 text-[26px] font-bold tracking-tight text-slate-900 tabular-nums">
                  {isLoading ? '—' : card.value}
                </p>

                <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">{card.leftNote}</span>
                  <span className="shrink-0 font-semibold text-[#12B76A]">
                    {card.rightNote}
                  </span>
                </div>
              </Link>
            ))}
          </section>

          {/* Outer Container Card with Charts */}
          <div className="rounded-[32px] border border-[#E4E4E4] bg-white p-4 pb-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <CashFlowChartCard
                  desktopDiverging
                  salaryReceivedMinor={
                    dashboard?.summary.salaryReceivedMinor ?? '0'
                  }
                  recentSplits={recentSplits}
                  range={range}
                  onRangeChange={setRange}
                />
              </div>

              <div className="lg:col-span-4">
                <SalaryPartitionCard
                  headerInsideCard
                  headerActionLabel="Edit rule"
                  walletsTotalMinor={walletsSplitTotalMinor}
                  beneficiariesTotalMinor={beneficiariesSplitTotalMinor}
                  remainderMinor={salaryRemainingMinor}
                  salaryReceivedMinor={salaryReceivedMinor}
                />
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Compact Mobile Fallback View */}
      <div className="flex min-h-screen w-full justify-center bg-slate-100 sm:p-6 md:hidden">
        <div className="flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-hidden bg-slate-50 sm:min-h-[820px] sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-sm">
          <div>
            <header className="flex items-center justify-between border-b border-slate-200/70 bg-white px-5 pb-4 pt-6">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                aria-label="Back to Dashboard"
                className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700"
              >
                <ArrowLeft className="size-4" />
              </button>
              <h1 className="text-[20px] font-semibold text-slate-900">
                Analytics
              </h1>
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                aria-label="Export statement"
                className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700"
              >
                <Upload className="size-4" />
              </button>
            </header>

            <main className="space-y-4 px-5 py-5">
              <div className="grid grid-cols-2 gap-3">
                {kpiCards.map((card) => (
                  <div
                    key={card.title}
                    className="rounded-2xl border border-slate-200/80 bg-white p-3.5"
                  >
                    <p className="text-[11px] font-medium text-slate-500">
                      {card.title}
                    </p>
                    <p className="mt-1.5 text-[18px] font-bold text-slate-900 tabular-nums">
                      {isLoading ? '—' : card.value}
                    </p>
                    <p className="mt-1 text-[10px] font-medium text-[#12B76A]">
                      {card.rightNote}
                    </p>
                  </div>
                ))}
              </div>

              <SalaryPartitionCard
                walletsTotalMinor={walletsSplitTotalMinor}
                beneficiariesTotalMinor={beneficiariesSplitTotalMinor}
                remainderMinor={salaryRemainingMinor}
                salaryReceivedMinor={salaryReceivedMinor}
              />

              <CashFlowChartCard
                salaryReceivedMinor={
                  dashboard?.summary.salaryReceivedMinor ?? '0'
                }
                recentSplits={recentSplits}
                range={range}
                onRangeChange={setRange}
              />
            </main>
          </div>

          <AppBottomNav />
        </div>
      </div>

      <StatementExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
      />
    </>
  );
}
