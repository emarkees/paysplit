import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { AuthenticatedAdmin } from '../common/guards/auth-context.types';
import { PasswordService } from '../common/security/password.service';
import { generateOpaqueToken, sha256Hex } from '../common/security/token.utils';
import { DatabaseService } from '../db/database.service';
import {
  adminPasswordResetTokens,
  adminRefreshTokens,
  adminUsers,
} from '../db/schema';
import { EMAIL_PROVIDER, EmailProvider } from '../notifications/email.port';
import {
  AdminForgotPasswordDto,
  AdminLoginDto,
  AdminRefreshDto,
  AdminResetPasswordDto,
  ChangeAdminPasswordDto,
  UpdateAdminProfileDto,
} from './dto/admin-auth.dto';

const ADMIN_PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const ADMIN_REFRESH_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly passwordService: PasswordService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  async login(dto: AdminLoginDto, meta: RequestMetadata) {
    const [admin] = await this.databaseService.db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.email, dto.email))
      .limit(1);

    if (
      !admin ||
      !(await this.passwordService.verify(admin.passwordHash, dto.password))
    ) {
      await this.auditLogger.record({
        actorType: 'admin',
        actorId: admin?.id,
        action: 'ADMIN_LOGIN_FAILED',
        resourceType: 'admin_user',
        resourceId: admin?.id,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });

      throw new UnauthorizedException({
        code: 'INVALID_ADMIN_CREDENTIALS',
        message: 'Invalid administrator credentials.',
      });
    }

    if (!admin.isActive) {
      throw new ForbiddenException({
        code: 'ADMIN_ACCOUNT_DISABLED',
        message: 'This administrator account is disabled.',
      });
    }

    const now = new Date();
    await this.databaseService.db
      .update(adminUsers)
      .set({ lastLoginAt: now, updatedAt: now })
      .where(eq(adminUsers.id, admin.id));

    const payload: AuthenticatedAdmin = {
      sub: admin.id,
      email: admin.email,
      tokenType: 'admin',
      role: admin.role,
    };

    const accessToken = await this.signAdminToken(payload);
    const rawRefresh = generateOpaqueToken(48);
    const tokenHash = sha256Hex(rawRefresh);
    const familyId = randomUUID();

    await this.databaseService.db.insert(adminRefreshTokens).values({
      adminUserId: admin.id,
      familyId,
      tokenHash,
      expiresAt: new Date(now.getTime() + ADMIN_REFRESH_TTL_MS),
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
    });

    await this.auditLogger.record({
      actorType: 'admin',
      actorId: admin.id,
      action: 'ADMIN_LOGIN_SUCCESS',
      resourceType: 'admin_user',
      resourceId: admin.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return {
      accessToken,
      refreshToken: rawRefresh,
      expiresIn: this.configService.getOrThrow<string>(
        'ADMIN_JWT_ACCESS_EXPIRES_IN',
      ),
      admin: {
        id: admin.id,
        firstName: admin.firstName,
        lastName: admin.lastName,
        email: admin.email,
        phoneNumber: admin.phoneNumber,
        role: admin.role,
      },
    };
  }

  async refresh(dto: AdminRefreshDto, meta: RequestMetadata) {
    const tokenHash = sha256Hex(dto.refreshToken);
    const now = new Date();

    const [existing] = await this.databaseService.db
      .select()
      .from(adminRefreshTokens)
      .where(eq(adminRefreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!existing) {
      throw new UnauthorizedException({
        code: 'INVALID_ADMIN_REFRESH_TOKEN',
        message: 'Refresh token is invalid.',
      });
    }

    if (existing.revokedAt !== null) {
      await this.databaseService.db
        .update(adminRefreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(adminRefreshTokens.familyId, existing.familyId),
            isNull(adminRefreshTokens.revokedAt),
          ),
        );

      await this.auditLogger.record({
        actorType: 'admin',
        actorId: existing.adminUserId,
        action: 'ADMIN_REFRESH_TOKEN_REUSE_DETECTED',
        resourceType: 'admin_refresh_token_family',
        resourceId: existing.familyId,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });

      throw new UnauthorizedException({
        code: 'ADMIN_REFRESH_TOKEN_REUSED',
        message: 'Administrator session invalidated. Please sign in again.',
      });
    }

    if (existing.expiresAt <= now) {
      throw new UnauthorizedException({
        code: 'ADMIN_REFRESH_TOKEN_EXPIRED',
        message: 'Refresh token expired. Please sign in again.',
      });
    }

    const [admin] = await this.databaseService.db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, existing.adminUserId))
      .limit(1);

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException({
        code: 'ADMIN_INACTIVE_OR_MISSING',
        message: 'Administrator account is inactive or unavailable.',
      });
    }

    const nextRawRefresh = generateOpaqueToken(48);
    const nextTokenHash = sha256Hex(nextRawRefresh);

    await this.databaseService.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(adminRefreshTokens)
        .values({
          adminUserId: admin.id,
          familyId: existing.familyId,
          tokenHash: nextTokenHash,
          expiresAt: new Date(now.getTime() + ADMIN_REFRESH_TTL_MS),
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
        })
        .returning({ id: adminRefreshTokens.id });

      await tx
        .update(adminRefreshTokens)
        .set({
          revokedAt: now,
          replacedByTokenId: inserted?.id ?? null,
        })
        .where(eq(adminRefreshTokens.id, existing.id));
    });

    const accessToken = await this.signAdminToken({
      sub: admin.id,
      email: admin.email,
      tokenType: 'admin',
      role: admin.role,
    });

    return {
      accessToken,
      refreshToken: nextRawRefresh,
      expiresIn: this.configService.getOrThrow<string>(
        'ADMIN_JWT_ACCESS_EXPIRES_IN',
      ),
    };
  }

  async logout(dto: AdminRefreshDto, meta: RequestMetadata) {
    const tokenHash = sha256Hex(dto.refreshToken);
    const now = new Date();

    const [existing] = await this.databaseService.db
      .select({
        adminUserId: adminRefreshTokens.adminUserId,
        familyId: adminRefreshTokens.familyId,
      })
      .from(adminRefreshTokens)
      .where(eq(adminRefreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (existing) {
      await this.databaseService.db
        .update(adminRefreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(adminRefreshTokens.familyId, existing.familyId),
            isNull(adminRefreshTokens.revokedAt),
          ),
        );

      await this.auditLogger.record({
        actorType: 'admin',
        actorId: existing.adminUserId,
        action: 'ADMIN_LOGOUT',
        resourceType: 'admin_refresh_token_family',
        resourceId: existing.familyId,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });
    }

    return { message: 'Administrator logged out successfully.' };
  }

  async forgotPassword(dto: AdminForgotPasswordDto, meta: RequestMetadata) {
    const [admin] = await this.databaseService.db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.email, dto.email))
      .limit(1);

    if (admin && admin.isActive) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = sha256Hex(rawToken);
      const now = new Date();

      await this.databaseService.db.transaction(async (tx) => {
        await tx
          .update(adminPasswordResetTokens)
          .set({ consumedAt: now })
          .where(
            and(
              eq(adminPasswordResetTokens.adminUserId, admin.id),
              isNull(adminPasswordResetTokens.consumedAt),
            ),
          );

        await tx.insert(adminPasswordResetTokens).values({
          adminUserId: admin.id,
          tokenHash,
          expiresAt: new Date(now.getTime() + ADMIN_PASSWORD_RESET_TTL_MS),
        });
      });

      const webUrl = this.configService.getOrThrow<string>('APP_WEB_URL');
      const resetUrl = `${webUrl}/admin/reset-password?token=${encodeURIComponent(rawToken)}`;

      await this.emailProvider.sendEmail({
        to: admin.email,
        subject: 'PaySplit Admin — Password reset request',
        text: `Hi ${admin.firstName}, reset your PaySplit admin password here: ${resetUrl}`,
        html: `<p>Hi ${admin.firstName},</p><p><a href="${resetUrl}">Reset Admin Password</a></p>`,
        idempotencyKey: `admin-pwd-reset:${admin.id}:${tokenHash.slice(0, 16)}`,
      });

      await this.auditLogger.record({
        actorType: 'admin',
        actorId: admin.id,
        action: 'ADMIN_PASSWORD_RESET_REQUESTED',
        resourceType: 'admin_user',
        resourceId: admin.id,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });
    }

    return {
      message:
        'If an active administrator account exists for that email, a reset link has been sent.',
    };
  }

  async resetPassword(dto: AdminResetPasswordDto, meta: RequestMetadata) {
    const tokenHash = sha256Hex(dto.token);
    const now = new Date();

    const [record] = await this.databaseService.db
      .select({
        id: adminPasswordResetTokens.id,
        adminUserId: adminPasswordResetTokens.adminUserId,
      })
      .from(adminPasswordResetTokens)
      .where(
        and(
          eq(adminPasswordResetTokens.tokenHash, tokenHash),
          isNull(adminPasswordResetTokens.consumedAt),
          gt(adminPasswordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!record) {
      throw new BadRequestException({
        code: 'INVALID_OR_EXPIRED_ADMIN_RESET_TOKEN',
        message: 'Administrator reset token is invalid or has expired.',
      });
    }

    const passwordHash = await this.passwordService.hash(dto.newPassword);

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(adminPasswordResetTokens)
        .set({ consumedAt: now })
        .where(eq(adminPasswordResetTokens.id, record.id));

      await tx
        .update(adminUsers)
        .set({ passwordHash, updatedAt: now })
        .where(eq(adminUsers.id, record.adminUserId));

      await tx
        .update(adminRefreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(adminRefreshTokens.adminUserId, record.adminUserId),
            isNull(adminRefreshTokens.revokedAt),
          ),
        );
    });

    await this.auditLogger.record({
      actorType: 'admin',
      actorId: record.adminUserId,
      action: 'ADMIN_PASSWORD_RESET_COMPLETED',
      resourceType: 'admin_user',
      resourceId: record.adminUserId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return { message: 'Administrator password reset successfully.' };
  }

  async getProfile(adminId: string) {
    const [admin] = await this.databaseService.db
      .select({
        id: adminUsers.id,
        firstName: adminUsers.firstName,
        lastName: adminUsers.lastName,
        email: adminUsers.email,
        phoneNumber: adminUsers.phoneNumber,
        role: adminUsers.role,
        lastLoginAt: adminUsers.lastLoginAt,
        createdAt: adminUsers.createdAt,
      })
      .from(adminUsers)
      .where(eq(adminUsers.id, adminId))
      .limit(1);

    if (!admin) {
      throw new NotFoundException({
        code: 'ADMIN_NOT_FOUND',
        message: 'Administrator profile not found.',
      });
    }

    return admin;
  }

  async updateProfile(
    adminId: string,
    dto: UpdateAdminProfileDto,
    meta: RequestMetadata,
  ) {
    const now = new Date();
    const [updated] = await this.databaseService.db
      .update(adminUsers)
      .set({
        ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
        ...(dto.phoneNumber !== undefined
          ? { phoneNumber: dto.phoneNumber }
          : {}),
        updatedAt: now,
      })
      .where(eq(adminUsers.id, adminId))
      .returning({
        id: adminUsers.id,
        firstName: adminUsers.firstName,
        lastName: adminUsers.lastName,
        email: adminUsers.email,
        phoneNumber: adminUsers.phoneNumber,
        role: adminUsers.role,
      });

    if (!updated) {
      throw new NotFoundException({
        code: 'ADMIN_NOT_FOUND',
        message: 'Administrator profile not found.',
      });
    }

    await this.auditLogger.record({
      actorType: 'admin',
      actorId: adminId,
      action: 'ADMIN_PROFILE_UPDATED',
      resourceType: 'admin_user',
      resourceId: adminId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        updatedFields: Object.keys(dto),
      },
    });

    return updated;
  }

  async changePassword(
    adminId: string,
    dto: ChangeAdminPasswordDto,
    meta: RequestMetadata,
  ) {
    const [admin] = await this.databaseService.db
      .select({
        id: adminUsers.id,
        passwordHash: adminUsers.passwordHash,
      })
      .from(adminUsers)
      .where(eq(adminUsers.id, adminId))
      .limit(1);

    if (!admin) {
      throw new NotFoundException({
        code: 'ADMIN_NOT_FOUND',
        message: 'Administrator account not found.',
      });
    }

    const matches = await this.passwordService.verify(
      admin.passwordHash,
      dto.currentPassword,
    );
    if (!matches) {
      throw new UnauthorizedException({
        code: 'CURRENT_PASSWORD_INCORRECT',
        message: 'Current password is incorrect.',
      });
    }

    const newHash = await this.passwordService.hash(dto.newPassword);
    const now = new Date();

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(adminUsers)
        .set({ passwordHash: newHash, updatedAt: now })
        .where(eq(adminUsers.id, adminId));

      await tx
        .update(adminRefreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(adminRefreshTokens.adminUserId, adminId),
            isNull(adminRefreshTokens.revokedAt),
          ),
        );
    });

    await this.auditLogger.record({
      actorType: 'admin',
      actorId: adminId,
      action: 'ADMIN_PASSWORD_CHANGED',
      resourceType: 'admin_user',
      resourceId: adminId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return {
      message: 'Password updated successfully. Other sessions have been revoked.',
    };
  }

  private async signAdminToken(payload: AuthenticatedAdmin): Promise<string> {
    const secret = this.configService.getOrThrow<string>(
      'ADMIN_JWT_ACCESS_SECRET',
    );
    const expiresIn = this.configService.getOrThrow<string>(
      'ADMIN_JWT_ACCESS_EXPIRES_IN',
    );
    return this.jwtService.signAsync(payload, {
      secret,
      expiresIn: expiresIn as never,
    });
  }
}
