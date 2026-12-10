import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { DojahNigeriaAdapter } from './adapters/dojah-nigeria.adapter';
import { SandboxInternationalAdapter } from './adapters/sandbox-international.adapter';
import { SandboxNigeriaAdapter } from './adapters/sandbox-nigeria.adapter';
import { VerificationRegionRouter } from './verification-region.router';

describe('VerificationRegionRouter & Sandbox Adapters', () => {
  const createRouter = (nigeriaProvider = 'sandbox') => {
    const config = {
      get: (key: string, fallback?: string) => {
        if (key === 'KYC_NIGERIA_PROVIDER') return nigeriaProvider;
        if (key === 'KYC_WEBHOOK_SECRET') return 'test-kyc-webhook-secret';
        return fallback;
      },
      getOrThrow: (key: string) => {
        if (key === 'DOJAH_BASE_URL') return 'https://sandbox.dojah.io';
        throw new Error(`Missing ${key}`);
      },
    } as unknown as ConfigService;

    const sandboxNg = new SandboxNigeriaAdapter(config);
    const sandboxIntl = new SandboxInternationalAdapter(config);
    const dojahNg = new DojahNigeriaAdapter(config);
    return {
      router: new VerificationRegionRouter(
        config,
        sandboxNg,
        sandboxIntl,
        dojahNg,
      ),
      sandboxNg,
    };
  };

  it('routes NG to Nigeria adapter and other countries to International adapter', () => {
    const { router } = createRouter('sandbox');
    expect(router.getAdapterForCountry('NG').providerName).toBe(
      'sandbox_nigeria',
    );
    expect(router.getAdapterForCountry('GB').providerName).toBe(
      'sandbox_international',
    );

    const dojahRouter = createRouter('dojah').router;
    expect(dojahRouter.getAdapterForCountry('NG').providerName).toBe('dojah');
  });

  it('handles Nigeria BVN/NIN challenge and liveness flow deterministically', async () => {
    const { sandboxNg } = createRouter('sandbox');

    const challenge = await sandboxNg.startKyc({
      userId: 'u1',
      region: 'nigeria',
      countryCode: 'NG',
      idType: 'bvn',
      idNumber: '22345679999',
      firstName: 'Adeyemi',
      lastName: 'Olusola',
      phoneNumber: '+2348012345678',
    });
    expect(challenge.challengeRequired).toBe(true);
    expect(challenge.status).toBe('action_required');

    const badCode = await sandboxNg.verifyChallenge({
      providerReference: challenge.providerReference,
      code: '000000',
    });
    expect(badCode.status).toBe('action_required');

    const goodCode = await sandboxNg.verifyChallenge({
      providerReference: challenge.providerReference,
      code: '123456',
    });
    expect(goodCode.status).toBe('in_progress');
    expect(goodCode.livenessStatus).toBe('pending');

    const retryLiveness = await sandboxNg.submitLiveness({
      providerReference: challenge.providerReference,
      captureToken: 'retry',
    });
    expect(retryLiveness.livenessStatus).toBe('retry_required');
    expect(retryLiveness.status).toBe('action_required');

    const passed = await sandboxNg.submitLiveness({
      providerReference: challenge.providerReference,
      captureToken: 'ok-capture',
    });
    expect(passed.livenessStatus).toBe('passed');
    expect(passed.status).toBe('approved');
  });

  it('verifies HMAC webhook signatures and rejects tampered payloads', () => {
    const { sandboxNg } = createRouter('sandbox');
    const payload = {
      eventId: 'evt_1',
      providerReference: 'sbx_ng_123',
      status: 'approved',
      livenessStatus: 'passed',
    };
    const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
    const sig = createHmac('sha256', 'test-kyc-webhook-secret')
      .update(rawBody)
      .digest('hex');

    expect(
      sandboxNg.verifyWebhookSignature(rawBody, { 'x-kyc-signature': sig }),
    ).toBe(true);
    expect(
      sandboxNg.verifyWebhookSignature(rawBody, {
        'x-kyc-signature': 'invalid-sig',
      }),
    ).toBe(false);
    expect(sandboxNg.parseWebhook(payload)?.status).toBe('approved');
  });
});
