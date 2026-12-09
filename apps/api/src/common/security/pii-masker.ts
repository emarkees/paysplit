/**
 * Redaction paths passed to Pino so secrets and sensitive customer identifiers
 * never appear in structured application logs (PRD FR-26, Scope §6).
 */
export const LOG_REDACTION_PATHS: string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'req.headers["x-paystack-signature"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.confirmPassword',
  '*.passwordHash',
  '*.currentPassword',
  '*.newPassword',
  '*.bvn',
  '*.nin',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.apiKey',
  '*.accountNumber',
];

function maskKeepTail(value: string, visibleTail = 4): string {
  const trimmed = value.trim();
  if (trimmed.length <= visibleTail) {
    return '*'.repeat(trimmed.length);
  }
  return `${'*'.repeat(trimmed.length - visibleTail)}${trimmed.slice(-visibleTail)}`;
}

export function maskAccountNumber(accountNumber: string): string {
  return maskKeepTail(accountNumber, 4);
}

export function maskGovernmentId(identifier: string): string {
  return maskKeepTail(identifier, 4);
}

export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 1) {
    return trimmed.length > 0 ? '***' : '';
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  return `${local[0]}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.length <= 6) {
    return maskKeepTail(trimmed, 2);
  }
  return `${trimmed.slice(0, 4)}${'*'.repeat(trimmed.length - 8)}${trimmed.slice(-4)}`;
}
