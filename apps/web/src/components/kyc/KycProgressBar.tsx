import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export type KycStepNumber = 1 | 2 | 3;

interface KycProgressBarProps {
  currentStep: KycStepNumber;
}

const STEPS = [
  { step: 1 as const, label: 'Profile Basics' },
  { step: 2 as const, label: 'Identity Verification' },
  { step: 3 as const, label: 'Biometrics Liveness' },
];

/**
 * Horizontal 3-step KYC progress indicator matching the Figma "Profile Verification" header card.
 * Clicking the right chevron expands a readable breakdown of all three steps.
 */
export function KycProgressBar({ currentStep }: KycProgressBarProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" aria-label={`Step ${currentStep} of 3`}>
          {STEPS.map((item, index) => {
            const isCompleted = item.step < currentStep;
            const isActive = item.step === currentStep;

            return (
              <div key={item.step} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'flex size-5 items-center justify-center rounded-full border text-[10px] font-semibold transition-colors',
                    isCompleted || isActive
                      ? 'border-[#33A7F5] bg-[#33A7F5] text-white'
                      : 'border-slate-300 bg-slate-200 text-slate-500',
                  )}
                >
                  {isCompleted ? (
                    <Check className="size-3 stroke-[3]" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-white" />
                  )}
                </span>

                {index < STEPS.length - 1 ? (
                  <span
                    className={cn(
                      'h-0.5 w-6 rounded-full',
                      item.step < currentStep ? 'bg-[#33A7F5]' : 'bg-slate-200',
                    )}
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label="Toggle verification steps summary"
          className="inline-flex size-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
        >
          <ChevronDown
            className={cn(
              'size-4 transition-transform',
              expanded ? 'rotate-180' : '',
            )}
          />
        </button>
      </div>

      {expanded ? (
        <ol className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-[14px]">
          {STEPS.map((item) => {
            const stateText =
              item.step < currentStep
                ? 'Done'
                : item.step === currentStep
                  ? 'Current'
                  : 'Next';

            return (
              <li
                key={item.step}
                className="flex items-center justify-between text-slate-600"
              >
                <span
                  className={cn(
                    item.step === currentStep
                      ? 'font-semibold text-slate-900'
                      : '',
                  )}
                >
                  {item.step}. {item.label}
                </span>
                <span
                  className={cn(
                    'text-[11px]',
                    item.step <= currentStep
                      ? 'font-medium text-[#33A7F5]'
                      : 'text-slate-400',
                  )}
                >
                  {stateText}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
