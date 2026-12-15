export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export type NormalizedTransferStatus =
  | 'pending'
  | 'success'
  | 'failed'
  | 'retrying';

export interface BankInfo {
  code: string;
  name: string;
  currency: string;
}

export interface ResolvedBankAccount {
  bankCode: string;
  accountNumber: string;
  accountName: string;
}

export interface ProvisionVirtualAccountInput {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  currency: string;
  identity?: {
    type: 'Bvn' | 'Nin';
    number: string;
  };
}

export interface ProvisionVirtualAccountResult {
  provider: string;
  providerAccountId: string | null;
  accountName: string | null;
  accountNumber: string | null;
  bankName: string | null;
  bankCode: string | null;
  currency: string;
  status: 'pending' | 'active' | 'failed';
  failureReason?: string;
}

export interface PayInInput {
  userId: string;
  accountNumber: string;
  amountMinor: bigint;
  currency: string;
  reference: string;
  isTestMode: boolean;
}

export interface PayInResult {
  provider: string;
  providerReference: string;
  status: 'pending' | 'success' | 'failed';
  rawPayload: Record<string, unknown>;
}

export interface TransferInput {
  idempotencyKey: string;
  amountMinor: bigint;
  currency: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  narration: string;
}

export interface TransferResult {
  provider: string;
  providerReference: string | null;
  status: NormalizedTransferStatus;
  feeMinor: bigint;
  failureReason?: string;
  rawPayload: Record<string, unknown>;
}

export interface NormalizedPaymentWebhookEvent {
  eventId: string;
  eventType: 'salary_credit' | 'transfer_update' | 'unknown';
  providerReference: string;
  accountNumber?: string;
  amountMinor?: bigint;
  currency?: string;
  transferStatus?: NormalizedTransferStatus;
  failureReason?: string;
  rawPayload: Record<string, unknown>;
}

/**
 * Provider-agnostic payment rail port (Scope Appendix B).
 * Keeps salary accounts, splits, ledger, and transfers isolated from vendor SDKs.
 */
export interface PaymentProvider {
  readonly providerName: string;
  readonly supportsWalletToSalaryMovement: boolean;

  provisionVirtualAccount(
    input: ProvisionVirtualAccountInput,
  ): Promise<ProvisionVirtualAccountResult>;

  listBanks(countryCode: string): Promise<BankInfo[]>;

  resolveBankAccount(
    bankCode: string,
    accountNumber: string,
  ): Promise<ResolvedBankAccount>;

  payIn(input: PayInInput): Promise<PayInResult>;

  transfer(input: TransferInput): Promise<TransferResult>;

  getTransferStatus(providerReference: string): Promise<TransferResult>;

  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean;

  parseWebhook(
    payload: Record<string, unknown>,
  ): NormalizedPaymentWebhookEvent | null;
}
