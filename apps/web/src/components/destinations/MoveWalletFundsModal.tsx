import { useState, type FormEvent } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';
import { moveWalletToSalaryAccount } from '@/api/destinations-api';
import { formatMinorNaira } from '@/api/dashboard-api';
import { nairaInputToMinorString } from '@/api/setup-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface MoveWalletFundsModalProps {
  open: boolean;
  walletId: string;
  walletName: string;
  availableBalanceMinor: string;
  onClose: () => void;
  onMoved: () => void;
}

/**
 * Modal for the Wallet "Move" action (`POST /api/v1/wallets/:id/move-to-salary`).
 */
export function MoveWalletFundsModal({
  open,
  walletId,
  walletName,
  availableBalanceMinor,
  onClose,
  onMoved,
}: MoveWalletFundsModalProps) {
  const [amountNaira, setAmountNaira] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const amountMinor = nairaInputToMinorString(amountNaira);
    if (!amountMinor) {
      setErrorMessage('Enter a valid amount in Naira.');
      return;
    }

    setIsSubmitting(true);
    try {
      await moveWalletToSalaryAccount(walletId, amountMinor);
      onMoved();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to move funds back to salary account.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Move Wallet Funds"
    >
      <div className="relative w-full max-w-[430px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-xl sm:rounded-3xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close move funds modal"
          className="absolute right-4 top-4 inline-flex size-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
        >
          <X className="size-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-sky-50 text-[#33A7F5]">
            <ArrowRightLeft className="size-5" />
          </span>
          <div>
            <h2 className="text-[20px] font-semibold leading-[28px] text-slate-900">
              Move Funds to Salary Account
            </h2>
            <p className="text-[14px] text-slate-500">
              {walletName} • Available:{' '}
              {formatMinorNaira(availableBalanceMinor)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="move-amount" className="text-[14px] text-slate-700">
              Amount (₦)
            </Label>
            <Input
              id="move-amount"
              inputMode="decimal"
              placeholder="e.g. 50,000"
              value={amountNaira}
              onChange={(event) => setAmountNaira(event.target.value)}
              className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
              required
            />
          </div>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[14px] text-red-700"
            >
              {errorMessage}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
          >
            {isSubmitting ? 'Moving Funds...' : 'Move to Salary Account'}
          </Button>
        </form>
      </div>
    </div>
  );
}
