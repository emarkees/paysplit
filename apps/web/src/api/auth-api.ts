import { toApiClientError } from './api-error';
import { customerApi } from './client';
import type { components } from './schema';

export type RegisterPayload = components['schemas']['RegisterDto'];
export type LoginPayload = components['schemas']['LoginDto'];
export type VerifyEmailPayload = components['schemas']['VerifyEmailDto'];
export type ResendVerificationPayload =
  components['schemas']['ResendVerificationDto'];
export type ForgotPasswordPayload = components['schemas']['ForgotPasswordDto'];
export type ResetPasswordPayload = components['schemas']['ResetPasswordDto'];
export type SetupProfilePayload = components['schemas']['SetupProfileDto'];

export type OnboardingStep =
  | 'verify_email'
  | 'profile_setup'
  | 'kyc_verification'
  | 'completed';

export type KycStatus =
  | 'not_started'
  | 'pending'
  | 'in_review'
  | 'approved'
  | 'rejected';

export interface CustomerUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  countryCode: string | null;
  phoneNumber: string | null;
  expectedSalaryDay: number | null;
  kycStatus: KycStatus;
  onboardingStep?: OnboardingStep;
  createdAt?: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: CustomerUser;
}

export interface RefreshSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface RegisterResponse {
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    emailVerified: boolean;
    kycStatus: KycStatus;
  };
  message: string;
}

export interface MessageResponse {
  message: string;
}

export interface VerifyEmailResponse {
  verified: boolean;
  message: string;
}

interface OpenApiResult {
  data?: unknown;
  error?: unknown;
  response: Response;
}

/**
 * Unwraps an `openapi-fetch` response and converts any backend error payload
 * into a structured `ApiClientError` with HTTP status and machine error code.
 */
function unwrapApiResult<T>(
  result: OpenApiResult,
  fallbackMessage: string,
): T {
  if (result.error !== undefined) {
    throw toApiClientError(result.error, fallbackMessage, result.response.status);
  }
  return result.data as T;
}

/**
 * Registers a new PaySplit customer account and triggers the verification email.
 */
export async function registerCustomer(
  body: RegisterPayload,
): Promise<RegisterResponse> {
  const result = await customerApi.POST('/api/v1/auth/register', { body });
  return unwrapApiResult<RegisterResponse>(
    result,
    'Unable to create your account right now.',
  );
}

/**
 * Signs in a verified customer using email and password.
 */
export async function loginCustomer(
  body: LoginPayload,
): Promise<AuthSessionResponse> {
  const result = await customerApi.POST('/api/v1/auth/login', { body });
  return unwrapApiResult<AuthSessionResponse>(
    result,
    'Invalid email address or password.',
  );
}

/**
 * Exchanges a valid customer refresh token for a rotated access/refresh token pair.
 */
export async function refreshCustomerSession(
  refreshToken: string,
): Promise<RefreshSessionResponse> {
  const result = await customerApi.POST('/api/v1/auth/refresh', {
    body: { refreshToken },
  });
  return unwrapApiResult<RefreshSessionResponse>(
    result,
    'Your session expired. Please log in again.',
  );
}

/**
 * Revokes the current customer refresh token family on the server.
 */
export async function logoutCustomer(refreshToken: string): Promise<void> {
  await customerApi.POST('/api/v1/auth/logout', {
    body: { refreshToken },
  });
}

/**
 * Requests a password reset link for a registered customer email.
 */
export async function requestPasswordReset(
  body: ForgotPasswordPayload,
): Promise<MessageResponse> {
  const result = await customerApi.POST('/api/v1/auth/forgot-password', {
    body,
  });
  return unwrapApiResult<MessageResponse>(
    result,
    'Could not send password reset instructions.',
  );
}

/**
 * Completes password reset using the single-use email token and a new strong password.
 */
export async function resetCustomerPassword(
  body: ResetPasswordPayload,
): Promise<MessageResponse> {
  const result = await customerApi.POST('/api/v1/auth/reset-password', {
    body,
  });
  return unwrapApiResult<MessageResponse>(
    result,
    'Unable to reset your password with that link or token.',
  );
}

/**
 * Verifies a customer's email address using the single-use verification token.
 */
export async function verifyCustomerEmail(
  body: VerifyEmailPayload,
): Promise<VerifyEmailResponse> {
  const result = await customerApi.POST('/api/v1/auth/verify-email', { body });
  return unwrapApiResult<VerifyEmailResponse>(
    result,
    'Verification link or token is invalid or has expired.',
  );
}

/**
 * Resends the email verification link if the account exists and is still unverified.
 */
export async function resendVerificationEmail(
  body: ResendVerificationPayload,
): Promise<MessageResponse> {
  const result = await customerApi.POST('/api/v1/auth/resend-verification', {
    body,
  });
  return unwrapApiResult<MessageResponse>(
    result,
    'Unable to resend verification email right now.',
  );
}

/**
 * Fetches the authenticated customer's profile and current onboarding step.
 */
export async function fetchCurrentCustomer(): Promise<CustomerUser> {
  const result = await customerApi.GET('/api/v1/auth/me');
  return unwrapApiResult<CustomerUser>(result, 'Unable to load your profile.');
}

/**
 * Saves the customer's country and phone number (onboarding step `profile_setup`).
 */
export async function updateCustomerProfile(
  body: SetupProfilePayload,
): Promise<CustomerUser> {
  const result = await customerApi.PATCH('/api/v1/auth/profile', { body });
  return unwrapApiResult<CustomerUser>(
    result,
    'Unable to update your profile details.',
  );
}
