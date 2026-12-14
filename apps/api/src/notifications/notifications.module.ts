import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsoleEmailAdapter } from './console-email.adapter';
import { EMAIL_PROVIDER } from './email.port';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { ResendEmailAdapter } from './resend-email.adapter';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    ConsoleEmailAdapter,
    ResendEmailAdapter,
    {
      provide: EMAIL_PROVIDER,
      inject: [ConfigService, ConsoleEmailAdapter, ResendEmailAdapter],
      useFactory: (
        configService: ConfigService,
        consoleAdapter: ConsoleEmailAdapter,
        resendAdapter: ResendEmailAdapter,
      ) => {
        const provider = configService.get<string>('EMAIL_PROVIDER', 'console');
        return provider === 'resend' ? resendAdapter : consoleAdapter;
      },
    },
    NotificationsService,
  ],
  exports: [EMAIL_PROVIDER, NotificationsService],
})
export class NotificationsModule {}
