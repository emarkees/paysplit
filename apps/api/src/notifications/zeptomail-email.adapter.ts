import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmailProvider,
  SendEmailInput,
  SendEmailResult,
} from './email.port';

interface ZeptoMailApiResponse {
  request_id?: string;
  data?: Array<{ message?: string }>;
  message?: string;
  error?: {
    message?: string;
    details?: Array<{ message?: string }>;
  };
}

/**
 * Parses `"Display Name <email@domain.com>"` or `"email@domain.com"`
 * into ZeptoMail's `{ address, name }` sender object.
 */
export function parseZeptoSender(rawFrom: string): {
  address: string;
  name?: string;
} {
  const trimmed = rawFrom.trim();
  const match = trimmed.match(/^(.*?)\s*<([^<>]+)>$/);
  if (match?.[2]) {
    const name = (match[1] ?? '').trim().replace(/^["']|["']$/g, '');
    return {
      address: match[2].trim(),
      ...(name ? { name } : {}),
    };
  }
  return { address: trimmed };
}

/**
 * Transactional email adapter using Zoho ZeptoMail's HTTPS REST API (`/v1.1/email`),
 * compatible with Render Free tier (port 443 HTTPS instead of blocked SMTP 465/587).
 */
@Injectable()
export class ZeptoMailEmailAdapter implements EmailProvider {
  constructor(private readonly configService: ConfigService) {}

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const rawToken = this.configService.get<string>('ZEPTOMAIL_TOKEN');
    if (!rawToken) {
      throw new Error(
        'ZEPTOMAIL_TOKEN must be configured when EMAIL_PROVIDER=zeptomail.',
      );
    }

    const token = rawToken.replace(/^Zoho-enczapikey\s+/i, '').trim();
    const apiUrl = this.configService.getOrThrow<string>('ZEPTOMAIL_API_URL');
    const rawFrom = this.configService.getOrThrow<string>('EMAIL_FROM');

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Zoho-enczapikey ${token}`,
      },
      body: JSON.stringify({
        from: parseZeptoSender(rawFrom),
        to: [{ email_address: { address: input.to } }],
        subject: input.subject,
        htmlbody: input.html,
        textbody: input.text,
        ...(input.idempotencyKey
          ? { client_reference: input.idempotencyKey }
          : {}),
      }),
    });

    const data = (await response.json().catch(() => ({}))) as ZeptoMailApiResponse;
    if (!response.ok) {
      const detailMessage =
        data.error?.details?.[0]?.message ??
        data.error?.message ??
        data.message ??
        'unknown error';
      throw new Error(
        `ZeptoMail email delivery failed (${response.status}): ${detailMessage}`,
      );
    }

    return {
      provider: 'zeptomail',
      messageId:
        data.request_id ?? data.data?.[0]?.message ?? `zepto_${Date.now()}`,
    };
  }
}
