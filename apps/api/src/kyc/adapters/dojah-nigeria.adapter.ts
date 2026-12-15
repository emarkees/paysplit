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

interface DojahLivenessResponse {
  entity?: {
    liveness?: {
      liveness_check?: boolean;
      liveness_probability?: number;
    };
  };
  error?: string;
}

interface DojahFaceVerifyResponse {
  entity?: {
    selfie_verification?: {
      confidence_value?: number;
      match?: boolean;
    };
  };
  error?: string;
}

/**
 * Dojah Nigeria sandbox/production adapter for BVN/NIN verification,
 * selfie liveness detection, facial similarity matching, and webhooks.
 */
@Injectable()
export class DojahNigeriaAdapter implements VerificationProvider {
  readonly providerName = 'dojah';

  constructor(private readonly configService: ConfigService) {}

  private getCredentials() {
    const appId = this.configService.get<string>('DOJAH_APP_ID');
    const privateKey = this.configService.get<string>('DOJAH_PRIVATE_KEY');
    const rawBaseUrl = this.configService.getOrThrow<string>('DOJAH_BASE_URL');
    const threshold =
      this.configService.get<number>('DOJAH_FACE_MATCH_THRESHOLD') ?? 80;

    if (!appId || !privateKey) {
      throw new Error(
        'DOJAH_APP_ID and DOJAH_PRIVATE_KEY are required when KYC_NIGERIA_PROVIDER=dojah.',
      );
    }

    return {
      appId,
      privateKey,
      baseUrl: rawBaseUrl.replace(/\/+$/, ''),
      threshold,
    };
  }

  private extractBase64Image(captureToken: string): string | null {
    const stripped = captureToken
      .trim()
      .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

    if (!stripped || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
      return null;
    }

    return stripped;
  }

  async startKyc(input: StartKycInput): Promise<StartKycResult> {
    const { appId, privateKey, baseUrl } = this.getCredentials();
    const ref = `dojah_${randomUUID()}`;

    if (
      (input.idType !== 'bvn' && input.idType !== 'nin') ||
      !/^\d{11}$/.test(input.idNumber)
    ) {
      return {
        provider: this.providerName,
        providerReference: ref,
        status: 'rejected',
        livenessStatus: 'not_started',
        challengeRequired: false,
        actionRequiredReason:
          'Please enter a valid 11-digit BVN or NIN for Nigeria verification.',
        rawPayload: { invalidInput: true, idType: input.idType },
      };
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
      actionRequiredReason:
        'Complete face liveness verification to finish KYC.',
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
    const { appId, privateKey, baseUrl, threshold } = this.getCredentials();
    const selfieImage = this.extractBase64Image(input.captureToken);

    if (!selfieImage) {
      return {
        status: 'action_required',
        livenessStatus: 'retry_required',
        actionRequiredReason:
          'Please capture or upload a clear selfie photo to verify your face.',
        rawPayload: { invalidImage: true },
      };
    }

    const headers = {
      AppId: appId,
      Authorization: privateKey,
      'Content-Type': 'application/json',
    };

    // Step 1: Verify real-face liveness against Dojah ML endpoint.
    const livenessResponse = await fetch(`${baseUrl}/api/v1/ml/liveness/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ image: selfieImage }),
    });

    const livenessPayload =
      (await livenessResponse.json().catch(() => ({}))) as DojahLivenessResponse;
    const livenessPassed =
      livenessResponse.ok &&
      livenessPayload.entity?.liveness?.liveness_check === true;

    if (!livenessPassed) {
      return {
        status: 'action_required',
        livenessStatus: 'retry_required',
        actionRequiredReason:
          livenessPayload.error ??
          'Face liveness check did not pass. Please ensure good lighting and retry.',
        rawPayload: {
          livenessPassed: false,
          statusCode: livenessResponse.status,
        },
      };
    }

    // Step 2: When BVN or NIN is present, match the live selfie against official registry photo.
    if (
      input.idNumber &&
      (input.idType === 'bvn' || input.idType === 'nin')
    ) {
      const verifyEndpoint =
        input.idType === 'bvn'
          ? `${baseUrl}/api/v1/kyc/bvn/verify`
          : `${baseUrl}/api/v1/kyc/nin/verify`;
      const verifyBody =
        input.idType === 'bvn'
          ? { bvn: input.idNumber, selfie_image: selfieImage, threshold }
          : { nin: input.idNumber, selfie_image: selfieImage, threshold };

      const verifyResponse = await fetch(verifyEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(verifyBody),
      });

      const verifyPayload =
        (await verifyResponse.json().catch(() => ({}))) as DojahFaceVerifyResponse;
      const selfieVerification = verifyPayload.entity?.selfie_verification;
      const faceMatched =
        verifyResponse.ok && selfieVerification?.match === true;

      if (!faceMatched) {
        return {
          status: 'action_required',
          livenessStatus: 'retry_required',
          actionRequiredReason:
            verifyPayload.error ??
            'Your selfie did not match the photo on your submitted ID. Please retry in good lighting.',
          rawPayload: {
            livenessPassed: true,
            faceMatched: false,
            confidenceValue: selfieVerification?.confidence_value ?? null,
            idType: input.idType,
            statusCode: verifyResponse.status,
          },
        };
      }

      return {
        status: 'approved',
        livenessStatus: 'passed',
        rawPayload: {
          livenessPassed: true,
          faceMatched: true,
          confidenceValue: selfieVerification?.confidence_value ?? null,
          idType: input.idType,
        },
      };
    }

    return {
      status: 'approved',
      livenessStatus: 'passed',
      rawPayload: { livenessPassed: true },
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
