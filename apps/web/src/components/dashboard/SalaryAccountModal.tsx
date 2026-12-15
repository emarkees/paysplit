import { useEffect, useState } from 'react';
import { Check, Copy, Landmark, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  fetchSalaryAccountOverview,
  formatMinorNaira,
  provisionSalaryAccount,
  type SalaryAccountOverview,
} from '@/api/dashboard-api';
import { Button } from '@/components/ui/button';

interface SalaryAccountModalProps {
  open: boolean;
  kycApproved: boolean;
  profileCompleted: boolean;
  onClose: () => void;
  onProvisioned: () => void;
}

/**
 * Displays dedicated salary collection account details and allows approved
 * customers to provision their virtual salary account (`POST /api/v1/salary-account/provision`).
 */
export function SalaryAccountModal({
  open,
  kycApproved,
  profileCompleted,
  onClose,
  onProvisioned,
}: SalaryAccountModalProps) {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<SalaryAccountOverview | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    let active = true;
    async function loadAccount() {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const result = await fetchSalaryAccountOverview();
        if (active) {
          setOverview(result);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to load salary account details.',
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadAccount();
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) {
    return null;
  }

  async function handleCopyAccountNumber(accountNumber: string) {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts; ignore silently.
    }
  }

  async function handleProvision() {
    setErrorMessage(null);
    setIsProvisioning(true);
    try {
      const updated = await provisionSalaryAccount();
      setOverview(updated);
      onProvisioned();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to generate your salary account right now.',
      );
    } finally {
      setIsProvisioning(false);
    }
  }

  const account = overview?.account;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Salary Account Details"
    >
      <div className="relative w-full max-w-[430px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-xl sm:rounded-3xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close salary account details"
          className="absolute right-4 top-4 inline-flex size-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
        >
          <X className="size-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-sky-50 text-[#33A7F5]">
            <Landmark className="size-5" />
          </span>
          <div>
            <h2 className="text-[20px] font-semibold leading-[28px] text-slate-900">
              Dedicated Salary Account
            </h2>
            <p className="text-[14px] text-slate-500">
              Share this account with your employer for automatic splits
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {isLoading ? (
            <p className="py-6 text-center text-[14px] text-slate-500">
              Loading account details...
            </p>
          ) : account ? (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-[14px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Bank Name</span>
                <span className="font-semibold text-slate-900">
                  {account.bankName}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Account Name</span>
                <span className="font-semibold text-slate-900">
                  {account.accountName}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Account Number</span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyAccountNumber(account.accountNumber)
                  }
                  className="inline-flex items-center gap-1.5 font-mono text-[14px] font-bold text-[#33A7F5]"
                >
                  <span>{account.accountNumber}</span>
                  {copied ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </button>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
                <span className="text-slate-500">Available Remainder</span>
                <span className="font-bold text-slate-900">
                  {formatMinorNaira(overview?.availableBalanceMinor)}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[14px] text-slate-600">
              <p>
                {overview?.prompt ??
                  'Your dedicated salary collection account is not provisioned yet.'}
              </p>

              {kycApproved ? (
                <Button
                  type="button"
                  disabled={isProvisioning}
                  onClick={handleProvision}
                  className="h-11 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                >
                  {isProvisioning
                    ? 'Generating Account...'
                    : 'Generate Dedicated Salary Account'}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(
                      profileCompleted
                        ? '/onboarding/kyc'
                        : '/onboarding/profile',
                    );
                  }}
                  className="h-11 w-full rounded-xl bg-[#33A7F5] text-[14px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
                >
                  Complete KYC to Unlock
                </Button>
              )}
            </div>
          )}

          {errorMessage ? (
            <p role="alert" className="text-[14px] text-red-600">
              {errorMessage}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
