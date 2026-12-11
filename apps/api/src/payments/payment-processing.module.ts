import { Module } from '@nestjs/common';
import { SplitsModule } from '../splits/splits.module';
import { PaymentWebhookController } from './payment-webhook.controller';
import { SalaryPaymentsService } from './salary-payments.service';
import { TransferReconciliationService } from './transfer-reconciliation.service';

@Module({
  imports: [SplitsModule],
  controllers: [PaymentWebhookController],
  providers: [SalaryPaymentsService, TransferReconciliationService],
  exports: [SalaryPaymentsService, TransferReconciliationService],
})
export class PaymentProcessingModule {}
