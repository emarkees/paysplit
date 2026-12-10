import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { maskEmail } from '../common/security/pii-masker';
import {
  EmailProvider,
  SendEmailInput,
  SendEmailResult,
} from './email.port';

/**
 * Safe local/test email adapter that records masked delivery logs without
 * sending real emails or exposing secrets/tokens in production logs.
 */
@Injectable()
export class ConsoleEmailAdapter implements EmailProvider {
  constructor(
    @Inject(PinoLogger) private readonly logger: PinoLogger,
    private readonly configService: ConfigService,
  ) {
    this.logger.setContext(ConsoleEmailAdapter.name);
  }

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const messageId = `console-${randomUUID()}`;
    const isTest = this.configService.get<string>('NODE_ENV') === 'test';
    if (!isTest) {
      this.logger.info(
        {
          provider: 'console',
          messageId,
          to: maskEmail(input.to),
          subject: input.subject,
          idempotencyKey: input.idempotencyKey ?? null,
        },
        'Transactional email dispatched via console sandbox adapter',
      );
    }

    return { provider: 'console', messageId };
  }
}
