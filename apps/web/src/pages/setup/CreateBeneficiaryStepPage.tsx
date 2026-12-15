import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  createBeneficiary,
  listSupportedBanks,
  lookupBankAccount,
  type BankOption,
  type BeneficiaryCategory,
} from '@/api/setup-api';
import { SetupShell } from '@/components/setup/SetupShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface BeneficiaryStepLocationState {
  createdWalletId?: string;
}

const BENEFICIARY_CATEGORY_OPTIONS: BeneficiaryCategory[] = [
  'Family',
  'Personal',
  'Rent',
  'Utilities',
  'Education',
  'Bills',
  'Other',
];

/**
 * Setup Checklist Step 3 ("Create first Recipient/Beneficiary") matching Figma Screen 3.
 * Loads supported banks from `GET /api/v1/beneficiaries/banks`, verifies 10-digit
 * account numbers via `POST /api/v1/beneficiaries/lookup`, and saves via `POST /api/v1/beneficiaries`.
 */
export function CreateBeneficiaryStepPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as BeneficiaryStepLocationState | null) ?? {};

  const [banks, setBanks] = useState<BankOption[]>([]);
  const [selectedBankCode, setSelectedBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedAccountName, setResolvedAccountName] = useState<string | null>(
    null,
  );
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [category, setCategory] = useState<BeneficiaryCategory | ''>('');
  const [narration, setNarration] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadBanks() {
      try {
        const list = await listSupportedBanks('NG');
        if (active) {
          setBanks(list);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to load supported banks.',
          );
        }
      }
    }

    void loadBanks();
    return () => {
      active = false;
    };
  }, []);

  // Automatically resolve the bank account holder name once 10 digits & a bank are chosen.
  useEffect(() => {
    const cleanedNumber = accountNumber.replace(/\D/g, '');
    if (!selectedBankCode || cleanedNumber.length !== 10) {
      setResolvedAccountName(null);
      setLookupError(null);
      return;
    }

    let active = true;
    async function resolveAccount() {
      setIsLookingUp(true);
      setLookupError(null);
      setResolvedAccountName(null);

      try {
        const resolved = await lookupBankAccount({
          bankCode: selectedBankCode,
          accountNumber: cleanedNumber,
        });
        if (active) {
          setResolvedAccountName(resolved.accountName);
        }
      } catch (err) {
        if (active) {
          setLookupError(
            err instanceof Error
              ? err.message
              : 'Could not verify account number.',
          );
        }
      } finally {
        if (active) {
          setIsLookingUp(false);
        }
      }
    }

    void resolveAccount();
    return () => {
      active = false;
    };
  }, [accountNumber, selectedBankCode]);

  const selectedBank = banks.find((item) => item.code === selectedBankCode);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!selectedBank) {
      setErrorMessage('Please select a bank name.');
      return;
    }

    const cleanedNumber = accountNumber.replace(/\D/g, '');
    if (cleanedNumber.length !== 10) {
      setErrorMessage('Account number must be 10 digits.');
      return;
    }

    if (!resolvedAccountName) {
      setErrorMessage(
        'Wait for account name verification to finish before continuing.',
      );
      return;
    }

    if (!category) {
      setErrorMessage('Please select a beneficiary category.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createBeneficiary({
        name: resolvedAccountName,
        category,
        bankName: selectedBank.name,
        bankCode: selectedBank.code,
        accountNumber: cleanedNumber,
        ...(narration.trim() ? { narration: narration.trim() } : {}),
      });

      navigate('/onboarding/setup/split-rule', {
        state: {
          createdWalletId: state.createdWalletId,
          createdBeneficiaryId: created.id,
        },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to save recipient/beneficiary.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SetupShell currentStep={3} backTo="/onboarding/setup/wallet">
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col justify-between gap-6"
        noValidate
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 md:text-[18px]">
              Create First Recipient/Beneficiary
            </h2>
            <Link
              to="/onboarding/setup/split-rule"
              state={{ createdWalletId: state.createdWalletId }}
              className="shrink-0 text-[14px] font-medium text-[#33A7F5] hover:underline"
            >
              Skip step
            </Link>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ben-bank" className="text-[14px] text-[#344054]">
              Bank Name *
            </Label>
            <select
              id="ben-bank"
              value={selectedBankCode}
              onChange={(event) => setSelectedBankCode(event.target.value)}
              className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
              required
            >
              <option value="">e.g Access bank</option>
              {banks.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ben-account" className="text-[14px] text-[#344054]">
                Account Number (10 Digits)
              </Label>
              <Input
                id="ben-account"
                inputMode="numeric"
                maxLength={10}
                placeholder="e.g 1234567898"
                value={accountNumber}
                onChange={(event) =>
                  setAccountNumber(event.target.value.replace(/\D/g, ''))
                }
                className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px] focus-visible:bg-white"
                required
              />

              {isLookingUp ? (
                <p className="text-[13px] text-slate-500">
                  Verifying account name...
                </p>
              ) : resolvedAccountName ? (
                <p className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-600">
                  <span>{resolvedAccountName}</span>
                  <CheckCircle2 className="size-3.5 fill-emerald-600 text-white" />
                </p>
              ) : lookupError ? (
                <p className="text-[13px] text-red-600">{lookupError}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ben-category" className="text-[14px] text-[#344054]">
                Select Category
              </Label>
              <select
                id="ben-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as BeneficiaryCategory)
                }
                className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
                required
              >
                <option value="">Select</option>
                {BENEFICIARY_CATEGORY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ben-narration" className="text-[14px] text-[#344054]">
              Payment Narration / Reference Note (optional)
            </Label>
            <textarea
              id="ben-narration"
              rows={2}
              maxLength={200}
              placeholder="e.g., payment for rent"
              value={narration}
              onChange={(event) => setNarration(event.target.value)}
              className="flex w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-[14px] text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
            />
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

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Button
            asChild
            variant="outline"
            className="hidden h-12 rounded-[12px] border-[#D0D5DD] bg-white text-[16px] font-medium text-slate-700 hover:bg-slate-50 md:inline-flex md:h-[56px]"
          >
            <Link to="/onboarding/setup/wallet">Go Back</Link>
          </Button>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3] md:h-[56px]"
          >
            {isSubmitting ? 'Saving Beneficiary...' : 'Create Split Rule'}
          </Button>
        </div>
      </form>
    </SetupShell>
  );
}
