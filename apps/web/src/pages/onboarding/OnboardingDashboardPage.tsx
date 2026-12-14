import { useEffect, useState } from 'react';
import { ArrowRight, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchKycStatus, type KycStatusResponse } from '@/api/kyc-api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth } from '@/context/useAuth';

/**
 * Authenticated customer dashboard landing screen showing live profile & KYC
 * progress until the Dashboard, Wallets, Beneficiaries, and Split Rules Figma screens are added.
 */
export function OnboardingDashboardPage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [kycOverview, setKycOverview] = useState<KycStatusResponse | null>(
    null,
  );

  useEffect(() => {
    let active = true;

    async function loadStatus() {
      try {
        const result = await fetchKycStatus();
        if (active) {
          setKycOverview(result);
        }
      } catch {
        // Non-blocking overview fetch.
      }
    }

    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    await signOut();
    navigate('/login', { replace: true });
  }

  const profileCompleted = Boolean(user?.countryCode && user?.phoneNumber);
  const kycApproved =
    (kycOverview?.kycStatus ?? user?.kycStatus) === 'approved';

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#33A7F5]">
              PaySplit Account
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-slate-900">
              Hello, {user?.firstName} {user?.lastName}
            </h1>
            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="capitalize">
              KYC:{' '}
              {(kycOverview?.kycStatus ?? user?.kycStatus)?.replace(
                '_',
                ' ',
              ) ?? 'not started'}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              className="gap-1.5"
            >
              <LogOut className="size-3.5" />
              Sign Out
            </Button>
          </div>
        </header>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCheck className="size-5 text-[#33A7F5]" />
              <CardTitle className="text-base">
                Profile &amp; Identity Verification
              </CardTitle>
            </div>
            <CardDescription>
              {kycOverview?.nextStep ??
                'Complete your profile basics and identity check to unlock dedicated salary accounts and payouts.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <p>
                Country &amp; Phone:{' '}
                <strong className="text-slate-900">
                  {profileCompleted
                    ? `${user?.countryCode} (${user?.phoneNumber})`
                    : 'Not completed'}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to="/onboarding/profile">Edit Profile Basics</Link>
              </Button>

              {!kycApproved ? (
                <Button
                  asChild
                  size="sm"
                  className="gap-1.5 bg-[#33A7F5] text-white hover:bg-[#2396e3]"
                >
                  <Link
                    to={
                      profileCompleted
                        ? '/onboarding/kyc'
                        : '/onboarding/profile'
                    }
                  >
                    Continue KYC
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-[#33A7F5]" />
              <CardTitle className="text-base">
                Setup Checklist (Dashboard, Wallets &amp; Split Rules Next)
              </CardTitle>
            </div>
            <CardDescription>
              {kycApproved
                ? 'Your identity is approved. Ready for the Setup Checklist, Dashboard, Salary Account, Wallets, Beneficiaries, and Split Rules screens.'
                : 'Complete KYC approval first to unlock automated salary splitting and external beneficiary transfers.'}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
