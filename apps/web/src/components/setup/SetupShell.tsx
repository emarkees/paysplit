import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { WaveModalHeader } from '@/components/ui/WaveModalHeader';
import {
  SetupProgressBar,
  type SetupStepNumber,
} from './SetupProgressBar';

interface SetupShellProps {
  children: ReactNode;
  currentStep: SetupStepNumber;
  backTo?: string;
}

function DesktopDashboardBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 hidden select-none overflow-hidden bg-[#FBFDFF] md:block"
    >
      <WebTopNav activeTab="dashboard" />
      <div className="bg-gradient-to-br from-[#06111c] via-[#071829] to-[#0a1d30] px-9 pb-20 pt-10 text-white">
        <div className="mx-auto max-w-[1440px]">
          <p className="text-[28px] font-semibold">Good Afternoon</p>
          <p className="mt-1 text-[14px] text-slate-300">
            Configure your salary automation rules
          </p>
        </div>
      </div>
      <div className="mx-auto -mt-12 grid max-w-[1440px] grid-cols-4 gap-4 px-9">
        {['Salary Account Balance', 'Split Allocation', 'Total in Vaults', 'Next Split Run'].map(
          (title) => (
            <div
              key={title}
              className="h-28 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <p className="text-[13px] text-slate-500">{title}</p>
              <div className="mt-3 h-6 w-28 rounded-md bg-slate-100" />
            </div>
          ),
        )}
      </div>
      <div className="mx-auto mt-5 grid max-w-[1440px] grid-cols-[1.6fr_1fr] gap-4 px-9">
        <div className="h-72 rounded-2xl border border-slate-200 bg-white p-6" />
        <div className="h-72 rounded-2xl border border-slate-200 bg-white p-6" />
      </div>
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" />
    </div>
  );
}

/**
 * Responsive container shared by all four Setup Checklist screens
 * ("Configure your Salary Partitions"):
 * - Mobile (`< md`): single-column card with back arrow & compact `SetupProgressBar`.
 * - Desktop (`md+`): centered `678px` modal wizard with wave header and 4-icon stepper over dimmed Dashboard.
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
    <div className="relative flex min-h-screen w-full justify-center bg-[#F7F7F7] md:items-center md:bg-slate-50 md:p-6">
      <DesktopDashboardBackdrop />

      <main className="relative z-10 flex min-h-screen w-full max-w-[430px] flex-col bg-[#F7F7F7] px-6 pb-8 pt-6 md:min-h-0 md:max-w-[678px] md:overflow-hidden md:rounded-[20px] md:border md:border-slate-200/70 md:bg-white md:p-0 md:shadow-[0_8px_8px_-4px_rgba(16,24,40,0.04),0_20px_24px_-4px_rgba(16,24,40,0.10)]">
        {/* Mobile Header (`< md`) */}
        <header className="space-y-4 md:hidden">
          <div className="flex items-center">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Go back"
              className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-700 shadow-2xs transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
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

          <SetupProgressBar currentStep={currentStep} variant="mobile" />
        </header>

        {/* Desktop Wave Header + Horizontal Icon Stepper (`md+`) */}
        <header className="hidden md:block">
          <WaveModalHeader
            title="Configure your Salary Partitions"
            description="Complete 4 steps to activate automated payroll distribution."
            onClose={() => navigate('/dashboard')}
          />
          <div className="px-8 pb-4">
            <SetupProgressBar currentStep={currentStep} variant="desktop" />
          </div>
        </header>

        <div className="mt-6 flex flex-1 flex-col md:mt-0 md:px-8 md:pb-8 md:pt-2">
          {children}
        </div>
      </main>
    </div>
  );
}
