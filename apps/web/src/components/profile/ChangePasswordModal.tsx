import { useState, type FormEvent } from 'react';
import { changeCustomerPassword } from '@/api/profile-api';
import { PasswordInput } from '@/components/onboarding/PasswordInput';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { WaveModalHeader } from '@/components/ui/WaveModalHeader';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}

/**
 * Centered desktop modal for updating customer password inside Profile & Setting.
 */
export function ChangePasswordModal({
  open,
  onClose,
  onChanged,
}: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!currentPassword || !newPassword) {
      setErrorMessage('Please enter both your current and new password.');
      return;
    }

    setIsSubmitting(true);
    try {
      await changeCustomerPassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      onChanged();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to update your password right now.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Change Password"
    >
      <button
        type="button"
        aria-label="Close change password dialog"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
      />

      <div className="relative z-10 w-full max-w-[440px] overflow-hidden rounded-[20px] border border-[#EAECF0] bg-white shadow-2xl">
        <WaveModalHeader
          title="Change Password"
          description="Use at least 8 characters with uppercase, lowercase, number, and symbol."
          onClose={onClose}
        />

        <form onSubmit={handleSubmit} className="space-y-4 px-6 pb-6" noValidate>
          <div className="space-y-1.5">
            <Label
              htmlFor="desktop-current-password"
              className="text-[13px] text-slate-700"
            >
              Current Password
            </Label>
            <PasswordInput
              id="desktop-current-password"
              placeholder="Enter current password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="desktop-new-password"
              className="text-[13px] text-slate-700"
            >
              New Password
            </Label>
            <PasswordInput
              id="desktop-new-password"
              placeholder="Enter new strong password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700"
            >
              {errorMessage}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-10 rounded-[10px] border-[#EAECF0] text-[14px] font-medium text-slate-700"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-10 rounded-[10px] bg-[#33A7F5] text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
            >
              {isSubmitting ? 'Updating...' : 'Update password'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
