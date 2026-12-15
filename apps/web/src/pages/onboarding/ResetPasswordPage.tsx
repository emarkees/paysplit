import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { resetCustomerPassword } from '@/api/auth-api';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { OtpCodeInput } from '@/components/onboarding/OtpCodeInput';
import { PasswordInput } from '@/components/onboarding/PasswordInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Password reset screen opened from CheckEmailPage or email link
 * (`/reset-password?email=...&token=...`).
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token')?.trim() ?? '';
  const initialEmail = searchParams.get('email')?.trim() ?? '';

  const [emailInput, setEmailInput] = useState(initialEmail);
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
    if (!/^\d{6}$/.test(trimmedToken) && trimmedToken.length < 16) {
      setErrorMessage('Please enter the 6-digit reset code from your email.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirm password do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const normalizedEmail = emailInput.trim().toLowerCase();
      const response = await resetCustomerPassword({
        ...(normalizedEmail ? { email: normalizedEmail } : {}),
        token: trimmedToken,
        newPassword,
        confirmPassword,
      });
      setSuccessMessage(response.message);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to reset your password. Please request a new code.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <OnboardingShell showBackButton backTo="/forgot-password">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-[20px] font-semibold leading-[28px] tracking-tight text-[#000000]">
            <span className="hidden md:inline">Create New Password</span>
            <span className="md:hidden">Reset Password</span>
          </h1>
          <p className="mt-1.5 text-[14px] text-[#475467]">
            <span className="hidden md:inline">
              Choose a strong password to protect your PaySplit account
            </span>
            <span className="md:hidden">Kindly enter your new password</span>
          </p>
        </div>

        {successMessage ? (
          <div className="space-y-4">
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[14px] text-emerald-800"
            >
              {successMessage}
            </div>
            <Button
              asChild
              className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2196E3]"
            >
              <Link to="/login">Go to Login</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {!initialEmail ? (
              <div className="space-y-1.5">
                <Label htmlFor="reset-email" className="text-[14px] text-[#344054]">
                  Email Address
                </Label>
                <Input
                  id="reset-email"
                  type="email"
                  placeholder="Enter your registered email"
                  value={emailInput}
                  onChange={(event) => setEmailInput(event.target.value)}
                  className="focus-visible:bg-white"
                />
              </div>
            ) : null}

            {!initialToken ? (
              <div className="space-y-1.5">
                <p className="text-[14px] font-medium text-slate-700">
                  6-Digit Reset Code
                </p>
                <OtpCodeInput
                  value={token}
                  onChange={setToken}
                  autoPasteFromClipboard
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="new-password" className="text-[14px] text-[#344054]">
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
                className="text-[14px] text-[#344054]"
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
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
              >
                {errorMessage}
              </div>
            ) : null}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="mt-6 h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2196E3]"
            >
              {isSubmitting ? (
                'Updating password...'
              ) : (
                <>
                  <span className="hidden md:inline">Reset Password</span>
                  <span className="md:hidden">Continue</span>
                </>
              )}
            </Button>
          </form>
        )}
      </div>
    </OnboardingShell>
  );
}
