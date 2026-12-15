import { Star } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import type { KycIdType } from '@/api/kyc-api';
import { SuccessBadge } from '@/components/onboarding/SuccessBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatIdTypeLabel } from './kyc-constants';

interface KycSuccessState {
  idType?: KycIdType;
}

/**
 * KYC Approved confirmation screen matching Figma Screen 5 ("Identity Approved")
 * with the exact `#000000` -> `#33A7F5` circular Badge 2 linear gradient.
 */
export function KycSuccessPage() {
  const location = useLocation();
  const state = (location.state as KycSuccessState | null) ?? {};
  const idLabel = formatIdTypeLabel(state.idType ?? 'bvn');

  return (
    <div className="flex min-h-screen w-full justify-center bg-slate-50 sm:items-center sm:p-6">
      <main className="relative flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-hidden bg-white px-6 pb-8 pt-12 sm:min-h-[760px] sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-sm">
        {/* Soft radial burst behind the confirmation badge, matching the Figma frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(circle_at_50%_28%,rgba(51,167,245,0.14),transparent_68%)]"
        />

        <div className="relative flex flex-col items-center">
          <SuccessBadge />

          <h1 className="mt-6 text-center text-[20px] font-semibold leading-[28px] tracking-tight text-slate-900">
            Identity Approved
          </h1>

          <p className="mt-2 max-w-xs text-center text-[14px] leading-relaxed text-slate-500">
            Your {idLabel} and liveness check have been authenticated by the
            provider.
          </p>

          <div className="mt-8 w-full">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <Badge className="gap-1 rounded-full bg-[#33A7F5] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#33A7F5]">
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

            <div className="flex justify-center py-1" aria-hidden="true">
              <div className="h-6 border-l border-dashed border-sky-300" />
            </div>

            <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
              <Badge className="gap-1 rounded-full bg-[#33A7F5] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#33A7F5]">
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

        <footer className="relative mt-8 flex flex-col items-center gap-3 pt-4">
          <Link
            to="/dashboard"
            className="text-[14px] font-medium text-[#33A7F5] hover:underline"
          >
            Skip
          </Link>

          <Button
            asChild
            className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
          >
            <Link to="/onboarding/setup">Continue to Setup Checklist</Link>
          </Button>
        </footer>
      </main>
    </div>
  );
}
