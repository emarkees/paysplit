import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { resetCustomerPassword } from '@/api/auth-api';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PasswordInput } from '@/components/onboarding/PasswordInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Password reset screen opened from the forgot-password email link
 * (`/reset-password?token=...`).
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token')?.trim() ?? '';

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedToken = token.trim();
    if (trimmedToken.length < 16) {
      setErrorMessage('A valid reset token is required.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirm password do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await resetCustomerPassword({
        token: trimmedToken,
        newPassword,
        confirmPassword,
      });
      setSuccessMessage(response.message);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to reset your password. Please request a new link.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <OnboardingShell showBackButton backTo="/forgot-password">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Create New Password
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Choose a strong password to protect your PaySplit account
          </p>
        </div>

        {successMessage ? (
          <div className="space-y-4">
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {successMessage}
            </div>
            <Button
              asChild
              className="h-12 w-full rounded-xl text-sm font-semibold shadow-none"
            >
              <Link to="/login">Go to Login</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {!initialToken ? (
              <div className="space-y-1.5">
                <Label htmlFor="reset-token" className="text-xs text-slate-700">
                  Reset Token
                </Label>
                <Input
                  id="reset-token"
                  placeholder="Paste reset token from your email"
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-sm focus-visible:bg-white"
                  required
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="new-password" className="text-xs text-slate-700">
                New Password
              </Label>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                placeholder="8+ chars, upper, lower, number & symbol"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="confirm-new-password"
                className="text-xs text-slate-700"
              >
                Confirm New Password
              </Label>
              <PasswordInput
                id="confirm-new-password"
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                {errorMessage}
              </div>
            ) : null}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-12 w-full rounded-xl text-sm font-semibold shadow-none"
            >
              {isSubmitting ? 'Updating password...' : 'Reset Password'}
            </Button>
          </form>
        )}
      </div>
    </OnboardingShell>
  );
}
