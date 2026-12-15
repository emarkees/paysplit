import { Star } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { SuccessBadge } from '@/components/onboarding/SuccessBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/useAuth';
import { LandingPage } from '@/pages/landing/LandingPage';

interface WelcomeState {
  firstName?: string;
  verifiedMessage?: string;
}

/**
 * Account creation / verification success screen matching Figma Sign Up Screen 3:
 * "Welcome to PaySplit, <FirstName>" with onboarding Step 1 and Step 2 cards.
 */
export function AccountCreatedPage() {
  const location = useLocation();
  const { user, isAuthenticated } = useAuth();
  const state = (location.state as WelcomeState | null) ?? {};

  const displayName =
    user?.firstName || state.firstName || 'there';

  // If the customer just verified via email link without signing in yet, send
  // them through login first before reaching authenticated KYC or dashboard routes.
  const kycDestination = isAuthenticated ? '/onboarding/profile' : '/login';
  const dashboardDestination = isAuthenticated ? '/dashboard' : '/login';

  return (
    <div className="relative flex min-h-screen w-full justify-center bg-[#F7F7F7] md:items-center md:bg-slate-50 md:p-6">
      {/* Blurred Landing Page Backdrop on Desktop (`md+`) matching Figma Welcome Modal */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden select-none overflow-hidden md:block"
      >
        <div className="size-full scale-[1.03] blur-[6px]">
          <LandingPage backdropOnly />
        </div>
        <div className="absolute inset-0 bg-black/40" />
      </div>

      <main className="relative z-10 flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-hidden bg-[#F7F7F7] px-6 pb-8 pt-12 md:min-h-0 md:max-w-[803px] md:rounded-[20px] md:border md:border-slate-200/70 md:bg-white md:px-12 md:pb-10 md:pt-12 md:shadow-[0_8px_8px_-4px_rgba(16,24,40,0.04),0_20px_24px_-4px_rgba(16,24,40,0.10)]">
        {/* Soft radial burst behind the confirmation badge, echoing the Figma hero */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(circle_at_50%_24%,rgba(51,167,245,0.14),transparent_68%),linear-gradient(to_bottom,#ffffff,rgba(247,247,247,0))] md:h-64 md:bg-[radial-gradient(circle_at_50%_28%,rgba(29,155,240,0.12),transparent_68%)]"
        />

        <div className="relative flex flex-col items-center">
          <SuccessBadge />

          <h1 className="mt-6 text-center text-[20px] font-semibold leading-[28px] tracking-tight text-slate-900 md:text-[26px] md:leading-[34px]">
            Welcome to PaySplit, {displayName}
          </h1>

          <p className="mt-2 max-w-xs text-center text-[14px] leading-relaxed text-slate-500 md:max-w-lg">
            Your account and security credentials are confirmed. Let&apos;s
            personalise your profile and set up your salary partitions in under
            3 minutes.
          </p>

          {state.verifiedMessage ? (
            <p className="mt-3 rounded-full bg-emerald-50 px-3 py-1 text-[14px] font-medium text-emerald-700">
              {state.verifiedMessage}
            </p>
          ) : null}

          <div className="mt-8 grid w-full grid-cols-1 md:grid-cols-2 md:gap-4">
            <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
              <Badge className="gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-primary">
                <Star className="size-3 fill-current" />
                Step 1
              </Badge>
              <h2 className="mt-2.5 text-[14px] font-semibold text-slate-900">
                Profile &amp; Identity Verification
              </h2>
              <p className="mt-0.5 text-[14px] text-slate-500">
                Biometric liveness
              </p>
            </div>

            <div className="flex justify-center py-1 md:hidden" aria-hidden="true">
              <div className="h-6 border-l border-dashed border-slate-300" />
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <Badge
                variant="secondary"
                className="gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600"
              >
                <Star className="size-3 fill-current" />
                Step 2
              </Badge>
              <h2 className="mt-2.5 text-[14px] font-semibold text-slate-900">
                Setup Checklist
              </h2>
              <p className="mt-0.5 text-[14px] text-slate-500">
                Income, vaults &amp; rules
              </p>
            </div>
          </div>
        </div>

        <footer className="relative mt-8 grid grid-cols-2 gap-3 pt-4 md:gap-4">
          <Button
            asChild
            variant="outline"
            className="h-12 rounded-xl border-slate-200 bg-white text-[16px] font-semibold text-[#33A7F5] hover:bg-sky-50 hover:text-[#33A7F5] md:text-slate-700 md:hover:bg-slate-50"
          >
            <Link to={dashboardDestination}>Go to Dashboard</Link>
          </Button>

          <Button
            asChild
            className="h-12 rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2986C4]"
          >
            <Link to={kycDestination}>Continue to KYC</Link>
          </Button>
        </footer>
      </main>
    </div>
  );
}
