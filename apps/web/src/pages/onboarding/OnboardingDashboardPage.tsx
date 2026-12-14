import { useEffect, useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { fetchKycStatus, type KycStatusResponse } from '@/api/kyc-api';
import {
  listBeneficiaries,
  listSplitRules,
  listWallets,
} from '@/api/setup-api';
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

interface DashboardLocationState {
  setupCompletedMessage?: string;
}

/**
 * Authenticated customer dashboard landing screen showing live profile, KYC,
 * and Setup Checklist counts until the main Dashboard, Wallets, and Split Rules screens are added.
 */
export function OnboardingDashboardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const state = (location.state as DashboardLocationState | null) ?? {};

  const [kycOverview, setKycOverview] = useState<KycStatusResponse | null>(
    null,
  );
  const [setupCounts, setSetupCounts] = useState({
    wallets: 0,
    beneficiaries: 0,
    rules: 0,
  });

  useEffect(() => {
    let active = true;

    async function loadOverview() {
      try {
        const [kycResult, walletsList, beneficiariesList, rulesList] =
          await Promise.all([
            fetchKycStatus(),
            listWallets(),
            listBeneficiaries(),
            listSplitRules(),
          ]);

        if (!active) {
          return;
        }

        setKycOverview(kycResult);
        setSetupCounts({
          wallets: walletsList.length,
          beneficiaries: beneficiariesList.length,
          rules: rulesList.length,
        });
      } catch {
        // Non-blocking overview fetch.
      }
    }

    void loadOverview();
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

        {state.setupCompletedMessage ? (
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
          >
            {state.setupCompletedMessage}
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCheck className="size-5 text-[#33A7F5]" />
              <CardTitle className="text-base">
                Step 1: Profile &amp; Identity Verification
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
              <GitBranch className="size-5 text-[#33A7F5]" />
              <CardTitle className="text-base">
                Step 2: Setup Checklist (Salary Partitions)
              </CardTitle>
            </div>
            <CardDescription>
              Configure your expected payday, first Wallet, external
              Beneficiary, and first automated Split Rule.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="outline">
                Payday:{' '}
                {user?.expectedSalaryDay
                  ? `Day ${user.expectedSalaryDay}`
                  : 'Not set'}
              </Badge>
              <Badge variant="outline">Wallets: {setupCounts.wallets}</Badge>
              <Badge variant="outline">
                Beneficiaries: {setupCounts.beneficiaries}
              </Badge>
              <Badge variant="outline">
                Split Rules: {setupCounts.rules}
              </Badge>
            </div>

            <Button
              asChild
              size="sm"
              className="gap-1.5 bg-[#33A7F5] text-white hover:bg-[#2396e3]"
            >
              <Link to="/onboarding/setup">
                {setupCounts.rules > 0
                  ? 'Add Another Partition'
                  : 'Start Setup Checklist'}
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-[#33A7F5]" />
              <CardTitle className="text-base">
                Main Dashboard &amp; Statements Coming Next
              </CardTitle>
            </div>
            <CardDescription>
              Share the Dashboard, Wallets, Beneficiaries, Run Now, and
              Transactions Figma screens whenever ready.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
