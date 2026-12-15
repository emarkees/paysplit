import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsoleEmailAdapter } from './console-email.adapter';
import { EMAIL_PROVIDER } from './email.port';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { ResendEmailAdapter } from './resend-email.adapter';
import { ZeptoMailEmailAdapter } from './zeptomail-email.adapter';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    ConsoleEmailAdapter,
    ResendEmailAdapter,
    ZeptoMailEmailAdapter,
    {
      provide: EMAIL_PROVIDER,
      inject: [
        ConfigService,
        ConsoleEmailAdapter,
        ResendEmailAdapter,
        ZeptoMailEmailAdapter,
      ],
      useFactory: (
        configService: ConfigService,
        consoleAdapter: ConsoleEmailAdapter,
        resendAdapter: ResendEmailAdapter,
        zeptoMailAdapter: ZeptoMailEmailAdapter,
      ) => {
        const provider = configService.get<string>('EMAIL_PROVIDER', 'console');
        if (provider === 'resend') {
          return resendAdapter;
        }
        if (provider === 'zeptomail') {
          return zeptoMailAdapter;
        }
        return consoleAdapter;
      },
    },
    NotificationsService,
  ],
  exports: [EMAIL_PROVIDER, NotificationsService],
})
export class NotificationsModule {}
