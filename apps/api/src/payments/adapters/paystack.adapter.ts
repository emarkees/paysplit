import { createHmac, timingSafeEqual } from 'node:crypto';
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

interface PaystackApiResponse<T> {
  status: boolean;
  message: string;
  data?: T;
}

/**
 * Paystack sandbox/live PaymentProvider adapter (Scope Appendix A & B).
 */
@Injectable()
export class PaystackPaymentAdapter implements PaymentProvider {
  readonly providerName = 'paystack';

  constructor(private readonly configService: ConfigService) {}

  get supportsWalletToSalaryMovement(): boolean {
    return this.configService.get<boolean>('WALLET_TO_SALARY_SUPPORTED', false);
  }

  private getCredentials() {
    const secretKey = this.configService.get<string>('PAYSTACK_SECRET_KEY');
    if (!secretKey) {
      throw new Error(
        'PAYSTACK_SECRET_KEY is required when PAYMENT_PROVIDER=paystack.',
      );
    }
    const baseUrl = this.configService.getOrThrow<string>('PAYSTACK_BASE_URL');
    return { secretKey, baseUrl };
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<PaystackApiResponse<T>> {
    const { secretKey, baseUrl } = this.getCredentials();
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    const body = (await response.json()) as PaystackApiResponse<T>;
    if (!response.ok || !body.status) {
      throw new BadRequestException({
        code: 'PAYSTACK_PROVIDER_ERROR',
        message: body.message || `Paystack request failed (${response.status}).`,
      });
    }
    return body;
  }

  async provisionVirtualAccount(
    input: ProvisionVirtualAccountInput,
  ): Promise<ProvisionVirtualAccountResult> {
    try {
      const customerRes = await this.request<{ customer_code: string }>(
        '/customer',
        {
          method: 'POST',
          body: JSON.stringify({
            email: input.email,
            first_name: input.firstName,
            last_name: input.lastName,
            phone: input.phoneNumber,
          }),
        },
      );

      const customerCode = customerRes.data?.customer_code;
      if (!customerCode) {
        return {
          provider: this.providerName,
          providerAccountId: null,
          accountName: null,
          accountNumber: null,
          bankName: null,
          bankCode: null,
          currency: input.currency,
          status: 'failed',
          failureReason: 'Paystack did not return a customer code.',
        };
      }

      const dvaRes = await this.request<{
        id: number;
        account_name: string;
        account_number: string;
        bank?: { name?: string; slug?: string; id?: number };
      }>('/dedicated_account', {
        method: 'POST',
        body: JSON.stringify({
          customer: customerCode,
          preferred_bank: 'test-bank',
        }),
      });

      const dva = dvaRes.data;
      if (!dva?.account_number) {
        return {
          provider: this.providerName,
          providerAccountId: customerCode,
          accountName: null,
          accountNumber: null,
          bankName: null,
          bankCode: null,
          currency: input.currency,
          status: 'pending',
        };
      }

      return {
        provider: this.providerName,
        providerAccountId: String(dva.id),
        accountName: dva.account_name,
        accountNumber: dva.account_number,
        bankName: dva.bank?.name ?? 'Paystack Virtual Bank',
        bankCode: dva.bank?.id ? String(dva.bank.id) : null,
        currency: input.currency,
        status: 'active',
      };
    } catch (error) {
      return {
        provider: this.providerName,
        providerAccountId: null,
        accountName: null,
        accountNumber: null,
        bankName: null,
        bankCode: null,
        currency: input.currency,
        status: 'failed',
        failureReason:
          error instanceof Error
            ? error.message
            : 'Virtual account provisioning failed.',
      };
    }
  }

  async listBanks(countryCode: string): Promise<BankInfo[]> {
    const country = countryCode.toUpperCase() === 'NG' ? 'nigeria' : 'ghana';
    const res = await this.request<
      Array<{ code: string; name: string; currency?: string }>
    >(`/bank?country=${country}`);
    return (res.data ?? []).map((b) => ({
      code: b.code,
      name: b.name,
      currency: b.currency ?? 'NGN',
    }));
  }

  async resolveBankAccount(
    bankCode: string,
    accountNumber: string,
  ): Promise<ResolvedBankAccount> {
    const res = await this.request<{
      account_number: string;
      account_name: string;
    }>(
      `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
    );

    if (!res.data?.account_name) {
      throw new BadRequestException({
        code: 'ACCOUNT_LOOKUP_FAILED',
        message: 'Could not resolve recipient bank account details.',
      });
    }

    return {
      bankCode,
      accountNumber: res.data.account_number,
      accountName: res.data.account_name,
    };
  }

  async payIn(input: PayInInput): Promise<PayInResult> {
    const res = await this.request<{ reference: string; authorization_url: string }>(
      '/transaction/initialize',
      {
        method: 'POST',
        body: JSON.stringify({
          email: `payin+${input.userId}@paysplit.local`,
          amount: Number(input.amountMinor),
          currency: input.currency,
          reference: input.reference,
          metadata: {
            accountNumber: input.accountNumber,
            isTestMode: input.isTestMode,
          },
        }),
      },
    );

    return {
      provider: this.providerName,
      providerReference: res.data?.reference ?? input.reference,
      status: 'pending',
      rawPayload: (res.data ?? {}) as unknown as Record<string, unknown>,
    };
  }

  async transfer(input: TransferInput): Promise<TransferResult> {
    const recipientRes = await this.request<{ recipient_code: string }>(
      '/transferrecipient',
      {
        method: 'POST',
        body: JSON.stringify({
          type: 'nuban',
          name: input.accountName,
          account_number: input.accountNumber,
          bank_code: input.bankCode,
          currency: input.currency,
        }),
      },
    );

    const transferRes = await this.request<{
      transfer_code: string;
      reference: string;
      status: string;
    }>('/transfer', {
      method: 'POST',
      body: JSON.stringify({
        source: 'balance',
        amount: Number(input.amountMinor),
        recipient: recipientRes.data?.recipient_code,
        reason: input.narration,
        reference: input.idempotencyKey,
        currency: input.currency,
      }),
    });

    const data = transferRes.data;
    return {
      provider: this.providerName,
      providerReference: data?.transfer_code ?? data?.reference ?? null,
      status: this.normalizeTransferStatus(data?.status),
      feeMinor: 0n,
      rawPayload: (data ?? {}) as unknown as Record<string, unknown>,
    };
  }

  async getTransferStatus(providerReference: string): Promise<TransferResult> {
    const res = await this.request<{
      transfer_code?: string;
      status?: string;
      reason?: string;
    }>(`/transfer/${encodeURIComponent(providerReference)}`);

    return {
      provider: this.providerName,
      providerReference: res.data?.transfer_code ?? providerReference,
      status: this.normalizeTransferStatus(res.data?.status),
      feeMinor: 0n,
      failureReason: res.data?.reason,
      rawPayload: (res.data ?? {}) as unknown as Record<string, unknown>,
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean {
    const secret =
      this.configService.get<string>('PAYSTACK_WEBHOOK_SECRET') ??
      this.configService.get<string>('PAYSTACK_SECRET_KEY');
    if (!secret) {
      return false;
    }

    const rawSig = headers['x-paystack-signature'];
    const signature = Array.isArray(rawSig) ? rawSig[0] : rawSig;
    if (!signature) {
      return false;
    }

    const expected = createHmac('sha512', secret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    return sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);
  }

  parseWebhook(
    payload: Record<string, unknown>,
  ): NormalizedPaymentWebhookEvent | null {
    const event = typeof payload.event === 'string' ? payload.event : undefined;
    const data =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : undefined;
    if (!event || !data) {
      return null;
    }

    const reference =
      typeof data.reference === 'string'
        ? data.reference
        : typeof data.transfer_code === 'string'
          ? data.transfer_code
          : undefined;
    const id = data.id !== undefined ? String(data.id) : reference;
    if (!id || !reference) {
      return null;
    }

    if (event === 'charge.success') {
      const metadata =
        data.metadata && typeof data.metadata === 'object'
          ? (data.metadata as Record<string, unknown>)
          : undefined;
      const amount =
        typeof data.amount === 'number' || typeof data.amount === 'string'
          ? BigInt(data.amount)
          : undefined;
      return {
        eventId: `${event}:${id}`,
        eventType: 'salary_credit',
        providerReference: reference,
        accountNumber:
          typeof metadata?.receiver_account_number === 'string'
            ? metadata.receiver_account_number
            : undefined,
        amountMinor: amount,
        currency:
          typeof data.currency === 'string' ? data.currency : 'NGN',
        rawPayload: payload,
      };
    }

    if (
      event === 'transfer.success' ||
      event === 'transfer.failed' ||
      event === 'transfer.reversed'
    ) {
      return {
        eventId: `${event}:${id}`,
        eventType: 'transfer_update',
        providerReference: reference,
        transferStatus: event === 'transfer.success' ? 'success' : 'failed',
        failureReason:
          typeof data.reason === 'string' ? data.reason : undefined,
        rawPayload: payload,
      };
    }

    return {
      eventId: `${event}:${id}`,
      eventType: 'unknown',
      providerReference: reference,
      rawPayload: payload,
    };
  }

  private normalizeTransferStatus(raw?: string): NormalizedTransferStatus {
    switch (raw?.toLowerCase()) {
      case 'success':
        return 'success';
      case 'failed':
      case 'reversed':
        return 'failed';
      case 'otp':
      case 'pending':
      case 'queued':
      default:
        return 'pending';
    }
  }
}
