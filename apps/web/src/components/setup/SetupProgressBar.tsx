import { Fragment, useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  FileText,
  GitBranch,
  Landmark,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type SetupStepNumber = 1 | 2 | 3 | 4;

interface SetupProgressBarProps {
  currentStep: SetupStepNumber;
  variant?: 'mobile' | 'desktop';
}

const SETUP_STEPS = [
  {
    step: 1 as const,
    shortTitle: 'Income',
    subtitle: 'Salary Info',
    label: 'Salary Income Info',
    Icon: Briefcase,
    DesktopIcon: Briefcase,
  },
  {
    step: 2 as const,
    shortTitle: 'Wallets',
    subtitle: 'Savings Vault',
    label: 'Create First Wallet',
    Icon: Wallet,
    DesktopIcon: Wallet,
  },
  {
    step: 3 as const,
    shortTitle: 'Recipients',
    subtitle: 'Beneficiary',
    label: 'Create Beneficiary',
    Icon: Landmark,
    DesktopIcon: FileText,
  },
  {
    step: 4 as const,
    shortTitle: 'Rules',
    subtitle: 'Split Strategy',
    label: 'Create Split Rule',
    Icon: GitBranch,
    DesktopIcon: GitBranch,
  },
];

/**
 * 4-step icon stepper matching Figma "Configure your Salary Partitions":
 * - `mobile`: compact expandable summary card.
 * - `desktop`: horizontal 4-icon stepper (`#D2EDFF` / `#33A7F5` active states) inside the `678px` wizard modal.
 */
export function SetupProgressBar({
  currentStep,
  variant = 'mobile',
}: SetupProgressBarProps) {
  const [expanded, setExpanded] = useState(false);

  if (variant === 'desktop') {
    return (
      <nav aria-label={`Setup step ${currentStep} of 4`} className="mx-auto w-full max-w-[520px] px-2 pt-1">
        <div className="flex items-start justify-between">
          {SETUP_STEPS.map((item, index) => {
            const { DesktopIcon } = item;
            const isCompletedOrCurrent = item.step <= currentStep;
            const isConnectorLit = item.step <= currentStep;
            const isActiveConnectorHead = item.step === currentStep;

            return (
              <Fragment key={item.step}>
                <div className="flex w-[96px] flex-col items-center text-center">
                  <span
                    className={cn(
                      'flex size-11 items-center justify-center rounded-[12px] border transition-colors',
                      isCompletedOrCurrent
                        ? 'border-[#D2EDFF] bg-[#D2EDFF] text-[#33A7F5]'
                        : 'border-slate-200 bg-[#F4F5F7] text-slate-400',
                    )}
                  >
                    <DesktopIcon className="size-5" aria-hidden="true" />
                  </span>
                  <span
                    className={cn(
                      'mt-2 text-[13px] font-medium leading-tight',
                      isCompletedOrCurrent ? 'text-[#1C1C1C]' : 'text-slate-400',
                    )}
                  >
                    {item.shortTitle}
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#525252]">
                    {item.subtitle}
                  </span>
                </div>

                {index < SETUP_STEPS.length - 1 ? (
                  <div className="mt-5 flex flex-1 items-center">
                    <div
                      className={cn(
                        'h-[1.5px] flex-1',
                        isConnectorLit ? 'bg-[#33A7F5]' : 'bg-slate-200',
                      )}
                    />
                    {isActiveConnectorHead ? (
                      <span className="size-2 shrink-0 rounded-full bg-[#33A7F5]" />
                    ) : null}
                    <div
                      className={cn(
                        'h-[1.5px] flex-1',
                        item.step < currentStep ? 'bg-[#33A7F5]' : 'bg-slate-200',
                      )}
                    />
                  </div>
                ) : null}
              </Fragment>
            );
          })}
        </div>
      </nav>
    );
  }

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
                    'text-[11px] font-medium',
                    item.step < currentStep
                      ? 'text-emerald-600'
                      : item.step === currentStep
                        ? 'text-[#33A7F5]'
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
