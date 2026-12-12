import { useEffect, useState, type FormEvent } from 'react';
import { MailCheck } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { requestPasswordReset, resendVerificationEmail, verifyCustomerEmail } from '@/api/auth-api';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface CheckEmailState {
  email?: string;
  firstName?: string;
  purpose?: 'verify-email' | 'reset-password';
}

const RESEND_COOLDOWN_SECONDS = 30;

/**
 * Matches the Figma "Check Your Email" screen (`media_1797094399770_74f08d97.png`).
 * Because the current backend sends a single-use token link to the inbox,
 * users can click that link directly or paste the token here to verify/continue.
 */
export function CheckEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as CheckEmailState | null) ?? {};

  const email = state.email ?? '';
  const firstName = state.firstName ?? '';
  const purpose = state.purpose ?? 'verify-email';
  const isResetFlow = purpose === 'reset-password';

  const [token, setToken] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      setCooldownSeconds((prev) => prev - 1);
    }, 1000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [cooldownSeconds]);

  async function handleResend() {
    if (!email) {
      setErrorMessage('Return to the previous step and enter your email first.');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setIsResending(true);

    try {
      const response = isResetFlow
        ? await requestPasswordReset({ email })
        : await resendVerificationEmail({ email });

      setStatusMessage(response.message);
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to resend the email right now.',
      );
    } finally {
      setIsResending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedToken = token.trim();
    if (trimmedToken.length < 16) {
      setErrorMessage(
        'Please paste the full verification token from your email (or click the link inside the email).',
      );
      return;
    }

    if (isResetFlow) {
      navigate(`/reset-password?token=${encodeURIComponent(trimmedToken)}`);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await verifyCustomerEmail({ token: trimmedToken });
      navigate('/onboarding/welcome', {
        replace: true,
        state: {
          firstName,
          email,
          verifiedMessage: result.message,
        },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Verification token is invalid or expired.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <OnboardingShell
      showBackButton
      backTo={isResetFlow ? '/forgot-password' : '/register'}
    >
      <div className="space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-sky-50 text-primary">
            <MailCheck className="size-6" />
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Check Your Email
          </h1>

          <p className="mt-1.5 text-sm text-slate-500">
            {isResetFlow
              ? 'We have sent a password reset link to '
              : 'We have sent a verification link to '}
            <span className="font-medium text-primary">
              {email || 'your email address'}
            </span>
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="email-token" className="text-xs text-slate-700">
              {isResetFlow ? 'Reset Token (optional)' : 'Verification Token'}
            </Label>
            <Input
              id="email-token"
              type="text"
              placeholder="Paste token from your inbox or dev logs"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:bg-white"
            />
          </div>

          <div className="text-center text-xs text-slate-500">
            <span>Didn&apos;t get an email? </span>
            <button
              type="button"
              disabled={isResending || cooldownSeconds > 0 || !email}
              onClick={handleResend}
              className="font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              {cooldownSeconds > 0
                ? `Resend in ${cooldownSeconds}s`
                : isResending
                  ? 'Sending...'
                  : 'Click to resend.'}
            </button>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          {statusMessage ? (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700"
            >
              {statusMessage}
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full rounded-xl text-sm font-semibold shadow-none"
          >
            {isSubmitting
              ? 'Verifying...'
              : isResetFlow
                ? 'Continue to Reset Password'
                : 'Verify Email'}
          </Button>
        </form>

        <div className="text-center">
          <Link
            to="/login"
            className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
          >
            Back to Login
          </Link>
        </div>
      </div>
    </OnboardingShell>
  );
}
