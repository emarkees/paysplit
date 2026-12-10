import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LivenessResult,
  NormalizedKycWebhookEvent,
  ProviderStatusResult,
  StartKycInput,
  StartKycResult,
  SubmitLivenessInput,
  VerificationProvider,
  VerifyChallengeInput,
} from '../ports/verification-provider.port';

interface DojahLookupResponse {
  entity?: Record<string, unknown>;
  error?: string;
}

/**
 * Dojah Nigeria sandbox/production adapter for BVN or NIN verification and webhooks.
 */
@Injectable()
export class DojahNigeriaAdapter implements VerificationProvider {
  readonly providerName = 'dojah';

  constructor(private readonly configService: ConfigService) {}

  async startKyc(input: StartKycInput): Promise<StartKycResult> {
    const appId = this.configService.get<string>('DOJAH_APP_ID');
    const privateKey = this.configService.get<string>('DOJAH_PRIVATE_KEY');
    const baseUrl = this.configService.getOrThrow<string>('DOJAH_BASE_URL');

    if (!appId || !privateKey) {
      throw new Error(
        'DOJAH_APP_ID and DOJAH_PRIVATE_KEY are required when KYC_NIGERIA_PROVIDER=dojah.',
      );
    }

    const endpoint =
      input.idType === 'bvn'
        ? `${baseUrl}/api/v1/kyc/bvn/full?bvn=${encodeURIComponent(input.idNumber)}`
        : `${baseUrl}/api/v1/kyc/nin?nin=${encodeURIComponent(input.idNumber)}`;

    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        AppId: appId,
        Authorization: privateKey,
        Accept: 'application/json',
      },
    });

    const data = (await response.json()) as DojahLookupResponse;
    const ref = `dojah_${randomUUID()}`;

    if (!response.ok || !data.entity) {
      return {
        provider: this.providerName,
        providerReference: ref,
        status: 'rejected',
        livenessStatus: 'not_started',
        challengeRequired: false,
        actionRequiredReason:
          data.error ?? 'Dojah identity verification could not be completed.',
        rawPayload: { statusCode: response.status },
      };
    }

    return {
      provider: this.providerName,
      providerReference: ref,
      status: 'in_progress',
      livenessStatus: 'pending',
      challengeRequired: false,
      actionRequiredReason: 'Complete liveness verification to finish KYC.',
      rawPayload: { verified: true, idType: input.idType },
    };
  }

  async verifyChallenge(input: VerifyChallengeInput): Promise<StartKycResult> {
    return {
      provider: this.providerName,
      providerReference: input.providerReference,
      status: 'in_progress',
      livenessStatus: 'pending',
      challengeRequired: false,
      rawPayload: { provider: this.providerName },
    };
  }

  async submitLiveness(input: SubmitLivenessInput): Promise<LivenessResult> {
    const appId = this.configService.get<string>('DOJAH_APP_ID');
    const privateKey = this.configService.get<string>('DOJAH_PRIVATE_KEY');
    const baseUrl = this.configService.getOrThrow<string>('DOJAH_BASE_URL');

    if (!appId || !privateKey) {
      throw new Error(
        'DOJAH_APP_ID and DOJAH_PRIVATE_KEY are required when KYC_NIGERIA_PROVIDER=dojah.',
      );
    }

    const response = await fetch(`${baseUrl}/api/v1/ml/liveness/`, {
      method: 'POST',
      headers: {
        AppId: appId,
        Authorization: privateKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ image: input.captureToken }),
    });

    if (!response.ok) {
      return {
        status: 'action_required',
        livenessStatus: 'retry_required',
        actionRequiredReason:
          'Liveness verification could not be confirmed. Please retry.',
        rawPayload: { statusCode: response.status },
      };
    }

    const payload = (await response.json()) as {
      entity?: { liveness?: { liveness_check?: boolean } };
    };
    const passed = payload.entity?.liveness?.liveness_check === true;

    return {
      status: passed ? 'approved' : 'action_required',
      livenessStatus: passed ? 'passed' : 'retry_required',
      actionRequiredReason: passed
        ? undefined
        : 'Liveness check did not pass. Please retry.',
      rawPayload: { passed },
    };
  }

  async getStatus(providerReference: string): Promise<ProviderStatusResult> {
    return {
      status: 'pending_review',
      livenessStatus: 'pending',
      rawPayload: { provider: this.providerName, providerReference },
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean {
    const secret =
      this.configService.get<string>('KYC_WEBHOOK_SECRET') ??
      this.configService.get<string>('DOJAH_PRIVATE_KEY');
    if (!secret) {
      return false;
    }

    const rawSig =
      headers['x-dojah-signature'] ?? headers['x-kyc-signature'];
    const signature = Array.isArray(rawSig) ? rawSig[0] : rawSig;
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
  ): NormalizedKycWebhookEvent | null {
    const eventId =
      typeof payload.reference_id === 'string'
        ? payload.reference_id
        : typeof payload.eventId === 'string'
          ? payload.eventId
          : undefined;
    const providerReference =
      typeof payload.verification_id === 'string'
        ? payload.verification_id
        : typeof payload.providerReference === 'string'
          ? payload.providerReference
          : undefined;
    const verificationStatus = payload.verification_status;

    if (!eventId || !providerReference) {
      return null;
    }

    let status: NormalizedKycWebhookEvent['status'] = 'pending_review';
    let livenessStatus: NormalizedKycWebhookEvent['livenessStatus'];

    if (verificationStatus === 'Completed' || payload.status === 'approved') {
      status = 'approved';
      livenessStatus = 'passed';
    } else if (
      verificationStatus === 'Failed' ||
      payload.status === 'rejected'
    ) {
      status = 'rejected';
      livenessStatus = 'failed';
    }

    return {
      eventId,
      eventType:
        typeof payload.event === 'string' ? payload.event : 'dojah.kyc.update',
      providerReference,
      status,
      livenessStatus,
      rawPayload: payload,
    };
  }
}
