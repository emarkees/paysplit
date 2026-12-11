import { createHmac } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SandboxPaymentAdapter } from './sandbox-payment.adapter';

describe('SandboxPaymentAdapter', () => {
  const config = {
    get: (key: string, fallback?: unknown) => {
      if (key === 'PAYMENT_WEBHOOK_SECRET') return 'test-payment-secret';
      if (key === 'WALLET_TO_SALARY_SUPPORTED') return true;
      return fallback;
    },
  } as unknown as ConfigService;

  const adapter = new SandboxPaymentAdapter(config);

  it('provisions deterministic active virtual salary accounts', async () => {
    const account = await adapter.provisionVirtualAccount({
      userId: '12345678-1234-1234-1234-1234567890ab',
      email: 'adeyemi@example.com',
      firstName: 'Adeyemi',
      lastName: 'Olusola',
      phoneNumber: '+2348012345678',
      currency: 'NGN',
    });

    expect(account.status).toBe('active');
    expect(account.accountNumber).toHaveLength(10);
    expect(account.accountName).toBe('PaySplit - Adeyemi Olusola');
  });

  it('resolves valid Nigerian bank accounts and rejects invalid ones', async () => {
    const resolved = await adapter.resolveBankAccount('058', '0123456789');
    expect(resolved.accountName).toBe('SANDBOX RECIPIENT 6789');

    await expect(
      adapter.resolveBankAccount('058', '0000000000'),
    ).rejects.toThrow(BadRequestException);
    await expect(
      adapter.resolveBankAccount('INVALID', '0123456789'),
    ).rejects.toThrow(BadRequestException);
  });

  it('verifies payment webhook HMAC signatures and parses salary credits', () => {
    const payload = {
      eventId: 'pay_evt_1',
      eventType: 'salary_credit',
      providerReference: 'ref_123',
      accountNumber: '9912345678',
      amountMinor: '60000000',
      currency: 'NGN',
    };
    const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
    const sig = createHmac('sha256', 'test-payment-secret')
      .update(rawBody)
      .digest('hex');

    expect(
      adapter.verifyWebhookSignature(rawBody, { 'x-payment-signature': sig }),
    ).toBe(true);
    expect(
      adapter.verifyWebhookSignature(rawBody, { 'x-payment-signature': 'bad' }),
    ).toBe(false);

    const parsed = adapter.parseWebhook(payload);
    expect(parsed?.eventType).toBe('salary_credit');
    expect(parsed?.amountMinor).toBe(60000000n);
  });
});
