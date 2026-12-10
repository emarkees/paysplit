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
 * Deterministic sandbox verification adapter for Nigeria (BVN or NIN + liveness).
 * Used when external sandbox credentials (e.g. Dojah) are not configured.
 */
@Injectable()
export class SandboxNigeriaAdapter implements VerificationProvider {
  readonly providerName = 'sandbox_nigeria';

  constructor(private readonly configService: ConfigService) {}

  async startKyc(input: StartKycInput): Promise<StartKycResult> {
    const ref = `sbx_ng_${randomUUID()}`;

    if (input.idNumber.endsWith('0000')) {
      return {
        provider: this.providerName,
        providerReference: ref,
        status: 'rejected',
        livenessStatus: 'not_started',
        challengeRequired: false,
        actionRequiredReason:
          'Identity record could not be matched with the selected Nigeria identifier.',
        rawPayload: { simulated: true, idType: input.idType, outcome: 'rejected' },
      };
    }

    if (input.idNumber.endsWith('9999')) {
      return {
        provider: this.providerName,
        providerReference: ref,
        status: 'action_required',
        livenessStatus: 'not_started',
        challengeRequired: true,
        challengeMessage:
          'Enter the 6-digit verification code sent to your registered phone (sandbox code: 123456).',
        actionRequiredReason: 'Verification code confirmation is required.',
        rawPayload: {
          simulated: true,
          idType: input.idType,
          outcome: 'challenge_required',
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
        idType: input.idType,
        outcome: 'identity_verified_awaiting_liveness',
      },
    };
  }

  async verifyChallenge(input: VerifyChallengeInput): Promise<StartKycResult> {
    if (input.code !== '123456') {
      return {
        provider: this.providerName,
        providerReference: input.providerReference,
        status: 'action_required',
        livenessStatus: 'not_started',
        challengeRequired: true,
        actionRequiredReason: 'Invalid or expired verification code.',
        rawPayload: { simulated: true, outcome: 'invalid_code' },
      };
    }

    return {
      provider: this.providerName,
      providerReference: input.providerReference,
      status: 'in_progress',
      livenessStatus: 'pending',
      challengeRequired: false,
      actionRequiredReason: 'Complete liveness verification to finish KYC.',
      rawPayload: { simulated: true, outcome: 'code_verified' },
    };
  }

  async submitLiveness(input: SubmitLivenessInput): Promise<LivenessResult> {
    if (input.captureToken === 'retry') {
      return {
        status: 'action_required',
        livenessStatus: 'retry_required',
        actionRequiredReason:
          'Liveness check unclear. Ensure good lighting and retry.',
        rawPayload: { simulated: true, outcome: 'retry_required' },
      };
    }

    if (input.captureToken === 'pending') {
      return {
        status: 'pending_review',
        livenessStatus: 'pending',
        actionRequiredReason: 'Liveness check is under manual review.',
        rawPayload: { simulated: true, outcome: 'pending_review' },
      };
    }

    if (input.captureToken === 'fail') {
      return {
        status: 'rejected',
        livenessStatus: 'failed',
        actionRequiredReason: 'Liveness check failed.',
        rawPayload: { simulated: true, outcome: 'failed' },
      };
    }

    return {
      status: 'approved',
      livenessStatus: 'passed',
      rawPayload: { simulated: true, outcome: 'liveness_passed' },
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
