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

/**
 * Deterministic sandbox adapter for international KYC + liveness flows.
 */
@Injectable()
export class SandboxInternationalAdapter implements VerificationProvider {
  readonly providerName = 'sandbox_international';

  constructor(private readonly configService: ConfigService) {}

  async startKyc(input: StartKycInput): Promise<StartKycResult> {
    const ref = `sbx_intl_${randomUUID()}`;

    if (input.idNumber.endsWith('0000')) {
      return {
        provider: this.providerName,
        providerReference: ref,
        status: 'rejected',
        livenessStatus: 'not_started',
        challengeRequired: false,
        actionRequiredReason:
          'Document details could not be verified for your jurisdiction.',
        rawPayload: {
          simulated: true,
          countryCode: input.countryCode,
          outcome: 'rejected',
        },
      };
    }

    return {
      provider: this.providerName,
      providerReference: ref,
      status: 'in_progress',
      livenessStatus: 'pending',
      challengeRequired: false,
      actionRequiredReason: 'Complete liveness verification to finish KYC.',
      rawPayload: {
        simulated: true,
        countryCode: input.countryCode,
        idType: input.idType,
      },
    };
  }

  async verifyChallenge(input: VerifyChallengeInput): Promise<StartKycResult> {
    return {
      provider: this.providerName,
      providerReference: input.providerReference,
      status: 'in_progress',
      livenessStatus: 'pending',
      challengeRequired: false,
      rawPayload: { simulated: true },
    };
  }

  async submitLiveness(input: SubmitLivenessInput): Promise<LivenessResult> {
    if (input.captureToken === 'pending') {
      return {
        status: 'pending_review',
        livenessStatus: 'pending',
        actionRequiredReason: 'Verification is awaiting manual review.',
        rawPayload: { simulated: true, outcome: 'pending_review' },
      };
    }

    if (input.captureToken === 'retry') {
      return {
        status: 'action_required',
        livenessStatus: 'retry_required',
        actionRequiredReason: 'Liveness capture unclear. Please retry.',
        rawPayload: { simulated: true, outcome: 'retry_required' },
      };
    }

    return {
      status: 'approved',
      livenessStatus: 'passed',
      rawPayload: { simulated: true, outcome: 'approved' },
    };
  }

  async getStatus(providerReference: string): Promise<ProviderStatusResult> {
    return {
      status: 'pending_review',
      livenessStatus: 'pending',
      rawPayload: { simulated: true, providerReference },
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean {
    const secret = this.configService.get<string>('KYC_WEBHOOK_SECRET');
    if (!secret) {
      return false;
    }
    const headerVal = headers['x-kyc-signature'];
    const signature = Array.isArray(headerVal) ? headerVal[0] : headerVal;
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
      typeof payload.eventId === 'string' ? payload.eventId : undefined;
    const providerReference =
      typeof payload.providerReference === 'string'
        ? payload.providerReference
        : undefined;
    const status =
      typeof payload.status === 'string'
        ? (payload.status as NormalizedKycWebhookEvent['status'])
        : undefined;

    if (!eventId || !providerReference || !status) {
      return null;
    }

    return {
      eventId,
      eventType:
        typeof payload.eventType === 'string'
          ? payload.eventType
          : 'kyc.updated',
      providerReference,
      status,
      livenessStatus:
        typeof payload.livenessStatus === 'string'
          ? (payload.livenessStatus as NormalizedKycWebhookEvent['livenessStatus'])
          : undefined,
      actionRequiredReason:
        typeof payload.actionRequiredReason === 'string'
          ? payload.actionRequiredReason
          : undefined,
      rawPayload: payload,
    };
  }
}
