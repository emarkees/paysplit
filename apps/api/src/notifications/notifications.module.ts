import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsoleEmailAdapter } from './console-email.adapter';
import { EMAIL_PROVIDER } from './email.port';
import { GmailEmailAdapter } from './gmail-email.adapter';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { ResendEmailAdapter } from './resend-email.adapter';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    ConsoleEmailAdapter,
    GmailEmailAdapter,
    ResendEmailAdapter,
    {
      provide: EMAIL_PROVIDER,
      inject: [
        ConfigService,
        ConsoleEmailAdapter,
        GmailEmailAdapter,
        ResendEmailAdapter,
      ],
      useFactory: (
        configService: ConfigService,
        consoleAdapter: ConsoleEmailAdapter,
        gmailAdapter: GmailEmailAdapter,
        resendAdapter: ResendEmailAdapter,
      ) => {
        const provider = configService.get<string>('EMAIL_PROVIDER', 'console');
        if (provider === 'gmail') {
          return gmailAdapter;
        }
        if (provider === 'resend') {
          return resendAdapter;
        }
        return consoleAdapter;
      },
    },
    NotificationsService,
  ],
  exports: [EMAIL_PROVIDER, NotificationsService],
})
export class NotificationsModule {}
