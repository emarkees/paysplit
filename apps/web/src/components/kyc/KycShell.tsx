import type { ReactNode } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { WebTopNav } from '@/components/layout/WebTopNav';
import { cn } from '@/lib/utils';
import { KycProgressBar, type KycStepNumber } from './KycProgressBar';

interface KycShellProps {
  children: ReactNode;
  title?: string;
  currentStep?: KycStepNumber;
  backTo?: string;
  skipTo?: string;
}

const DESKTOP_STEPS: Array<{ step: KycStepNumber; label: string }> = [
  { step: 1, label: 'Profile Basics' },
  { step: 2, label: 'Identity Verification' },
  { step: 3, label: 'Biometrics Liveness' },
];

function DesktopKycBadgeIllustration() {
  return (
    <svg
      viewBox="0 0 88 96"
      fill="none"
      aria-hidden="true"
      className="h-24 w-22 drop-shadow-sm"
    >
      <rect
        x="14"
        y="8"
        width="62"
        height="80"
        rx="10"
        fill="#E9EDF2"
        stroke="#D4DBE4"
        strokeWidth="1.5"
      />
      <rect
        x="10"
        y="4"
        width="62"
        height="80"
        rx="10"
        fill="url(#kycCardGrad)"
        stroke="#DCE3EC"
        strokeWidth="1.5"
      />
      <circle cx="41" cy="27" r="9" fill="#8C95A2" />
      <path
        d="M27 45C27 39.477 31.477 35 37 35H45C50.523 35 55 39.477 55 45V46H27V45Z"
        fill="#8C95A2"
      />
      <rect x="22" y="54" width="38" height="4.5" rx="2.25" fill="#9AA3AF" />
      <rect x="22" y="63" width="32" height="4.5" rx="2.25" fill="#B1B8C2" />
      <rect x="22" y="72" width="24" height="4.5" rx="2.25" fill="#C6CCD4" />
      <defs>
        <linearGradient id="kycCardGrad" x1="10" y1="4" x2="72" y2="84" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EFF3F8" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/**
 * Shared responsive shell for Profile & KYC verification steps:
 * - Mobile (`< md`): single-column card with horizontal `KycProgressBar`.
 * - Desktop (`md+`): Figma `#FBFDFF` app shell with `WebTopNav`, `Complete KYC` header,
 *   left `#EAF6FF` vertical stepper card, and right `#F9F9F9` -> `#FFFFFF` form panel.
 */
export function KycShell({
  children,
  title = 'Profile Verification',
  currentStep = 1,
  backTo,
  skipTo = '/dashboard',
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
    <div className="min-h-screen w-full bg-[#F7F7F7] md:bg-[#FBFDFF]">
      {/* Desktop Top Navigation (`md+`) */}
      <WebTopNav activeTab="dashboard" />

      {/* Mobile Layout (`< md`) */}
      <div className="flex min-h-screen w-full justify-center md:hidden">
        <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-[#F7F7F7] px-6 pb-8 pt-6">
          <header className="relative flex min-h-10 items-center justify-center">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Go back"
              className="absolute left-0 inline-flex size-10 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-700 shadow-2xs transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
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

      {/* Desktop Split-Stepper Layout (`md+`) matching Figma `KYC` (`node-id=6101-33313`) */}
      <div className="mx-auto hidden w-full max-w-[1440px] px-6 pb-10 pt-6 md:block lg:px-9">
        <div className="mb-5">
          <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">
            Complete KYC
          </h1>
          <p className="mt-1 text-[13px] text-slate-500">
            <Link to="/dashboard" className="text-[#33A7F5] hover:underline">
              Dashboard
            </Link>{' '}
            / Onboarding
          </p>
        </div>

        <div className="grid grid-cols-[290px_minmax(0,1fr)] gap-4 lg:grid-cols-[440px_minmax(0,1fr)] xl:grid-cols-[492px_minmax(0,1fr)]">
          {/* Left Gradient Stepper Card (`#EAF6FF` -> transparent) */}
          <aside className="flex min-h-[690px] flex-col items-center justify-between rounded-[20px] border border-[#EAF6FF] bg-gradient-to-b from-[#EAF6FF] via-[#EAF6FF]/65 to-white/60 px-6 py-10 xl:min-h-[740px]">
            <div className="mt-4 flex flex-col items-center gap-10">
              <DesktopKycBadgeIllustration />

              <ol aria-label="KYC onboarding steps" className="space-y-8 text-center">
                {DESKTOP_STEPS.map((item) => {
                  const isCompleted = item.step < currentStep;
                  const isActive = item.step === currentStep;

                  return (
                    <li
                      key={item.step}
                      className="flex flex-col items-center gap-2"
                    >
                      <span
                        className={cn(
                          'inline-flex size-6 items-center justify-center rounded-full border transition-colors',
                          isCompleted
                            ? 'border-[#171918] bg-[#171918] text-white'
                            : isActive
                              ? 'border-[#33A7F5] bg-[#33A7F5] text-white'
                              : 'border-slate-400/70 bg-transparent text-slate-400',
                        )}
                      >
                        <Check className="size-3.5 stroke-[2.5]" aria-hidden="true" />
                      </span>
                      <span
                        className={cn(
                          'text-[16px]',
                          isActive
                            ? 'font-medium text-[#33A7F5]'
                            : isCompleted
                              ? 'font-medium text-slate-600'
                              : 'font-normal text-slate-400',
                        )}
                      >
                        {item.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            <p className="max-w-[290px] text-center text-[13px] leading-relaxed text-[#475467]">
              We&apos;ll use this number for verification and messages about
              your account.
            </p>
          </aside>

          {/* Right Form Outer Shell (`#F9F9F9`) -> Inner White Card (`#FFFFFF`) */}
          <section className="flex min-h-[690px] flex-col rounded-[24px] border border-[#E4E4E4] bg-[#F9F9F9] p-2 xl:min-h-[740px]">
            <div className="flex items-center justify-between px-4 py-2.5">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex cursor-pointer items-center gap-1 text-[14px] font-medium text-slate-400 transition-colors hover:text-slate-700"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <Link
                to={skipTo}
                className="inline-flex items-center gap-1 text-[14px] font-medium text-[#33A7F5] hover:underline"
              >
                <span>Skip step</span>
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-2 flex flex-1 flex-col rounded-[20px] border border-[#E4E4E4] bg-white p-8 lg:px-14 lg:py-12 xl:px-[70px] xl:py-[56px]">
              {children}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
