import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Landmark, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  fetchSalaryAccountOverview,
  provisionSalaryAccount,
  type SalaryAccountOverview,
} from '@/api/dashboard-api';
import { ProfileSubpageShell } from '@/components/profile/ProfileSubpageShell';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/useAuth';

/**
 * Dedicated salary collection account screen matching Figma Screen 5 ("Account Details").
 */
export function AccountDetailsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [overview, setOverview] = useState<SalaryAccountOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAccount = useCallback(async () => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const data = await fetchSalaryAccountOverview();
      setOverview(data);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load your salary account details.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  async function handleCopyAccountNumber(accountNumber: string) {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts.
    }
  }

  async function handleProvision() {
    setErrorMessage(null);
    setIsProvisioning(true);
    try {
      const updated = await provisionSalaryAccount();
      setOverview(updated);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to provision your dedicated salary account.',
      );
    } finally {
      setIsProvisioning(false);
    }
  }

  const kycApproved = Boolean(
    user?.emailVerified && user?.kycStatus === 'approved',
  );
  const account = overview?.account;

  return (
    <ProfileSubpageShell title="Account Details" backTo="/profile">
      {isLoading ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
          <div className="h-7 w-44 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
        </div>
      ) : account && account.accountNumber ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#33A7F5]/20 bg-[linear-gradient(135deg,#E7F5FE_0%,#F6FAFF_55%,#FFFFFF_100%)] p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-medium text-slate-600">
                Account Number
              </span>
              <button
                type="button"
                onClick={() =>
                  void handleCopyAccountNumber(account.accountNumber ?? '')
                }
                aria-label="Copy salary account number"
                className="inline-flex items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200/80 transition-colors hover:bg-white"
              >
                {copied ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950">
              {account.accountNumber}
            </p>

            <div className="mt-4 space-y-3 border-t border-slate-200/70 pt-3.5">
              <div>
                <p className="text-[11px] text-slate-500">Account Name</p>
                <p className="text-[14px] font-semibold text-slate-900">
                  {account.accountName ??
                    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim()}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Bank Name</p>
                <p className="text-[14px] font-semibold text-slate-900">
                  {account.bankName ?? 'PaySplit Bank'}
                </p>
              </div>
            </div>
          </div>

          <p className="px-1 text-[14px] leading-relaxed text-slate-500">
            Share this dedicated account number with your employer or payroll
            provider so incoming salary deposits trigger your active Split Rules.
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-2xs">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#D6EDFD]/60 text-[#33A7F5]">
            {kycApproved ? (
              <Landmark className="size-5" />
            ) : (
              <ShieldCheck className="size-5" />
            )}
          </div>
          <div className="space-y-1">
            <h2 className="text-[14px] font-bold text-slate-900">
              {kycApproved
                ? 'Dedicated Salary Account Not Provisioned'
                : 'Identity Verification Required'}
            </h2>
            <p className="text-[14px] leading-relaxed text-slate-500">
              {overview?.prompt ??
                'Complete KYC verification to receive your dedicated PaySplit salary collection account.'}
            </p>
          </div>

          {kycApproved ? (
            <Button
              type="button"
              disabled={isProvisioning}
              onClick={handleProvision}
              className="h-11 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white hover:bg-[#2196E3]"
            >
              {isProvisioning
                ? 'Generating Account...'
                : 'Generate Salary Account'}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => navigate('/onboarding/kyc')}
              className="h-11 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white hover:bg-[#2196E3]"
            >
              Complete KYC Verification
            </Button>
          )}
        </div>
      )}

      {errorMessage ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[14px] text-red-700"
        >
          {errorMessage}
        </p>
      ) : null}
    </ProfileSubpageShell>
  );
}
