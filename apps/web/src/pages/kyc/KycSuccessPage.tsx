import { Star, UserRound } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import type { KycIdType } from '@/api/kyc-api';
import { KycShell } from '@/components/kyc/KycShell';
import { SuccessBadge } from '@/components/onboarding/SuccessBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatIdTypeLabel } from './kyc-constants';

interface KycSuccessState {
  idType?: KycIdType;
}

/**
 * KYC Approved screen:
 * - Mobile (`< md`): full-height success card with Step 1 / Step 2 progress preview.
 * - Desktop (`md+`): centered `415px` "Identity Approved" modal overlaid on the
 *   dimmed/blurred Desktop KYC Liveness screen (`node-id=6101-33210`).
 */
export function KycSuccessPage() {
  const location = useLocation();
  const state = (location.state as KycSuccessState | null) ?? {};
  const idLabel = formatIdTypeLabel(state.idType ?? 'bvn');

  return (
    <>
      {/* Mobile Fullscreen Card (`< md`) */}
      <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] md:hidden">
        <main className="relative flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-hidden bg-[#F7F7F7] px-6 pb-8 pt-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(circle_at_50%_24%,rgba(51,167,245,0.14),transparent_68%),linear-gradient(to_bottom,#ffffff,rgba(247,247,247,0))]"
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

              <div className="rounded-2xl border border-[#CBE6FB] bg-white p-4 shadow-xs">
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

      {/* Desktop Modal Over Dimmed KYC Liveness Backdrop (`md+`) */}
      <div className="relative hidden min-h-screen w-full md:block">
        <div aria-hidden="true" className="pointer-events-none select-none">
          <KycShell currentStep={3}>
            <div className="flex flex-1 flex-col justify-between gap-6">
              <div>
                <h2 className="text-[28px] font-medium leading-tight text-[#171918]">
                  Biometric Liveness Verification
                </h2>
                <p className="mt-1.5 text-[18px] text-[#475467]">
                  Ensure you are in good lighting. Look directly into the camera
                  frame.
                </p>
              </div>
              <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-[#F4F5F7]">
                <div className="flex size-64 items-center justify-center rounded-full border-[3px] border-[#16A34A] bg-slate-200">
                  <UserRound className="size-24 text-slate-400" />
                </div>
              </div>
              <div className="h-[60px] w-full rounded-[12px] bg-[#33A7F5]" />
            </div>
          </KycShell>
        </div>

        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-6 backdrop-blur-[2px]">
          <main
            role="dialog"
            aria-modal="true"
            aria-labelledby="desktop-kyc-approved-title"
            className="relative flex w-full max-w-[415px] flex-col items-center overflow-hidden rounded-[20px] border border-slate-200/70 bg-white px-8 pb-8 pt-10 text-center shadow-[0_8px_8px_-4px_rgba(16,24,40,0.04),0_20px_24px_-4px_rgba(16,24,40,0.10)]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(circle_at_50%_30%,rgba(51,167,245,0.14),transparent_68%)]"
            />

            <div className="relative flex flex-col items-center">
              <SuccessBadge />

              <h1
                id="desktop-kyc-approved-title"
                className="mt-6 text-[22px] font-semibold leading-[30px] text-[#171918]"
              >
                Identity Approved
              </h1>

              <p className="mt-2 max-w-[320px] text-[14px] leading-relaxed text-[#475467]">
                Your {idLabel} and liveness check have been authenticated by
                the provider.
              </p>
            </div>

            <div className="relative mt-8 w-full space-y-3">
              <Button
                asChild
                className="h-[52px] w-full rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
              >
                <Link to="/onboarding/setup">Continue to Setup Checklist</Link>
              </Button>

              <Link
                to="/dashboard"
                className="inline-block text-[14px] font-medium text-[#475467] hover:text-[#33A7F5]"
              >
                Skip to Dashboard
              </Link>
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
