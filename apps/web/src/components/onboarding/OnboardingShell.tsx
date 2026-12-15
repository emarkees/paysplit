import type { ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PaySplitLogo } from '@/components/onboarding/PaySplitLogo';
import { LandingPage } from '@/pages/landing/LandingPage';
import { cn } from '@/lib/utils';

interface OnboardingShellProps {
  children: ReactNode;
  /** Show the circular top-left back button on mobile (and desktop sub-steps). */
  showBackButton?: boolean;
  /** Optional explicit back route; falls back to browser history `navigate(-1)`. */
  backTo?: string;
  /** Route for the desktop modal close (`×`) button; defaults to Landing Page (`/`). */
  closeTo?: string;
  /** Mobile top-right action slot (e.g. "Don't have an account? Sign Up"). */
  topRightAction?: ReactNode;
  /** Optional mobile footer anchored at the bottom of the screen. */
  footer?: ReactNode;
  /** Optional desktop modal footer shown inside the white modal below the primary CTA. */
  desktopFooter?: ReactNode;
  className?: string;
}

/**
 * Responsive shell for PaySplit authentication screens:
 * - Mobile (`< md`): full-height `#D7D7D7` Figma mobile card (`max-w-[430px]`).
 * - Desktop (`md+`): centered `540px` white Figma modal (`radius: 20px`) over the blurred Landing Page.
 */
export function OnboardingShell({
  children,
  showBackButton = false,
  backTo,
  closeTo = '/',
  topRightAction,
  footer,
  desktopFooter,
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
    <div className="relative flex min-h-screen w-full justify-center bg-slate-0 md:items-center md:p-6">
      {/* Blurred Landing Page Backdrop on Desktop (`md+`) matching Figma Auth screens */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden select-none overflow-hidden md:block"
      >
        <div className="size-full scale-[1.03] blur-[6px]">
          <LandingPage backdropOnly />
        </div>
        <div className="absolute inset-0 bg-black/40" />
      </div>

      <main
        className={cn(
          'relative z-10 flex min-h-screen w-full max-w-[430px] flex-col justify-between bg-[#F7F7F7] px-6 pb-8 pt-6 md:min-h-0 md:max-w-[540px] md:rounded-[20px] md:border md:border-slate-200/70 md:bg-white md:px-10 md:pb-8 md:pt-7 md:shadow-[0_8px_8px_-4px_rgba(16,24,40,0.04),0_20px_24px_-4px_rgba(16,24,40,0.10)]',
          className,
        )}
      >
        <div>
          {/* Mobile Header (`< md`) */}
          <header className="flex min-h-10 items-center justify-between md:hidden">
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

          {/* Desktop Modal Header (`md+`): Centered Dark PaySplit Mark + Top-Right Close */}
          <header className="hidden grid-cols-[36px_1fr_36px] items-center md:grid">
            {showBackButton ? (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="inline-flex size-9 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ArrowLeft className="size-4" />
              </button>
            ) : (
              <span />
            )}

            <div className="flex justify-center">
              <PaySplitLogo variant="dark-circle" className="size-9" />
            </div>

            <Link
              to={closeTo}
              aria-label="Close and return to landing page"
              className="inline-flex size-9 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="size-5" />
            </Link>
          </header>

          <div className="mt-8 md:mt-5">{children}</div>
        </div>

        {/* Desktop Optional Footer */}
        {desktopFooter ? (
          <footer className="mt-5 hidden text-center text-[14px] text-[#475467] md:block">
            {desktopFooter}
          </footer>
        ) : null}

        {/* Mobile Footer */}
        {footer ? (
          <footer className="mt-8 pt-4 text-center text-[14px] text-[#344054] md:hidden">
            {footer}
          </footer>
        ) : null}
      </main>
    </div>
  );
}
