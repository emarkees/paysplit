import type { KycIdType } from '@/api/kyc-api';

export interface CountryOption {
  code: string;
  name: string;
  dialCode: string;
  currency: string;
}

export const SUPPORTED_COUNTRIES: CountryOption[] = [
  { code: 'NG', name: 'Nigeria', dialCode: '+234', currency: 'NGN' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', currency: 'GBP' },
  { code: 'US', name: 'United States', dialCode: '+1', currency: 'USD' },
  { code: 'CA', name: 'Canada', dialCode: '+1', currency: 'CAD' },
  { code: 'GH', name: 'Ghana', dialCode: '+233', currency: 'GHS' },
  { code: 'KE', name: 'Kenya', dialCode: '+254', currency: 'KES' },
];

export const NIGERIAN_ID_OPTIONS: { value: KycIdType; label: string }[] = [
  { value: 'bvn', label: 'BVN' },
  { value: 'nin', label: 'NIN' },
];

export const INTERNATIONAL_ID_OPTIONS: { value: KycIdType; label: string }[] = [
  { value: 'drivers_license', label: 'Drivers License' },
  { value: 'passport', label: 'Passport' },
  { value: 'national_id', label: 'National ID' },
];

export function formatIdTypeLabel(idType?: KycIdType | string | null): string {
  switch (idType) {
    case 'bvn':
      return 'BVN';
    case 'nin':
      return 'NIN';
    case 'drivers_license':
      return 'Drivers License';
    case 'passport':
      return 'Passport';
    case 'national_id':
      return 'National ID';
    default:
      return 'identity';
  }
}

/**
 * Splits an existing E.164 phone number into matching dial code and local digits
 * so returning users see clean pre-filled inputs in Profile Basics.
 */
export function splitDialAndLocalPhone(
  phoneNumber: string | null | undefined,
  countryCode: string | null | undefined,
): { dialCode: string; localNumber: string } {
  const countryMatch = SUPPORTED_COUNTRIES.find(
    (item) => item.code === countryCode,
  );
  const fallbackDial = countryMatch?.dialCode ?? '+234';

  if (!phoneNumber) {
    return { dialCode: fallbackDial, localNumber: '' };
  }

  const matchedCountry = SUPPORTED_COUNTRIES.find((item) =>
    phoneNumber.startsWith(item.dialCode),
  );

  if (matchedCountry) {
    return {
      dialCode: matchedCountry.dialCode,
      localNumber: phoneNumber.slice(matchedCountry.dialCode.length),
    };
  }

  return {
    dialCode: fallbackDial,
    localNumber: phoneNumber.replace(/^\+/, ''),
  };
}

/**
 * Formats user-typed phone digits with the chosen country dial prefix into E.164.
 */
export function buildInternationalPhone(
  dialCode: string,
  localPhone: string,
): string {
  const digitsOnly = localPhone.replace(/\D/g, '');

  // Convert local leading 0 (e.g. 08034567890 -> 8034567890) when combining with dial code.
  const withoutLeadingZero = digitsOnly.startsWith('0')
    ? digitsOnly.slice(1)
    : digitsOnly;

  return `${dialCode}${withoutLeadingZero}`;
}
