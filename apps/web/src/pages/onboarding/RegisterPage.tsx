import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiClientError } from '@/api/api-error';
import { registerCustomer } from '@/api/auth-api';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PasswordInput } from '@/components/onboarding/PasswordInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface PasswordCheck {
  label: string;
  passed: boolean;
}

function getPasswordChecks(password: string): PasswordCheck[] {
  return [
    { label: 'At least 8 characters', passed: password.length >= 8 },
    { label: 'One uppercase letter', passed: /[A-Z]/.test(password) },
    { label: 'One lowercase letter', passed: /[a-z]/.test(password) },
    { label: 'One number', passed: /[0-9]/.test(password) },
    { label: 'One special character', passed: /[^A-Za-z0-9]/.test(password) },
  ];
}

/**
 * Customer Sign Up page wired to `POST /api/v1/auth/register`.
 * Redirects to `/check-email` once the verification email is dispatched.
 */
export function RegisterPage() {
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recoveryAction, setRecoveryAction] = useState<
    'verify' | 'login' | null
  >(null);

  const passwordChecks = getPasswordChecks(password);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setRecoveryAction(null);

    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      setErrorMessage('Please fill in your name and email address.');
      return;
    }

    if (passwordChecks.some((check) => !check.passed)) {
      setErrorMessage('Please satisfy all password requirements below.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Password and confirm password do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await registerCustomer({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      });

      navigate('/check-email', {
        replace: true,
        state: {
          email: response.user.email,
          firstName: response.user.firstName,
          purpose: 'verify-email',
        },
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'VERIFICATION_EMAIL_FAILED') {
          setRecoveryAction('verify');
        } else if (err.code === 'EMAIL_ALREADY_EXISTS') {
          setRecoveryAction('login');
        }
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to create your account right now.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <OnboardingShell
      showBackButton
      backTo="/login"
      topRightAction={
        <span className="text-[14px]">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-primary hover:underline"
          >
            Login
          </Link>
        </span>
      }
      desktopFooter={
        <p className="text-[14px] text-[#475467]">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-[#33A7F5] hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <div className="space-y-6 md:space-y-5">
        <div className="text-center">
          <h1 className="text-[20px] font-semibold leading-[28px] tracking-tight text-[#000000] md:text-[24px] md:leading-[32px]">
            <span className="hidden md:inline">Create an account</span>
            <span className="md:hidden">Create Account</span>
          </h1>
          <p className="mt-1.5 text-[14px] text-[#475467]">
            Enter your details, to create your account
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="register-first-name" className="text-[14px] text-[#344054]">
                First Name
              </Label>
              <Input
                id="register-first-name"
                autoComplete="given-name"
                placeholder="e.g. John"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                className="focus-visible:bg-white"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-last-name" className="text-[14px] text-[#344054]">
                Last Name
              </Label>
              <Input
                id="register-last-name"
                autoComplete="family-name"
                placeholder="e.g. Doe"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                className="focus-visible:bg-white"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-email" className="text-[14px] text-[#344054]">
              Email Address
            </Label>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="e.g. John@gmail.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="focus-visible:bg-white"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-password" className="text-[14px] text-[#344054]">
              Password
            </Label>
            <PasswordInput
              id="register-password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          <ul className="grid grid-cols-1 gap-1 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-[12px] text-slate-600 md:grid-cols-2 md:bg-slate-50/70">
            {passwordChecks.map((check) => (
              <li
                key={check.label}
                className={
                  check.passed
                    ? 'flex items-center gap-1.5 text-emerald-700'
                    : 'flex items-center gap-1.5 text-slate-500'
                }
              >
                <CheckCircle2 className="size-3.5 shrink-0" />
                <span>{check.label}</span>
              </li>
            ))}
          </ul>

          <div className="space-y-1.5">
            <Label
              htmlFor="register-confirm-password"
              className="text-[14px] text-[#344054]"
            >
              Confirm Password
            </Label>
            <PasswordInput
              id="register-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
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
              <p>{errorMessage}</p>
              {recoveryAction === 'verify' && email.trim() ? (
                <Link
                  to="/check-email"
                  state={{
                    email: email.trim(),
                    firstName: firstName.trim(),
                    purpose: 'verify-email',
                  }}
                  className="mt-1.5 inline-block font-semibold text-[#33A7F5] underline"
                >
                  Open email verification &amp; resend code
                </Link>
              ) : null}
              {recoveryAction === 'login' ? (
                <div className="mt-1.5 flex flex-wrap gap-3 text-[13px]">
                  <Link
                    to="/login"
                    className="font-semibold text-[#33A7F5] underline"
                  >
                    Log in instead
                  </Link>
                  {email.trim() ? (
                    <Link
                      to="/check-email"
                      state={{
                        email: email.trim(),
                        firstName: firstName.trim(),
                        purpose: 'verify-email',
                      }}
                      className="font-semibold text-[#33A7F5] underline"
                    >
                      Verify / resend OTP
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="mt-6 h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2196E3]"
          >
            <span className="hidden md:inline">
              {isSubmitting ? 'Creating account...' : 'Confirm'}
            </span>
            <span className="md:hidden">
              {isSubmitting ? 'Creating account...' : 'Sign Up'}
            </span>
          </Button>
        </form>
      </div>
    </OnboardingShell>
  );
}
