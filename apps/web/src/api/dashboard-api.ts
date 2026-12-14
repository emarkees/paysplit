import { unwrapApiResult } from './api-error';
import { customerApi } from './client';
import { newIdempotencyKey } from './client';

export interface DashboardSalaryAccount {
  id: string;
  status: 'active' | 'pending' | 'failed';
  accountName: string;
  accountNumber: string;
  bankName: string;
  currency: string;
  availableBalanceMinor: string;
}

export interface DashboardSummaryData {
  period: { from: string; to: string };
  salaryAccount: DashboardSalaryAccount | null;
  summary: {
    currency: string;
    salaryReceivedMinor: string;
    totalAllocatedMinor: string;
    totalWalletBalanceMinor: string;
    salaryRemainingMinor: string;
  };
  schedule: {
    expectedSalaryDay: number | null;
    nextExpectedSalaryDate: string | null;
    nextExpectedSplitDate: string | null;
    isEstimate: boolean;
    salaryStatusForPeriod: 'not_configured' | 'received' | 'awaited';
  };
  eligibleToRunNow: boolean;
  wallets: Array<{
    id: string;
    name: string;
    category: string;
    currency: string;
    availableBalanceMinor: string;
    targetAmountMinor: string | null;
    targetProgressPercent: number | null;
  }>;
  recentSplits: Array<{
    id: string;
    triggerType: string;
    sourceAmountMinor: string;
    allocatedToWalletsMinor: string;
    transferredToBeneficiariesMinor: string;
    remainingAmountMinor: string;
    currency: string;
    status: string;
    createdAt: string;
  }>;
  onboardingPrompts: string[];
}

export interface SalaryAccountOverview {
  status: 'not_provisioned' | 'active' | 'pending' | 'failed';
  account: {
    id: string;
    provider: string;
    accountName: string;
    accountNumber: string;
    bankName: string;
    currency: string;
    provisionedAt: string | null;
    failureReason: string | null;
  } | null;
  availableBalanceMinor: string;
  currency: string;
  expectedSalaryDay: number | null;
  nextExpectedSalaryDate: string | null;
  prompt: string | null;
}

/**
 * Formats integer kobo/cent minor units into clean Naira display (e.g. `₦850,000`).
 */
export function formatMinorNaira(
  minorInput: string | bigint | number | null | undefined,
): string {
  let minor = 0n;
  try {
    if (typeof minorInput === 'bigint') {
      minor = minorInput;
    } else if (typeof minorInput === 'number') {
      minor = BigInt(Math.round(minorInput));
    } else if (typeof minorInput === 'string' && minorInput.trim() !== '') {
      minor = BigInt(minorInput);
    }
  } catch {
    minor = 0n;
  }

  const isNegative = minor < 0n;
  const abs = isNegative ? -minor : minor;
  const nairaWhole = abs / 100n;
  const koboRemainder = abs % 100n;

  const formattedWhole = Number(nairaWhole).toLocaleString('en-NG');
  const formattedKobo =
    koboRemainder > 0n
      ? `.${koboRemainder.toString().padStart(2, '0')}`
      : '';

  return `${isNegative ? '-' : ''}₦${formattedWhole}${formattedKobo}`;
}

/**
 * Masks an account number to match Figma (`•••••2345`).
 */
export function maskAccountDigits(accountNumber: string): string {
  if (accountNumber.length <= 4) {
    return accountNumber;
  }
  return `•••••${accountNumber.slice(-4)}`;
}

/**
 * Loads the customer dashboard summary for an optional date range (`YYYY-MM-DD`).
 */
export async function fetchDashboardSummary(query?: {
  from?: string;
  to?: string;
}): Promise<DashboardSummaryData> {
  const result = await customerApi.GET('/api/v1/dashboard', {
    params: { query },
  });
  return unwrapApiResult<DashboardSummaryData>(
    result,
    'Unable to load dashboard summary.',
  );
}

/**
 * Fetches dedicated salary collection account status and capabilities.
 */
export async function fetchSalaryAccountOverview(): Promise<SalaryAccountOverview> {
  const result = await customerApi.GET('/api/v1/salary-account');
  return unwrapApiResult<SalaryAccountOverview>(
    result,
    'Unable to load salary account details.',
  );
}

/**
 * Provisions a dedicated virtual salary collection account (requires approved KYC).
 */
export async function provisionSalaryAccount(): Promise<SalaryAccountOverview> {
  const result = await customerApi.POST('/api/v1/salary-account/provision', {
    headers: { 'Idempotency-Key': newIdempotencyKey() },
  });
  return unwrapApiResult<SalaryAccountOverview>(
    result,
    'Unable to provision your dedicated salary account.',
  );
}
