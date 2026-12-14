/**
 * Represents a structured error returned by the PaySplit API.
 * Preserves the machine-readable `code` (for example `EMAIL_VERIFICATION_REQUIRED`)
 * alongside a user-friendly message so UI screens can react accurately.
 */
export class ApiClientError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly details?: unknown;

  constructor(
    message: string,
    options: { code?: string; status?: number; details?: unknown } = {},
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.code = options.code ?? 'REQUEST_FAILED';
    this.status = options.status;
    this.details = options.details;
  }
}

interface NestErrorEnvelope {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
  code?: unknown;
  message?: unknown;
}

/**
 * Extracts a clean `ApiClientError` from an `openapi-fetch` error payload or runtime exception.
 */
export function toApiClientError(
  rawError: unknown,
  fallbackMessage = 'Something went wrong. Please try again.',
  status?: number,
): ApiClientError {
  if (rawError instanceof ApiClientError) {
    return rawError;
  }

  if (typeof rawError === 'object' && rawError !== null) {
    const body = rawError as NestErrorEnvelope;
    const nested = body.error;

    const code =
      typeof nested?.code === 'string'
        ? nested.code
        : typeof body.code === 'string'
          ? body.code
          : 'REQUEST_FAILED';

    const message = extractReadableMessage(
      nested?.message ?? body.message,
      nested?.details,
      fallbackMessage,
    );

    return new ApiClientError(message, {
      code,
      status,
      details: nested?.details,
    });
  }

  if (rawError instanceof Error) {
    return new ApiClientError(rawError.message || fallbackMessage, { status });
  }

  return new ApiClientError(fallbackMessage, { status });
}

function extractReadableMessage(
  rawMessage: unknown,
  details: unknown,
  fallbackMessage: string,
): string {
  if (typeof rawMessage === 'string' && rawMessage.trim().length > 0) {
    // Prefer the first validation field message if top-level says only "Validation failed."
    if (
      rawMessage === 'Validation failed.' &&
      Array.isArray(details) &&
      details.length > 0
    ) {
      const firstDetail = details[0] as { message?: unknown };
      if (typeof firstDetail?.message === 'string') {
        return firstDetail.message;
      }
    }
    return rawMessage;
  }

  if (Array.isArray(rawMessage) && typeof rawMessage[0] === 'string') {
    return rawMessage[0];
  }

  return fallbackMessage;
}

export interface OpenApiResult {
  data?: unknown;
  error?: unknown;
  response: Response;
}

/**
 * Shared helper for `openapi-fetch` responses. Throws a structured `ApiClientError`
 * when the backend returned a non-2xx response payload.
 */
export function unwrapApiResult<T>(
  result: OpenApiResult,
  fallbackMessage: string,
): T {
  if (result.error !== undefined) {
    throw toApiClientError(result.error, fallbackMessage, result.response.status);
  }
  return result.data as T;
}
