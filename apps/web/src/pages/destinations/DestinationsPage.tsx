import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  Plus,
  Wallet as WalletIcon,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import {
  deleteBeneficiary,
  listBeneficiariesWithRules,
  listWalletsWithRules,
  type BeneficiaryWithRule,
  type WalletWithRule,
} from '@/api/destinations-api';
import {
  formatTransactionStatusLabel,
  isOutgoingTransaction,
  listTransactions,
  type TransactionRecord,
} from '@/api/history-api';
import { listInAppNotifications } from '@/api/notifications-api';
import { BeneficiaryFormModal } from '@/components/destinations/BeneficiaryFormModal';
import { DesktopDestinationsView } from '@/components/destinations/DesktopDestinationsView';
import { DestinationSuccessModal } from '@/components/destinations/DestinationSuccessModal';
import { WalletFormModal } from '@/components/destinations/WalletFormModal';
import {
  formatTransactionDestinationName,
  groupByMonthSection,
} from '@/components/history/transaction-formatters';
import { LedgerDirectionIcon } from '@/components/history/TransactionDetailsModal';
import { AppBottomNav } from '@/components/layout/AppBottomNav';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/useAuth';
import { cn } from '@/lib/utils';
import { getWalletAccentColorClass } from '@/pages/setup/setup-storage';

type DestinationTab = 'wallet' | 'beneficiary';

function formatShortDate(isoDate?: string): string {
  if (!isoDate) {
    return 'Recent';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Recent';
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatNextExpectedShort(expectedDay: number | null | undefined): string {
  if (!expectedDay) {
    return 'Not set';
  }
  const now = new Date();
  const candidate = new Date(now.getFullYear(), now.getMonth(), expectedDay);
  if (candidate < now) {
    candidate.setMonth(candidate.getMonth() + 1);
  }
  return candidate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Primary Destination tab (`/destinations`) matching Figma's Wallet & Beneficiary
 * screens, carousels, empty state, and Create/Add overlays.
 */
export function DestinationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const activeTab: DestinationTab =
    searchParams.get('tab') === 'beneficiary' ? 'beneficiary' : 'wallet';

  const [wallets, setWallets] = useState<WalletWithRule[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryWithRule[]>([]);
  const [recentWalletTx, setRecentWalletTx] = useState<TransactionRecord[]>([]);
  const [desktopWalletTx, setDesktopWalletTx] = useState<TransactionRecord[]>(
    [],
  );
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [beneficiaryModalOpen, setBeneficiaryModalOpen] = useState(false);
  const [editingBeneficiary, setEditingBeneficiary] =
    useState<BeneficiaryWithRule | null>(null);
  const [mutatingBeneficiaryId, setMutatingBeneficiaryId] = useState<
    string | null
  >(null);
  const [successInfo, setSuccessInfo] = useState<{
    title: string;
    description: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDestinations = useCallback(async () => {
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const [walletList, beneficiaryList, txResult, notifications] =
        await Promise.all([
          listWalletsWithRules(),
          listBeneficiariesWithRules(),
          listTransactions({ limit: 25 }),
          listInAppNotifications().catch(() => []),
        ]);

      const walletRelatedTx = txResult.transactions.filter(
        (tx) =>
          tx.txType === 'wallet_allocation' ||
          tx.txType === 'wallet_to_salary' ||
          tx.txType === 'salary_receipt',
      );

      setWallets(walletList);
      setBeneficiaries(beneficiaryList);
      setDesktopWalletTx(walletRelatedTx);
      setRecentWalletTx(walletRelatedTx.slice(0, 6));
      setHasUnreadNotifications(notifications.some((item) => !item.readAt));
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load destinations right now.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDestinations();
  }, [loadDestinations]);

  function handleTabSwitch(tab: DestinationTab) {
    setSearchParams({ tab });
  }

  async function handleDeleteBeneficiary(beneficiary: BeneficiaryWithRule) {
    setMutatingBeneficiaryId(beneficiary.id);
    setErrorMessage(null);
    try {
      await deleteBeneficiary(beneficiary.id);
      await loadDestinations();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to delete Beneficiary.',
      );
    } finally {
      setMutatingBeneficiaryId(null);
    }
  }

  const nextSplitLabel = formatNextExpectedShort(user?.expectedSalaryDay);

  return (
    <>
      <DesktopDestinationsView
        activeTab={activeTab}
        wallets={wallets}
        beneficiaries={beneficiaries}
        walletActivities={desktopWalletTx}
        nextSplitLabel={nextSplitLabel}
        isLoading={isLoading}
        errorMessage={errorMessage}
        mutatingBeneficiaryId={mutatingBeneficiaryId}
        hasUnreadNotifications={hasUnreadNotifications}
        onTabChange={handleTabSwitch}
        onCreateWallet={() => setWalletModalOpen(true)}
        onAddBeneficiary={() => {
          setEditingBeneficiary(null);
          setBeneficiaryModalOpen(true);
        }}
        onEditBeneficiary={(beneficiary) => {
          setEditingBeneficiary(beneficiary);
          setBeneficiaryModalOpen(true);
        }}
        onDeleteBeneficiary={(beneficiary) =>
          void handleDeleteBeneficiary(beneficiary)
        }
      />

      <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] sm:p-6 md:hidden">
      <div className="flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-x-clip bg-[#F7F7F7] sm:min-h-[820px] sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-sm">
        <div className="flex flex-1 flex-col">
          <header className="border-b border-slate-200/70 bg-white px-5 pb-4 pt-6">
            <h1 className="text-center text-[20px] font-semibold leading-[28px] text-slate-900">
              Destination
            </h1>

            <div
              role="tablist"
              aria-label="Destination type tabs"
              className="mx-auto mt-4 grid max-w-[260px] grid-cols-2 gap-2"
            >
              {(
                [
                  { id: 'wallet', label: 'Wallet' },
                  { id: 'beneficiary', label: 'Beneficiary' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => handleTabSwitch(tab.id)}
                  className={cn(
                    'rounded-xl border py-2 text-[14px] font-semibold transition-colors',
                    activeTab === tab.id
                      ? 'border-[#33A7F5] bg-[#33A7F5] text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </header>

          <main className="flex flex-1 flex-col px-5 py-5">
            {isLoading ? (
              <p className="py-14 text-center text-[14px] text-slate-500">
                Loading {activeTab === 'wallet' ? 'Wallets' : 'Beneficiaries'}...
              </p>
            ) : errorMessage ? (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
              >
                {errorMessage}
              </div>
            ) : activeTab === 'wallet' ? (
              <div className="space-y-5">
                {wallets.length > 0 ? (
                  <div className="space-y-2.5">
                    <div
                      onScroll={(event) => {
                        const el = event.currentTarget;
                        const index = Math.round(
                          el.scrollLeft / Math.max(1, el.clientWidth * 0.85),
                        );
                        setActiveSlideIndex(index);
                      }}
                      className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1"
                    >
                      {wallets.map((wallet, index) => {
                        const progress = Math.min(
                          100,
                          Math.max(0, wallet.targetProgressPercent ?? 0),
                        );
                        const dotClass = getWalletAccentColorClass(
                          wallet.id,
                          index,
                        );

                        const gradientThemes = [
                          'border-[#D6F0DF] bg-gradient-to-br from-[#E3FAEB] via-[#F2FCF5] to-white',
                          'border-[#FADBD4] bg-gradient-to-br from-[#FFE8E2] via-[#FFF4F1] to-white',
                          'border-[#E4D9FF] bg-gradient-to-br from-[#EFE8FF] via-[#F9F6FF] to-white',
                        ];
                        const cardGradient =
                          gradientThemes[index % gradientThemes.length] ??
                          gradientThemes[0];

                        return (
                          <div
                            key={wallet.id}
                            className={cn(
                              'w-[88%] shrink-0 snap-center rounded-2xl border p-4 shadow-xs',
                              cardGradient,
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={cn(
                                    'flex size-9 items-center justify-center rounded-xl text-white',
                                    dotClass,
                                  )}
                                >
                                  <WalletIcon className="size-4" />
                                </span>
                                <div>
                                  <h2 className="text-[14px] font-bold text-slate-900">
                                    {wallet.name}
                                  </h2>
                                  <p className="text-[11px] text-slate-500">
                                    {wallet.category}
                                  </p>
                                </div>
                              </div>

                              <span className="text-[14px] font-bold text-slate-900">
                                {formatMinorNaira(wallet.availableBalanceMinor)}
                              </span>
                            </div>

                            {wallet.targetAmountMinor ? (
                              <div className="mt-4 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] text-slate-500">
                                  <span>
                                    Target:{' '}
                                    {formatMinorNaira(wallet.targetAmountMinor)}
                                  </span>
                                  <span className="font-semibold text-slate-700">
                                    {Math.round(progress)}%
                                  </span>
                                </div>
                                <div className="relative h-3 w-full rounded-full bg-white/80">
                                  <div
                                    style={{
                                      width: `${progress}%`,
                                      backgroundImage:
                                        'repeating-linear-gradient(-45deg, #27272A 0px, #27272A 4px, #111827 4px, #111827 8px)',
                                    }}
                                    className="h-full rounded-full transition-all"
                                  />
                                  {progress > 0 ? (
                                    <span
                                      style={{
                                        left: `calc(${Math.min(96, Math.max(4, progress))}% - 8px)`,
                                      }}
                                      aria-hidden="true"
                                      className="absolute top-1/2 size-4 -translate-y-1/2 rounded-full border-2 border-slate-500 bg-gradient-to-br from-white to-slate-200 shadow-xs"
                                    />
                                  ) : null}
                                </div>
                              </div>
                            ) : (
                              <p className="mt-4 text-[11px] text-slate-400">
                                No target amount set
                              </p>
                            )}

                            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                              <span className="text-slate-400">
                                Created: {formatShortDate(wallet.createdAt)}
                              </span>
                              <Link
                                to={`/destinations/wallets/${wallet.id}`}
                                className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-[#33A7F5]"
                              >
                                <span>View wallet</span>
                                <ArrowUpRight className="size-3.5" />
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {wallets.length > 1 ? (
                      <div className="flex justify-center gap-1.5">
                        {wallets.map((wallet, idx) => (
                          <span
                            key={wallet.id}
                            className={cn(
                              'h-1.5 rounded-full transition-all',
                              idx === activeSlideIndex
                                ? 'w-5 bg-slate-900'
                                : 'w-1.5 bg-slate-300',
                            )}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
                    <p className="text-[14px] font-medium text-slate-500">
                      No Wallets created yet. Create your first goal Wallet
                      below.
                    </p>
                  </div>
                )}

                <Button
                  type="button"
                  onClick={() => setWalletModalOpen(true)}
                  className="mx-auto flex h-11 w-fit gap-1.5 rounded-xl bg-[#33A7F5] px-6 text-[15px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                >
                  <Plus className="size-4" />
                  Create Wallet
                </Button>

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[14px] font-bold text-slate-900">
                      Recent Activity
                    </h2>
                    <Link
                      to="/destinations/activities"
                      className="text-[14px] font-medium text-[#33A7F5] hover:underline"
                    >
                      See all
                    </Link>
                  </div>

                  {recentWalletTx.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-center text-[14px] text-slate-400">
                      No wallet activity recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {groupByMonthSection(recentWalletTx).map(([month, rows]) => (
                        <div key={month} className="space-y-2">
                          <h3 className="text-[13px] font-medium text-slate-500">
                            {month}
                          </h3>
                          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                            {rows.map((tx) => {
                              const outgoing = isOutgoingTransaction(tx.txType);
                              return (
                                <Link
                                  key={tx.id}
                                  to={`/history/${tx.id}`}
                                  className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-slate-50/70"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <LedgerDirectionIcon txType={tx.txType} />
                                    <div className="min-w-0">
                                      <p className="truncate text-[14px] font-semibold text-slate-900">
                                        {formatTransactionDestinationName(tx)}
                                      </p>
                                      <p className="text-[11px] text-slate-400">
                                        {formatShortDate(tx.createdAt)}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="shrink-0 text-right">
                                    <p
                                      className={cn(
                                        'text-[14px] font-bold',
                                        outgoing
                                          ? 'text-[#F04438]'
                                          : 'text-[#12B76A]',
                                      )}
                                    >
                                      {outgoing ? '-' : '+'}
                                      {formatMinorNaira(tx.amountMinor)}
                                    </p>
                                    <span className="text-[10px] font-medium text-[#12B76A]">
                                      {formatTransactionStatusLabel(tx.status)}
                                    </span>
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-between gap-5">
                {beneficiaries.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                    <div
                      aria-hidden="true"
                      className="mb-4 flex flex-col items-center gap-1.5 opacity-70"
                    >
                      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
                        <span className="size-2.5 rounded-full bg-slate-300" />
                        <span className="h-1.5 w-12 rounded-full bg-slate-200" />
                      </div>
                      <div className="-ml-6 flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 shadow-xs">
                        <span className="size-2.5 rounded-full bg-slate-700" />
                        <span className="h-1.5 w-14 rounded-full bg-slate-300" />
                      </div>
                    </div>
                    <p className="text-[14px] font-semibold text-slate-600">
                      No Saved Beneficiary Yet
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {beneficiaries.map((beneficiary) => (
                      <Link
                        key={beneficiary.id}
                        to={`/destinations/beneficiaries/${beneficiary.id}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs transition-colors hover:bg-slate-50"
                      >
                        <div>
                          <p className="text-[14px] font-semibold text-slate-900">
                            {beneficiary.accountName || beneficiary.name}
                          </p>
                          <p className="mt-0.5 text-[14px] text-slate-500">
                            {beneficiary.bankName}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 text-right">
                          <div>
                            <p className="text-[11px] font-medium text-red-500">
                              Next Split
                            </p>
                            <p className="text-[11px] text-emerald-600">
                              {nextSplitLabel}
                            </p>
                          </div>
                          <ChevronRight className="size-4 text-slate-400" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                <Button
                  type="button"
                  onClick={() => setBeneficiaryModalOpen(true)}
                  className="h-11 w-full gap-1.5 rounded-xl bg-[#33A7F5] text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                >
                  <Plus className="size-4" />
                  Add Beneficiary
                </Button>
              </div>
            )}
          </main>
        </div>

        <AppBottomNav />
      </div>
      </div>

      <WalletFormModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        onSaved={() => {
          setWalletModalOpen(false);
          setSuccessInfo({
            title: 'Wallet Created Successfully',
            description: 'Your wallet has been created successfully!',
          });
          void loadDestinations();
        }}
      />

      <BeneficiaryFormModal
        open={beneficiaryModalOpen}
        initialBeneficiary={editingBeneficiary}
        onClose={() => {
          setBeneficiaryModalOpen(false);
          setEditingBeneficiary(null);
        }}
        onSaved={(_id, isEdit) => {
          setBeneficiaryModalOpen(false);
          setEditingBeneficiary(null);
          setSuccessInfo({
            title: isEdit
              ? 'Beneficiary Updated Successfully'
              : 'Beneficiary Added Successfully',
            description: isEdit
              ? 'Your beneficiary details have been updated.'
              : 'Your beneficiary has been saved successfully!',
          });
          void loadDestinations();
        }}
      />

      <DestinationSuccessModal
        open={successInfo !== null}
        title={successInfo?.title ?? ''}
        description={successInfo?.description ?? ''}
        onClose={() => setSuccessInfo(null)}
      />
    </>
  );
}
