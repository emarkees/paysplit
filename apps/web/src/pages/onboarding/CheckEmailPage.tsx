import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { MailCheck } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  requestPasswordReset,
  resendVerificationEmail,
  verifyCustomerEmail,
} from '@/api/auth-api';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { OtpCodeInput } from '@/components/onboarding/OtpCodeInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface CheckEmailState {
  email?: string;
  firstName?: string;
  purpose?: 'verify-email' | 'reset-password';
}

const PENDING_EMAIL_KEY = 'paysplit_pending_email_check';
const RESEND_COOLDOWN_SECONDS = 30;

function readSavedPendingState(): CheckEmailState {
  try {
    const raw = sessionStorage.getItem(PENDING_EMAIL_KEY);
    if (!raw) {
      return {};
    }
    return JSON.parse(raw) as CheckEmailState;
  } catch {
    return {};
  }
}

/**
 * Matches the Figma "Check Your Email" 6-digit OTP screen (`media_1797256287321_c7f3b650.png`).
 * Supports pasting or auto-filling a copied 6-digit email code and immediately
 * triggers verification once all 6 digits are entered.
 */
export function CheckEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const routeState = (location.state as CheckEmailState | null) ?? {};
  const fallbackState = readSavedPendingState();

  const initialEmail = routeState.email ?? fallbackState.email ?? '';
  const firstName = routeState.firstName ?? fallbackState.firstName ?? '';
  const purpose =
    routeState.purpose ?? fallbackState.purpose ?? 'verify-email';
  const isResetFlow = purpose === 'reset-password';

  const [emailInput, setEmailInput] = useState(initialEmail);
  const [otpCode, setOtpCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const submittingCodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!routeState.email) {
      return;
    }
    try {
      sessionStorage.setItem(
        PENDING_EMAIL_KEY,
        JSON.stringify({
          email: routeState.email,
          firstName: routeState.firstName ?? '',
          purpose: routeState.purpose ?? 'verify-email',
        }),
      );
    } catch {
      // Ignore sessionStorage restrictions.
    }
  }, [routeState.email, routeState.firstName, routeState.purpose]);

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

  const submitVerificationCode = useCallback(
    async (rawCode: string) => {
      const cleanedCode = rawCode.replace(/\D/g, '');
      const normalizedEmail = emailInput.trim().toLowerCase();

      if (!/^\d{6}$/.test(cleanedCode)) {
        setErrorMessage('Please enter the 6-digit code sent to your email.');
        return;
      }

      if (!normalizedEmail) {
        setErrorMessage('Please enter your email address before verifying.');
        return;
      }

      if (submittingCodeRef.current === cleanedCode) {
        return;
      }

      setErrorMessage(null);
      setStatusMessage(null);

      if (isResetFlow) {
        navigate(
          `/reset-password?email=${encodeURIComponent(normalizedEmail)}&token=${encodeURIComponent(cleanedCode)}`,
        );
        return;
      }

      submittingCodeRef.current = cleanedCode;
      setIsSubmitting(true);
      try {
        const result = await verifyCustomerEmail({
          email: normalizedEmail,
          token: cleanedCode,
        });
        try {
          sessionStorage.removeItem(PENDING_EMAIL_KEY);
        } catch {
          // Ignore storage errors.
        }
        navigate('/onboarding/welcome', {
          replace: true,
          state: {
            firstName,
            email: normalizedEmail,
            verifiedMessage: result.message,
          },
        });
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Verification code is invalid or expired.',
        );
      } finally {
        submittingCodeRef.current = null;
        setIsSubmitting(false);
      }
    },
    [emailInput, firstName, isResetFlow, navigate],
  );

  async function handleResend() {
    const normalizedEmail = emailInput.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMessage('Return to the previous step and enter your email first.');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setIsResending(true);

    try {
      const response = isResetFlow
        ? await requestPasswordReset({ email: normalizedEmail })
        : await resendVerificationEmail({ email: normalizedEmail });

      setStatusMessage(response.message);
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to resend the code right now.',
      );
    } finally {
      setIsResending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitVerificationCode(otpCode);
  }

  return (
    <OnboardingShell
      showBackButton
      backTo={isResetFlow ? '/forgot-password' : '/register'}
    >
      <div className="space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-sky-50 text-[#33A7F5] md:hidden">
            <MailCheck className="size-6" />
          </div>

          <h1 className="text-[20px] font-semibold leading-[28px] tracking-tight text-[#000000] md:text-[24px]">
            <span className="hidden md:inline">
              {isResetFlow ? 'Check your email' : 'Please check your email'}
            </span>
            <span className="md:hidden">Check Your Email</span>
          </h1>

          <p className="mt-1.5 text-[14px] text-[#475467]">
            <span className="hidden md:inline">We&apos;ve sent a code to </span>
            <span className="md:hidden">We have sent 6 digits code to </span>
            <span className="font-medium text-[#33A7F5]">
              {emailInput || 'your email address'}
            </span>
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {!initialEmail ? (
            <div className="space-y-1.5">
              <Label htmlFor="check-email-address" className="text-[14px] text-[#344054]">
                Email Address
              </Label>
              <Input
                id="check-email-address"
                type="email"
                placeholder="Enter your email address"
                value={emailInput}
                onChange={(event) => setEmailInput(event.target.value)}
                className="focus-visible:bg-white"
              />
            </div>
          ) : null}

          <div className="space-y-2">
            <OtpCodeInput
              value={otpCode}
              onChange={(next) => {
                setErrorMessage(null);
                setOtpCode(next);
              }}
              onComplete={(fullCode) => {
                void submitVerificationCode(fullCode);
              }}
              disabled={isSubmitting}
              hasError={Boolean(errorMessage)}
            />
            <p className="text-center text-[11px] text-[#475467]">
              Copy the 6-digit code from your inbox — pasting or returning here
              auto-fills and verifies it.
            </p>
          </div>

          <div className="text-center text-[14px] text-[#475467]">
            <span>Didn&apos;t get a code? </span>
            <button
              type="button"
              disabled={isResending || cooldownSeconds > 0 || !emailInput.trim()}
              onClick={handleResend}
              className="font-semibold text-[#33A7F5] underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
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
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          {statusMessage ? (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[14px] text-emerald-700"
            >
              {statusMessage}
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={isSubmitting || otpCode.length < 6}
            className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2196E3]"
          >
            {isSubmitting ? (
              'Verifying...'
            ) : isResetFlow ? (
              'Continue'
            ) : (
              <>
                <span className="hidden md:inline">Verify email</span>
                <span className="md:hidden">Verify Email</span>
              </>
            )}
          </Button>
        </form>

        <p className="text-center text-[14px] text-slate-500 md:hidden">
          Already verified?{' '}
          <Link to="/login" className="font-semibold text-[#33A7F5] hover:underline">
            Back to Login
          </Link>
        </p>
      </div>
    </OnboardingShell>
  );
}
