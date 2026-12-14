import { unwrapApiResult } from './api-error';
import { customerApi } from './client';
import type { components } from './schema';

export type ExpectedSalaryDatePayload =
  components['schemas']['ExpectedSalaryDateDto'];
export type CreateWalletPayload = components['schemas']['CreateWalletDto'];
export type LookupBankAccountPayload =
  components['schemas']['LookupBankAccountDto'];
export type CreateBeneficiaryPayload =
  components['schemas']['CreateBeneficiaryDto'];
export type CreateSplitRulePayload =
  components['schemas']['CreateSplitRuleDto'];

export type WalletCategory = CreateWalletPayload['category'];
export type BeneficiaryCategory = CreateBeneficiaryPayload['category'];
export type DestinationType = CreateSplitRulePayload['destinationType'];
export type AllocationMethod = CreateSplitRulePayload['allocationMethod'];

export interface BankOption {
  name: string;
  code: string;
}

export interface LookupBankAccountResponse {
  bankCode: string;
  accountNumber: string;
  accountName: string;
}

export interface WalletSummary {
  id: string;
  name: string;
  category: WalletCategory;
  description: string | null;
  currency: string;
  availableBalanceMinor: string;
  pendingAmountMinor: string;
  targetAmountMinor: string | null;
  targetProgressPercent: number | null;
}

export interface BeneficiarySummary {
  id: string;
  name: string;
  category: BeneficiaryCategory;
  bankName: string;
  bankCode: string;
  accountNumberMasked: string;
  accountName: string;
  narration: string | null;
  currency: string;
}

export interface SplitRuleSummary {
  id: string;
  name: string;
  destinationType: DestinationType;
  destinationId: string;
  allocationMethod: AllocationMethod;
  fixedAmountMinor: string | null;
  percentageBps: number | null;
  priority: number;
  status: string;
}

/**
 * Converts a user-entered Naira string (e.g. `"1,500,000"` or `"25000.50"`)
 * into an integer kobo string expected by the backend `positiveMinorAmountSchema`.
 */
export function nairaInputToMinorString(rawValue: string): string | null {
  const cleaned = rawValue.replace(/[,\s₦]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }

  const [wholePart = '0', fractionalPart = ''] = cleaned.split('.');
  const paddedKobo = fractionalPart.padEnd(2, '0');
  const minorUnits = BigInt(wholePart) * 100n + BigInt(paddedKobo);

  return minorUnits > 0n ? minorUnits.toString() : null;
}

/**
 * Converts a user-entered percentage (e.g. `"15"` or `"12.5"`) into integer basis points (`1500` or `1250`).
 */
export function percentInputToBps(rawPercent: string): number | null {
  const parsed = Number(rawPercent.replace(/%/g, '').trim());
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 100) {
    return null;
  }
  const bps = Math.round(parsed * 100);
  return bps >= 1 && bps <= 10_000 ? bps : null;
}

/**
 * Saves the customer's informational expected monthly salary day (`1-31`).
 */
export async function updateExpectedSalaryDate(
  body: ExpectedSalaryDatePayload,
): Promise<{ expectedSalaryDay: number | null; note?: string }> {
  const result = await customerApi.PATCH('/api/v1/auth/expected-salary-date', {
    body,
  });
  return unwrapApiResult<{ expectedSalaryDay: number | null; note?: string }>(
    result,
    'Unable to save expected salary payday.',
  );
}

/**
 * Lists customer purpose-based Wallets.
 */
export async function listWallets(): Promise<WalletSummary[]> {
  const result = await customerApi.GET('/api/v1/wallets');
  const data = unwrapApiResult<{ wallets: WalletSummary[] }>(
    result,
    'Unable to load your Wallets.',
  );
  return data.wallets ?? [];
}

/**
 * Creates a new purpose-based Wallet.
 */
export async function createWallet(
  body: CreateWalletPayload,
): Promise<WalletSummary> {
  const result = await customerApi.POST('/api/v1/wallets', { body });
  const data = unwrapApiResult<{ wallet?: WalletSummary } & WalletSummary>(
    result,
    'Unable to create Wallet.',
  );
  return data.wallet ?? data;
}

/**
 * Fetches supported Nigerian banks for beneficiary creation.
 */
export async function listSupportedBanks(
  countryCode = 'NG',
): Promise<BankOption[]> {
  const result = await customerApi.GET('/api/v1/beneficiaries/banks', {
    params: { query: { countryCode } },
  });
  const data = unwrapApiResult<{ banks: BankOption[] }>(
    result,
    'Unable to load supported banks.',
  );
  return data.banks ?? [];
}

/**
 * Resolves a 10-digit bank account number to verify the account holder's name.
 */
export async function lookupBankAccount(
  body: LookupBankAccountPayload,
): Promise<LookupBankAccountResponse> {
  const result = await customerApi.POST('/api/v1/beneficiaries/lookup', {
    body,
  });
  return unwrapApiResult<LookupBankAccountResponse>(
    result,
    'Could not resolve this bank account number.',
  );
}

/**
 * Lists saved external Beneficiaries.
 */
export async function listBeneficiaries(): Promise<BeneficiarySummary[]> {
  const result = await customerApi.GET('/api/v1/beneficiaries');
  const data = unwrapApiResult<{ beneficiaries: BeneficiarySummary[] }>(
    result,
    'Unable to load your Beneficiaries.',
  );
  return data.beneficiaries ?? [];
}

/**
 * Saves a validated external Beneficiary.
 */
export async function createBeneficiary(
  body: CreateBeneficiaryPayload,
): Promise<BeneficiarySummary> {
  const result = await customerApi.POST('/api/v1/beneficiaries', { body });
  const data = unwrapApiResult<
    { beneficiary?: BeneficiarySummary } & BeneficiarySummary
  >(result, 'Unable to save Beneficiary.');
  return data.beneficiary ?? data;
}

/**
 * Lists customer Split Rules ordered by priority (`1-10`).
 */
export async function listSplitRules(): Promise<SplitRuleSummary[]> {
  const result = await customerApi.GET('/api/v1/split-rules');
  const data = unwrapApiResult<{ rules: SplitRuleSummary[] }>(
    result,
    'Unable to load Split Rules.',
  );
  return data.rules ?? [];
}

/**
 * Creates a Split Rule targeting either a Wallet or a Beneficiary.
 */
export async function createSplitRule(
  body: CreateSplitRulePayload,
): Promise<SplitRuleSummary> {
  const result = await customerApi.POST('/api/v1/split-rules', { body });
  const data = unwrapApiResult<
    { rule?: SplitRuleSummary } & SplitRuleSummary
  >(result, 'Unable to create Split Rule.');
  return data.rule ?? data;
}
