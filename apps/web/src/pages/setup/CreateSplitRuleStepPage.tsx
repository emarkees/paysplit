import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Landmark, Wallet } from 'lucide-react';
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
          <h2 className="text-base font-bold text-slate-900">
            Create Split Rule
          </h2>

          <div className="space-y-1.5">
            <Label htmlFor="rule-name" className="text-[14px] text-slate-700">
              Rule Name
            </Label>
            <Input
              id="rule-name"
              placeholder="e.g Emergency Buffer"
              value={ruleName}
              onChange={(event) => setRuleName(event.target.value)}
              className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rule-priority" className="text-[14px] text-slate-700">
              Priority
            </Label>
            <select
              id="rule-priority"
              value={String(priority)}
              onChange={(event) => setPriority(Number(event.target.value))}
              className="flex h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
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

          <fieldset className="space-y-2">
            <legend className="text-[14px] font-medium text-slate-700">
              Destination Type *
            </legend>

            <div
              className={cn(
                'relative flex items-center justify-between rounded-2xl border p-3.5 transition-colors',
                destinationType === 'wallet'
                  ? 'border-slate-900 bg-white shadow-xs'
                  : 'border-slate-200 bg-slate-50/50',
              )}
            >
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Wallet className="size-4" />
                </span>
                <div>
                  <label
                    htmlFor="dest-type-wallet"
                    className="block cursor-pointer text-[14px] font-semibold text-slate-900 after:absolute after:inset-0"
                  >
                    Move to Wallet
                  </label>
                  <p className="text-[14px] text-slate-500">
                    Internal budget, savings account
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
                className="relative z-10 size-4 accent-slate-900"
              />
            </div>

            <div
              className={cn(
                'relative flex items-center justify-between rounded-2xl border p-3.5 transition-colors',
                destinationType === 'beneficiary'
                  ? 'border-slate-900 bg-white shadow-xs'
                  : 'border-slate-200 bg-slate-50/50',
              )}
            >
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <Landmark className="size-4" />
                </span>
                <div>
                  <label
                    htmlFor="dest-type-beneficiary"
                    className="block cursor-pointer text-[14px] font-semibold text-slate-900 after:absolute after:inset-0"
                  >
                    Send to Beneficiary
                  </label>
                  <p className="text-[14px] text-slate-500">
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
                className="relative z-10 size-4 accent-slate-900"
              />
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor="rule-destination-trigger" className="text-[14px] text-slate-700">
              {destinationType === 'wallet'
                ? 'Select Wallet'
                : 'Select Beneficiary'}
            </Label>
            <button
              id="rule-destination-trigger"
              type="button"
              onClick={() => setPickerOpen(true)}
              className="flex h-12 w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-left text-[14px] text-slate-900 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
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
                  ? selectedWallet?.name ?? 'Select'
                  : selectedBeneficiary
                    ? `${selectedBeneficiary.accountName} (${selectedBeneficiary.bankName})`
                    : 'Select'}
              </span>
              <ChevronDown className="size-4 text-slate-500" />
            </button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="allocation-value" className="text-[14px] text-slate-700">
              Allocation Method &amp; Value
            </Label>
            <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#33A7F5]">
              <select
                aria-label="Allocation method"
                value={allocationMethod}
                onChange={(event) => {
                  setAllocationMethod(event.target.value as AllocationMethod);
                  setAllocationValue('');
                }}
                className="h-12 border-r border-slate-200 bg-transparent px-3 text-[14px] font-medium text-slate-800 focus:outline-none"
              >
                <option value="fixed">Fixed</option>
                <option value="percentage">Percentage</option>
              </select>

              <Input
                id="allocation-value"
                inputMode="decimal"
                placeholder={
                  allocationMethod === 'fixed'
                    ? 'amount in naira'
                    : 'percentage (e.g. 15)'
                }
                value={allocationValue}
                onChange={(event) => setAllocationValue(event.target.value)}
                className="h-12 flex-1 border-0 bg-transparent text-[14px] shadow-none focus-visible:ring-0"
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
          className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
        >
          {isSubmitting ? 'Completing Setup...' : 'Complete Setup'}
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
