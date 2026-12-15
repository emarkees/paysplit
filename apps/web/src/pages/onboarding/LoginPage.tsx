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
  const [rememberMe, setRememberMe] = useState(true);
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
      if (!rememberMe) {
        clearRememberedCustomer();
      }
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
        <span className="whitespace-nowrap text-[14px] text-[#344054]">
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            className="font-semibold text-[#33A7F5] hover:underline"
          >
            Sign Up
          </Link>
        </span>
      }
      footer={
        <span className="block text-center text-[14px] font-medium leading-[20px] tracking-normal text-[#344054]">
          Not {rememberedCustomer?.firstName ?? 'Progress'}?{' '}
          <button
            type="button"
            onClick={handleSwitchAccount}
            className="font-medium text-[#33A7F5] hover:underline"
          >
            Switch Account
          </button>
        </span>
      }
      desktopFooter={
        <div className="space-y-1.5">
          <p className="text-[14px] text-[#475467]">
            Don&apos;t have an account?{' '}
            <Link
              to="/register"
              className="font-medium text-[#33A7F5] hover:underline"
            >
              Create One
            </Link>
          </p>
          {rememberedCustomer ? (
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="text-[12px] font-medium text-[#33A7F5] hover:underline"
            >
              Not {rememberedCustomer.firstName}? Switch Account
            </button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-[20px] font-bold tracking-tight text-[#000000] md:text-[24px]">
            Welcome back!
          </h1>
          <p className="mt-1.5 text-[14px] text-[#475467]">
            <span className="hidden md:inline">
              Please enter your details, to log in to your account
            </span>
            <span className="md:hidden">
              Enter your details, to log in to your account
            </span>
          </p>
        </div>

        {locationState.verifiedMessage && !errorMessage ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[14px] text-emerald-700"
          >
            {locationState.verifiedMessage}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label
              htmlFor="login-email"
              className="text-[14px] font-medium leading-[20px] tracking-normal text-[#344054]"
            >
              Email
            </Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="focus-visible:bg-white"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="login-password"
              className="text-[14px] font-medium leading-[20px] tracking-normal text-[#344054]"
            >
              Password
            </Label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder=""
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="bg-white"
              required
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="remember-30-days"
              className="hidden cursor-pointer items-center gap-2 text-[14px] font-normal text-[#344054] md:inline-flex"
            >
              <input
                id="remember-30-days"
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
                className="size-4 rounded border-slate-300 text-[#33A7F5] focus:ring-[#33A7F5]"
              />
              <span>Remember for 30 days</span>
            </label>

            <Link
              to="/forgot-password"
              className="ml-auto text-[14px] font-medium text-[#33A7F5] hover:underline"
            >
              Forgot password
            </Link>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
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
            className="mt-6 h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2196E3]"
          >
            <span className="hidden md:inline">
              {isSubmitting ? 'Signing in...' : 'Confirm'}
            </span>
            <span className="md:hidden">
              {isSubmitting ? 'Logging in...' : 'Login'}
            </span>
          </Button>
        </form>

        <div className="flex flex-col items-center gap-2 pt-4 md:hidden">
          <button
            type="button"
            onClick={handleBiometricClick}
            aria-label={biometricLabel}
            className="inline-flex size-11 items-center justify-center rounded-xl bg-[#D6EDFD]/70 text-[#33A7F5] transition-colors hover:bg-[#D6EDFD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
          >
            {rememberedCustomer ? (
              <Fingerprint className="size-5" />
            ) : (
              <ScanFace className="size-5" />
            )}
          </button>

          {biometricHint ? (
            <p className="max-w-xs text-center text-[14px] text-slate-500">
              {biometricHint}
            </p>
          ) : null}
        </div>
      </div>
    </OnboardingShell>
  );
}
