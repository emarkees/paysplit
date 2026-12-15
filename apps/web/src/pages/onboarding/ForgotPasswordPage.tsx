import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { requestPasswordReset } from '@/api/auth-api';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Forgot Password request screen matching Figma Screen 4.
 * Sends a single-use password reset link via `POST /api/v1/auth/forgot-password`.
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      await requestPasswordReset({ email: trimmedEmail });
      navigate('/check-email', {
        state: {
          email: trimmedEmail,
          purpose: 'reset-password',
        },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not submit your password reset request.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <OnboardingShell showBackButton backTo="/login">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-center text-[20px] font-semibold leading-[28px] tracking-normal text-[#000000]">
            Forgot Password
          </h1>
          <p className="mt-1.5 text-[14px] text-[#475467]">
            Enter your registered email to reset password
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label
              htmlFor="forgot-email"
              className="text-[14px] font-medium leading-[20px] tracking-normal text-[#344054]"
            >
              Email
            </Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="focus-visible:bg-white"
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
            className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2196E3]"
          >
            {isSubmitting ? 'Sending...' : 'Continue'}
          </Button>
        </form>
      </div>
    </OnboardingShell>
  );
}
