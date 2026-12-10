import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AdminAuthGuard } from './admin-auth.guard';
import { CustomerAuthGuard } from './customer-auth.guard';

describe('CustomerAuthGuard & AdminAuthGuard isolation', () => {
  const jwtService = new JwtService();
  const customerSecret = 'customer-secret-at-least-32-characters-long';
  const adminSecret = 'admin-secret-at-least-32-characters-long-too';

  const configService = {
    getOrThrow: (key: string) => {
      if (key === 'JWT_ACCESS_SECRET') return customerSecret;
      if (key === 'ADMIN_JWT_ACCESS_SECRET') return adminSecret;
      throw new Error(`Unexpected key ${key}`);
    },
  } as unknown as ConfigService;

  const customerGuard = new CustomerAuthGuard(jwtService, configService);
  const adminGuard = new AdminAuthGuard(jwtService, configService);

  const mockContext = (authHeader?: string) => {
    const req: Record<string, unknown> = {
      header: (name: string) =>
        name.toLowerCase() === 'authorization' ? authHeader : undefined,
    };
    return {
      req,
      ctx: {
        switchToHttp: () => ({ getRequest: () => req }),
      } as unknown as ExecutionContext,
    };
  };

  it('rejects customer tokens on admin endpoints and admin tokens on customer endpoints', async () => {
    const customerToken = await jwtService.signAsync(
      {
        sub: 'cust-1',
        email: 'user@example.com',
        tokenType: 'customer',
        emailVerified: true,
        kycStatus: 'approved',
      },
      { secret: customerSecret },
    );

    const adminToken = await jwtService.signAsync(
      {
        sub: 'adm-1',
        email: 'admin@example.com',
        tokenType: 'admin',
        role: 'admin',
      },
      { secret: adminSecret },
    );

    const cCtx = mockContext(`Bearer ${customerToken}`);
    await expect(customerGuard.canActivate(cCtx.ctx)).resolves.toBe(true);
    await expect(adminGuard.canActivate(cCtx.ctx)).rejects.toThrow(
      UnauthorizedException,
    );

    const aCtx = mockContext(`Bearer ${adminToken}`);
    await expect(adminGuard.canActivate(aCtx.ctx)).resolves.toBe(true);
    await expect(customerGuard.canActivate(aCtx.ctx)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
