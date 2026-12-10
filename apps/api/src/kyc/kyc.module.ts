import { Module } from '@nestjs/common';
import { DojahNigeriaAdapter } from './adapters/dojah-nigeria.adapter';
import { SandboxInternationalAdapter } from './adapters/sandbox-international.adapter';
import { SandboxNigeriaAdapter } from './adapters/sandbox-nigeria.adapter';
import { KycWebhookController } from './kyc-webhook.controller';
import { KycController } from './kyc.controller';
import { KycService } from './kyc.service';
import { VerificationRegionRouter } from './verification-region.router';

@Module({
  controllers: [KycController, KycWebhookController],
  providers: [
    SandboxNigeriaAdapter,
    SandboxInternationalAdapter,
    DojahNigeriaAdapter,
    VerificationRegionRouter,
    KycService,
  ],
  exports: [KycService, VerificationRegionRouter],
})
export class KycModule {}
