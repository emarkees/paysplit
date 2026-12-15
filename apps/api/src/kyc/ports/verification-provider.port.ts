import { KycStatus } from '../../common/guards/auth-context.types';

export type KycRegion = 'nigeria' | 'international';
export type KycIdType =
  | 'bvn'
  | 'nin'
  | 'passport'
  | 'national_id'
  | 'drivers_license'
  | 'other';

export type LivenessStatus =
  | 'not_started'
  | 'pending'
  | 'passed'
  | 'failed'
  | 'retry_required';

export interface StartKycInput {
  userId: string;
  region: KycRegion;
  countryCode: string;
  idType: KycIdType;
  idNumber: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  legalName?: string;
  dateOfBirth?: string;
  residentialAddress?: string;
}

export interface StartKycResult {
  provider: string;
  providerReference: string;
  status: KycStatus;
  livenessStatus: LivenessStatus;
  challengeRequired: boolean;
  challengeMessage?: string;
  actionRequiredReason?: string;
  rawPayload: Record<string, unknown>;
}

export interface VerifyChallengeInput {
  providerReference: string;
  code: string;
}

export interface SubmitLivenessInput {
  providerReference: string;
  captureToken: string;
  idType?: KycIdType;
  idNumber?: string;
}

export interface LivenessResult {
  status: KycStatus;
  livenessStatus: LivenessStatus;
  actionRequiredReason?: string;
  rawPayload: Record<string, unknown>;
}

export interface ProviderStatusResult {
  status: KycStatus;
  livenessStatus: LivenessStatus;
  actionRequiredReason?: string;
  rawPayload: Record<string, unknown>;
}

export interface NormalizedKycWebhookEvent {
  eventId: string;
  eventType: string;
  providerReference: string;
  status: KycStatus;
  livenessStatus?: LivenessStatus;
  actionRequiredReason?: string;
  rawPayload: Record<string, unknown>;
}

/**
 * Provider-agnostic KYC & liveness interface (Scope Appendix B).
 * Core KYC logic never imports vendor SDKs directly.
 */
export interface VerificationProvider {
  readonly providerName: string;
  startKyc(input: StartKycInput): Promise<StartKycResult>;
  verifyChallenge(input: VerifyChallengeInput): Promise<StartKycResult>;
  submitLiveness(input: SubmitLivenessInput): Promise<LivenessResult>;
  getStatus(providerReference: string): Promise<ProviderStatusResult>;
  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): boolean;
  parseWebhook(
    payload: Record<string, unknown>,
  ): NormalizedKycWebhookEvent | null;
}
