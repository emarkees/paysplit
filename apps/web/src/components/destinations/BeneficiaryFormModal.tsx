import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { updateBeneficiary, type BeneficiaryWithRule } from '@/api/destinations-api';
import {
  createBeneficiary,
  listSupportedBanks,
  lookupBankAccount,
  type BankOption,
  type BeneficiaryCategory,
} from '@/api/setup-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { WaveModalHeader } from '@/components/ui/WaveModalHeader';

const BENEFICIARY_CATEGORIES: BeneficiaryCategory[] = [
  'Family',
  'Personal',
  'Rent',
  'Utilities',
  'Education',
  'Bills',
  'Other',
];

interface BeneficiaryFormModalProps {
  open: boolean;
  initialBeneficiary?: BeneficiaryWithRule | null;
  onClose: () => void;
  onSaved: (beneficiaryId: string, isEdit: boolean) => void;
}

/**
 * Add / Edit Beneficiary bottom-sheet modal matching Figma "Overlay - Add Beneficiary"
 * with bank lookup, `Save`, and `Create Rule` CTAs.
 */
export function BeneficiaryFormModal({
  open,
  initialBeneficiary,
  onClose,
  onSaved,
}: BeneficiaryFormModalProps) {
  const navigate = useNavigate();
  const isEdit = Boolean(initialBeneficiary);

  const [banks, setBanks] = useState<BankOption[]>([]);
  const [selectedBankCode, setSelectedBankCode] = useState(
    initialBeneficiary?.bankCode ?? '',
  );
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedAccountName, setResolvedAccountName] = useState<string | null>(
    initialBeneficiary?.accountName ?? null,
  );
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [category, setCategory] = useState<BeneficiaryCategory>(
    initialBeneficiary?.category ?? 'Family',
  );
  const [narration, setNarration] = useState(
    initialBeneficiary?.narration ?? '',
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    setSelectedBankCode(initialBeneficiary?.bankCode ?? '');
    setAccountNumber('');
    setResolvedAccountName(initialBeneficiary?.accountName ?? null);
    setLookupError(null);
    setCategory(initialBeneficiary?.category ?? 'Family');
    setNarration(initialBeneficiary?.narration ?? '');
    setErrorMessage(null);
  }, [initialBeneficiary, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    let active = true;
    async function loadBanks() {
      try {
        const list = await listSupportedBanks('NG');
        if (active) {
          setBanks(list);
        }
      } catch {
        // Handled if bank list is empty.
      }
    }

    void loadBanks();
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    const cleaned = accountNumber.replace(/\D/g, '');
    if (!selectedBankCode || cleaned.length !== 10) {
      if (!isEdit || cleaned.length > 0) {
        setResolvedAccountName(null);
      }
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
          accountNumber: cleaned,
        });
        if (active) {
          setResolvedAccountName(resolved.accountName);
        }
      } catch (err) {
        if (active) {
          setLookupError(
            err instanceof Error ? err.message : 'Unable to verify account.',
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
  }, [accountNumber, isEdit, selectedBankCode]);

  if (!open) {
    return null;
  }

  const selectedBank = banks.find((item) => item.code === selectedBankCode);

  async function saveBeneficiaryRecord(): Promise<string | null> {
    setErrorMessage(null);
    const cleanedNumber = accountNumber.replace(/\D/g, '');

    if (initialBeneficiary) {
      if (cleanedNumber.length > 0 && cleanedNumber.length !== 10) {
        setErrorMessage('New account number must be 10 digits.');
        return null;
      }

      setIsSubmitting(true);
      try {
        const updated = await updateBeneficiary(initialBeneficiary.id, {
          category,
          narration: narration.trim() || null,
          ...(selectedBank ? { bankCode: selectedBank.code, bankName: selectedBank.name } : {}),
          ...(cleanedNumber.length === 10 ? { accountNumber: cleanedNumber } : {}),
        });
        return updated.id;
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to update Beneficiary.',
        );
        return null;
      } finally {
        setIsSubmitting(false);
      }
    }

    if (!selectedBank) {
      setErrorMessage('Please select a bank name.');
      return null;
    }

    if (cleanedNumber.length !== 10 || !resolvedAccountName) {
      setErrorMessage('Enter a verified 10-digit account number first.');
      return null;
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
      return created.id;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to add Beneficiary.',
      );
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = await saveBeneficiaryRecord();
    if (id) {
      onSaved(id, isEdit);
    }
  }

  async function handleSaveAndCreateRule() {
    const id = await saveBeneficiaryRecord();
    if (id) {
      onClose();
      navigate('/onboarding/setup/split-rule', {
        state: { createdBeneficiaryId: id },
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Edit Beneficiary' : 'Add Beneficiary'}
    >
      <div className="relative w-full max-w-[430px] overflow-hidden rounded-t-3xl bg-white pb-8 shadow-xl sm:max-w-[678px] sm:rounded-[20px]">
        <WaveModalHeader
          title={isEdit ? 'Edit Beneficiary' : 'Add Recipient/Beneficiary'}
          onClose={onClose}
        />

        <form onSubmit={handleSubmit} className="space-y-4 px-6 sm:px-7" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="modal-ben-bank" className="text-[14px] text-slate-700">
              Bank Name *
            </Label>
            <select
              id="modal-ben-bank"
              value={selectedBankCode}
              onChange={(event) => setSelectedBankCode(event.target.value)}
              className="flex h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
            >
              <option value="">e.g Access Bank</option>
              {banks.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label
                htmlFor="modal-ben-account"
                className="text-[14px] text-slate-700"
              >
                Account Number (10 Digits)
              </Label>
              <Input
                id="modal-ben-account"
                inputMode="numeric"
                maxLength={10}
                placeholder={
                  isEdit
                    ? `Leave blank to keep ${initialBeneficiary?.accountNumberMasked}`
                    : 'e.g 1234567898'
                }
                value={accountNumber}
                onChange={(event) =>
                  setAccountNumber(event.target.value.replace(/\D/g, ''))
                }
                className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
              />
              {isLookingUp ? (
                <p className="text-[13px] text-slate-500">Verifying account...</p>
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
              <Label
                htmlFor="modal-ben-category"
                className="text-[14px] text-slate-700"
              >
                Select Category
              </Label>
              <select
                id="modal-ben-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as BeneficiaryCategory)
                }
                className="flex h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
              >
                {BENEFICIARY_CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="modal-ben-narration"
              className="text-[14px] text-slate-700"
            >
              Payment Narration / Reference Note (optional)
            </Label>
            <Input
              id="modal-ben-narration"
              placeholder="e.g., payment for rent"
              value={narration}
              onChange={(event) => setNarration(event.target.value)}
              className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
            />
          </div>

          {errorMessage ? (
            <p role="alert" className="text-[14px] text-red-600">
              {errorMessage}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <Button
              type="submit"
              variant="outline"
              disabled={isSubmitting}
              className="h-11 rounded-xl border-slate-200 text-[16px] font-semibold text-[#33A7F5] hover:bg-sky-50"
            >
              {isSubmitting ? 'Saving...' : 'Save'}
            </Button>

            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSaveAndCreateRule()}
              className="h-11 rounded-xl bg-[#33A7F5] text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
            >
              Create Rule
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
