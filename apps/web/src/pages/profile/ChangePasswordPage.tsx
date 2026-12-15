import { useState, type FormEvent } from 'react';
import { changeCustomerPassword } from '@/api/profile-api';
import { PasswordInput } from '@/components/onboarding/PasswordInput';
import { ProfileSubpageShell } from '@/components/profile/ProfileSubpageShell';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

/**
 * Authenticated password change view matching Figma Screen 3 ("Change Password").
 */
export function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!currentPassword || !newPassword) {
      setErrorMessage('Please enter both your current and new password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await changeCustomerPassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setSuccessMessage(result.message);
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
    <ProfileSubpageShell title="Password" backTo="/profile">
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col justify-between gap-6"
        noValidate
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="change-current-password" className="text-[14px] text-slate-600">
              Current Password
            </Label>
            <PasswordInput
              id="change-current-password"
              placeholder="Enter current password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="change-new-password" className="text-[14px] text-slate-600">
              New Password
            </Label>
            <PasswordInput
              id="change-new-password"
              placeholder="Enter strong new password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
            <p className="text-[11px] text-slate-500">
              Use at least 8 characters with uppercase, lowercase, number, and
              special character.
            </p>
          </div>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[14px] text-red-700"
            >
              {errorMessage}
            </p>
          ) : null}

          {successMessage ? (
            <p
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[14px] text-emerald-700"
            >
              {successMessage}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white hover:bg-[#2196E3]"
        >
          {isSubmitting ? 'Updating...' : 'Change Password'}
        </Button>
      </form>
    </ProfileSubpageShell>
  );
}
