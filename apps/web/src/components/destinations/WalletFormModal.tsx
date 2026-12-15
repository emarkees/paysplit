import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { updateWallet } from '@/api/destinations-api';
import {
  createWallet,
  nairaInputToMinorString,
  type WalletCategory,
  type WalletSummary,
} from '@/api/setup-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { WaveModalHeader } from '@/components/ui/WaveModalHeader';
import { cn } from '@/lib/utils';
import {
  WALLET_ACCENT_COLORS,
  saveWalletAccentColor,
  type AccentColorOption,
} from '@/pages/setup/setup-storage';

const WALLET_CATEGORIES: WalletCategory[] = [
  'Emergency',
  'Savings',
  'Rent',
  'Bills',
  'Education',
  'Travel',
  'Investment',
  'Other',
];

interface WalletFormModalProps {
  open: boolean;
  initialWallet?: WalletSummary | null;
  onClose: () => void;
  onSaved: (walletId: string, isEdit: boolean) => void;
}

/**
 * Create / Edit Wallet bottom-sheet modal matching Figma "Create New Wallet"
 * with `Save` and `Create Rule` CTAs.
 */
export function WalletFormModal({
  open,
  initialWallet,
  onClose,
  onSaved,
}: WalletFormModalProps) {
  const navigate = useNavigate();
  const isEdit = Boolean(initialWallet);

  const initialNaira = initialWallet?.targetAmountMinor
    ? String(BigInt(initialWallet.targetAmountMinor) / 100n)
    : '';

  const [name, setName] = useState(initialWallet?.name ?? '');
  const [category, setCategory] = useState<WalletCategory>(
    initialWallet?.category ?? 'Emergency',
  );
  const [targetAmountNaira, setTargetAmountNaira] = useState(initialNaira);
  const [noTargetAmount, setNoTargetAmount] = useState(
    Boolean(initialWallet && !initialWallet.targetAmountMinor),
  );
  const [accentColor, setAccentColor] =
    useState<AccentColorOption['id']>('green');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const syncedTarget = initialWallet?.targetAmountMinor
      ? String(BigInt(initialWallet.targetAmountMinor) / 100n)
      : '';

    setName(initialWallet?.name ?? '');
    setCategory(initialWallet?.category ?? 'Emergency');
    setTargetAmountNaira(syncedTarget);
    setNoTargetAmount(
      Boolean(initialWallet && !initialWallet.targetAmountMinor),
    );
    setErrorMessage(null);
  }, [initialWallet, open]);

  if (!open) {
    return null;
  }

  const selectedColorObj =
    WALLET_ACCENT_COLORS.find((item) => item.id === accentColor) ??
    WALLET_ACCENT_COLORS[0];

  async function saveWalletRecord(): Promise<string | null> {
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Wallet name is required.');
      return null;
    }

    let targetMinor: string | null | undefined;
    if (noTargetAmount) {
      targetMinor = isEdit ? null : undefined;
    } else if (targetAmountNaira.trim().length > 0) {
      const converted = nairaInputToMinorString(targetAmountNaira);
      if (!converted) {
        setErrorMessage(
          'Enter a valid positive Budget Target Amount or check "No Targeted Amount".',
        );
        return null;
      }
      targetMinor = converted;
    } else if (isEdit) {
      targetMinor = null;
    }

    setIsSubmitting(true);
    try {
      if (initialWallet) {
        const updated = await updateWallet(initialWallet.id, {
          name: name.trim(),
          category,
          targetAmountMinor: targetMinor ?? null,
        });
        saveWalletAccentColor(updated.id, accentColor);
        return updated.id;
      }

      const created = await createWallet({
        name: name.trim(),
        category,
        ...(typeof targetMinor === 'string'
          ? { targetAmountMinor: targetMinor }
          : {}),
      });
      saveWalletAccentColor(created.id, accentColor);
      return created.id;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to save Wallet.',
      );
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = await saveWalletRecord();
    if (id) {
      onSaved(id, isEdit);
    }
  }

  async function handleSaveAndCreateRule() {
    const id = await saveWalletRecord();
    if (id) {
      onClose();
      navigate('/onboarding/setup/split-rule', {
        state: { createdWalletId: id },
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Edit Wallet' : 'Create New Wallet'}
    >
      <div className="relative w-full max-w-[430px] overflow-hidden rounded-t-3xl bg-white pb-8 shadow-xl sm:max-w-[678px] sm:rounded-[20px]">
        <WaveModalHeader
          title={isEdit ? 'Edit Wallet' : 'Create New Wallet'}
          onClose={onClose}
        />

        <form onSubmit={handleSubmit} className="space-y-4 px-6 sm:px-7" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="modal-wallet-name" className="text-[14px] text-slate-700">
                Wallet Name *
              </Label>
              <Input
                id="modal-wallet-name"
                placeholder="e.g Children school fees"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="modal-wallet-category"
                className="text-[14px] text-slate-700"
              >
                Select Category
              </Label>
              <select
                id="modal-wallet-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as WalletCategory)
                }
                className="flex h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
              >
                {WALLET_CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label
                htmlFor="modal-wallet-target"
                className="text-[14px] text-slate-700"
              >
                Budget Target Amount (₦)
              </Label>
              <Input
                id="modal-wallet-target"
                inputMode="decimal"
                disabled={noTargetAmount}
                placeholder="e.g ₦1,500,000"
                value={targetAmountNaira}
                onChange={(event) => setTargetAmountNaira(event.target.value)}
                className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
              />

              <label className="flex cursor-pointer items-center gap-2 text-[14px] text-slate-600">
                <input
                  type="checkbox"
                  checked={noTargetAmount}
                  onChange={(event) => setNoTargetAmount(event.target.checked)}
                  className="size-4 rounded border-slate-300 accent-[#33A7F5]"
                />
                <span>No Targeted Amount</span>
              </label>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="modal-wallet-accent"
                className="text-[14px] text-slate-700"
              >
                Accent Color
              </Label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute left-3.5 size-4 rounded-full',
                    selectedColorObj?.dotClass,
                  )}
                />
                <select
                  id="modal-wallet-accent"
                  value={accentColor}
                  onChange={(event) =>
                    setAccentColor(event.target.value as AccentColorOption['id'])
                  }
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
                >
                  {WALLET_ACCENT_COLORS.map((color) => (
                    <option key={color.id} value={color.id}>
                      {color.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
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
