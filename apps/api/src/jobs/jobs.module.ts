import { Module } from '@nestjs/common';
import { PaymentProcessingModule } from '../payments/payment-processing.module';
import { JobsService } from './jobs.service';

@Module({
  imports: [PaymentProcessingModule],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
