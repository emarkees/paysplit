import { unwrapApiResult } from './api-error';
import type { CustomerUser, MessageResponse } from './auth-api';
import { customerApi } from './client';
import type { components } from './schema';
import { tokenStorage } from './token-storage';

export type UpdateCustomerProfilePayload =
  components['schemas']['UpdateCustomerProfileDto'];
export type ChangePasswordPayload =
  components['schemas']['ChangePasswordDto'];
export type DeleteAccountPayload = components['schemas']['DeleteAccountDto'];

export interface ActiveDeviceSession {
  familyId: string;
  deviceName: string;
  userAgent: string | null;
  ipAddress: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface CloseAccountResponse {
  closed: boolean;
  message: string;
}

const BIOMETRICS_STORAGE_PREFIX = 'paysplit_biometrics_enabled:';

/**
 * Formats a compact user reference badge matching the Figma `Account ID` row.
 */
export function formatCustomerAccountCode(userId?: string): string {
  if (!userId) {
    return 'USER0000000';
  }
  const compact = userId.replace(/-/g, '').slice(0, 7).toUpperCase();
  return `USER${compact}`;
}

/**
 * Reads the per-user device biometric unlock toggle stored in browser storage.
 */
export function getBiometricUnlockEnabled(userId?: string): boolean {
  if (!userId) {
    return false;
  }
  try {
    return localStorage.getItem(`${BIOMETRICS_STORAGE_PREFIX}${userId}`) === 'true';
  } catch {
    return false;
  }
}

/**
 * Saves the per-user device biometric unlock preference in browser storage.
 */
export function setBiometricUnlockEnabled(
  userId: string,
  enabled: boolean,
): void {
  try {
    localStorage.setItem(
      `${BIOMETRICS_STORAGE_PREFIX}${userId}`,
      enabled ? 'true' : 'false',
    );
  } catch {
    // Ignore storage quota errors in restricted browsing contexts.
  }
}

function buildRefreshHeader(): Record<string, string> | undefined {
  const refreshToken = tokenStorage.getCustomerRefreshToken();
  return refreshToken ? { 'x-refresh-token': refreshToken } : undefined;
}

/**
 * Updates customer profile details (`firstName`, `lastName`, phone, expected payday).
 */
export async function updateCustomerDetails(
  body: UpdateCustomerProfilePayload,
): Promise<CustomerUser> {
  const result = await customerApi.PATCH('/api/v1/auth/me', { body });
  return unwrapApiResult<CustomerUser>(
    result,
    'Unable to save profile details right now.',
  );
}

/**
 * Verifies the customer's current password and updates to a new strong password.
 */
export async function changeCustomerPassword(
  body: ChangePasswordPayload,
): Promise<MessageResponse> {
  const result = await customerApi.POST('/api/v1/auth/change-password', {
    body,
    headers: buildRefreshHeader(),
  });
  return unwrapApiResult<MessageResponse>(
    result,
    'Unable to update your password right now.',
  );
}

/**
 * Lists active refresh-token sessions for Device Management.
 */
export async function listActiveDeviceSessions(): Promise<
  ActiveDeviceSession[]
> {
  const result = await customerApi.GET('/api/v1/auth/sessions', {
    headers: buildRefreshHeader(),
  });
  const data = unwrapApiResult<{ sessions: ActiveDeviceSession[] }>(
    result,
    'Unable to load active devices right now.',
  );
  return data.sessions ?? [];
}

/**
 * Revokes a single device session family by ID.
 */
export async function revokeDeviceSession(
  familyId: string,
): Promise<{ revoked: boolean; familyId: string }> {
  const result = await customerApi.DELETE('/api/v1/auth/sessions/{familyId}', {
    params: { path: { familyId } },
  });
  return unwrapApiResult<{ revoked: boolean; familyId: string }>(
    result,
    'Unable to sign out that device.',
  );
}

/**
 * Revokes all active customer sessions across every signed-in device.
 */
export async function logoutAllCustomerDevices(): Promise<MessageResponse> {
  const result = await customerApi.POST('/api/v1/auth/logout-all');
  return unwrapApiResult<MessageResponse>(
    result,
    'Unable to sign out all devices right now.',
  );
}

/**
 * Permanently closes the customer account after verifying password and zero balances.
 */
export async function closeCustomerAccount(
  body: DeleteAccountPayload,
): Promise<CloseAccountResponse> {
  const result = await customerApi.POST('/api/v1/auth/delete-account', {
    body,
  });
  return unwrapApiResult<CloseAccountResponse>(
    result,
    'Unable to close your account right now.',
  );
}
