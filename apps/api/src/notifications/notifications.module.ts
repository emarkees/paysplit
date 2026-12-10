import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsoleEmailAdapter } from './console-email.adapter';
import { EMAIL_PROVIDER } from './email.port';
import { ResendEmailAdapter } from './resend-email.adapter';

@Global()
@Module({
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
  ],
  exports: [EMAIL_PROVIDER],
})
export class NotificationsModule {}
