import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, MailWarning } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyCustomerEmail } from '@/api/auth-api';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { OtpCodeInput } from '@/components/onboarding/OtpCodeInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Landing page for the verification email link (`/verify-email?email=...&token=...`).
 * Automatically submits the URL code once on mount, or lets users enter/auto-paste a 6-digit OTP.
 */
export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token')?.trim() ?? '';
  const emailFromUrl = searchParams.get('email')?.trim() ?? '';

  const [emailInput, setEmailInput] = useState(emailFromUrl);
  const [otpCode, setOtpCode] = useState(
    /^\d{6}$/.test(tokenFromUrl) ? tokenFromUrl : '',
  );
  const [status, setStatus] = useState<
    'idle' | 'verifying' | 'success' | 'error'
  >(tokenFromUrl ? 'verifying' : 'idle');
  const [message, setMessage] = useState<string>('');

  // Prevents React StrictMode from consuming a single-use verification token twice.
  const hasAutoSubmittedRef = useRef(false);

  const submitToken = useCallback(
    async (tokenValue: string, emailValue?: string) => {
      setStatus('verifying');
      setMessage('');

      try {
        const normalizedEmail = emailValue?.trim().toLowerCase();
        const response = await verifyCustomerEmail({
          ...(normalizedEmail ? { email: normalizedEmail } : {}),
          token: tokenValue,
        });
        setStatus('success');
        setMessage(response.message);
      } catch (err) {
        setStatus('error');
        setMessage(
          err instanceof Error
            ? err.message
            : 'Verification code is invalid or has expired.',
        );
      }
    },
    [],
  );

  useEffect(() => {
    if (!tokenFromUrl || hasAutoSubmittedRef.current) {
      return;
    }
    hasAutoSubmittedRef.current = true;
    void submitToken(tokenFromUrl, emailFromUrl);
  }, [emailFromUrl, submitToken, tokenFromUrl]);

  async function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = otpCode.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      setStatus('error');
      setMessage('Please enter the 6-digit verification code from your email.');
      return;
    }
    await submitToken(cleaned, emailInput);
  }

  return (
    <OnboardingShell showBackButton backTo="/login">
      <div className="space-y-6">
        <div className="flex flex-col items-center text-center">
          {status === 'success' ? (
            <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-6" />
            </div>
          ) : (
            <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-sky-50 text-[#33A7F5]">
              <MailWarning className="size-6" />
            </div>
          )}

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {status === 'success'
              ? 'Email Verified'
              : status === 'verifying'
                ? 'Verifying Email...'
                : 'Check Your Email'}
          </h1>

          <p className="mt-1.5 text-sm text-slate-500">
            {status === 'success'
              ? message
              : status === 'verifying'
                ? 'Please wait while we confirm your verification code.'
                : 'Enter or paste the 6-digit code sent to your email.'}
          </p>
        </div>

        {status === 'error' && message ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            {message}
          </div>
        ) : null}

        {status === 'success' ? (
          <div className="space-y-3">
            <Button
              asChild
              className="h-12 w-full rounded-xl bg-[#33A7F5] text-sm font-semibold text-white shadow-none hover:bg-[#2196E3]"
            >
              <Link
                to="/onboarding/welcome"
                state={{ email: emailInput || undefined, verifiedMessage: message }}
              >
                Continue
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-12 w-full rounded-xl border-slate-200 text-sm font-semibold text-[#33A7F5]"
            >
              <Link to="/login" state={{ verifiedMessage: message }}>
                Go to Login
              </Link>
            </Button>
          </div>
        ) : status !== 'verifying' ? (
          <form onSubmit={handleManualSubmit} className="space-y-4" noValidate>
            {!emailFromUrl ? (
              <div className="space-y-1.5">
                <Label htmlFor="verify-email-address" className="text-xs text-slate-700">
                  Email Address
                </Label>
                <Input
                  id="verify-email-address"
                  type="email"
                  value={emailInput}
                  onChange={(event) => setEmailInput(event.target.value)}
                  placeholder="Enter your registered email"
                  className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-sm focus-visible:bg-white"
                />
              </div>
            ) : null}

            <OtpCodeInput
              value={otpCode}
              onChange={setOtpCode}
              onComplete={(fullCode) => {
                if (emailInput.trim()) {
                  void submitToken(fullCode, emailInput);
                }
              }}
              hasError={status === 'error'}
            />

            <Button
              type="submit"
              disabled={otpCode.length < 6}
              className="h-12 w-full rounded-xl bg-[#33A7F5] text-sm font-semibold text-white shadow-none hover:bg-[#2196E3]"
            >
              Verify Email
            </Button>
          </form>
        ) : null}
      </div>
    </OnboardingShell>
  );
}
