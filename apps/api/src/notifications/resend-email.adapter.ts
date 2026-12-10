import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmailProvider,
  SendEmailInput,
  SendEmailResult,
} from './email.port';

interface ResendApiResponse {
  id?: string;
  message?: string;
}

@Injectable()
export class ResendEmailAdapter implements EmailProvider {
  constructor(private readonly configService: ConfigService) {}

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    if (!apiKey) {
      throw new Error(
        'RESEND_API_KEY must be configured when EMAIL_PROVIDER=resend.',
      );
    }

    const from = this.configService.getOrThrow<string>('EMAIL_FROM');
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    if (input.idempotencyKey) {
      headers['Idempotency-Key'] = input.idempotencyKey;
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    const data = (await response.json()) as ResendApiResponse;
    if (!response.ok || !data.id) {
      throw new Error(
        `Resend email delivery failed (${response.status}): ${data.message ?? 'unknown error'}`,
      );
    }

    return { provider: 'resend', messageId: data.id };
  }
}
