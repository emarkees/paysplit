import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { HePaidPaymentAdapter } from './hepaid.adapter';

describe('HePaidPaymentAdapter', () => {
  const webhookSecret = 'whsec_test_hepaid_secret_123';

  const makeAdapter = () => {
    const config = {
      get: (key: string, fallback?: unknown) => {
        if (key === 'HEPAID_SECRET_KEY') return 'hp_test_sk_unit_mock';
        if (key === 'HEPAID_BASE_URL') {
          return 'https://hepaid-be-dev-14573850302.europe-west1.run.app/v1';
        }
        if (key === 'HEPAID_WEBHOOK_SECRET') return webhookSecret;
        if (key === 'WALLET_TO_SALARY_SUPPORTED') return true;
        return fallback;
      },
    } as unknown as ConfigService;
    return new HePaidPaymentAdapter(config);
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('verifies valid HePaid-Signature HMAC headers and rejects tampered or expired payloads', () => {
    const adapter = makeAdapter();
    const rawBody = Buffer.from(
      JSON.stringify({ id: 'evt_1', type: 'ping', data: {} }),
      'utf8',
    );
    const nowSec = Math.floor(Date.now() / 1000);
    const validSig = createHmac('sha256', webhookSecret)
      .update(`${nowSec}.`)
      .update(rawBody)
      .digest('hex');

    expect(
      adapter.verifyWebhookSignature(rawBody, {
        'hepaid-signature': `t=${nowSec},v1=${validSig}`,
      }),
    ).toBe(true);

    expect(
      adapter.verifyWebhookSignature(Buffer.from('{"tampered":true}'), {
        'hepaid-signature': `t=${nowSec},v1=${validSig}`,
      }),
    ).toBe(false);

    const staleSec = nowSec - 600;
    const staleSig = createHmac('sha256', webhookSecret)
      .update(`${staleSec}.`)
      .update(rawBody)
      .digest('hex');
    expect(
      adapter.verifyWebhookSignature(rawBody, {
        'hepaid-signature': `t=${staleSec},v1=${staleSig}`,
      }),
    ).toBe(false);
  });

  it('parses virtual_account.credited and transfer lifecycle webhook events', () => {
    const adapter = makeAdapter();

    const creditEvent = adapter.parseWebhook({
      id: 'evt_va_1',
      type: 'virtual_account.credited',
      data: {
        transaction: {
          id: 'tx_1',
          reference: 'va-MNFY-1',
          amount: 2300000,
          amountPaid: 2300000,
          currency: 'NGN',
        },
        virtualAccount: {
          id: 'va_1',
          reference: 'va_user_42',
          accounts: [
            {
              bankCode: '035',
              bankName: 'Wema bank',
              accountNumber: '0012345678',
              accountName: 'PaySplit - Ada Obi',
            },
          ],
        },
      },
    });

    expect(creditEvent).toMatchObject({
      eventId: 'evt_va_1',
      eventType: 'salary_credit',
      providerReference: 'va-MNFY-1',
      accountNumber: '0012345678',
      amountMinor: 2300000n,
      currency: 'NGN',
    });

    const transferFailed = adapter.parseWebhook({
      id: 'evt_tr_2',
      type: 'transfer.reversed',
      data: {
        id: 'tr_2',
        reference: 'payout_77',
        status: 'Reversed',
        failureReason: 'Invalid destination account',
      },
    });

    expect(transferFailed).toMatchObject({
      eventId: 'evt_tr_2',
      eventType: 'transfer_update',
      providerReference: 'payout_77',
      transferStatus: 'failed',
      failureReason: 'Invalid destination account',
    });
  });

  it('provisions virtual account and maps bank resolution and transfer requests', async () => {
    const adapter = makeAdapter();
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'va-guid-1',
              reference: 'va_user-123',
              status: 'Active',
              currency: 'NGN',
              accountName: 'PaySplit - Paul Clarke',
              accounts: [
                {
                  bankCode: '035',
                  bankName: 'Wema bank',
                  accountNumber: '0012345678',
                  accountName: 'PaySplit - Paul Clarke',
                },
              ],
            },
            error: null,
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              bankCode: '058',
              accountNumber: '0123456789',
              accountName: 'PAUL CLARKE',
            },
            error: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'tr-guid-1',
              reference: 'idem-payout-1',
              status: 'Processing',
              fee: 5000,
              failureReason: null,
            },
            error: null,
          }),
          { status: 201 },
        ),
      );

    const va = await adapter.provisionVirtualAccount({
      userId: 'user-123',
      email: 'paul@example.com',
      firstName: 'Paul',
      lastName: 'Clarke',
      phoneNumber: '+2348034567890',
      currency: 'NGN',
      identity: { type: 'Bvn', number: '22222222222' },
    });

    expect(va).toMatchObject({
      provider: 'hepaid',
      providerAccountId: 'va_user-123',
      accountNumber: '0012345678',
      bankName: 'Wema bank',
      bankCode: '035',
      status: 'active',
    });

    const resolved = await adapter.resolveBankAccount('058', '0123456789');
    expect(resolved.accountName).toBe('PAUL CLARKE');

    const tx = await adapter.transfer({
      idempotencyKey: 'idem-payout-1',
      amountMinor: 150000n,
      currency: 'NGN',
      bankCode: '058',
      accountNumber: '0123456789',
      accountName: 'PAUL CLARKE',
      narration: 'Rent allocation',
    });

    expect(tx).toMatchObject({
      provider: 'hepaid',
      providerReference: 'idem-payout-1',
      status: 'pending',
      feeMinor: 5000n,
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
