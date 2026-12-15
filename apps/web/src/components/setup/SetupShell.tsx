import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  SetupProgressBar,
  type SetupStepNumber,
} from './SetupProgressBar';

interface SetupShellProps {
  children: ReactNode;
  currentStep: SetupStepNumber;
  backTo?: string;
}

/**
 * Mobile-first PWA container shared by all four Setup Checklist screens
 * ("Configure your Salary Partitions").
 */
export function SetupShell({
  children,
  currentStep,
  backTo,
}: SetupShellProps) {
  const navigate = useNavigate();

  function handleBack() {
    if (backTo) {
      navigate(backTo);
      return;
    }
    navigate(-1);
  }

  return (
    <div className="flex min-h-screen w-full justify-center bg-slate-50 sm:items-center sm:p-6">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 sm:min-h-[780px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-sm">
        <header className="space-y-4">
          <div className="flex items-center">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Go back"
              className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
            >
              <ArrowLeft className="size-4" />
            </button>
          </div>

          <div className="text-center">
            <h1 className="text-[20px] font-semibold leading-[28px] tracking-tight text-slate-900">
              Configure your Salary Partitions
            </h1>
            <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
              Complete 4 steps to activate automated payroll distribution.
            </p>
          </div>

          <SetupProgressBar currentStep={currentStep} />
        </header>

        <div className="mt-6 flex flex-1 flex-col">{children}</div>
      </main>
    </div>
  );
}
