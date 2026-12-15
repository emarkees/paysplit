import { useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  GitBranch,
  Landmark,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type SetupStepNumber = 1 | 2 | 3 | 4;

interface SetupProgressBarProps {
  currentStep: SetupStepNumber;
}

const SETUP_STEPS = [
  { step: 1 as const, label: 'Salary Income Info', Icon: Briefcase },
  { step: 2 as const, label: 'Create First Wallet', Icon: Wallet },
  { step: 3 as const, label: 'Create Beneficiary', Icon: Landmark },
  { step: 4 as const, label: 'Create Split Rule', Icon: GitBranch },
];

/**
 * 4-step icon stepper card matching the Figma "Configure your Salary Partitions" screens.
 */
export function SetupProgressBar({ currentStep }: SetupProgressBarProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5"
          aria-label={`Setup step ${currentStep} of 4`}
        >
          {SETUP_STEPS.map((item, index) => {
            const { Icon } = item;
            const isCompletedOrCurrent = item.step <= currentStep;

            return (
              <div key={item.step} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-lg border text-[14px] transition-colors',
                    isCompletedOrCurrent
                      ? 'border-sky-200 bg-sky-50 text-[#33A7F5]'
                      : 'border-slate-200 bg-slate-100 text-slate-400',
                  )}
                >
                  <Icon className="size-3.5" />
                </span>

                {index < SETUP_STEPS.length - 1 ? (
                  <span
                    className={cn(
                      'h-0.5 w-4 rounded-full',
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
          aria-label="Toggle setup checklist overview"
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
          {SETUP_STEPS.map((item) => {
            const statusText =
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
                  className={
                    item.step === currentStep
                      ? 'font-semibold text-slate-900'
                      : ''
                  }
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
                  {statusText}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
