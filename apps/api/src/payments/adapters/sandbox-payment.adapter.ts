import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BankInfo,
  NormalizedPaymentWebhookEvent,
  PayInInput,
  PayInResult,
  PaymentProvider,
  ProvisionVirtualAccountInput,
  ProvisionVirtualAccountResult,
  ResolvedBankAccount,
  TransferInput,
  TransferResult,
} from '../ports/payment-provider.port';

const SANDBOX_NIGERIAN_BANKS: BankInfo[] = [
  { code: '044', name: 'Access Bank', currency: 'NGN' },
  { code: '058', name: 'Guaranty Trust Bank', currency: 'NGN' },
  { code: '057', name: 'Zenith Bank', currency: 'NGN' },
  { code: '033', name: 'United Bank for Africa', currency: 'NGN' },
  { code: '011', name: 'First Bank of Nigeria', currency: 'NGN' },
  { code: '50211', name: 'Kuda Bank', currency: 'NGN' },
  { code: '999992', name: 'OPay', currency: 'NGN' },
  { code: '50515', name: 'Moniepoint MFB', currency: 'NGN' },
];

/**
 * Deterministic free sandbox payment adapter for local development and tests.
 */
@Injectable()
export class SandboxPaymentAdapter implements PaymentProvider {
  readonly providerName = 'sandbox_payments';

  constructor(private readonly configService: ConfigService) {}

  get supportsWalletToSalaryMovement(): boolean {
    return this.configService.get<boolean>('WALLET_TO_SALARY_SUPPORTED', false);
  }

  async provisionVirtualAccount(
    input: ProvisionVirtualAccountInput,
  ): Promise<ProvisionVirtualAccountResult> {
    const suffix = input.userId.replace(/-/g, '').slice(0, 8);
    const numericSuffix = Array.from(suffix)
      .map((ch) => (parseInt(ch, 16) % 10).toString())
      .join('');

    return {
      provider: this.providerName,
      providerAccountId: `sbx_va_${randomUUID()}`,
      accountName: `PaySplit - ${input.firstName} ${input.lastName}`,
      accountNumber: `99${numericSuffix}`,
      bankName: 'PaySplit Sandbox Bank',
      bankCode: '999999',
      currency: input.currency,
      status: 'active',
    };
  }

  async listBanks(_countryCode: string): Promise<BankInfo[]> {
    return SANDBOX_NIGERIAN_BANKS;
  }

  async resolveBankAccount(
    bankCode: string,
    accountNumber: string,
  ): Promise<ResolvedBankAccount> {
    const bank = SANDBOX_NIGERIAN_BANKS.find((item) => item.code === bankCode);
    if (!bank) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_BANK_CODE',
        message: 'Selected bank is not supported.',
      });
    }

    if (!/^\d{10}$/.test(accountNumber) || accountNumber === '0000000000') {
      throw new BadRequestException({
        code: 'ACCOUNT_LOOKUP_FAILED',
        message:
          'Could not verify the bank account number. Check the bank and 10-digit account number.',
      });
    }

    return {
      bankCode,
      accountNumber,
      accountName: `SANDBOX RECIPIENT ${accountNumber.slice(-4)}`,
    };
  }

  async payIn(input: PayInInput): Promise<PayInResult> {
    return {
      provider: this.providerName,
      providerReference: `sbx_payin_${input.reference}`,
      status: 'success',
      rawPayload: {
        simulated: true,
        accountNumber: input.accountNumber,
        amountMinor: input.amountMinor.toString(),
        currency: input.currency,
        isTestMode: input.isTestMode,
      },
    };
  }

  async transfer(input: TransferInput): Promise<TransferResult> {
    if (input.accountNumber.endsWith('9999')) {
      return {
        provider: this.providerName,
        providerReference: `sbx_tr_${input.idempotencyKey}`,
        status: 'pending',
        feeMinor: 0n,
        rawPayload: { simulated: true, outcome: 'pending' },
      };
    }

    if (input.accountNumber.endsWith('0000')) {
      return {
        provider: this.providerName,
        providerReference: `sbx_tr_${input.idempotencyKey}`,
        status: 'failed',
        feeMinor: 0n,
        failureReason: 'Simulated payout rejection by sandbox bank.',
        rawPayload: { simulated: true, outcome: 'failed' },
      };
    }

    return {
      provider: this.providerName,
      providerReference: `sbx_tr_${input.idempotencyKey}`,
      status: 'success',
      feeMinor: 0n,
      rawPayload: { simulated: true, outcome: 'success' },
    };
  }

  async getTransferStatus(providerReference: string): Promise<TransferResult> {
    return {
      provider: this.providerName,
      providerReference,
      status: 'success',
      feeMinor: 0n,
      rawPayload: { simulated: true, reconciled: true, providerReference },
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean {
    const secret = this.configService.get<string>('PAYMENT_WEBHOOK_SECRET');
    if (!secret) {
      return false;
    }
    const rawHeader = headers['x-payment-signature'];
    const signature = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!signature) {
      return false;
    }

    const expected = createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    return sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);
  }

  parseWebhook(
    payload: Record<string, unknown>,
  ): NormalizedPaymentWebhookEvent | null {
    const eventId =
      typeof payload.eventId === 'string' ? payload.eventId : undefined;
    const providerReference =
      typeof payload.providerReference === 'string'
        ? payload.providerReference
        : undefined;

    if (!eventId || !providerReference) {
      return null;
    }

    if (payload.eventType === 'salary_credit') {
      const rawAmount = payload.amountMinor;
      const amountMinor =
        typeof rawAmount === 'number' || typeof rawAmount === 'string'
          ? BigInt(rawAmount)
          : undefined;
      return {
        eventId,
        eventType: 'salary_credit',
        providerReference,
        accountNumber:
          typeof payload.accountNumber === 'string'
            ? payload.accountNumber
            : undefined,
        amountMinor,
        currency:
          typeof payload.currency === 'string' ? payload.currency : 'NGN',
        rawPayload: payload,
      };
    }

    if (payload.eventType === 'transfer_update') {
      return {
        eventId,
        eventType: 'transfer_update',
        providerReference,
        transferStatus:
          typeof payload.status === 'string'
            ? (payload.status as NormalizedPaymentWebhookEvent['transferStatus'])
            : undefined,
        failureReason:
          typeof payload.failureReason === 'string'
            ? payload.failureReason
            : undefined,
        rawPayload: payload,
      };
    }

    return {
      eventId,
      eventType: 'unknown',
      providerReference,
      rawPayload: payload,
    };
  }
}
