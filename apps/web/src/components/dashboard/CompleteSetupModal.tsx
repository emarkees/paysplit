import { useEffect } from 'react';
import { Check, Star, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface CompleteSetupModalProps {
  open: boolean;
  percentComplete: 34 | 50 | 100;
  profileCompleted: boolean;
  kycApproved: boolean;
  setupCompleted: boolean;
  onClose: () => void;
}

/**
 * Matches the 3 Figma "Complete Account Setup" overlay states (34%, 50%, 100%).
 * Uses Figma Ellipse 3253 radial shading and Ellipse 19 (`#D6EDFD`) progress ring.
 */
export function CompleteSetupModal({
  open,
  percentComplete,
  profileCompleted,
  kycApproved,
  setupCompleted,
  onClose,
}: CompleteSetupModalProps) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  // SVG circle geometry for the 118px Figma Ellipse 19 ring (`r = 46`).
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (percentComplete / 100) * circumference;

  function handlePrimaryAction() {
    onClose();
    if (!kycApproved) {
      navigate(profileCompleted ? '/onboarding/kyc' : '/onboarding/profile');
      return;
    }
    if (!setupCompleted) {
      navigate('/onboarding/setup');
    }
  }

  const primaryCtaLabel = !kycApproved
    ? 'Continue to KYC'
    : !setupCompleted
      ? 'Continue to Setup Checklist'
      : 'Go To Dashboard';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Complete Account Setup"
    >
      <div className="relative w-full max-w-[430px] overflow-hidden rounded-t-3xl bg-white px-6 pb-8 pt-8 shadow-xl sm:rounded-3xl">
        {/* Figma Ellipse 3253 soft radial gray rays */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[linear-gradient(158deg,rgba(223,223,223,0.45)_0%,rgba(223,223,223,0)_65%)]"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close setup progress modal"
          className="absolute right-4 top-4 z-10 inline-flex size-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100"
        >
          <X className="size-4" />
        </button>

        <div className="relative flex flex-col items-center">
          {/* Circular progress ring matching Figma Ellipse 19 (`#D6EDFD` + `#33A7F5`) */}
          <div className="relative flex size-[118px] items-center justify-center">
            <svg className="-rotate-90 size-full" viewBox="0 0 118 118">
              <circle
                cx="59"
                cy="59"
                r={radius}
                fill="none"
                stroke="#D6EDFD"
                strokeWidth="12"
              />
              <circle
                cx="59"
                cy="59"
                r={radius}
                fill="none"
                stroke="#33A7F5"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <span className="absolute text-xl font-bold text-slate-900">
              {percentComplete}%
            </span>
          </div>

          <h2 className="mt-4 text-center text-[20px] font-semibold leading-[28px] text-slate-900">
            Complete Account Setup
          </h2>
          <p className="mt-1 max-w-xs text-center text-[14px] leading-relaxed text-slate-500">
            Verify your account to upgrade to a Tier 2. Unlock splitting and get
            a dedicated account number
          </p>

          <div className="mt-5 w-full">
            <SetupModalStepCard
              stepLabel="Step 1"
              title="Sign up Account"
              subtitle="Create your Paysplit account"
              done
              active
            />

            <div className="flex justify-center py-0.5" aria-hidden="true">
              <div className="h-4 border-l border-dashed border-sky-300" />
            </div>

            <SetupModalStepCard
              stepLabel="Step 2"
              title="Profile & Identity Verification"
              subtitle="Verify using a government-issued ID"
              done={kycApproved}
              active={kycApproved || !setupCompleted}
            />

            <div className="flex justify-center py-0.5" aria-hidden="true">
              <div className="h-4 border-l border-dashed border-sky-300" />
            </div>

            <SetupModalStepCard
              stepLabel="Step 3"
              title="Setup Checklist"
              subtitle="Add salary source and set your first rule."
              done={setupCompleted}
              active={kycApproved}
            />
          </div>

          <Button
            type="button"
            onClick={handlePrimaryAction}
            className="mt-6 h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
          >
            {primaryCtaLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function SetupModalStepCard({
  stepLabel,
  title,
  subtitle,
  done,
  active,
}: {
  stepLabel: string;
  title: string;
  subtitle: string;
  done: boolean;
  active: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-3.5 transition-colors',
        done || active
          ? 'border-sky-200 bg-white shadow-xs'
          : 'border-slate-200 bg-slate-50/70',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Badge
          className={cn(
            'gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
            done || active
              ? 'bg-[#33A7F5] text-white hover:bg-[#33A7F5]'
              : 'bg-slate-200 text-slate-600 hover:bg-slate-200',
          )}
        >
          <Star className="size-2.5 fill-current" />
          {stepLabel}
        </Badge>

        {done ? (
          <Badge className="gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-500">
            <Check className="size-2.5 stroke-[3]" />
            Done
          </Badge>
        ) : null}
      </div>

      <h3 className="mt-2 text-[14px] font-semibold text-slate-900">{title}</h3>
      <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>
    </div>
  );
}
