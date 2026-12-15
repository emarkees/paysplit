import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  MoreVertical,
  RefreshCw,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  deleteBeneficiary,
  formatRuleAllocationValue,
  getBeneficiaryDetail,
  type BeneficiaryDetailData,
} from '@/api/destinations-api';
import { BeneficiaryFormModal } from '@/components/destinations/BeneficiaryFormModal';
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
      const result = await getBeneficiaryDetail(id);
      setDetail(result);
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

  return (
    <div className="flex min-h-screen w-full justify-center bg-slate-50 sm:items-center sm:p-6">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-slate-50 px-5 pb-8 pt-6 sm:min-h-[800px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-sm">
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
                <div className="absolute right-0 top-10 z-30 w-32 rounded-2xl border border-slate-200 bg-white py-1.5 shadow-lg">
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
                    className="block w-full px-4 py-2 text-left text-[14px] font-medium text-red-600 hover:bg-red-50"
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
              <div className="rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50 via-white to-sky-100/60 p-5 shadow-xs">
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
                        <Copy className="size-3.5 text-slate-400" />
                      )}
                    </button>

                    <p className="pt-1 text-[10px] text-slate-400">Bank Name</p>
                    <p className="text-[14px] font-semibold text-slate-800">
                      {detail.bankName}
                    </p>
                  </div>

                  <Badge
                    variant="secondary"
                    className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs"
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
                      className="mt-3 h-10 w-full gap-1.5 rounded-xl border-sky-100 bg-sky-50/70 text-[16px] font-semibold text-[#33A7F5] hover:bg-sky-100"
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
                      className="h-10 w-full gap-1.5 rounded-xl border-sky-100 bg-sky-50/70 text-[16px] font-semibold text-[#33A7F5] hover:bg-sky-100"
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
              <section className="space-y-2.5">
                <h2 className="text-[14px] font-bold text-slate-900">
                  Transfer History
                </h2>

                {detail.recentTransfers.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-center text-[14px] text-slate-400">
                    No transfers sent to this Beneficiary yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                    {detail.recentTransfers.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-3"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-500">
                            <ArrowUpRight className="size-4" />
                          </span>
                          <div>
                            <p className="text-[14px] font-semibold text-slate-900">
                              Transfer to {detail.accountName}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatShortDate(item.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="text-[14px] font-bold text-red-500">
                            -{formatMinorNaira(item.amountMinor)}
                          </p>
                          <span className="text-[10px] font-medium capitalize text-emerald-600">
                            {item.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </main>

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
    </div>
  );
}
