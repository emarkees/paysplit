import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { AuthenticatedAdmin } from './auth-context.types';

export interface AdminRequest extends Request {
  admin?: AuthenticatedAdmin;
  requestId?: string;
}

/**
 * Isolates administrative routes (PRD FR-29) behind a separate JWT signing secret
 * and token type so customer credentials can never access admin functionality.
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminRequest>();
    const authHeader = req.header('authorization');
    const [scheme, token] = authHeader?.split(' ') ?? [];
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException({
        code: 'ADMIN_TOKEN_MISSING',
        message: 'Administrator authentication is required.',
      });
    }

    try {
      const payload = await this.jwtService.verifyAsync<AuthenticatedAdmin>(
        token,
        {
          secret: this.configService.getOrThrow<string>(
            'ADMIN_JWT_ACCESS_SECRET',
          ),
        },
      );

      if (payload.tokenType !== 'admin' || !payload.sub) {
        throw new UnauthorizedException({
          code: 'INVALID_ADMIN_TOKEN',
          message: 'A valid administrator access token is required.',
        });
      }

      req.admin = payload;
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException({
        code: 'ADMIN_TOKEN_INVALID',
        message: 'Administrator token is invalid or expired.',
      });
    }
  }
}
