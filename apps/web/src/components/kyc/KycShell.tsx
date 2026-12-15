import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { KycProgressBar, type KycStepNumber } from './KycProgressBar';

interface KycShellProps {
  children: ReactNode;
  title?: string;
  currentStep?: KycStepNumber;
  backTo?: string;
}

/**
 * Shared mobile-first PWA layout for the Profile & KYC verification steps.
 */
export function KycShell({
  children,
  title = 'Profile Verification',
  currentStep,
  backTo,
}: KycShellProps) {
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
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 sm:min-h-[760px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-sm">
        <header className="relative flex min-h-10 items-center justify-center">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Go back"
            className="absolute left-0 inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
          >
            <ArrowLeft className="size-4" />
          </button>

          {title ? (
            <h1 className="text-[20px] font-semibold leading-[28px] text-slate-900">
              {title}
            </h1>
          ) : null}
        </header>

        {currentStep ? (
          <div className="mt-5">
            <KycProgressBar currentStep={currentStep} />
          </div>
        ) : null}

        <div className="mt-6 flex flex-1 flex-col">{children}</div>
      </main>
    </div>
  );
}
