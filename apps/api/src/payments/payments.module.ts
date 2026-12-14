import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaystackPaymentAdapter } from './adapters/paystack.adapter';
import { SandboxPaymentAdapter } from './adapters/sandbox-payment.adapter';
import { PAYMENT_PROVIDER } from './ports/payment-provider.port';

@Global()
@Module({
  providers: [
    SandboxPaymentAdapter,
    PaystackPaymentAdapter,
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService, SandboxPaymentAdapter, PaystackPaymentAdapter],
      useFactory: (
        configService: ConfigService,
        sandboxAdapter: SandboxPaymentAdapter,
        paystackAdapter: PaystackPaymentAdapter,
      ) => {
        const provider = configService.get<string>(
          'PAYMENT_PROVIDER',
          'sandbox',
        );
        return provider === 'paystack' ? paystackAdapter : sandboxAdapter;
      },
    },
  ],
  exports: [PAYMENT_PROVIDER, SandboxPaymentAdapter, PaystackPaymentAdapter],
})
export class PaymentsModule {}
