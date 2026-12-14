import { unwrapApiResult } from './api-error';
import { customerApi, newIdempotencyKey } from './client';
import type { BeneficiarySummary, WalletCategory, WalletSummary } from './setup-api';
import type { components } from './schema';

export type UpdateWalletPayload = components['schemas']['UpdateWalletDto'];
export type UpdateBeneficiaryPayload =
  components['schemas']['UpdateBeneficiaryDto'];

export interface LinkedRuleInfo {
  id: string;
  name: string;
  allocationMethod: 'fixed' | 'percentage';
  fixedAmountMinor: string | null;
  percentageBps: number | null;
  priority: number;
  status: string;
  updatedAt?: string;
}

export interface WalletWithRule extends WalletSummary {
  linkedRule?: LinkedRuleInfo | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface BeneficiaryWithRule extends BeneficiarySummary {
  linkedRule?: LinkedRuleInfo | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface WalletActivityEntry {
  transactionId: string;
  entryType: 'debit' | 'credit';
  amountMinor: string;
  currency: string;
  reference: string;
  txType: string;
  status: 'pending' | 'posted' | 'failed' | 'reversed';
  description: string;
  postedAt: string | null;
  createdAt: string;
}

export interface WalletDetailData {
  id: string;
  name: string;
  category: WalletCategory;
  description: string | null;
  currency: string;
  availableBalanceMinor: string;
  totalAllocatedMinor: string;
  totalMovedToSalaryMinor: string;
  pendingAmountMinor: string;
  targetAmountMinor: string | null;
  targetProgressPercent: number | null;
  linkedRule: LinkedRuleInfo | null;
  recentActivity: WalletActivityEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface BeneficiaryTransferEntry {
  id: string;
  provider: string;
  providerReference: string | null;
  amountMinor: string;
  feeMinor: string;
  currency: string;
  status: string;
  failureReason: string | null;
  createdAt: string;
}

export interface BeneficiaryDetailData {
  id: string;
  name: string;
  category: BeneficiarySummary['category'];
  bankName: string;
  bankCode: string;
  accountNumberMasked: string;
  accountName: string;
  narration: string | null;
  currency: string;
  linkedRule: LinkedRuleInfo | null;
  recentTransfers: BeneficiaryTransferEntry[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Formats a linked split rule's allocation value for display (`20%` or `₦50,000`).
 */
export function formatRuleAllocationValue(rule: LinkedRuleInfo): string {
  if (rule.allocationMethod === 'percentage' && rule.percentageBps !== null) {
    const percent = rule.percentageBps / 100;
    return `${Number.isInteger(percent) ? percent : percent.toFixed(2)}%`;
  }

  if (rule.fixedAmountMinor) {
    const wholeNaira = BigInt(rule.fixedAmountMinor) / 100n;
    return `₦${Number(wholeNaira).toLocaleString('en-NG')}`;
  }

  return 'Configured';
}

export async function listWalletsWithRules(): Promise<WalletWithRule[]> {
  const result = await customerApi.GET('/api/v1/wallets');
  const data = unwrapApiResult<{ wallets: WalletWithRule[] }>(
    result,
    'Unable to load your Wallets.',
  );
  return data.wallets ?? [];
}

export async function getWalletDetail(
  walletId: string,
): Promise<WalletDetailData> {
  const result = await customerApi.GET('/api/v1/wallets/{id}', {
    params: { path: { id: walletId } },
  });
  return unwrapApiResult<WalletDetailData>(
    result,
    'Unable to load Wallet details.',
  );
}

export async function updateWallet(
  walletId: string,
  body: UpdateWalletPayload,
): Promise<WalletWithRule> {
  const result = await customerApi.PATCH('/api/v1/wallets/{id}', {
    params: { path: { id: walletId } },
    body,
  });
  return unwrapApiResult<WalletWithRule>(result, 'Unable to update Wallet.');
}

export async function deleteWallet(walletId: string): Promise<void> {
  const result = await customerApi.DELETE('/api/v1/wallets/{id}', {
    params: { path: { id: walletId } },
  });
  unwrapApiResult<{ deleted: boolean }>(result, 'Unable to delete Wallet.');
}

export async function moveWalletToSalaryAccount(
  walletId: string,
  amountMinor: string,
): Promise<{ status: string }> {
  const key = newIdempotencyKey();
  const result = await customerApi.POST(
    '/api/v1/wallets/{id}/move-to-salary',
    {
      params: { path: { id: walletId } },
      headers: { 'Idempotency-Key': key },
      body: { amountMinor, idempotencyKey: key },
    },
  );
  return unwrapApiResult<{ status: string }>(
    result,
    'Unable to move funds back to your salary account.',
  );
}

export async function listBeneficiariesWithRules(): Promise<
  BeneficiaryWithRule[]
> {
  const result = await customerApi.GET('/api/v1/beneficiaries');
  const data = unwrapApiResult<{ beneficiaries: BeneficiaryWithRule[] }>(
    result,
    'Unable to load your Beneficiaries.',
  );
  return data.beneficiaries ?? [];
}

export async function getBeneficiaryDetail(
  beneficiaryId: string,
): Promise<BeneficiaryDetailData> {
  const result = await customerApi.GET('/api/v1/beneficiaries/{id}', {
    params: { path: { id: beneficiaryId } },
  });
  return unwrapApiResult<BeneficiaryDetailData>(
    result,
    'Unable to load Beneficiary details.',
  );
}

export async function updateBeneficiary(
  beneficiaryId: string,
  body: UpdateBeneficiaryPayload,
): Promise<BeneficiaryWithRule> {
  const result = await customerApi.PATCH('/api/v1/beneficiaries/{id}', {
    params: { path: { id: beneficiaryId } },
    body,
  });
  return unwrapApiResult<BeneficiaryWithRule>(
    result,
    'Unable to update Beneficiary.',
  );
}

export async function deleteBeneficiary(beneficiaryId: string): Promise<void> {
  const result = await customerApi.DELETE('/api/v1/beneficiaries/{id}', {
    params: { path: { id: beneficiaryId } },
  });
  unwrapApiResult<{ deleted: boolean }>(
    result,
    'Unable to delete Beneficiary.',
  );
}
