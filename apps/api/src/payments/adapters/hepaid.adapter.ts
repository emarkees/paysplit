import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BankInfo,
  NormalizedPaymentWebhookEvent,
  NormalizedTransferStatus,
  PayInInput,
  PayInResult,
  PaymentProvider,
  ProvisionVirtualAccountInput,
  ProvisionVirtualAccountResult,
  ResolvedBankAccount,
  TransferInput,
  TransferResult,
} from '../ports/payment-provider.port';

interface HePaidApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: {
    code?: string;
    message?: string;
    details?: unknown;
  } | null;
}

interface HePaidVirtualAccountResponse {
  id: string;
  reference: string;
  status: 'Pending' | 'Active' | 'Deallocated' | 'Failed';
  currency: string;
  accountName: string;
  failureReason?: string | null;
  accounts?: Array<{
    bankCode?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  }>;
}

interface HePaidTransferResponse {
  id?: string;
  reference?: string;
  status?: string;
  fee?: number;
  failureReason?: string | null;
}

class HePaidRequestError extends BadRequestException {
  constructor(
    readonly hepaidCode: string,
    message: string,
  ) {
    super({
      code: 'HEPAID_PROVIDER_ERROR',
      providerCode: hepaidCode,
      message,
    });
  }
}

const DEFAULT_HEPAID_BASE_URL =
  'https://hepaid-be-dev-14573850302.europe-west1.run.app/v1';

/**
 * HePaid PaymentProvider adapter (https://hepaid-docs.tobee.dev/).
 * Integrates virtual salary accounts, bank resolution, payouts, and signed webhooks
 * over HePaid's minor-unit REST API (`Authorization: Bearer hp_...`).
 */
@Injectable()
export class HePaidPaymentAdapter implements PaymentProvider {
  readonly providerName = 'hepaid';

  constructor(private readonly configService: ConfigService) {}

  get supportsWalletToSalaryMovement(): boolean {
    return this.configService.get<boolean>('WALLET_TO_SALARY_SUPPORTED', false);
  }

  private getCredentials() {
    const secretKey = this.configService.get<string>('HEPAID_SECRET_KEY');
    if (!secretKey) {
      throw new Error(
        'HEPAID_SECRET_KEY is required when PAYMENT_PROVIDER=hepaid.',
      );
    }

    const rawBaseUrl =
      this.configService.get<string>('HEPAID_BASE_URL') ??
      DEFAULT_HEPAID_BASE_URL;
    const baseUrl = rawBaseUrl.replace(/\/+$/, '');
    return { secretKey, baseUrl };
  }

  private sanitizeReference(raw: string): string {
    const cleaned = raw.replace(/[^A-Za-z0-9_.:-]/g, '-').slice(0, 100);
    return cleaned || `hp-${randomUUID()}`;
  }

  private mapCurrencyForCountry(countryCode: string): string {
    switch (countryCode.toUpperCase()) {
      case 'NG':
        return 'NGN';
      case 'GH':
        return 'GHS';
      case 'KE':
        return 'KES';
      case 'ZA':
        return 'ZAR';
      case 'US':
        return 'USD';
      default:
        return 'NGN';
    }
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    idempotencyKey?: string,
  ): Promise<T> {
    const { secretKey, baseUrl } = this.getCredentials();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    };
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey.slice(0, 255);
    }

    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...(init.headers as Record<string, string> | undefined),
      },
    });

    const envelope = (await response.json()) as HePaidApiEnvelope<T>;
    if (!response.ok || !envelope.success || envelope.data === null) {
      throw new HePaidRequestError(
        envelope.error?.code ?? 'hepaid_error',
        envelope.error?.message ||
          `HePaid request failed with status ${response.status}.`,
      );
    }

    return envelope.data;
  }

  async provisionVirtualAccount(
    input: ProvisionVirtualAccountInput,
  ): Promise<ProvisionVirtualAccountResult> {
    const reference = this.sanitizeReference(`va_${input.userId}`);
    const fullName = `${input.firstName} ${input.lastName}`.trim() || 'PaySplit User';

    try {
      let va: HePaidVirtualAccountResponse;
      try {
        va = await this.request<HePaidVirtualAccountResponse>(
          '/virtual-accounts',
          {
            method: 'POST',
            body: JSON.stringify({
              reference,
              customer: {
                email: input.email,
                name: fullName,
                externalId: input.userId,
              },
              accountName: `PaySplit - ${fullName}`.slice(0, 100),
              currency: input.currency || 'NGN',
              ...(input.identity ? { identity: input.identity } : {}),
              metadata: { userId: input.userId },
            }),
          },
          `va-create-${input.userId}-${randomUUID().slice(0, 8)}`,
        );
      } catch (err) {
        if (
          err instanceof HePaidRequestError &&
          err.hepaidCode === 'duplicate_reference'
        ) {
          va = await this.request<HePaidVirtualAccountResponse>(
            `/virtual-accounts/${encodeURIComponent(reference)}`,
          );
        } else {
          throw err;
        }
      }

      const primary = va.accounts?.[0];
      const status =
        va.status === 'Active' && primary?.accountNumber
          ? 'active'
          : va.status === 'Failed' || va.status === 'Deallocated'
            ? 'failed'
            : 'pending';

      return {
        provider: this.providerName,
        providerAccountId: va.reference || va.id,
        accountName: primary?.accountName ?? va.accountName ?? fullName,
        accountNumber: primary?.accountNumber ?? null,
        bankName: primary?.bankName ?? null,
        bankCode: primary?.bankCode ?? null,
        currency: va.currency || input.currency || 'NGN',
        status,
        failureReason: va.failureReason ?? undefined,
      };
    } catch (error) {
      return {
        provider: this.providerName,
        providerAccountId: null,
        accountName: null,
        accountNumber: null,
        bankName: null,
        bankCode: null,
        currency: input.currency || 'NGN',
        status: 'failed',
        failureReason:
          error instanceof Error
            ? error.message
            : 'Virtual account provisioning failed.',
      };
    }
  }

  async listBanks(countryCode: string): Promise<BankInfo[]> {
    const currency = this.mapCurrencyForCountry(countryCode);
    const banks = await this.request<
      Array<{ code: string; name: string; logoUrl?: string | null }>
    >(`/banks?currency=${encodeURIComponent(currency)}`);

    return banks.map((bank) => ({
      code: bank.code,
      name: bank.name,
      currency,
    }));
  }

  async resolveBankAccount(
    bankCode: string,
    accountNumber: string,
  ): Promise<ResolvedBankAccount> {
    const data = await this.request<{
      bankCode: string;
      accountNumber: string;
      accountName: string;
    }>(
      `/banks/resolve?currency=NGN&bankCode=${encodeURIComponent(bankCode)}&accountNumber=${encodeURIComponent(accountNumber)}`,
    );

    if (!data.accountName) {
      throw new BadRequestException({
        code: 'ACCOUNT_LOOKUP_FAILED',
        message: 'Could not resolve recipient bank account details.',
      });
    }

    return {
      bankCode: data.bankCode || bankCode,
      accountNumber: data.accountNumber || accountNumber,
      accountName: data.accountName,
    };
  }

  async payIn(input: PayInInput): Promise<PayInResult> {
    const reference = this.sanitizeReference(input.reference);
    const tx = await this.request<{
      reference?: string;
      status?: string;
      checkoutUrl?: string | null;
    }>(
      '/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          reference,
          amount: Number(input.amountMinor),
          currency: input.currency || 'NGN',
          customer: {
            email: `payin+${input.userId}@paysplit.local`,
            name: 'PaySplit Customer',
          },
          description: `Salary pay-in to ${input.accountNumber}`,
          metadata: {
            userId: input.userId,
            accountNumber: input.accountNumber,
            isTestMode: String(input.isTestMode),
          },
        }),
      },
      `payin-${reference}`,
    );

    const status =
      tx.status === 'Succeeded'
        ? 'success'
        : tx.status === 'Failed' || tx.status === 'Abandoned'
          ? 'failed'
          : 'pending';

    return {
      provider: this.providerName,
      providerReference: tx.reference ?? reference,
      status,
      rawPayload: tx as unknown as Record<string, unknown>,
    };
  }

  async transfer(input: TransferInput): Promise<TransferResult> {
    const reference = this.sanitizeReference(input.idempotencyKey);
    const res = await this.request<HePaidTransferResponse>(
      '/transfers',
      {
        method: 'POST',
        body: JSON.stringify({
          reference,
          amount: Number(input.amountMinor),
          currency: input.currency || 'NGN',
          recipient: {
            bankCode: input.bankCode,
            accountNumber: input.accountNumber,
            accountName: input.accountName,
          },
          narration: input.narration.slice(0, 100),
        }),
      },
      input.idempotencyKey,
    );

    return {
      provider: this.providerName,
      providerReference: res.reference ?? reference,
      status: this.normalizeTransferStatus(res.status),
      feeMinor: BigInt(res.fee ?? 0),
      failureReason: res.failureReason ?? undefined,
      rawPayload: res as unknown as Record<string, unknown>,
    };
  }

  async getTransferStatus(providerReference: string): Promise<TransferResult> {
    const res = await this.request<HePaidTransferResponse>(
      `/transfers/${encodeURIComponent(providerReference)}`,
    );

    return {
      provider: this.providerName,
      providerReference: res.reference ?? providerReference,
      status: this.normalizeTransferStatus(res.status),
      feeMinor: BigInt(res.fee ?? 0),
      failureReason: res.failureReason ?? undefined,
      rawPayload: res as unknown as Record<string, unknown>,
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean {
    const secret =
      this.configService.get<string>('HEPAID_WEBHOOK_SECRET') ??
      this.configService.get<string>('PAYMENT_WEBHOOK_SECRET');
    if (!secret) {
      return false;
    }

    const rawHeader =
      headers['hepaid-signature'] ?? headers['HePaid-Signature'];
    const signatureHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!signatureHeader) {
      return false;
    }

    const parts = Object.fromEntries(
      signatureHeader
        .split(',')
        .map((segment) => segment.trim().split('=', 2))
        .filter((pair): pair is [string, string] => pair.length === 2),
    );
    const timestamp = parts.t;
    const v1 = parts.v1;
    if (!timestamp || !/^\d+$/.test(timestamp) || !v1) {
      return false;
    }

    const ageSeconds = Math.abs(Date.now() / 1000 - Number(timestamp));
    if (ageSeconds > 300) {
      return false;
    }

    const expected = createHmac('sha256', secret)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(v1, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    return sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);
  }

  parseWebhook(
    payload: Record<string, unknown>,
  ): NormalizedPaymentWebhookEvent | null {
    const id = typeof payload.id === 'string' ? payload.id : undefined;
    const type = typeof payload.type === 'string' ? payload.type : undefined;
    const data =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : undefined;
    if (!id || !type || !data) {
      return null;
    }

    if (type === 'virtual_account.credited') {
      const tx =
        data.transaction && typeof data.transaction === 'object'
          ? (data.transaction as Record<string, unknown>)
          : undefined;
      const va =
        data.virtualAccount && typeof data.virtualAccount === 'object'
          ? (data.virtualAccount as Record<string, unknown>)
          : undefined;

      const accounts = Array.isArray(va?.accounts)
        ? (va.accounts as Array<Record<string, unknown>>)
        : [];
      const primaryAccountNumber =
        typeof accounts[0]?.accountNumber === 'string'
          ? accounts[0].accountNumber
          : undefined;

      const rawAmount = tx?.amountPaid ?? tx?.amount;
      const amountMinor =
        typeof rawAmount === 'number' || typeof rawAmount === 'string'
          ? BigInt(rawAmount)
          : undefined;

      const reference =
        typeof tx?.reference === 'string'
          ? tx.reference
          : typeof tx?.id === 'string'
            ? tx.id
            : id;

      return {
        eventId: id,
        eventType: 'salary_credit',
        providerReference: reference,
        accountNumber: primaryAccountNumber,
        amountMinor,
        currency: typeof tx?.currency === 'string' ? tx.currency : 'NGN',
        rawPayload: payload,
      };
    }

    if (
      type === 'transfer.succeeded' ||
      type === 'transfer.failed' ||
      type === 'transfer.reversed'
    ) {
      const reference =
        typeof data.reference === 'string'
          ? data.reference
          : typeof data.id === 'string'
            ? data.id
            : id;

      return {
        eventId: id,
        eventType: 'transfer_update',
        providerReference: reference,
        transferStatus: type === 'transfer.succeeded' ? 'success' : 'failed',
        failureReason:
          typeof data.failureReason === 'string' ? data.failureReason : undefined,
        rawPayload: payload,
      };
    }

    return {
      eventId: id,
      eventType: 'unknown',
      providerReference:
        typeof data.reference === 'string'
          ? data.reference
          : typeof data.id === 'string'
            ? data.id
            : id,
      rawPayload: payload,
    };
  }

  private normalizeTransferStatus(raw?: string): NormalizedTransferStatus {
    switch (raw?.toLowerCase()) {
      case 'succeeded':
      case 'success':
        return 'success';
      case 'failed':
      case 'reversed':
        return 'failed';
      case 'pending':
      case 'processing':
      default:
        return 'pending';
    }
  }
}
