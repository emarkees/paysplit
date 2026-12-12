import { useState, type FormEvent } from 'react';
import { LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { updateCustomerProfile } from '@/api/auth-api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';

interface OnboardingDashboardPageProps {
  section?: 'overview' | 'profile' | 'kyc';
}

/**
 * Authenticated customer onboarding landing screen until Dashboard and KYC
 * Figma screens are added. Persists real profile details via `PATCH /api/v1/auth/profile`.
 */
export function OnboardingDashboardPage({
  section = 'overview',
}: OnboardingDashboardPageProps) {
  const navigate = useNavigate();
  const { user, refreshUser, signOut } = useAuth();

  const [countryCode, setCountryCode] = useState(
    () => user?.countryCode ?? 'NG',
  );
  const [phoneNumber, setPhoneNumber] = useState(
    () => user?.phoneNumber ?? '',
  );
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSavedMessage, setProfileSavedMessage] = useState<string | null>(
    null,
  );

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);
    setProfileSavedMessage(null);

    if (!countryCode.trim() || !phoneNumber.trim()) {
      setProfileError('Please enter your country code and phone number.');
      return;
    }

    setIsSavingProfile(true);
    try {
      await updateCustomerProfile({
        countryCode: countryCode.trim().toUpperCase(),
        phoneNumber: phoneNumber.trim(),
      });
      await refreshUser();
      setProfileSavedMessage('Profile details saved successfully.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to save profile details.',
      );
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate('/login', { replace: true });
  }

  const onboardingStepLabel = user?.onboardingStep ?? 'profile_setup';

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-primary">
              PaySplit Onboarding
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-slate-900">
              Hello, {user?.firstName} {user?.lastName}
            </h1>
            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="capitalize">
              KYC: {user?.kycStatus?.replace('_', ' ') ?? 'not started'}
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
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="size-5 text-primary" />
                <CardTitle className="text-base">
                  Step 1: Country &amp; Phone Setup
                </CardTitle>
              </div>
              <Badge variant="outline">{onboardingStepLabel}</Badge>
            </div>
            <CardDescription>
              Saved to <code>PATCH /api/v1/auth/profile</code>. Initial launch
              uses Nigeria (<code>NG</code>) for BVN/NIN &amp; local bank rails.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="profile-country" className="text-xs">
                    Country (ISO-2)
                  </Label>
                  <Input
                    id="profile-country"
                    maxLength={2}
                    placeholder="NG"
                    value={countryCode}
                    onChange={(event) =>
                      setCountryCode(event.target.value.toUpperCase())
                    }
                    className="h-11 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="profile-phone" className="text-xs">
                    Phone Number
                  </Label>
                  <Input
                    id="profile-phone"
                    type="tel"
                    placeholder="e.g. 08012345678 or +2348012345678"
                    value={phoneNumber}
                    onChange={(event) => setPhoneNumber(event.target.value)}
                    className="h-11 rounded-xl"
                  />
                </div>
              </div>

              {profileError ? (
                <p role="alert" className="text-xs text-red-600">
                  {profileError}
                </p>
              ) : null}

              {profileSavedMessage ? (
                <p role="status" className="text-xs text-emerald-700">
                  {profileSavedMessage}
                </p>
              ) : null}

              <Button
                type="submit"
                disabled={isSavingProfile}
                className="h-11 rounded-xl px-6 text-sm font-semibold shadow-none"
              >
                {isSavingProfile ? 'Saving...' : 'Save Profile'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" />
              <CardTitle className="text-base">
                {section === 'kyc'
                  ? 'Identity Verification & Dashboard Next'
                  : 'Next Up: Identity Verification & Dashboard'}
              </CardTitle>
            </div>
            <CardDescription>
              Once you share the KYC and Dashboard Figma screens, we will build
              BVN/NIN + liveness verification, dedicated salary account details,
              Wallets, Beneficiaries, and Split Rules right here.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
