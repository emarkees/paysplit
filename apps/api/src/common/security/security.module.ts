import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AUDIT_LOGGER, StructuredAuditLogger } from '../audit/audit.port';
import { AdminAuthGuard } from '../guards/admin-auth.guard';
import { CustomerAuthGuard } from '../guards/customer-auth.guard';
import { KycApprovedGuard } from '../guards/kyc-approved.guard';
import { EncryptionService } from './encryption.service';
import { PasswordService } from './password.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [
    EncryptionService,
    PasswordService,
    CustomerAuthGuard,
    KycApprovedGuard,
    AdminAuthGuard,
    StructuredAuditLogger,
    {
      provide: AUDIT_LOGGER,
      useExisting: StructuredAuditLogger,
    },
  ],
  exports: [
    JwtModule,
    EncryptionService,
    PasswordService,
    CustomerAuthGuard,
    KycApprovedGuard,
    AdminAuthGuard,
    AUDIT_LOGGER,
  ],
})
export class SecurityModule {}
