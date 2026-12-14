import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { CustomerRequest } from './customer-auth.guard';
import { KycApprovedGuard } from './kyc-approved.guard';

describe('KycApprovedGuard', () => {
  const guard = new KycApprovedGuard();

  const createContext = (user?: CustomerRequest['user']): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }) as CustomerRequest,
      }),
    }) as unknown as ExecutionContext;

  it('blocks unverified email users', () => {
    const ctx = createContext({
      sub: 'user-1',
      email: 'user@example.com',
      tokenType: 'customer',
      emailVerified: false,
      kycStatus: 'not_started',
    });

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('blocks verified-email users whose KYC is not approved', () => {
    const ctx = createContext({
      sub: 'user-1',
      email: 'user@example.com',
      tokenType: 'customer',
      emailVerified: true,
      kycStatus: 'pending_review',
    });

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('allows users with verified email and approved KYC', () => {
    const ctx = createContext({
      sub: 'user-1',
      email: 'user@example.com',
      tokenType: 'customer',
      emailVerified: true,
      kycStatus: 'approved',
    });

    expect(guard.canActivate(ctx)).toBe(true);
  });
});
