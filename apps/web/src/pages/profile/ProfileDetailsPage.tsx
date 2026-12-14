import { useState, type FormEvent } from 'react';
import { Camera } from 'lucide-react';
import { updateCustomerDetails } from '@/api/profile-api';
import { ProfileSubpageShell } from '@/components/profile/ProfileSubpageShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';
import {
  getIncomePlanningDraft,
  saveIncomePlanningDraft,
} from '@/pages/setup/setup-storage';

const COUNTRY_OPTIONS = [
  { code: 'NG', dial: '+234', label: 'NG (+234)' },
  { code: 'GB', dial: '+44', label: 'UK (+44)' },
  { code: 'US', dial: '+1', label: 'US (+1)' },
  { code: 'GH', dial: '+233', label: 'GH (+233)' },
];

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, index) => index + 1);

/**
 * Customer Profile Details form matching Figma Screen 6 ("Profile Details").
 * Syncs identity, phone number, and payday estimate to `PATCH /api/v1/auth/me`
 * and updates local employer/salary planning draft values.
 */
export function ProfileDetailsPage() {
  const { user, refreshUser } = useAuth();
  const initialDraft = getIncomePlanningDraft();

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [countryCode, setCountryCode] = useState(user?.countryCode ?? 'NG');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber ?? '');
  const [employerName, setEmployerName] = useState(initialDraft.employerName);
  const [monthlySalaryAmount, setMonthlySalaryAmount] = useState(
    initialDraft.monthlySalaryAmount,
  );
  const [expectedSalaryDay, setExpectedSalaryDay] = useState(() =>
    user?.expectedSalaryDay
      ? String(user.expectedSalaryDay)
      : initialDraft.expectedSalaryDay,
  );

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const initials =
    `${firstName[0] ?? user?.firstName?.[0] ?? 'P'}${lastName[0] ?? user?.lastName?.[0] ?? ''}`.toUpperCase();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!firstName.trim() || !lastName.trim()) {
      setErrorMessage('First name and last name are required.');
      return;
    }

    const trimmedPhone = phoneNumber.trim();
    if (!trimmedPhone) {
      setErrorMessage('Mobile phone number is required.');
      return;
    }

    let parsedPayday: number | null | undefined;
    if (expectedSalaryDay) {
      const numericDay = Number(expectedSalaryDay);
      if (!Number.isInteger(numericDay) || numericDay < 1 || numericDay > 31) {
        setErrorMessage('Expected payday must be between 1 and 31.');
        return;
      }
      parsedPayday = numericDay;
    }

    setIsSaving(true);
    try {
      await updateCustomerDetails({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        countryCode,
        phoneNumber: trimmedPhone,
        ...(parsedPayday !== undefined ? { expectedSalaryDay: parsedPayday } : {}),
      });

      saveIncomePlanningDraft({
        employerName: employerName.trim(),
        monthlySalaryAmount: monthlySalaryAmount.trim(),
        expectedSalaryDay: expectedSalaryDay || '',
      });

      await refreshUser();
      setSuccessMessage('Profile details updated.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to update your profile details.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ProfileSubpageShell title="Profile Details" backTo="/profile">
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col justify-between gap-6"
        noValidate
      >
        <div className="space-y-4">
          <div className="flex justify-center pb-1">
            <div className="relative">
              <div className="flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-[#33A7F5] to-[#1D74D8] text-xl font-bold text-white ring-4 ring-amber-200/70">
                {initials}
              </div>
              <span
                aria-hidden="true"
                className="absolute bottom-0 right-0 inline-flex size-7 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow-xs"
              >
                <Camera className="size-3.5" />
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="profile-first-name" className="text-xs text-slate-600">
                First Name
              </Label>
              <Input
                id="profile-first-name"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                className="h-11 rounded-xl border-slate-200 bg-white text-sm"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-last-name" className="text-xs text-slate-600">
                Last Name
              </Label>
              <Input
                id="profile-last-name"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                className="h-11 rounded-xl border-slate-200 bg-white text-sm"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-email" className="text-xs text-slate-600">
              Email
            </Label>
            <Input
              id="profile-email"
              value={user?.email ?? ''}
              readOnly
              disabled
              className="h-11 rounded-xl border-slate-200 bg-slate-100 text-sm text-slate-500"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-phone" className="text-xs text-slate-600">
              Mobile Phone Number
            </Label>
            <div className="flex gap-2">
              <select
                aria-label="Country dial code"
                value={countryCode}
                onChange={(event) => setCountryCode(event.target.value)}
                className="h-11 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#33A7F5] focus:outline-none"
              >
                {COUNTRY_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.dial}
                  </option>
                ))}
              </select>
              <Input
                id="profile-phone"
                type="tel"
                placeholder="803 456 7890"
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                className="h-11 flex-1 rounded-xl border-slate-200 bg-white text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-employer" className="text-xs text-slate-600">
              Employer
            </Label>
            <Input
              id="profile-employer"
              placeholder="e.g. Talent Nation"
              value={employerName}
              onChange={(event) => setEmployerName(event.target.value)}
              className="h-11 rounded-xl border-slate-200 bg-white text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-salary-amount" className="text-xs text-slate-600">
              Monthly Salary Amount (₦)
            </Label>
            <Input
              id="profile-salary-amount"
              inputMode="decimal"
              placeholder="e.g. 500,000"
              value={monthlySalaryAmount}
              onChange={(event) => setMonthlySalaryAmount(event.target.value)}
              className="h-11 rounded-xl border-slate-200 bg-white text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-payday" className="text-xs text-slate-600">
              Expected Payday
            </Label>
            <select
              id="profile-payday"
              value={expectedSalaryDay}
              onChange={(event) => setExpectedSalaryDay(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#33A7F5] focus:outline-none"
            >
              <option value="">Select day of month</option>
              {DAYS_OF_MONTH.map((day) => (
                <option key={day} value={String(day)}>
                  Day {day} of every month
                </option>
              ))}
            </select>
          </div>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errorMessage}
            </p>
          ) : null}

          {successMessage ? (
            <p
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
            >
              {successMessage}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          disabled={isSaving}
          className="h-12 w-full rounded-xl bg-[#33A7F5] text-sm font-semibold text-white hover:bg-[#2196E3]"
        >
          {isSaving ? 'Saving...' : 'Save Changes'}
        </Button>
      </form>
    </ProfileSubpageShell>
  );
}
