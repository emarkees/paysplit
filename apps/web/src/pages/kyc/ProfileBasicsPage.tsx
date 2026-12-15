import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { updateCustomerProfile } from '@/api/auth-api';
import { KycShell } from '@/components/kyc/KycShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';
import {
  SUPPORTED_COUNTRIES,
  buildInternationalPhone,
  splitDialAndLocalPhone,
} from './kyc-constants';

/**
 * KYC Step 1 ("Profile Basics") matching Figma Screen 1.
 * Saves the customer's residence country and phone number via `PATCH /api/v1/auth/profile`.
 */
export function ProfileBasicsPage() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();

  const initialPhone = splitDialAndLocalPhone(
    user?.phoneNumber,
    user?.countryCode,
  );

  const [countryCode, setCountryCode] = useState(user?.countryCode ?? '');
  const [dialCode, setDialCode] = useState(initialPhone.dialCode);
  const [localPhone, setLocalPhone] = useState(initialPhone.localNumber);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleCountryChange(selectedCode: string) {
    setCountryCode(selectedCode);
    const matched = SUPPORTED_COUNTRIES.find(
      (item) => item.code === selectedCode,
    );
    if (matched) {
      setDialCode(matched.dialCode);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!countryCode) {
      setErrorMessage('Please select your residence country.');
      return;
    }

    const formattedPhone = buildInternationalPhone(dialCode, localPhone);
    if (formattedPhone.length < 8) {
      setErrorMessage('Please enter a valid mobile phone number.');
      return;
    }

    setIsSubmitting(true);
    try {
      await updateCustomerProfile({
        countryCode,
        phoneNumber: formattedPhone,
      });
      await refreshUser();
      navigate('/onboarding/kyc');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to save your profile details.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <KycShell currentStep={1} backTo="/dashboard">
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col justify-between gap-6"
        noValidate
      >
        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Profile Basics
            </h2>
            <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
              Select your operating region and default currency for salary
              processing.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="kyc-phone" className="text-[14px] text-slate-700">
              Mobile Phone Number
            </Label>
            <div className="flex items-center gap-2">
              <select
                aria-label="Country dial code"
                value={dialCode}
                onChange={(event) => setDialCode(event.target.value)}
                className="h-12 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[14px] font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
              >
                {SUPPORTED_COUNTRIES.map((country) => (
                  <option key={country.code} value={country.dialCode}>
                    {country.dialCode} ({country.code})
                  </option>
                ))}
              </select>

              <Input
                id="kyc-phone"
                type="tel"
                autoComplete="tel-national"
                placeholder="803 456 7890"
                value={localPhone}
                onChange={(event) => setLocalPhone(event.target.value)}
                className="h-12 flex-1 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] text-slate-900 placeholder:text-slate-400 focus-visible:bg-white"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="kyc-country" className="text-[14px] text-slate-700">
              Residence Country
            </Label>
            <select
              id="kyc-country"
              value={countryCode}
              onChange={(event) => handleCountryChange(event.target.value)}
              className="flex h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
              required
            >
              <option value="">Select</option>
              {SUPPORTED_COUNTRIES.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name} ({country.currency})
                </option>
              ))}
            </select>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}
        </div>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
        >
          {isSubmitting ? 'Saving...' : 'Continue'}
        </Button>
      </form>
    </KycShell>
  );
}
