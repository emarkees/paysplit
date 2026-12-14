import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, MailWarning } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyCustomerEmail } from '@/api/auth-api';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Landing page for the verification email link (`/verify-email?token=...`).
 * Automatically submits the query token once on mount and falls back to manual paste.
 */
export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token')?.trim() ?? '';

  const [manualToken, setManualToken] = useState(tokenFromUrl);
  const [status, setStatus] = useState<
    'idle' | 'verifying' | 'success' | 'error'
  >(tokenFromUrl ? 'verifying' : 'idle');
  const [message, setMessage] = useState<string>('');

  // Prevents React StrictMode from consuming a single-use verification token twice.
  const hasAutoSubmittedRef = useRef(false);

  async function submitToken(tokenValue: string) {
    setStatus('verifying');
    setMessage('');

    try {
      const response = await verifyCustomerEmail({ token: tokenValue });
      setStatus('success');
      setMessage(response.message);
    } catch (err) {
      setStatus('error');
      setMessage(
        err instanceof Error
          ? err.message
          : 'Verification link or token is invalid or has expired.',
      );
    }
  }

  useEffect(() => {
    if (!tokenFromUrl || hasAutoSubmittedRef.current) {
      return;
    }
    hasAutoSubmittedRef.current = true;
    void submitToken(tokenFromUrl);
  }, [tokenFromUrl]);

  async function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = manualToken.trim();
    if (cleaned.length < 16) {
      setStatus('error');
      setMessage('Please enter a valid verification token.');
      return;
    }
    await submitToken(cleaned);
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
            <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-sky-50 text-primary">
              <MailWarning className="size-6" />
            </div>
          )}

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {status === 'success'
              ? 'Email Verified'
              : status === 'verifying'
                ? 'Verifying Email...'
                : 'Verify Your Email'}
          </h1>

          <p className="mt-1.5 text-sm text-slate-500">
            {status === 'success'
              ? message
              : status === 'verifying'
                ? 'Please wait while we confirm your verification link.'
                : 'Paste your verification token below to activate your PaySplit account.'}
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
              className="h-12 w-full rounded-xl text-sm font-semibold shadow-none"
            >
              <Link
                to="/onboarding/welcome"
                state={{ verifiedMessage: message }}
              >
                Continue
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-12 w-full rounded-xl border-slate-200 text-sm font-semibold text-primary"
            >
              <Link to="/login" state={{ verifiedMessage: message }}>
                Go to Login
              </Link>
            </Button>
          </div>
        ) : status !== 'verifying' ? (
          <form onSubmit={handleManualSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="verify-token" className="text-xs text-slate-700">
                Verification Token
              </Label>
              <Input
                id="verify-token"
                value={manualToken}
                onChange={(event) => setManualToken(event.target.value)}
                placeholder="Paste verification token"
                className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-sm focus-visible:bg-white"
              />
            </div>

            <Button
              type="submit"
              className="h-12 w-full rounded-xl text-sm font-semibold shadow-none"
            >
              Verify Email
            </Button>
          </form>
        ) : null}
      </div>
    </OnboardingShell>
  );
}
