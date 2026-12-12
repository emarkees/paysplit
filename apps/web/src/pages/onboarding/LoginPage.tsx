import { useState, type FormEvent } from 'react';
import { Fingerprint, ScanFace } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiClientError } from '@/api/api-error';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PasswordInput } from '@/components/onboarding/PasswordInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';

interface LoginLocationState {
  verifiedMessage?: string;
}

/**
 * Customer sign-in page matching the Figma "Welcome back!" Login screens.
 * Supports remembered-account display ("Not <FirstName>? Switch Account")
 * and redirects unverified emails directly toward verification.
 */
export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { rememberedCustomer, clearRememberedCustomer, signIn } = useAuth();
  const locationState = (location.state as LoginLocationState | null) ?? {};

  const [email, setEmail] = useState(() => rememberedCustomer?.email ?? '');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [biometricHint, setBiometricHint] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setNeedsVerification(false);
    setBiometricHint(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const loggedInUser = await signIn(trimmedEmail, password);
      if (!loggedInUser.countryCode || !loggedInUser.phoneNumber) {
        navigate('/onboarding/profile', { replace: true });
        return;
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        err.code === 'EMAIL_VERIFICATION_REQUIRED'
      ) {
        setNeedsVerification(true);
        setErrorMessage(err.message);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to log in right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSwitchAccount() {
    clearRememberedCustomer();
    setEmail('');
    setPassword('');
    setErrorMessage(null);
    setNeedsVerification(false);
  }

  function handleBiometricClick() {
    setBiometricHint(
      'Biometric quick sign-in requires device passkey support after your first password sign-in.',
    );
  }

  const biometricLabel = rememberedCustomer
    ? 'Sign in with fingerprint'
    : 'Sign in with Face ID';

  return (
    <OnboardingShell
      topRightAction={
        <span>
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            className="font-semibold text-primary hover:underline"
          >
            Sign Up
          </Link>
        </span>
      }
      footer={
        rememberedCustomer ? (
          <span>
            Not {rememberedCustomer.firstName}?{' '}
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="font-semibold text-primary hover:underline"
            >
              Switch Account
            </button>
          </span>
        ) : (
          <Link
            to="/admin"
            className="text-slate-400 transition-colors hover:text-slate-600"
          >
            Administrator Portal
          </Link>
        )
      }
    >
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back!
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Enter your details, to log in to your account
          </p>
        </div>

        {locationState.verifiedMessage && !errorMessage ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700"
          >
            {locationState.verifiedMessage}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="login-email" className="text-xs text-slate-700">
              Email
            </Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:bg-white"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password" className="text-xs text-slate-700">
              Password
            </Label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password
            </Link>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              <p>{errorMessage}</p>
              {needsVerification && email.trim() ? (
                <Link
                  to="/check-email"
                  state={{ email: email.trim(), purpose: 'verify-email' }}
                  className="mt-1 inline-block font-semibold text-primary underline"
                >
                  Open email verification page
                </Link>
              ) : null}
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full rounded-xl text-sm font-semibold shadow-none"
          >
            {isSubmitting ? 'Logging in...' : 'Login'}
          </Button>
        </form>

        <div className="flex flex-col items-center gap-2 pt-4">
          <button
            type="button"
            onClick={handleBiometricClick}
            aria-label={biometricLabel}
            className="inline-flex size-11 items-center justify-center rounded-xl bg-sky-50 text-primary transition-colors hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {rememberedCustomer ? (
              <Fingerprint className="size-5" />
            ) : (
              <ScanFace className="size-5" />
            )}
          </button>

          {biometricHint ? (
            <p className="max-w-xs text-center text-xs text-slate-500">
              {biometricHint}
            </p>
          ) : null}
        </div>
      </div>
    </OnboardingShell>
  );
}
