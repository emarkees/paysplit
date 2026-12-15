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
        <div className="space-y-5 md:space-y-6">
          <div>
            <h2 className="text-[20px] font-semibold tracking-tight text-[#171918] md:text-[28px] md:font-medium md:leading-tight">
              Profile Basics
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[#475467] md:text-[18px] md:leading-[25px]">
              Select your operating region and default currency for salary
              processing.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="kyc-phone" className="text-[14px] text-[#344054]">
              Mobile Phone Number
            </Label>
            <div className="flex h-[50px] w-full items-center overflow-hidden rounded-[12px] border border-[#D0D5DD] bg-white shadow-xs focus-within:ring-2 focus-within:ring-[#33A7F5] md:h-[58px]">
              <select
                aria-label="Country dial code"
                value={dialCode}
                onChange={(event) => setDialCode(event.target.value)}
                className="h-full border-r border-slate-200 bg-transparent px-3 text-[14px] font-medium text-slate-700 focus:outline-none"
              >
                {SUPPORTED_COUNTRIES.map((country) => (
                  <option key={country.code} value={country.dialCode}>
                    {country.dialCode}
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
                className="h-full flex-1 rounded-none border-0 bg-transparent px-3.5 shadow-none focus-visible:ring-0"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="kyc-country" className="text-[14px] text-[#344054]">
              Residence Country
            </Label>
            <select
              id="kyc-country"
              value={countryCode}
              onChange={(event) => handleCountryChange(event.target.value)}
              className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-slate-900 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] md:h-[58px]"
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
          className="h-12 w-full rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3] md:h-[60px]"
        >
          {isSubmitting ? 'Saving...' : 'Continue'}
        </Button>
      </form>
    </KycShell>
  );
}
