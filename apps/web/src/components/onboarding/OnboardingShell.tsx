import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface OnboardingShellProps {
  children: ReactNode;
  /** Show the circular top-left back button from the Figma Forgot Password & Check Email screens. */
  showBackButton?: boolean;
  /** Optional explicit back route; falls back to browser history `navigate(-1)`. */
  backTo?: string;
  /** Optional slot aligned to the top-right header row (e.g. "Don't have an account? Sign Up"). */
  topRightAction?: ReactNode;
  /** Optional footer anchored at the bottom of the screen (e.g. "Not Progress? Switch Account"). */
  footer?: ReactNode;
  className?: string;
}

/**
 * Mobile-first PWA container for authentication and onboarding screens.
 * Centers cleanly inside a max-width frame on desktop while filling mobile viewports.
 */
export function OnboardingShell({
  children,
  showBackButton = false,
  backTo,
  topRightAction,
  footer,
  className,
}: OnboardingShellProps) {
  const navigate = useNavigate();

  function handleBack() {
    if (backTo) {
      navigate(backTo);
      return;
    }
    navigate(-1);
  }

  return (
    <div className="flex min-h-screen w-full justify-center bg-slate-0 sm:items-center sm:p-6">
      <main
        className={cn(
          'flex min-h-screen w-full max-w-[430px] flex-col justify-between bg-gray-200 px-6 pb-8 pt-6 sm:min-h-[760px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-sm',
          className,
        )}
      >
        <div>
          <header className="flex min-h-10 items-center justify-between">
            {showBackButton ? (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ArrowLeft className="size-4" />
              </button>
            ) : (
              <span />
            )}

            {topRightAction ? (
              <div className="text-right text-[14px] text-[#344054]">
                {topRightAction}
              </div>
            ) : null}
          </header>

          <div className="mt-8">{children}</div>
        </div>

        {footer ? (
          <footer className="mt-8 pt-4 text-center text-[14px] text-[#344054]">
            {footer}
          </footer>
        ) : null}
      </main>
    </div>
  );
}
