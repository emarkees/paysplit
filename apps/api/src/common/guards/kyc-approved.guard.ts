import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { CustomerRequest } from './customer-auth.guard';

/**
 * Enforces PRD FR-06 backend eligibility gating: verified-email users may configure
 * drafts, but restricted financial actions require verified email AND approved KYC.
 */
@Injectable()
export class KycApprovedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<CustomerRequest>();
    const user = req.user;

    if (!user) {
      throw new ForbiddenException({
        code: 'AUTH_CONTEXT_REQUIRED',
        message: 'Authenticated customer context is required.',
      });
    }

    if (!user.emailVerified) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email address before performing this action.',
      });
    }

    if (user.kycStatus !== 'approved') {
      throw new ForbiddenException({
        code: 'KYC_APPROVAL_REQUIRED',
        message:
          'Complete and receive approval for identity verification (KYC) to unlock this financial action.',
        kycStatus: user.kycStatus,
      });
    }

    return true;
  }
}
