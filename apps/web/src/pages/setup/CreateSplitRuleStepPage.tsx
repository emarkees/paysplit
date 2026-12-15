import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Users, Wallet } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  createSplitRule,
  listBeneficiaries,
  listWallets,
  nairaInputToMinorString,
  percentInputToBps,
  type AllocationMethod,
  type BeneficiarySummary,
  type DestinationType,
  type WalletSummary,
} from '@/api/setup-api';
import {
  DestinationPickerSheet,
  type PickerItem,
} from '@/components/setup/DestinationPickerSheet';
import { SetupShell } from '@/components/setup/SetupShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';
import { cn } from '@/lib/utils';
import { getWalletAccentColorClass } from './setup-storage';

interface SplitStepLocationState {
  createdWalletId?: string;
  createdBeneficiaryId?: string;
}

const PRIORITY_OPTIONS = Array.from({ length: 10 }, (_, index) => index + 1);

/**
 * Setup Checklist Step 4 ("Create Split Rule") matching Figma Screens 4, 5, and both
 * "Choose Beneficiary" / "Choose Wallet" bottom-sheet overlays.
 */
export function CreateSplitRuleStepPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const state = (location.state as SplitStepLocationState | null) ?? {};

  const [wallets, setWallets] = useState<WalletSummary[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiarySummary[]>([]);

  const [ruleName, setRuleName] = useState('');
  const [priority, setPriority] = useState(10);
  const [destinationType, setDestinationType] =
    useState<DestinationType>('wallet');
  const [selectedWalletId, setSelectedWalletId] = useState(
    state.createdWalletId ?? '',
  );
  const [selectedBeneficiaryId, setSelectedBeneficiaryId] = useState(
    state.createdBeneficiaryId ?? '',
  );
  const [allocationMethod, setAllocationMethod] =
    useState<AllocationMethod>('fixed');
  const [allocationValue, setAllocationValue] = useState('');

  const [pickerOpen, setPickerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDestinations() {
      try {
        const [walletList, beneficiaryList] = await Promise.all([
          listWallets(),
          listBeneficiaries(),
        ]);
        if (!active) {
          return;
        }
        setWallets(walletList);
        setBeneficiaries(beneficiaryList);
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to load your Wallets and Beneficiaries.',
          );
        }
      }
    }

    void loadDestinations();
    return () => {
      active = false;
    };
  }, []);

  const selectedWallet = wallets.find((item) => item.id === selectedWalletId);
  const selectedBeneficiary = beneficiaries.find(
    (item) => item.id === selectedBeneficiaryId,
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!ruleName.trim()) {
      setErrorMessage('Please enter a name for this split rule.');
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

    setIsSubmitting(true);
    try {
      await createSplitRule({
        name: ruleName.trim(),
        destinationType,
        destinationId,
        allocationMethod,
        ...(fixedAmountMinor ? { fixedAmountMinor } : {}),
        ...(percentageBps ? { percentageBps } : {}),
        priority,
        // Backend allows activating rules immediately once KYC is approved; otherwise creates a draft rule.
        activate: Boolean(user?.emailVerified && user?.kycStatus === 'approved'),
      });

      navigate('/dashboard', {
        replace: true,
        state: {
          setupCompletedMessage:
            'Salary partition setup complete! Your split rule is ready.',
        },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to create your split rule.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SetupShell currentStep={4} backTo="/onboarding/setup/beneficiary">
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col justify-between gap-6"
        noValidate
      >
        <div className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 md:text-[18px]">
            <span className="hidden md:inline">Create First Split Rule</span>
            <span className="md:hidden">Create Split Rule</span>
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rule-name" className="text-[14px] text-[#344054]">
                Rule Name *
              </Label>
              <Input
                id="rule-name"
                placeholder="e.g Emergency Buffer"
                value={ruleName}
                onChange={(event) => setRuleName(event.target.value)}
                className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px] focus-visible:bg-white"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rule-priority" className="text-[14px] text-[#344054]">
                Priority
              </Label>
              <select
                id="rule-priority"
                value={String(priority)}
                onChange={(event) => setPriority(Number(event.target.value))}
                className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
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

          <fieldset className="space-y-2">
            <legend className="text-[14px] font-medium text-[#344054]">
              Destination Type *
            </legend>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div
                className={cn(
                  'relative flex items-center justify-between rounded-[14px] border p-3.5 transition-colors',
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
                      htmlFor="dest-type-wallet"
                      className="block cursor-pointer text-[14px] font-semibold text-slate-900 after:absolute after:inset-0"
                    >
                      Move to Wallet
                    </label>
                    <p className="truncate text-[12px] text-slate-500">
                      Internal budget, savings account.
                    </p>
                  </div>
                </div>

                <input
                  id="dest-type-wallet"
                  type="radio"
                  name="destinationType"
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
                  'relative flex items-center justify-between rounded-[14px] border p-3.5 transition-colors',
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
                      htmlFor="dest-type-beneficiary"
                      className="block cursor-pointer text-[14px] font-semibold text-slate-900 after:absolute after:inset-0"
                    >
                      Send to Beneficiary
                    </label>
                    <p className="truncate text-[12px] text-slate-500">
                      External bank payout
                    </p>
                  </div>
                </div>

                <input
                  id="dest-type-beneficiary"
                  type="radio"
                  name="destinationType"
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
            <Label htmlFor="rule-destination-trigger" className="text-[14px] text-[#344054]">
              {destinationType === 'wallet'
                ? 'Select Wallet *'
                : 'Select Beneficiary *'}
            </Label>
            <button
              id="rule-destination-trigger"
              type="button"
              onClick={() => setPickerOpen(true)}
              className="flex h-[50px] w-full items-center justify-between rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-left text-[14px] text-slate-900 transition-colors hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
            >
              <span
                className={
                  (destinationType === 'wallet' && !selectedWallet) ||
                    (destinationType === 'beneficiary' && !selectedBeneficiary)
                    ? 'text-slate-400'
                    : 'font-medium text-slate-900'
                }
              >
                {destinationType === 'wallet'
                  ? selectedWallet?.name ?? 'Select wallet'
                  : selectedBeneficiary
                    ? `${selectedBeneficiary.accountName} (${selectedBeneficiary.bankName})`
                    : 'Select beneficiary'}
              </span>
              <ChevronDown className="size-4 text-slate-500" />
            </button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="allocation-value" className="text-[14px] text-[#344054]">
              Allocation Method &amp; Value *
            </Label>

            {/* Mobile Composite Method + Value Input matching Figma `Salary Partition` (`steps/746`) */}
            <div className="flex h-[50px] w-full items-center overflow-hidden rounded-[12px] border border-[#D0D5DD] bg-white focus-within:ring-2 focus-within:ring-[#33A7F5] md:hidden">
              <select
                aria-label="Allocation method"
                value={allocationMethod}
                onChange={(event) => {
                  setAllocationMethod(
                    event.target.value as 'fixed' | 'percentage',
                  );
                  setAllocationValue('');
                }}
                className="h-full border-r border-slate-200 bg-transparent px-3.5 text-[14px] font-medium text-slate-700 focus:outline-none"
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
                className="h-full flex-1 rounded-none border-0 bg-transparent px-3.5 text-[14px] shadow-none focus-visible:ring-0"
                required
              />
            </div>

            {/* Desktop Pill Switcher + Input (`md+`) */}
            <div className="hidden space-y-2 md:block">
              <div className="inline-flex gap-1 rounded-[10px] border border-slate-200/80 bg-[#F4F5F7] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAllocationMethod('fixed');
                    setAllocationValue('');
                  }}
                  className={cn(
                    'cursor-pointer rounded-[8px] px-3 py-1.5 text-[13px] font-medium transition-colors',
                    allocationMethod === 'fixed'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  Fix Amount (₦)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAllocationMethod('percentage');
                    setAllocationValue('');
                  }}
                  className={cn(
                    'cursor-pointer rounded-[8px] px-3 py-1.5 text-[13px] font-medium transition-colors',
                    allocationMethod === 'percentage'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  Percentage (%)
                </button>
              </div>

              <Input
                id="allocation-value"
                inputMode="decimal"
                placeholder={
                  allocationMethod === 'fixed'
                    ? 'e.g ₦30,000'
                    : 'e.g 15'
                }
                value={allocationValue}
                onChange={(event) => setAllocationValue(event.target.value)}
                className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px] focus-visible:bg-white"
                required
              />
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}
        </div>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-12 w-full rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3] md:h-[56px]"
        >
          {isSubmitting ? (
            'Completing Setup...'
          ) : (
            <>
              <span className="hidden md:inline">
                Complete Setup &amp; Launch Dashboard
              </span>
              <span className="md:hidden">Complete Setup</span>
            </>
          )}
        </Button>
      </form>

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
            ? 'No Wallets found yet. Go back to Step 2 to create your first Wallet.'
            : 'No Beneficiaries found yet. Go back to Step 3 to add your first Beneficiary.'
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
    </SetupShell>
  );
}
