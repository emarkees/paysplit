import { Module } from '@nestjs/common';
import { PaymentProcessingModule } from '../payments/payment-processing.module';
import { AdminDashboardController } from './admin.controller';
import { AdminDashboardService } from './admin.service';

@Module({
  imports: [PaymentProcessingModule],
  controllers: [AdminDashboardController],
  providers: [AdminDashboardService],
})
export class AdminDashboardModule {}
