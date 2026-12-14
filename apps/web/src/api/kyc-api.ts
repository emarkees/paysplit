import { unwrapApiResult } from './api-error';
import { customerApi } from './client';
import type { KycStatus } from './auth-api';
import type { components } from './schema';

export type SubmitKycIdentityPayload =
  components['schemas']['SubmitKycIdentityDto'];
export type VerifyKycCodePayload = components['schemas']['VerifyKycCodeDto'];
export type SubmitLivenessPayload = components['schemas']['SubmitLivenessDto'];

export type KycIdType = SubmitKycIdentityPayload['idType'];

export interface KycRequirementsResponse {
  countryCode: string | null;
  region: 'nigeria' | 'international';
  selectionMode: 'single_choice';
  allowedIdTypes: KycIdType[];
  livenessRequired: boolean;
}

export interface KycVerificationSummary {
  id: string;
  region: 'nigeria' | 'international';
  provider: string;
  idType: KycIdType;
  maskedIdentifier: string;
  status: string;
  livenessStatus: string;
  actionRequiredReason: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
}

export interface KycStatusResponse {
  kycStatus: KycStatus;
  profileCompleted: boolean;
  emailVerified: boolean;
  financialActionsUnlocked: boolean;
  latestVerification: KycVerificationSummary | null;
  nextStep: string;
}

export interface StartKycResponse {
  verification: KycVerificationSummary;
  challengeRequired: boolean;
  challengeMessage: string | null;
}

export interface VerifyKycCodeResponse {
  verificationId: string;
  status: string;
  livenessStatus: string;
  nextStep: string;
}

export interface SubmitLivenessResponse {
  verificationId: string;
  kycStatus: KycStatus;
  livenessStatus: string;
  financialActionsUnlocked: boolean;
  actionRequiredReason: string | null;
}

/**
 * Fetches regional KYC field requirements based on the user's saved country.
 */
export async function fetchKycRequirements(): Promise<KycRequirementsResponse> {
  const result = await customerApi.GET('/api/v1/kyc/requirements');
  return unwrapApiResult<KycRequirementsResponse>(
    result,
    'Unable to load KYC requirements for your country.',
  );
}

/**
 * Fetches the authoritative customer KYC and liveness status.
 */
export async function fetchKycStatus(): Promise<KycStatusResponse> {
  const result = await customerApi.GET('/api/v1/kyc/status');
  return unwrapApiResult<KycStatusResponse>(
    result,
    'Unable to fetch your verification status.',
  );
}

/**
 * Submits identity verification details (BVN/NIN for Nigeria, or document + KYC fields for international).
 */
export async function submitKycIdentity(
  body: SubmitKycIdentityPayload,
): Promise<StartKycResponse> {
  const result = await customerApi.POST('/api/v1/kyc/verify-identity', {
    body,
  });
  return unwrapApiResult<StartKycResponse>(
    result,
    'Unable to verify your identity details.',
  );
}

/**
 * Submits a provider verification OTP when `challengeRequired` was returned.
 */
export async function verifyKycCode(
  body: VerifyKycCodePayload,
): Promise<VerifyKycCodeResponse> {
  const result = await customerApi.POST('/api/v1/kyc/verify-code', { body });
  return unwrapApiResult<VerifyKycCodeResponse>(
    result,
    'Verification code could not be confirmed.',
  );
}

/**
 * Completes the biometric liveness stage for the active verification record.
 */
export async function submitKycLiveness(
  body: SubmitLivenessPayload,
): Promise<SubmitLivenessResponse> {
  const result = await customerApi.POST('/api/v1/kyc/liveness', { body });
  return unwrapApiResult<SubmitLivenessResponse>(
    result,
    'Unable to complete biometric liveness verification.',
  );
}
