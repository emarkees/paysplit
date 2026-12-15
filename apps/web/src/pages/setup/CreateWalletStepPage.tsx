import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  createWallet,
  nairaInputToMinorString,
  type WalletCategory,
} from '@/api/setup-api';
import { SetupShell } from '@/components/setup/SetupShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  WALLET_ACCENT_COLORS,
  saveWalletAccentColor,
  type AccentColorOption,
} from './setup-storage';

const WALLET_CATEGORY_OPTIONS: WalletCategory[] = [
  'Emergency',
  'Savings',
  'Rent',
  'Bills',
  'Education',
  'Travel',
  'Investment',
  'Other',
];

/**
 * Setup Checklist Step 2 ("Create First Wallet") matching Figma Screen 2.
 * Persists a purpose-based Wallet via `POST /api/v1/wallets` and stores the
 * selected accent dot color locally for Step 4's wallet picker overlay.
 */
export function CreateWalletStepPage() {
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<WalletCategory>('Emergency');
  const [targetAmountNaira, setTargetAmountNaira] = useState('');
  const [noTargetAmount, setNoTargetAmount] = useState(false);
  const [accentColor, setAccentColor] =
    useState<AccentColorOption['id']>('green');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedColorObj =
    WALLET_ACCENT_COLORS.find((item) => item.id === accentColor) ??
    WALLET_ACCENT_COLORS[0];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Wallet name is required.');
      return;
    }

    let targetAmountMinor: string | undefined;
    if (!noTargetAmount && targetAmountNaira.trim().length > 0) {
      const converted = nairaInputToMinorString(targetAmountNaira);
      if (!converted) {
        setErrorMessage(
          'Enter a valid positive Budget Target Amount in Naira, or check "No Targeted Amount".',
        );
        return;
      }
      targetAmountMinor = converted;
    }

    setIsSubmitting(true);
    try {
      const created = await createWallet({
        name: name.trim(),
        category,
        ...(targetAmountMinor ? { targetAmountMinor } : {}),
      });

      if (created.id) {
        saveWalletAccentColor(created.id, accentColor);
      }

      navigate('/onboarding/setup/beneficiary', {
        state: { createdWalletId: created.id },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to create your first Wallet.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SetupShell currentStep={2} backTo="/onboarding/setup">
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col justify-between gap-6"
        noValidate
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 md:text-[18px]">
              Create First Wallet
            </h2>
            <Link
              to="/onboarding/setup/beneficiary"
              className="text-[14px] font-medium text-[#33A7F5] hover:underline"
            >
              Skip step
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wallet-name" className="text-[14px] text-[#344054]">
                Wallet Name *
              </Label>
              <Input
                id="wallet-name"
                placeholder="e.g Children school fees"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px] focus-visible:bg-white"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wallet-category" className="text-[14px] text-[#344054]">
                Select Category
              </Label>
              <select
                id="wallet-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as WalletCategory)
                }
                className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
              >
                {WALLET_CATEGORY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="wallet-target" className="text-[14px] text-[#344054]">
                Budget Target Amount (₦)
              </Label>
              <Input
                id="wallet-target"
                inputMode="decimal"
                disabled={noTargetAmount}
                placeholder="e.g ₦1,500,000"
                value={targetAmountNaira}
                onChange={(event) => setTargetAmountNaira(event.target.value)}
                className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px] focus-visible:bg-white"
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
              <Label htmlFor="wallet-accent" className="text-[14px] text-[#344054]">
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
                  id="wallet-accent"
                  value={accentColor}
                  onChange={(event) =>
                    setAccentColor(event.target.value as AccentColorOption['id'])
                  }
                  className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white pl-10 pr-3.5 text-[14px] text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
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
            <Link to="/onboarding/setup">Go Back</Link>
          </Button>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3] md:h-[56px]"
          >
            {isSubmitting ? 'Creating Wallet...' : 'Next'}
          </Button>
        </div>
      </form>
    </SetupShell>
  );
}
