import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  MoreVertical,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  deleteBeneficiary,
  formatRuleAllocationValue,
  getBeneficiaryDetail,
  type BeneficiaryDetailData,
} from '@/api/destinations-api';
import {
  formatTransactionStatusLabel,
  type TransactionStatus,
} from '@/api/history-api';
import { listInAppNotifications } from '@/api/notifications-api';
import { BeneficiaryFormModal } from '@/components/destinations/BeneficiaryFormModal';
import {
  formatLedgerDateTime,
  groupByMonthSection,
} from '@/components/history/transaction-formatters';
import {
  LedgerDirectionIcon,
  LedgerStatusBadge,
} from '@/components/history/TransactionDetailsModal';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

function formatShortDate(isoDate?: string | null): string {
  if (!isoDate) {
    return '—';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Beneficiary Details page matching Figma "Beneficiary - Details" (`Total Allocated`,
 * masked account + bank name + category pill, `Linked Rule`, `Transfer History`,
 * and `Edit / Delete` Actions menu).
 */
export function BeneficiaryDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<BeneficiaryDetailData | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadBeneficiary = useCallback(async () => {
    if (!id) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [result, notifications] = await Promise.all([
        getBeneficiaryDetail(id),
        listInAppNotifications().catch(() => []),
      ]);
      setDetail(result);
      setHasUnreadNotifications(notifications.some((item) => !item.readAt));
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load Beneficiary details.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadBeneficiary();
  }, [loadBeneficiary]);

  async function handleCopyAccount(maskedAccount: string) {
    try {
      await navigator.clipboard.writeText(maskedAccount);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked in non-HTTPS contexts; ignore silently.
    }
  }

  async function handleDelete() {
    if (!detail) {
      return;
    }

    setMenuOpen(false);
    setErrorMessage(null);
    setIsDeleting(true);
    try {
      await deleteBeneficiary(detail.id);
      navigate('/destinations?tab=beneficiary', { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to delete Beneficiary.',
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const cumulativeAllocatedMinor = (detail?.recentTransfers ?? []).reduce(
    (sum, item) => sum + BigInt(item.amountMinor || '0'),
    0n,
  );

  const beneficiaryName = detail
    ? detail.accountName || detail.name
    : 'Beneficiary Details';

  return (
    <>
      {/* Desktop Beneficiary Detail View */}
      <div className="hidden min-h-screen bg-[#FBFDFF] md:block">
        <WebTopNav
          activeTab="destinations"
          hasUnreadNotifications={hasUnreadNotifications}
        />

        <main className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-6 lg:px-9">
          <div className="mb-5">
            <h1 className="text-[22px] font-semibold leading-tight text-slate-900">
              Destinations
            </h1>
            <nav
              aria-label="Breadcrumb"
              className="mt-1 flex items-center gap-1.5 text-[13px]"
            >
              <Link to="/dashboard" className="text-[#33A7F5] hover:underline">
                Dashboard
              </Link>
              <span className="text-slate-400">/</span>
              <Link
                to="/destinations?tab=beneficiary"
                className="text-[#33A7F5] hover:underline"
              >
                Destinations
              </Link>
              <span className="text-slate-400">/</span>
              <span className="text-slate-400">{beneficiaryName}</span>
            </nav>
          </div>

          <div className="space-y-5 rounded-[32px] border border-[#E4E4E4] bg-white p-5">
            {isLoading ? (
              <p className="py-16 text-center text-[14px] text-slate-500">
                Loading Beneficiary details...
              </p>
            ) : errorMessage && !detail ? (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
              >
                {errorMessage}
              </div>
            ) : detail ? (
              <>
                {/* Top Sub-Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('/destinations?tab=beneficiary')}
                      aria-label="Back to Beneficiaries"
                      className="inline-flex size-9 items-center justify-center rounded-full border border-[#EAECF0] bg-white text-slate-700 hover:bg-slate-50"
                    >
                      <ArrowLeft className="size-4" />
                    </button>
                    <h2 className="text-[18px] font-semibold text-slate-900">
                      {beneficiaryName}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditOpen(true)}
                      className="h-9 gap-1.5 rounded-[10px] border-[#EAECF0] px-3.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="size-3.5" />
                      Edit
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={isDeleting}
                      onClick={() => void handleDelete()}
                      className="h-9 gap-1.5 rounded-[10px] border-red-100 px-3.5 text-[13px] font-medium text-[#F04438] hover:bg-red-50"
                    >
                      <Trash2 className="size-3.5" />
                      {isDeleting ? 'Deleting...' : 'Delete'}
                    </Button>
                  </div>
                </div>

                {errorMessage ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[13px] text-red-700"
                  >
                    {errorMessage}
                  </div>
                ) : null}

                {/* 2-Column Body */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Left Summary Column */}
                  <div className="space-y-4 lg:col-span-4">
                    <div className="rounded-[20px] border border-[#DCEBF7] bg-gradient-to-br from-[#EDF6FD] via-[#F7FBFF] to-white p-5">
                      <div className="flex items-center justify-between text-[13px] font-medium text-slate-600">
                        <span>Total Allocated</span>
                        <ChevronRight className="size-4 text-slate-400" />
                      </div>
                      <p className="mt-2.5 text-[28px] font-bold tracking-tight text-slate-900 tabular-nums">
                        {formatMinorNaira(cumulativeAllocatedMinor)}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Cumulative salary split
                      </p>
                    </div>

                    <div className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                      <h3 className="text-[14px] font-semibold text-slate-900">
                        Linked Rule
                      </h3>

                      {detail.linkedRule ? (
                        <div className="mt-3 space-y-3">
                          <div>
                            <p className="text-[11px] text-slate-400">
                              Allocation Method &amp; Value
                            </p>
                            <p className="mt-0.5 text-[20px] font-bold text-slate-900">
                              {formatRuleAllocationValue(detail.linkedRule)}
                            </p>
                          </div>

                          <Button
                            asChild
                            variant="outline"
                            className="h-10 w-full gap-1.5 rounded-[10px] border-[#DCEBF7] bg-sky-50/60 text-[13px] font-semibold text-[#33A7F5] hover:bg-sky-100"
                          >
                            <Link to="/split-rules">
                              <RefreshCw className="size-3.5" />
                              Reconfigure Rule
                            </Link>
                          </Button>

                          <p className="text-[11px] text-slate-400">
                            Last Modified: {formatShortDate(detail.updatedAt)}
                          </p>
                        </div>
                      ) : (
                        <div className="mt-2 space-y-3">
                          <p className="text-[13px] text-slate-500">
                            No split rule linked to this Beneficiary yet.
                          </p>
                          <Button
                            asChild
                            variant="outline"
                            className="h-10 w-full rounded-[10px] border-[#DCEBF7] bg-sky-50/60 text-[13px] font-semibold text-[#33A7F5] hover:bg-sky-100"
                          >
                            <Link to="/split-rules">Create Split Rule</Link>
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 rounded-[20px] border border-[#EAECF0] bg-white p-5">
                      <div>
                        <p className="text-[11px] text-slate-400">
                          Account Number
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyAccount(detail.accountNumberMasked)
                          }
                          className="mt-1 flex w-full items-center justify-between text-left text-[20px] font-bold tracking-tight text-slate-900"
                        >
                          <span>{detail.accountNumberMasked}</span>
                          {copied ? (
                            <Check className="size-4 text-[#12B76A]" />
                          ) : (
                            <Copy className="size-4 text-slate-500" />
                          )}
                        </button>
                      </div>

                      <div>
                        <p className="text-[11px] text-slate-400">
                          Account Name
                        </p>
                        <p className="mt-0.5 text-[13px] font-medium text-slate-800">
                          {beneficiaryName}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-slate-400">Bank Name</p>
                        <p className="mt-0.5 text-[13px] font-medium text-slate-800">
                          {detail.bankName}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-slate-400">Category</p>
                        <p className="mt-0.5 text-[13px] font-medium text-slate-800">
                          {detail.category}
                        </p>
                      </div>

                      {detail.narration ? (
                        <div>
                          <p className="text-[11px] text-slate-400">
                            Narration
                          </p>
                          <p className="mt-0.5 text-[13px] text-slate-700">
                            {detail.narration}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Right Transfer History Column */}
                  <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5 lg:col-span-8">
                    <h3 className="text-[15px] font-semibold text-slate-900">
                      Transfer History
                    </h3>

                    <div className="mt-4 overflow-x-auto">
                      {detail.recentTransfers.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-14 text-center text-[13px] text-slate-400">
                          No transfers sent to this Beneficiary yet.
                        </div>
                      ) : (
                        <table className="w-full min-w-[620px] text-left text-[13px]">
                          <thead>
                            <tr className="border-b border-[#EAECF0] bg-[#FCFCFD] text-[12px] font-medium text-slate-400">
                              <th className="px-3 py-3 font-medium">
                                Reference
                              </th>
                              <th className="px-3 py-3 font-medium">
                                Destination
                              </th>
                              <th className="px-3 py-3 font-medium">
                                Category
                              </th>
                              <th className="px-3 py-3 font-medium">Date</th>
                              <th className="px-3 py-3 font-medium">Status</th>
                              <th className="px-3 py-3 text-right font-medium">
                                Amount
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F2F4F7]">
                            {detail.recentTransfers.map((item) => {
                              const statusValue = (item.status === 'posted' ||
                              item.status === 'failed' ||
                              item.status === 'reversed'
                                ? item.status
                                : 'pending') as TransactionStatus;

                              return (
                                <tr
                                  key={item.id}
                                  className="transition-colors hover:bg-slate-50/70"
                                >
                                  <td className="px-3 py-3.5 font-mono text-[12px] text-slate-600">
                                    {item.providerReference ??
                                      item.id.slice(0, 12).toUpperCase()}
                                  </td>
                                  <td className="px-3 py-3.5">
                                    <div className="flex items-center gap-2.5">
                                      <LedgerDirectionIcon txType="beneficiary_payout" />
                                      <span className="font-medium text-slate-900">
                                        Transfer to {beneficiaryName}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-3.5">
                                    <span className="inline-flex rounded-[6px] border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                                      {detail.category}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3.5 text-slate-500">
                                    {formatLedgerDateTime(item.createdAt)}
                                  </td>
                                  <td className="px-3 py-3.5">
                                    <LedgerStatusBadge status={statusValue} />
                                  </td>
                                  <td className="px-3 py-3.5 text-right font-semibold text-[#F04438] tabular-nums">
                                    -{formatMinorNaira(item.amountMinor)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </section>
                </div>
              </>
            ) : null}
          </div>
        </main>
      </div>

      {/* Mobile Beneficiary Detail View */}
      <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] sm:items-center sm:p-6 md:hidden">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-[#F7F7F7] px-5 pb-8 pt-6 sm:min-h-[800px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:bg-white sm:shadow-sm">
        <header className="relative flex min-h-10 items-center justify-center">
          <button
            type="button"
            onClick={() => navigate('/destinations?tab=beneficiary')}
            aria-label="Back to Beneficiaries"
            className="absolute left-0 inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="size-4" />
          </button>

          <h1 className="text-[20px] font-semibold leading-[28px] text-slate-900">
            {detail ? detail.accountName || detail.name : 'Beneficiary Details'}
          </h1>

          {detail ? (
            <div className="absolute right-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Beneficiary actions"
                className="inline-flex size-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/60"
              >
                <MoreVertical className="size-4" />
              </button>

              {menuOpen ? (
                <div className="absolute right-0 top-10 z-30 w-28 rounded-2xl border border-[#E5F6FF] bg-white py-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setEditOpen(true);
                    }}
                    className="block w-full px-4 py-2 text-left text-[14px] font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => void handleDelete()}
                    className="block w-full px-4 py-2 text-left text-[14px] font-medium text-[#F04438] hover:bg-red-50"
                  >
                    {isDeleting ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </header>

        <div className="mt-6 flex-1 space-y-5">
          {isLoading ? (
            <p className="py-12 text-center text-[14px] text-slate-500">
              Loading Beneficiary details...
            </p>
          ) : errorMessage && !detail ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : detail ? (
            <>
              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
                >
                  {errorMessage}
                </div>
              ) : null}

              {/* Total Allocated Hero Card */}
              <div className="rounded-2xl border border-[#DCEBF7] bg-gradient-to-br from-[#EAF5FE] via-[#F5FAFF] to-white p-5 shadow-xs">
                <p className="text-[14px] font-medium text-slate-500">
                  Total Allocated
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                  {formatMinorNaira(cumulativeAllocatedMinor)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Cumulative Salary Split
                </p>

                <div className="mt-4 flex items-end justify-between gap-2 border-t border-sky-100/80 pt-3">
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400">Account No</p>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyAccount(detail.accountNumberMasked)
                      }
                      className="inline-flex items-center gap-1.5 text-[14px] font-bold text-slate-900"
                    >
                      <span>{detail.accountNumberMasked}</span>
                      {copied ? (
                        <Check className="size-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="size-3.5 text-[#33A7F5]" />
                      )}
                    </button>

                    <p className="pt-1 text-[10px] text-slate-400">Bank Name</p>
                    <p className="text-[14px] font-semibold text-slate-800">
                      {detail.bankName}
                    </p>
                  </div>

                  <Badge
                    variant="secondary"
                    className="rounded-full border border-slate-200/80 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 shadow-xs"
                  >
                    {detail.category}
                  </Badge>
                </div>
              </div>

              {/* Linked Rule Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
                <h2 className="text-[14px] font-bold text-slate-900">
                  Linked Rule
                </h2>

                {detail.linkedRule ? (
                  <>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Allocation Method/Value</span>
                      <span>
                        Last Modified: {formatShortDate(detail.updatedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {formatRuleAllocationValue(detail.linkedRule)}
                    </p>
                    <Button
                      asChild
                      variant="outline"
                      className="mt-3 h-10 w-full gap-1.5 rounded-xl border-[#CBE6FB] bg-[#EBF6FE] text-[15px] font-semibold text-[#33A7F5] hover:bg-[#DCEFFE]"
                    >
                      <Link to="/split-rules">
                        <RefreshCw className="size-3.5" />
                        Reconfigure Rule
                      </Link>
                    </Button>
                  </>
                ) : (
                  <div className="mt-2 space-y-3">
                    <p className="text-[14px] text-slate-500">
                      No split rule linked to this Beneficiary yet.
                    </p>
                    <Button
                      asChild
                      variant="outline"
                      className="h-10 w-full gap-1.5 rounded-xl border-[#CBE6FB] bg-[#EBF6FE] text-[15px] font-semibold text-[#33A7F5] hover:bg-[#DCEFFE]"
                    >
                      <Link
                        to="/onboarding/setup/split-rule"
                        state={{ createdBeneficiaryId: detail.id }}
                      >
                        Create Split Rule
                      </Link>
                    </Button>
                  </div>
                )}
              </div>

              {/* Transfer History Section */}
              <section className="space-y-3">
                <h2 className="text-[14px] font-bold text-slate-900">
                  Transfer History
                </h2>

                {detail.recentTransfers.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-center text-[14px] text-slate-400">
                    No transfers sent to this Beneficiary yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {groupByMonthSection(detail.recentTransfers).map(
                      ([month, rows]) => (
                        <div key={month} className="space-y-2">
                          <h3 className="text-[13px] font-medium text-slate-500">
                            {month}
                          </h3>
                          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                            {rows.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 px-3.5 py-3"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <LedgerDirectionIcon txType="beneficiary_payout" />
                                  <div className="min-w-0">
                                    <p className="truncate text-[14px] font-semibold text-slate-900">
                                      Transfer to {detail.accountName}
                                    </p>
                                    <p className="text-[11px] text-slate-400">
                                      {formatShortDate(item.createdAt)}
                                    </p>
                                  </div>
                                </div>

                                <div className="shrink-0 text-right">
                                  <p className="text-[14px] font-bold text-[#F04438]">
                                    -{formatMinorNaira(item.amountMinor)}
                                  </p>
                                  <span className="text-[10px] font-medium text-[#12B76A]">
                                    {formatTransactionStatusLabel(
                                      item.status as TransactionStatus,
                                    )}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </main>
      </div>

      {detail ? (
        <BeneficiaryFormModal
          open={editOpen}
          initialBeneficiary={detail}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            void loadBeneficiary();
          }}
        />
      ) : null}
    </>
  );
}
