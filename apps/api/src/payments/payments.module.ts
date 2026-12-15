import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HePaidPaymentAdapter } from './adapters/hepaid.adapter';
import { PaystackPaymentAdapter } from './adapters/paystack.adapter';
import { SandboxPaymentAdapter } from './adapters/sandbox-payment.adapter';
import { PAYMENT_PROVIDER } from './ports/payment-provider.port';

@Global()
@Module({
  providers: [
    SandboxPaymentAdapter,
    PaystackPaymentAdapter,
    HePaidPaymentAdapter,
    {
      provide: PAYMENT_PROVIDER,
      inject: [
        ConfigService,
        SandboxPaymentAdapter,
        PaystackPaymentAdapter,
        HePaidPaymentAdapter,
      ],
      useFactory: (
        configService: ConfigService,
        sandboxAdapter: SandboxPaymentAdapter,
        paystackAdapter: PaystackPaymentAdapter,
        hepaidAdapter: HePaidPaymentAdapter,
      ) => {
        const provider = configService.get<string>(
          'PAYMENT_PROVIDER',
          'sandbox',
        );
        if (provider === 'hepaid') {
          return hepaidAdapter;
        }
        if (provider === 'paystack') {
          return paystackAdapter;
        }
        return sandboxAdapter;
      },
    },
  ],
  exports: [
    PAYMENT_PROVIDER,
    SandboxPaymentAdapter,
    PaystackPaymentAdapter,
    HePaidPaymentAdapter,
  ],
})
export class PaymentsModule {}
