import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { updateExpectedSalaryDate } from '@/api/setup-api';
import { SetupShell } from '@/components/setup/SetupShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';
import {
  getIncomePlanningDraft,
  saveIncomePlanningDraft,
} from './setup-storage';

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, index) => index + 1);

/**
 * Setup Checklist Step 1 ("Salary Income Source") matching Figma Screen 1.
 * Saves `expectedSalaryDay` to `PATCH /api/v1/auth/expected-salary-date` and
 * stores employer & salary estimate locally as planning metadata.
 */
export function IncomeInfoPage() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const initialDraft = getIncomePlanningDraft();

  const [employerName, setEmployerName] = useState(initialDraft.employerName);
  const [monthlySalaryAmount, setMonthlySalaryAmount] = useState(
    initialDraft.monthlySalaryAmount,
  );
  const [expectedSalaryDay, setExpectedSalaryDay] = useState(() =>
    user?.expectedSalaryDay
      ? String(user.expectedSalaryDay)
      : initialDraft.expectedSalaryDay,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!employerName.trim()) {
      setErrorMessage('Please enter your employer or income source name.');
      return;
    }

    const parsedDay = Number(expectedSalaryDay);
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) {
      setErrorMessage('Please select your expected payday of the month (1–31).');
      return;
    }

    setIsSubmitting(true);
    try {
      saveIncomePlanningDraft({
        employerName: employerName.trim(),
        monthlySalaryAmount: monthlySalaryAmount.trim(),
        expectedSalaryDay: String(parsedDay),
      });

      await updateExpectedSalaryDate({ expectedSalaryDay: parsedDay });
      await refreshUser();
      navigate('/onboarding/setup/wallet');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to save salary income information.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SetupShell currentStep={1} backTo="/dashboard">
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col justify-between gap-6"
        noValidate
      >
        <div className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 md:text-[18px]">
            Salary Income Source
          </h2>

          <div className="space-y-1.5">
            <Label htmlFor="income-employer" className="text-[14px] text-[#344054]">
              Employer
            </Label>
            <Input
              id="income-employer"
              placeholder="e.g. Talent Nation"
              value={employerName}
              onChange={(event) => setEmployerName(event.target.value)}
              className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px] focus-visible:bg-white"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="income-amount" className="text-[14px] text-[#344054]">
                Monthly Salary Amount (₦)
              </Label>
              <Input
                id="income-amount"
                inputMode="decimal"
                placeholder="e.g. ₦850,000"
                value={monthlySalaryAmount}
                onChange={(event) => setMonthlySalaryAmount(event.target.value)}
                className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px] focus-visible:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="income-payday" className="text-[14px] text-[#344054]">
                Expected Payday Day of Month
              </Label>
              <select
                id="income-payday"
                value={expectedSalaryDay}
                onChange={(event) => setExpectedSalaryDay(event.target.value)}
                className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
                required
              >
                <option value="">Select</option>
                {DAYS_OF_MONTH.map((day) => (
                  <option key={day} value={String(day)}>
                    Day {day} of every month
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[12px] text-slate-500">
            Informational schedule used for pay-cycle reminders; splits run when
            salary funds arrive.
          </p>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Button
            asChild
            variant="outline"
            className="hidden h-12 rounded-[12px] border-[#D0D5DD] bg-white text-[16px] font-medium text-slate-700 hover:bg-slate-50 md:inline-flex md:h-[56px]"
          >
            <Link to="/onboarding/setup/wallet">Skip</Link>
          </Button>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3] md:h-[56px]"
          >
            {isSubmitting ? 'Saving...' : 'Next'}
          </Button>
        </div>
      </form>
    </SetupShell>
  );
}
