import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { Request } from 'express';
import { DatabaseService } from '../../db/database.service';
import { users } from '../../db/schema';
import { AuthenticatedCustomer } from './auth-context.types';

export interface CustomerRequest extends Request {
  user?: AuthenticatedCustomer;
  requestId?: string;
}

/**
 * Verifies customer access tokens using the customer-only signing secret and
 * synchronizes authoritative verification/KYC eligibility from PostgreSQL when available.
 */
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Optional() private readonly databaseService?: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<CustomerRequest>();
    const token = this.extractBearerToken(req);
    if (!token) {
      throw new UnauthorizedException({
        code: 'AUTH_TOKEN_MISSING',
        message: 'Authentication token is required.',
      });
    }

    try {
      const payload = await this.jwtService.verifyAsync<AuthenticatedCustomer>(
        token,
        {
          secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        },
      );

      if (payload.tokenType !== 'customer' || !payload.sub) {
        throw new UnauthorizedException({
          code: 'INVALID_CUSTOMER_TOKEN',
          message: 'A valid customer access token is required.',
        });
      }

      if (this.databaseService) {
        const [user] = await this.databaseService.db
          .select({
            id: users.id,
            email: users.email,
            emailVerifiedAt: users.emailVerifiedAt,
            kycStatus: users.kycStatus,
          })
          .from(users)
          .where(eq(users.id, payload.sub))
          .limit(1);

        if (!user) {
          throw new UnauthorizedException({
            code: 'USER_NOT_FOUND',
            message: 'Authenticated customer account no longer exists.',
          });
        }

        req.user = {
          sub: user.id,
          email: user.email,
          tokenType: 'customer',
          emailVerified: user.emailVerifiedAt !== null,
          kycStatus: user.kycStatus,
        };
      } else {
        req.user = payload;
      }

      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException({
        code: 'INVALID_OR_EXPIRED_TOKEN',
        message: 'Authentication token is invalid or expired.',
      });
    }
  }

  private extractBearerToken(req: Request): string | undefined {
    const authHeader = req.header('authorization');
    if (!authHeader) {
      return undefined;
    }
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return undefined;
    }
    return token;
  }
}
