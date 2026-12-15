import { useState, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { closeCustomerAccount } from '@/api/profile-api';
import { PasswordInput } from '@/components/onboarding/PasswordInput';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { WaveModalHeader } from '@/components/ui/WaveModalHeader';

interface DeleteAccountModalProps {
  open: boolean;
  onClose: () => void;
  onAccountClosed: () => Promise<void> | void;
}

/**
 * Confirmation modal requiring password verification before permanently closing
 * a PaySplit customer account.
 */
export function DeleteAccountModal({
  open,
  onClose,
  onAccountClosed,
}: DeleteAccountModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!currentPassword) {
      setErrorMessage('Please enter your current password to confirm.');
      return;
    }

    setIsSubmitting(true);
    try {
      await closeCustomerAccount({ currentPassword });
      setCurrentPassword('');
      await onAccountClosed();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to delete your account right now.',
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
      aria-label="Delete Account"
    >
      <div className="w-full max-w-[430px] overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-3xl">
        <WaveModalHeader
          title="Delete Account"
          description="This action permanently closes your PaySplit profile."
          onClose={onClose}
        />

        <form onSubmit={handleSubmit} className="space-y-4 px-6 pb-7 pt-2">
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[14px] leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <span>
              Your wallets and dedicated salary account must have a ₦0.00
              balance before closure. Active split rules will be paused.
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="delete-account-password" className="text-[14px] text-slate-700">
              Current Password
            </Label>
            <PasswordInput
              id="delete-account-password"
              placeholder="Enter password to confirm"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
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

          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-11 rounded-xl border-slate-200 text-[16px] font-semibold text-slate-700"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-11 rounded-xl bg-red-600 text-[16px] font-semibold text-white hover:bg-red-700"
            >
              {isSubmitting ? 'Closing...' : 'Delete Account'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
