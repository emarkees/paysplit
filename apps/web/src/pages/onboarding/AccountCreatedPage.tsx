import { Check, Star } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/useAuth';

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
    <div className="flex min-h-screen w-full justify-center bg-slate-50 sm:items-center sm:p-6">
      <main className="relative flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-hidden bg-white px-6 pb-8 pt-12 sm:min-h-[760px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-sm">
        {/* Soft radial burst behind the confirmation badge, echoing the Figma hero */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(circle_at_50%_28%,rgba(29,155,240,0.12),transparent_68%)]"
        />

        <div className="relative flex flex-col items-center">
          <div className="flex size-24 items-center justify-center rounded-full bg-gradient-to-b from-[#1d9bf0] to-[#0b3b66] shadow-lg shadow-sky-500/20">
            <Check className="size-11 stroke-[3] text-white" />
          </div>

          <h1 className="mt-6 text-center text-2xl font-bold tracking-tight text-slate-900">
            Welcome to PaySplit, {displayName}
          </h1>

          <p className="mt-2 max-w-xs text-center text-sm leading-relaxed text-slate-500">
            Your account has been created successfully. Let&apos;s personalise
            your profile and set up your salary partitions in under 3 minutes.
          </p>

          {state.verifiedMessage ? (
            <p className="mt-3 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              {state.verifiedMessage}
            </p>
          ) : null}

          <div className="mt-8 w-full">
            <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
              <Badge className="gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-primary">
                <Star className="size-3 fill-current" />
                Step 1
              </Badge>
              <h2 className="mt-2.5 text-sm font-semibold text-slate-900">
                Profile &amp; Identity Verification
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Biometric liveness
              </p>
            </div>

            <div className="flex justify-center py-1" aria-hidden="true">
              <div className="h-6 border-l border-dashed border-slate-300" />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <Badge
                variant="secondary"
                className="gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600"
              >
                <Star className="size-3 fill-current" />
                Step 2
              </Badge>
              <h2 className="mt-2.5 text-sm font-semibold text-slate-900">
                Setup Checklist
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Income, vaults &amp; rules
              </p>
            </div>
          </div>
        </div>

        <footer className="relative mt-8 grid grid-cols-2 gap-3 pt-4">
          <Button
            asChild
            variant="outline"
            className="h-12 rounded-xl border-slate-200 text-sm font-semibold text-primary hover:bg-sky-50 hover:text-primary"
          >
            <Link to={dashboardDestination}>Go to Dashboard</Link>
          </Button>

          <Button
            asChild
            className="h-12 rounded-xl text-sm font-semibold shadow-none"
          >
            <Link to={kycDestination}>Continue to KYC</Link>
          </Button>
        </footer>
      </main>
    </div>
  );
}
