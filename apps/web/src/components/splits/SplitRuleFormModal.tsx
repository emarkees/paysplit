import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Users, Wallet } from 'lucide-react';
import {
  listBeneficiaries,
  listWallets,
  createSplitRule,
  nairaInputToMinorString,
  percentInputToBps,
  type AllocationMethod,
  type BeneficiarySummary,
  type DestinationType,
  type WalletSummary,
} from '@/api/setup-api';
import { updateSplitRule, type SplitRuleItem } from '@/api/split-rules-api';
import {
  DestinationPickerSheet,
  type PickerItem,
} from '@/components/setup/DestinationPickerSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { WaveModalHeader } from '@/components/ui/WaveModalHeader';
import { useAuth } from '@/context/useAuth';
import { cn } from '@/lib/utils';
import { getWalletAccentColorClass } from '@/pages/setup/setup-storage';

const PRIORITY_OPTIONS = Array.from({ length: 10 }, (_, index) => index + 1);

interface SplitRuleFormModalProps {
  open: boolean;
  initialRule?: SplitRuleItem | null;
  onClose: () => void;
  onSaved: (ruleId: string, isEdit: boolean) => void;
}

/**
 * Create / Edit Split Rule overlay modal matching the Figma Split Rules screens
 * with `Choose Wallet` and `Choose Beneficiary` nested bottom-sheet pickers.
 */
export function SplitRuleFormModal({
  open,
  initialRule,
  onClose,
  onSaved,
}: SplitRuleFormModalProps) {
  const { user } = useAuth();
  const isEdit = Boolean(initialRule);

  const [wallets, setWallets] = useState<WalletSummary[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiarySummary[]>([]);

  const initialValueString = initialRule
    ? initialRule.allocationMethod === 'percentage' &&
      initialRule.percentageBps !== null
      ? String(initialRule.percentageBps / 100)
      : initialRule.fixedAmountMinor
        ? String(BigInt(initialRule.fixedAmountMinor) / 100n)
        : ''
    : '';

  const [name, setName] = useState(initialRule?.name ?? '');
  const [priority, setPriority] = useState(initialRule?.priority ?? 10);
  const [destinationType, setDestinationType] = useState<DestinationType>(
    initialRule?.destinationType ?? 'wallet',
  );
  const [selectedWalletId, setSelectedWalletId] = useState(
    initialRule?.destinationType === 'wallet'
      ? (initialRule.destinationId ?? '')
      : '',
  );
  const [selectedBeneficiaryId, setSelectedBeneficiaryId] = useState(
    initialRule?.destinationType === 'beneficiary'
      ? (initialRule.destinationId ?? '')
      : '',
  );
  const [allocationMethod, setAllocationMethod] = useState<AllocationMethod>(
    initialRule?.allocationMethod ?? 'fixed',
  );
  const [allocationValue, setAllocationValue] = useState(initialValueString);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const syncedValue = initialRule
      ? initialRule.allocationMethod === 'percentage' &&
        initialRule.percentageBps !== null
        ? String(initialRule.percentageBps / 100)
        : initialRule.fixedAmountMinor
          ? String(BigInt(initialRule.fixedAmountMinor) / 100n)
          : ''
      : '';

    setName(initialRule?.name ?? '');
    setPriority(initialRule?.priority ?? 10);
    setDestinationType(initialRule?.destinationType ?? 'wallet');
    setSelectedWalletId(
      initialRule?.destinationType === 'wallet'
        ? (initialRule.destinationId ?? '')
        : '',
    );
    setSelectedBeneficiaryId(
      initialRule?.destinationType === 'beneficiary'
        ? (initialRule.destinationId ?? '')
        : '',
    );
    setAllocationMethod(initialRule?.allocationMethod ?? 'fixed');
    setAllocationValue(syncedValue);
    setErrorMessage(null);
  }, [initialRule, open]);

  useEffect(() => {
    if (!open || isEdit) {
      return;
    }

    let active = true;
    async function loadDestinations() {
      try {
        const [walletList, beneficiaryList] = await Promise.all([
          listWallets(),
          listBeneficiaries(),
        ]);
        if (active) {
          setWallets(walletList);
          setBeneficiaries(beneficiaryList);
        }
      } catch {
        // Handled cleanly if empty.
      }
    }

    void loadDestinations();
    return () => {
      active = false;
    };
  }, [isEdit, open]);

  if (!open) {
    return null;
  }

  const selectedWallet = wallets.find((w) => w.id === selectedWalletId);
  const selectedBeneficiary = beneficiaries.find(
    (b) => b.id === selectedBeneficiaryId,
  );

  const walletPickerItems: PickerItem[] = wallets.map((wallet, index) => ({
    id: wallet.id,
    title: wallet.name,
    dotClass: getWalletAccentColorClass(wallet.id, index),
  }));

  const beneficiaryPickerItems: PickerItem[] = beneficiaries.map((item) => ({
    id: item.id,
    title: item.accountName || item.name,
    subtitle: item.bankName,
  }));

  const kycApproved = Boolean(
    user?.emailVerified && user?.kycStatus === 'approved',
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Rule name is required.');
      return;
    }

    let fixedAmountMinor: string | undefined;
    let percentageBps: number | undefined;

    if (allocationMethod === 'fixed') {
      const converted = nairaInputToMinorString(allocationValue);
      if (!converted) {
        setErrorMessage('Enter a valid fixed Naira amount greater than 0.');
        return;
      }
      fixedAmountMinor = converted;
    } else {
      const convertedBps = percentInputToBps(allocationValue);
      if (!convertedBps) {
        setErrorMessage('Enter a percentage greater than 0 and up to 100.');
        return;
      }
      percentageBps = convertedBps;
    }

    if (initialRule) {
      setIsSubmitting(true);
      try {
        const updated = await updateSplitRule(initialRule.id, {
          name: name.trim(),
          allocationMethod,
          ...(fixedAmountMinor ? { fixedAmountMinor } : {}),
          ...(percentageBps ? { percentageBps } : {}),
          priority,
        });
        onSaved(updated.id, true);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to update split rule.',
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const destinationId =
      destinationType === 'wallet' ? selectedWalletId : selectedBeneficiaryId;

    if (!destinationId) {
      setErrorMessage(
        destinationType === 'wallet'
          ? 'Please select a destination Wallet.'
          : 'Please select a destination Beneficiary.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createSplitRule({
        name: name.trim(),
        destinationType,
        destinationId,
        allocationMethod,
        ...(fixedAmountMinor ? { fixedAmountMinor } : {}),
        ...(percentageBps ? { percentageBps } : {}),
        priority,
        activate: kycApproved,
      });
      onSaved(created.id, false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to create split rule.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[5px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Edit Split Rule' : 'Create Split Rule'}
    >
      <div className="relative max-h-[92vh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] bg-white pb-8 shadow-xl sm:max-w-[678px] sm:rounded-[20px]">
        <WaveModalHeader
          title={isEdit ? 'Edit Split Rule' : 'Create Split Rule'}
          description="Configure automatic distribution of incoming funds according"
          onClose={onClose}
        />

        <form onSubmit={handleSubmit} className="space-y-4 px-6 sm:px-7" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="modal-rule-name" className="text-[14px] text-slate-700">
                Rule Name *
              </Label>
              <Input
                id="modal-rule-name"
                placeholder="e.g Emergency Buffer"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-[50px] rounded-xl border-[#D0D5DD] bg-white text-[14px] focus-visible:bg-white sm:h-11 sm:border-slate-200 sm:bg-slate-50/70"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="modal-rule-priority"
                className="text-[14px] text-slate-700"
              >
                Priority
              </Label>
              <select
                id="modal-rule-priority"
                value={String(priority)}
                onChange={(event) => setPriority(Number(event.target.value))}
                className="flex h-[50px] w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] sm:h-11 sm:border-slate-200 sm:bg-slate-50/70"
              >
                {PRIORITY_OPTIONS.map((value) => (
                  <option key={value} value={String(value)}>
                    {value}
                    {value === 1
                      ? ' (Highest Priority)'
                      : value === 10
                        ? ' (Lowest Priority)'
                        : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!isEdit ? (
            <>
              <fieldset className="space-y-2">
                <legend className="text-[14px] font-medium text-slate-700">
                  Destination Type *
                </legend>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                  <div
                    className={cn(
                      'relative flex items-center justify-between rounded-2xl border p-3.5 transition-colors',
                      destinationType === 'wallet'
                        ? 'border-[#171918] bg-white ring-1 ring-[#171918]'
                        : 'border-slate-200/80 bg-[#F9FAFB]',
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                          destinationType === 'wallet'
                            ? 'bg-[#171918] text-white'
                            : 'bg-slate-200/70 text-slate-700',
                        )}
                      >
                        <Wallet className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <label
                          htmlFor="modal-dest-wallet"
                          className="block cursor-pointer text-[14px] font-semibold text-slate-900 after:absolute after:inset-0"
                        >
                          Move to Wallet
                        </label>
                        <p className="truncate text-[11px] text-slate-500">
                          Internal budget, savings account.
                        </p>
                      </div>
                    </div>

                    <input
                      id="modal-dest-wallet"
                      type="radio"
                      name="modalDestinationType"
                      value="wallet"
                      checked={destinationType === 'wallet'}
                      onChange={() => setDestinationType('wallet')}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                        destinationType === 'wallet'
                          ? 'border-[#171918]'
                          : 'border-slate-300',
                      )}
                    >
                      {destinationType === 'wallet' ? (
                        <span className="size-2.5 rounded-full bg-[#171918]" />
                      ) : null}
                    </span>
                  </div>

                  <div
                    className={cn(
                      'relative flex items-center justify-between rounded-2xl border p-3.5 transition-colors',
                      destinationType === 'beneficiary'
                        ? 'border-[#171918] bg-white ring-1 ring-[#171918]'
                        : 'border-slate-200/80 bg-[#F9FAFB]',
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                          destinationType === 'beneficiary'
                            ? 'bg-[#171918] text-white'
                            : 'bg-slate-200/70 text-slate-700',
                        )}
                      >
                        <Users className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <label
                          htmlFor="modal-dest-beneficiary"
                          className="block cursor-pointer text-[14px] font-semibold text-slate-900 after:absolute after:inset-0"
                        >
                          Send to Beneficiary
                        </label>
                        <p className="truncate text-[11px] text-slate-500">
                          External bank payout
                        </p>
                      </div>
                    </div>

                    <input
                      id="modal-dest-beneficiary"
                      type="radio"
                      name="modalDestinationType"
                      value="beneficiary"
                      checked={destinationType === 'beneficiary'}
                      onChange={() => setDestinationType('beneficiary')}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                        destinationType === 'beneficiary'
                          ? 'border-[#171918]'
                          : 'border-slate-300',
                      )}
                    >
                      {destinationType === 'beneficiary' ? (
                        <span className="size-2.5 rounded-full bg-[#171918]" />
                      ) : null}
                    </span>
                  </div>
                </div>
              </fieldset>

              <div className="space-y-1.5">
                <Label
                  htmlFor="modal-rule-dest-btn"
                  className="text-[14px] text-slate-700"
                >
                  {destinationType === 'wallet'
                    ? 'Select Wallet *'
                    : 'Select Beneficiary *'}
                </Label>
                <button
                  id="modal-rule-dest-btn"
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="flex h-[50px] w-full items-center justify-between rounded-xl border border-[#D0D5DD] bg-white px-3.5 text-left text-[14px] text-slate-900 hover:border-slate-400 sm:h-11 sm:border-slate-200 sm:bg-slate-50/70"
                >
                  <span
                    className={
                      (destinationType === 'wallet' && !selectedWallet) ||
                        (destinationType === 'beneficiary' &&
                          !selectedBeneficiary)
                        ? 'text-slate-400'
                        : 'font-medium text-slate-900'
                    }
                  >
                    {destinationType === 'wallet'
                      ? selectedWallet?.name ?? 'Select'
                      : selectedBeneficiary
                        ? `${selectedBeneficiary.accountName} (${selectedBeneficiary.bankName})`
                        : 'Select'}
                  </span>
                  <ChevronDown className="size-4 text-slate-500" />
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[14px] text-slate-600">
              Destination:{' '}
              <strong className="text-slate-900">
                {initialRule?.destination?.name ?? 'Destination'}
              </strong>
            </div>
          )}

          <div className="space-y-2">
            <Label
              htmlFor="modal-allocation-value"
              className="text-[14px] text-slate-700"
            >
              Allocation Method &amp; Value *
            </Label>

            {/* Mobile Composite Method + Value Input matching Figma `Create Split Rule` overlay */}
            <div className="flex h-[50px] w-full items-center overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-[#33A7F5] sm:hidden">
              <select
                aria-label="Allocation method"
                value={allocationMethod}
                onChange={(event) => {
                  const next = event.target.value as 'fixed' | 'percentage';
                  if (allocationMethod !== next) {
                    setAllocationMethod(next);
                    setAllocationValue('');
                  }
                }}
                className="h-full border-r border-slate-200 bg-transparent px-3 text-[14px] font-medium text-slate-700 focus:outline-none"
              >
                <option value="fixed">Fixed</option>
                <option value="percentage">Percentage</option>
              </select>

              <Input
                aria-label="Allocation amount or percentage"
                inputMode="decimal"
                placeholder={
                  allocationMethod === 'fixed'
                    ? 'amount in naira'
                    : 'percentage (e.g. 15)'
                }
                value={allocationValue}
                onChange={(event) => setAllocationValue(event.target.value)}
                className="h-full flex-1 rounded-none border-0 bg-transparent px-3 text-[14px] shadow-none focus-visible:ring-0"
                required
              />
            </div>

            {/* Tablet/Desktop Pill Switcher + Separate Input */}
            <div className="hidden space-y-2 sm:block">
              <div
                role="group"
                aria-label="Allocation method"
                className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1"
              >
                {(
                  [
                    { id: 'fixed', label: 'Fix Amount (₦)' },
                    { id: 'percentage', label: 'Percentage (%)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (allocationMethod !== opt.id) {
                        setAllocationMethod(opt.id);
                        setAllocationValue('');
                      }
                    }}
                    className={cn(
                      'rounded-lg px-3 py-1 text-[12px] font-medium transition-colors',
                      allocationMethod === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-900',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <Input
                id="modal-allocation-value"
                inputMode="decimal"
                placeholder={
                  allocationMethod === 'fixed'
                    ? 'e.g ₦30,000'
                    : 'e.g 15'
                }
                value={allocationValue}
                onChange={(event) => setAllocationValue(event.target.value)}
                className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
                required
              />
            </div>
          </div>

          {errorMessage ? (
            <p role="alert" className="text-[14px] text-red-600">
              {errorMessage}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
          >
            {isSubmitting
              ? 'Saving...'
              : isEdit
                ? 'Save Changes'
                : kycApproved
                  ? 'Activate Split Rule'
                  : 'Save Draft Rule'}
          </Button>
        </form>
      </div>

      <DestinationPickerSheet
        open={pickerOpen}
        title={
          destinationType === 'wallet' ? 'Choose Wallet' : 'Choose Beneficiary'
        }
        description={
          destinationType === 'wallet'
            ? 'Select the wallet you want to add to the split rule.'
            : 'Select the beneficiary you want to add to the split rule.'
        }
        items={
          destinationType === 'wallet'
            ? walletPickerItems
            : beneficiaryPickerItems
        }
        selectedId={
          destinationType === 'wallet'
            ? selectedWalletId
            : selectedBeneficiaryId
        }
        emptyMessage={
          destinationType === 'wallet'
            ? 'No Wallets found yet. Create a Wallet under Destination first.'
            : 'No Beneficiaries found yet. Add a Beneficiary under Destination first.'
        }
        onSelect={(pickedId) => {
          if (destinationType === 'wallet') {
            setSelectedWalletId(pickedId);
          } else {
            setSelectedBeneficiaryId(pickedId);
          }
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
