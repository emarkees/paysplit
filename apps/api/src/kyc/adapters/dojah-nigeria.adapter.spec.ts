import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { DojahNigeriaAdapter } from './dojah-nigeria.adapter';

describe('DojahNigeriaAdapter', () => {
  const originalFetch = global.fetch;

  const createAdapter = (overrides: Record<string, unknown> = {}) => {
    const configValues: Record<string, unknown> = {
      DOJAH_APP_ID: 'dojah-app-id',
      DOJAH_PRIVATE_KEY: 'dojah-private-key',
      DOJAH_BASE_URL: 'https://sandbox.dojah.io/',
      DOJAH_FACE_MATCH_THRESHOLD: 85,
      KYC_WEBHOOK_SECRET: 'webhook-secret',
      ...overrides,
    };

    const config = {
      get: <T>(key: string): T | undefined => configValues[key] as T | undefined,
      getOrThrow: <T>(key: string): T => {
        if (!(key in configValues) || configValues[key] === undefined) {
          throw new Error(`Missing ${key}`);
        }
        return configValues[key] as T;
      },
    } as unknown as ConfigService;

    return new DojahNigeriaAdapter(config);
  };

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('throws when Dojah credentials are not configured', async () => {
    const adapter = createAdapter({
      DOJAH_APP_ID: undefined,
      DOJAH_PRIVATE_KEY: undefined,
    });

    await expect(
      adapter.startKyc({
        userId: 'user-1',
        region: 'nigeria',
        countryCode: 'NG',
        idType: 'bvn',
        idNumber: '22345678901',
        firstName: 'Ada',
        lastName: 'Obi',
        phoneNumber: '+2348012345678',
      }),
    ).rejects.toThrow(
      'DOJAH_APP_ID and DOJAH_PRIVATE_KEY are required when KYC_NIGERIA_PROVIDER=dojah.',
    );
  });

  it('rejects non-11-digit BVN/NIN locally before calling Dojah', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    const adapter = createAdapter();
    const result = await adapter.startKyc({
      userId: 'user-1',
      region: 'nigeria',
      countryCode: 'NG',
      idType: 'bvn',
      idNumber: '12345',
      firstName: 'Ada',
      lastName: 'Obi',
      phoneNumber: '+2348012345678',
    });

    expect(result.status).toBe('rejected');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('looks up BVN and NIN against Dojah Sandbox endpoints', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ entity: { first_name: 'Ada', last_name: 'Obi' } }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const adapter = createAdapter();

    const bvnResult = await adapter.startKyc({
      userId: 'user-1',
      region: 'nigeria',
      countryCode: 'NG',
      idType: 'bvn',
      idNumber: '22345678901',
      firstName: 'Ada',
      lastName: 'Obi',
      phoneNumber: '+2348012345678',
    });
    expect(bvnResult.status).toBe('in_progress');
    expect(bvnResult.livenessStatus).toBe('pending');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://sandbox.dojah.io/api/v1/kyc/bvn/full?bvn=22345678901',
      expect.objectContaining({
        method: 'GET',
        headers: {
          AppId: 'dojah-app-id',
          Authorization: 'dojah-private-key',
          Accept: 'application/json',
        },
      }),
    );

    await adapter.startKyc({
      userId: 'user-1',
      region: 'nigeria',
      countryCode: 'NG',
      idType: 'nin',
      idNumber: '12345678901',
      firstName: 'Ada',
      lastName: 'Obi',
      phoneNumber: '+2348012345678',
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://sandbox.dojah.io/api/v1/kyc/nin?nin=12345678901',
      expect.any(Object),
    );
  });

  it('rejects non-base64 capture tokens without calling Dojah', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    const adapter = createAdapter();
    const result = await adapter.submitLiveness({
      providerReference: 'dojah_ref_1',
      captureToken: 'camera_liveness_123456',
      idType: 'bvn',
      idNumber: '22345678901',
    });

    expect(result.status).toBe('action_required');
    expect(result.livenessStatus).toBe('retry_required');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('verifies liveness and BVN selfie face match using stripped base64 JPEG', async () => {
    const rawBase64 = Buffer.from('mock-jpeg-image-data').toString('base64');
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          entity: { liveness: { liveness_check: true } },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          entity: {
            selfie_verification: { confidence_value: 94.6, match: true },
          },
        }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    const adapter = createAdapter();
    const result = await adapter.submitLiveness({
      providerReference: 'dojah_ref_1',
      captureToken: `data:image/jpeg;base64,${rawBase64}`,
      idType: 'bvn',
      idNumber: '22345678901',
    });

    expect(result.status).toBe('approved');
    expect(result.livenessStatus).toBe('passed');
    expect(result.rawPayload).toEqual({
      livenessPassed: true,
      faceMatched: true,
      confidenceValue: 94.6,
      idType: 'bvn',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://sandbox.dojah.io/api/v1/ml/liveness/',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ image: rawBase64 }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://sandbox.dojah.io/api/v1/kyc/bvn/verify',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          bvn: '22345678901',
          selfie_image: rawBase64,
          threshold: 85,
        }),
      }),
    );
  });

  it('requires retry when liveness passes but NIN selfie match fails', async () => {
    const rawBase64 = Buffer.from('mock-jpeg-image-data').toString('base64');
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          entity: { liveness: { liveness_check: true } },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          entity: {
            selfie_verification: { confidence_value: 41.2, match: false },
          },
        }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    const adapter = createAdapter();
    const result = await adapter.submitLiveness({
      providerReference: 'dojah_ref_2',
      captureToken: rawBase64,
      idType: 'nin',
      idNumber: '12345678901',
    });

    expect(result.status).toBe('action_required');
    expect(result.livenessStatus).toBe('retry_required');
    expect(result.rawPayload).toMatchObject({
      livenessPassed: true,
      faceMatched: false,
      confidenceValue: 41.2,
      idType: 'nin',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://sandbox.dojah.io/api/v1/kyc/nin/verify',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          nin: '12345678901',
          selfie_image: rawBase64,
          threshold: 85,
        }),
      }),
    );
  });

  it('stops after failed liveness check without calling BVN/NIN face verify', async () => {
    const rawBase64 = Buffer.from('mock-jpeg-image-data').toString('base64');
    const fetchMock = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        entity: { liveness: { liveness_check: false } },
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const adapter = createAdapter();
    const result = await adapter.submitLiveness({
      providerReference: 'dojah_ref_3',
      captureToken: rawBase64,
      idType: 'bvn',
      idNumber: '22345678901',
    });

    expect(result.status).toBe('action_required');
    expect(result.livenessStatus).toBe('retry_required');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('verifies Dojah HMAC webhook signature and parses status updates', () => {
    const adapter = createAdapter();
    const payload = {
      reference_id: 'evt_dojah_1',
      verification_id: 'dojah_ref_1',
      verification_status: 'Completed',
    };
    const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
    const signature = createHmac('sha256', 'webhook-secret')
      .update(rawBody)
      .digest('hex');

    expect(
      adapter.verifyWebhookSignature(rawBody, {
        'x-dojah-signature': signature,
      }),
    ).toBe(true);
    expect(
      adapter.verifyWebhookSignature(rawBody, {
        'x-dojah-signature': 'bad-signature',
      }),
    ).toBe(false);
    expect(adapter.parseWebhook(payload)).toMatchObject({
      eventId: 'evt_dojah_1',
      providerReference: 'dojah_ref_1',
      status: 'approved',
      livenessStatus: 'passed',
    });
  });
});
