import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import {
  EmailProvider,
  SendEmailInput,
  SendEmailResult,
} from './email.port';

/**
 * Sends transactional emails (6-digit OTP verification codes, password resets,
 * and account alerts) through Google Mail SMTP using a Gmail App Password.
 */
@Injectable()
export class GmailEmailAdapter implements EmailProvider {
  private transporter: Transporter | null = null;
  private cachedAuthKey: string | null = null;

  constructor(private readonly configService: ConfigService) {}

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const gmailUser = this.configService.get<string>('GMAIL_USER')?.trim();
    const rawPassword = this.configService
      .get<string>('GMAIL_APP_PASSWORD')
      ?.trim();

    if (!gmailUser || !rawPassword) {
      throw new Error(
        'GMAIL_USER and GMAIL_APP_PASSWORD must be configured when EMAIL_PROVIDER=gmail.',
      );
    }

    // Google displays 16-character App Passwords in groups of 4 separated by spaces.
    const appPassword = rawPassword.replace(/\s+/g, '');
    const authKey = `${gmailUser}:${appPassword}`;

    if (!this.transporter || this.cachedAuthKey !== authKey) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: appPassword,
        },
      });
      this.cachedAuthKey = authKey;
    }

    const configuredFrom = this.configService.get<string>('EMAIL_FROM')?.trim();
    const from =
      configuredFrom && !configuredFrom.includes('.local')
        ? configuredFrom
        : `PaySplit <${gmailUser}>`;

    const info = await this.transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    return {
      provider: 'gmail',
      messageId: info.messageId || `gmail-${Date.now()}`,
    };
  }
}
