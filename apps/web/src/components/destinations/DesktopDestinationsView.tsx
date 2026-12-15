import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Wallet as WalletIcon,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatMinorNaira } from '@/api/dashboard-api';
import type {
  BeneficiaryWithRule,
  WalletWithRule,
} from '@/api/destinations-api';
import {
  formatTransactionCategoryTag,
  isOutgoingTransaction,
  type TransactionRecord,
} from '@/api/history-api';
import {
  formatLedgerDateTime,
  formatTransactionDestinationName,
  getLedgerAmountColorClass,
} from '@/components/history/transaction-formatters';
import {
  LedgerDirectionIcon,
  LedgerStatusBadge,
  TransactionDetailsModal,
} from '@/components/history/TransactionDetailsModal';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type DestinationTab = 'wallet' | 'beneficiary';
type WalletActivityFilter = 'all' | 'in' | 'out';
type BeneficiaryStatusFilter = 'all' | 'active' | 'paused';

const WALLET_CARD_THEMES = [
  {
    bg: 'bg-gradient-to-br from-[#E3FAEB] via-[#F2FCF5] to-white border-[#D6F0DF]',
    iconBg: 'bg-[#16A34A] text-white',
    Icon: WalletIcon,
  },
  {
    bg: 'bg-gradient-to-br from-[#FFE8E2] via-[#FFF4F1] to-white border-[#FADBD4]',
    iconBg: 'bg-[#F04438] text-white',
    Icon: Activity,
  },
  {
    bg: 'bg-gradient-to-br from-[#EFE8FF] via-[#F9F6FF] to-white border-[#E4D9FF]',
    iconBg: 'bg-[#7F56D9] text-white',
    Icon: ShieldAlert,
  },
];

const DARK_STRIPED_BAR =
  'repeating-linear-gradient(-45deg, #27272A 0px, #27272A 5px, #111827 5px, #111827 10px)';

interface DesktopDestinationsViewProps {
  activeTab: DestinationTab;
  wallets: WalletWithRule[];
  beneficiaries: BeneficiaryWithRule[];
  walletActivities: TransactionRecord[];
  nextSplitLabel: string;
  isLoading: boolean;
  errorMessage: string | null;
  mutatingBeneficiaryId: string | null;
  hasUnreadNotifications: boolean;
  onTabChange: (tab: DestinationTab) => void;
  onCreateWallet: () => void;
  onAddBeneficiary: () => void;
  onEditBeneficiary: (beneficiary: BeneficiaryWithRule) => void;
  onDeleteBeneficiary: (beneficiary: BeneficiaryWithRule) => void;
}

function formatCreatedShortDate(isoDate?: string): string {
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

/**
 * Desktop (`md+`) Destinations workspace (`Wallets` & `Beneficiary` tabs)
 * matching Figma `My Wallet / Destinations` (`node-id=6170-44875`).
 */
export function DesktopDestinationsView({
  activeTab,
  wallets,
  beneficiaries,
  walletActivities,
  nextSplitLabel,
  isLoading,
  errorMessage,
  mutatingBeneficiaryId,
  hasUnreadNotifications,
  onTabChange,
  onCreateWallet,
  onAddBeneficiary,
  onEditBeneficiary,
  onDeleteBeneficiary,
}: DesktopDestinationsViewProps) {
  const navigate = useNavigate();

  const [activitySearch, setActivitySearch] = useState('');
  const [activityFilter, setActivityFilter] =
    useState<WalletActivityFilter>('all');
  const [selectedActivityIds, setSelectedActivityIds] = useState<string[]>([]);
  const [activeTransaction, setActiveTransaction] =
    useState<TransactionRecord | null>(null);

  const [beneficiarySearch, setBeneficiarySearch] = useState('');
  const [beneficiaryFilter, setBeneficiaryFilter] =
    useState<BeneficiaryStatusFilter>('all');
  const [selectedBeneficiaryIds, setSelectedBeneficiaryIds] = useState<
    string[]
  >([]);

  const filteredActivities = useMemo(() => {
    const query = activitySearch.trim().toLowerCase();
    return walletActivities.filter((tx) => {
      if (activityFilter === 'in' && tx.txType !== 'wallet_allocation') {
        return false;
      }
      if (activityFilter === 'out' && tx.txType !== 'wallet_to_salary') {
        return false;
      }
      if (!query) {
        return true;
      }
      const target = `${tx.reference} ${tx.destination} ${tx.description}`.toLowerCase();
      return target.includes(query);
    });
  }, [activityFilter, activitySearch, walletActivities]);

  const filteredBeneficiaries = useMemo(() => {
    const query = beneficiarySearch.trim().toLowerCase();
    return beneficiaries.filter((item) => {
      const ruleStatus = item.linkedRule?.status ?? 'none';
      if (beneficiaryFilter === 'active' && ruleStatus !== 'active') {
        return false;
      }
      if (beneficiaryFilter === 'paused' && ruleStatus !== 'paused') {
        return false;
      }
      if (!query) {
        return true;
      }
      const target =
        `${item.accountName} ${item.name} ${item.bankName} ${item.category}`.toLowerCase();
      return target.includes(query);
    });
  }, [beneficiaries, beneficiaryFilter, beneficiarySearch]);

  const allActivitiesSelected =
    filteredActivities.length > 0 &&
    filteredActivities.every((tx) => selectedActivityIds.includes(tx.id));

  const allBeneficiariesSelected =
    filteredBeneficiaries.length > 0 &&
    filteredBeneficiaries.every((b) => selectedBeneficiaryIds.includes(b.id));

  return (
    <div className="hidden min-h-screen bg-[#FBFDFF] md:block">
      <WebTopNav
        activeTab="destinations"
        hasUnreadNotifications={hasUnreadNotifications}
      />

      <main className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-6 lg:px-9">
        {/* Page Header */}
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
            <span className="text-slate-400">Destinations</span>
          </nav>
        </div>

        {/* Outer Container Card */}
        <div className="space-y-5 rounded-[32px] border border-[#E4E4E4] bg-white p-5">
          {/* Sub-Tabs & Primary CTA */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Destination sections"
              className="inline-flex items-center rounded-[12px] border border-[#EAECF0] bg-[#F9FAFB] p-1"
            >
              {(
                [
                  { id: 'wallet', label: 'Wallets' },
                  { id: 'beneficiary', label: 'Beneficiary' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={cn(
                    'rounded-[9px] px-4 py-1.5 text-[13px] transition-colors',
                    activeTab === tab.id
                      ? 'bg-white font-semibold text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'wallet' ? (
              <Button
                type="button"
                onClick={onCreateWallet}
                className="h-10 gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
              >
                <Plus className="size-4" />
                Create Wallet
              </Button>
            ) : (
              <Button
                type="button"
                onClick={onAddBeneficiary}
                className="h-10 gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
              >
                <Plus className="size-4" />
                Add beneficiary
              </Button>
            )}
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          {isLoading ? (
            <p className="py-16 text-center text-[14px] text-slate-500">
              Loading {activeTab === 'wallet' ? 'Wallets' : 'Beneficiaries'}...
            </p>
          ) : activeTab === 'wallet' ? (
            <>
              {/* Wallet Gradient Cards Grid */}
              {wallets.length === 0 ? (
                <div className="rounded-[20px] border border-dashed border-slate-300 bg-slate-50/50 py-12 text-center">
                  <p className="text-[15px] font-semibold text-slate-700">
                    No Wallets created yet
                  </p>
                  <p className="mt-1 text-[13px] text-slate-400">
                    Create your first goal Wallet to automate monthly salary
                    allocations.
                  </p>
                  <Button
                    type="button"
                    onClick={onCreateWallet}
                    className="mt-4 h-9 rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-semibold text-white hover:bg-[#2396e3]"
                  >
                    Create Wallet
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {wallets.map((wallet, index) => {
                    const theme =
                      WALLET_CARD_THEMES[index % WALLET_CARD_THEMES.length] ??
                      WALLET_CARD_THEMES[0];
                    const CardIcon = theme?.Icon ?? WalletIcon;
                    const progress = Math.min(
                      100,
                      Math.max(0, wallet.targetProgressPercent ?? 0),
                    );

                    return (
                      <div
                        key={wallet.id}
                        className={cn(
                          'flex flex-col justify-between rounded-[20px] border p-5 transition-shadow hover:shadow-sm',
                          theme?.bg,
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={cn(
                                'flex size-10 shrink-0 items-center justify-center rounded-xl',
                                theme?.iconBg,
                              )}
                            >
                              <CardIcon className="size-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <h2 className="truncate text-[15px] font-semibold text-slate-900">
                                {wallet.name}
                              </h2>
                              <p className="text-[12px] text-slate-500">
                                {wallet.category}
                              </p>
                            </div>
                          </div>

                          <span className="shrink-0 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                            {formatMinorNaira(wallet.availableBalanceMinor)}
                          </span>
                        </div>

                        <div className="mt-5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500">
                              {wallet.targetAmountMinor
                                ? `Target: ${formatMinorNaira(wallet.targetAmountMinor)}`
                                : 'No target amount'}
                            </span>
                            {wallet.targetAmountMinor ? (
                              <span className="font-semibold text-slate-700">
                                {Math.round(progress)}%
                              </span>
                            ) : null}
                          </div>

                          <div className="relative mt-2 h-4 w-full rounded-full bg-white/80">
                            <div
                              style={{
                                width: `${wallet.targetAmountMinor ? progress : 0}%`,
                                backgroundImage: DARK_STRIPED_BAR,
                              }}
                              className="h-full rounded-full transition-all"
                            />
                            {wallet.targetAmountMinor && progress > 0 ? (
                              <span
                                style={{
                                  left: `calc(${Math.min(97, Math.max(3, progress))}% - 10px)`,
                                }}
                                aria-hidden="true"
                                className="absolute top-1/2 size-5 -translate-y-1/2 rounded-full border-2 border-slate-500 bg-gradient-to-br from-white to-slate-200 shadow-sm"
                              />
                            ) : null}
                          </div>
                        </div>

                        <div className="mt-5 flex items-center justify-between pt-2 text-[11px]">
                          <span className="text-slate-400">
                            Created: {formatCreatedShortDate(wallet.createdAt)}
                          </span>
                          <Link
                            to={`/destinations/wallets/${wallet.id}`}
                            className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-[#33A7F5]"
                          >
                            <span>View wallet</span>
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* All Wallet Activity Table */}
              <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[15px] font-semibold text-slate-900">
                    All Wallet Activity
                  </h2>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative w-[220px]">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                      <Input
                        type="search"
                        aria-label="Search wallet activity"
                        placeholder="Search"
                        value={activitySearch}
                        onChange={(event) =>
                          setActivitySearch(event.target.value)
                        }
                        className="h-9 rounded-[10px] border-[#E4E4E4] bg-white pl-8 text-[13px] placeholder:text-slate-400"
                      />
                    </div>

                    <div
                      role="tablist"
                      aria-label="Filter wallet activity direction"
                      className="inline-flex items-center rounded-[10px] border border-[#EAECF0] bg-[#F9FAFB] p-1"
                    >
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'in', label: 'Money in' },
                          { id: 'out', label: 'Money out' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={activityFilter === tab.id}
                          onClick={() => setActivityFilter(tab.id)}
                          className={cn(
                            'rounded-[7px] px-3 py-1 text-[12px] transition-colors',
                            activityFilter === tab.id
                              ? 'bg-white font-medium text-slate-900 shadow-xs'
                              : 'text-slate-500 hover:text-slate-900',
                          )}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  {filteredActivities.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center text-[13px] text-slate-400">
                      No wallet activity recorded yet.
                    </div>
                  ) : (
                    <table className="w-full min-w-[780px] text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-[#EAECF0] bg-[#FCFCFD] text-[12px] font-medium text-slate-400">
                          <th className="w-10 px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label="Select all wallet activity"
                              checked={allActivitiesSelected}
                              onChange={() =>
                                setSelectedActivityIds(
                                  allActivitiesSelected
                                    ? []
                                    : filteredActivities.map((tx) => tx.id),
                                )
                              }
                              className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                            />
                          </th>
                          <th className="px-3 py-3 font-medium">Reference</th>
                          <th className="px-3 py-3 font-medium">Destination</th>
                          <th className="px-3 py-3 font-medium">Category</th>
                          <th className="px-3 py-3 font-medium">Date</th>
                          <th className="px-3 py-3 font-medium">Status</th>
                          <th className="px-3 py-3 text-right font-medium">
                            Amount
                          </th>
                          <th className="w-10 px-3 py-3" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2F4F7]">
                        {filteredActivities.map((tx) => {
                          const outgoing = isOutgoingTransaction(tx.txType);
                          return (
                            <tr
                              key={tx.id}
                              onClick={() => setActiveTransaction(tx)}
                              className="cursor-pointer transition-colors hover:bg-slate-50/80"
                            >
                              <td
                                className="px-3 py-3.5"
                                onClick={(event) => event.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${tx.reference}`}
                                  checked={selectedActivityIds.includes(tx.id)}
                                  onChange={() =>
                                    setSelectedActivityIds((prev) =>
                                      prev.includes(tx.id)
                                        ? prev.filter((id) => id !== tx.id)
                                        : [...prev, tx.id],
                                    )
                                  }
                                  className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                                />
                              </td>
                              <td className="px-3 py-3.5 font-mono text-[12px] text-slate-600">
                                {tx.reference}
                              </td>
                              <td className="px-3 py-3.5">
                                <div className="flex items-center gap-2.5">
                                  <LedgerDirectionIcon txType={tx.txType} />
                                  <span className="font-medium text-slate-900">
                                    {formatTransactionDestinationName(tx)}
                                  </span>
                                </div>
                              </td>
                              <td className="px-3 py-3.5">
                                <span className="inline-flex rounded-[6px] border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                                  {formatTransactionCategoryTag(tx.txType)}
                                </span>
                              </td>
                              <td className="px-3 py-3.5 text-slate-500">
                                {formatLedgerDateTime(
                                  tx.postedAt ?? tx.createdAt,
                                )}
                              </td>
                              <td className="px-3 py-3.5">
                                <LedgerStatusBadge status={tx.status} />
                              </td>
                              <td
                                className={cn(
                                  'px-3 py-3.5 text-right font-semibold tabular-nums',
                                  getLedgerAmountColorClass(tx.txType),
                                )}
                              >
                                {outgoing ? '-' : ''}
                                {formatMinorNaira(tx.amountMinor)}
                              </td>
                              <td className="px-3 py-3.5 text-right">
                                <button
                                  type="button"
                                  aria-label={`Inspect ${tx.reference}`}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setActiveTransaction(tx);
                                  }}
                                  className="inline-flex size-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                                >
                                  <ChevronRight className="size-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#F2F4F7] pt-3 text-[12px] text-slate-400">
                  <span>
                    Showing {filteredActivities.length} of{' '}
                    {walletActivities.length} activity entries
                  </span>
                  <Link
                    to="/destinations/activities"
                    className="font-medium text-[#33A7F5] hover:underline"
                  >
                    View all
                  </Link>
                </div>
              </section>
            </>
          ) : (
            /* All Beneficiary Table */
            <section className="rounded-[20px] border border-[#EAECF0] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[15px] font-semibold text-slate-900">
                  All Beneficiary
                </h2>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative w-[220px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      type="search"
                      aria-label="Search beneficiaries"
                      placeholder="Search"
                      value={beneficiarySearch}
                      onChange={(event) =>
                        setBeneficiarySearch(event.target.value)
                      }
                      className="h-9 rounded-[10px] border-[#E4E4E4] bg-white pl-8 text-[13px] placeholder:text-slate-400"
                    />
                  </div>

                  <div
                    role="tablist"
                    aria-label="Filter beneficiaries by rule status"
                    className="inline-flex items-center rounded-[10px] border border-[#EAECF0] bg-[#F9FAFB] p-1"
                  >
                    {(['all', 'active', 'paused'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={beneficiaryFilter === tab}
                        onClick={() => setBeneficiaryFilter(tab)}
                        className={cn(
                          'rounded-[7px] px-3 py-1 text-[12px] capitalize transition-colors',
                          beneficiaryFilter === tab
                            ? 'bg-white font-medium text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-900',
                        )}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                {filteredBeneficiaries.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-14 text-center">
                    <p className="text-[14px] font-semibold text-slate-600">
                      No Saved Beneficiary Yet
                    </p>
                    <p className="mt-1 text-[12px] text-slate-400">
                      Add a recipient bank account to route automated salary
                      payouts.
                    </p>
                  </div>
                ) : (
                  <table className="w-full min-w-[760px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#EAECF0] bg-[#FCFCFD] text-[12px] font-medium text-slate-400">
                        <th className="w-10 px-3 py-3">
                          <input
                            type="checkbox"
                            aria-label="Select all beneficiaries"
                            checked={allBeneficiariesSelected}
                            onChange={() =>
                              setSelectedBeneficiaryIds(
                                allBeneficiariesSelected
                                  ? []
                                  : filteredBeneficiaries.map((b) => b.id),
                              )
                            }
                            className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                          />
                        </th>
                        <th className="px-3 py-3 font-medium">
                          Recipient / Entity
                        </th>
                        <th className="px-3 py-3 font-medium">Bank Name</th>
                        <th className="px-3 py-3 font-medium">
                          Account Number
                        </th>
                        <th className="px-3 py-3 font-medium">Category</th>
                        <th className="px-3 py-3 font-medium">Next split</th>
                        <th className="px-3 py-3 text-right font-medium">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F4F7]">
                      {filteredBeneficiaries.map((beneficiary) => {
                        const displayName =
                          beneficiary.accountName || beneficiary.name;
                        const isMutating =
                          mutatingBeneficiaryId === beneficiary.id;

                        return (
                          <tr
                            key={beneficiary.id}
                            onClick={() =>
                              navigate(
                                `/destinations/beneficiaries/${beneficiary.id}`,
                              )
                            }
                            className="cursor-pointer transition-colors hover:bg-slate-50/80"
                          >
                            <td
                              className="px-3 py-3.5"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                aria-label={`Select ${displayName}`}
                                checked={selectedBeneficiaryIds.includes(
                                  beneficiary.id,
                                )}
                                onChange={() =>
                                  setSelectedBeneficiaryIds((prev) =>
                                    prev.includes(beneficiary.id)
                                      ? prev.filter(
                                          (id) => id !== beneficiary.id,
                                        )
                                      : [...prev, beneficiary.id],
                                  )
                                }
                                className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                              />
                            </td>

                            <td className="px-3 py-3.5 font-medium text-slate-900">
                              {displayName}
                            </td>

                            <td className="px-3 py-3.5 text-slate-600">
                              {beneficiary.bankName}
                            </td>

                            <td className="px-3 py-3.5 font-mono text-[12px] text-slate-600">
                              {beneficiary.accountNumberMasked}
                            </td>

                            <td className="px-3 py-3.5">
                              <span className="inline-flex rounded-[6px] border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                                {beneficiary.category}
                              </span>
                            </td>

                            <td className="px-3 py-3.5 font-medium text-slate-700">
                              {nextSplitLabel}
                            </td>

                            <td
                              className="px-3 py-3.5"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <div className="flex items-center justify-end gap-1.5">
                                <Link
                                  to={`/destinations/beneficiaries/${beneficiary.id}`}
                                  title="View beneficiary"
                                  aria-label={`View ${displayName}`}
                                  className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                                >
                                  <Eye className="size-3.5" />
                                </Link>

                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() => onEditBeneficiary(beneficiary)}
                                  title="Edit beneficiary"
                                  aria-label={`Edit ${displayName}`}
                                  className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
                                >
                                  <Pencil className="size-3.5" />
                                </button>

                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() =>
                                    onDeleteBeneficiary(beneficiary)
                                  }
                                  title="Delete beneficiary"
                                  aria-label={`Delete ${displayName}`}
                                  className="inline-flex size-8 items-center justify-center rounded-lg text-[#F04438] transition-colors hover:bg-red-50 disabled:opacity-40"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#F2F4F7] pt-3 text-[12px] text-slate-400">
                <span>
                  Showing {filteredBeneficiaries.length} of{' '}
                  {beneficiaries.length} activity entries
                </span>
              </div>
            </section>
          )}
        </div>
      </main>

      <TransactionDetailsModal
        transaction={activeTransaction}
        onClose={() => setActiveTransaction(null)}
      />
    </div>
  );
}
