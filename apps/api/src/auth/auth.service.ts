import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { AuthenticatedCustomer } from '../common/guards/auth-context.types';
import { PasswordService } from '../common/security/password.service';
import { generateOpaqueToken, sha256Hex } from '../common/security/token.utils';
import { DatabaseService } from '../db/database.service';
import {
  emailVerificationTokens,
  passwordResetTokens,
  refreshTokens,
  users,
} from '../db/schema';
import { EMAIL_PROVIDER, EmailProvider } from '../notifications/email.port';
import {
  ExpectedSalaryDateDto,
  ForgotPasswordDto,
  LoginDto,
  normalizeCountryPhone,
  RefreshTokenDto,
  RegisterDto,
  ResendVerificationDto,
  ResetPasswordDto,
  SetupProfileDto,
  VerifyEmailDto,
} from './dto/auth.dto';

export interface RequestMetadata {
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
}

const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly passwordService: PasswordService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  async register(dto: RegisterDto, meta: RequestMetadata) {
    const [existing] = await this.databaseService.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, dto.email))
      .limit(1);

    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'An account with this email address already exists.',
      });
    }

    const passwordHash = await this.passwordService.hash(dto.password);
    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_MS);

    const createdUser = await this.databaseService.db.transaction(
      async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({
            firstName: dto.firstName,
            lastName: dto.lastName,
            email: dto.email,
            passwordHash,
            kycStatus: 'not_started',
          })
          .returning({
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            email: users.email,
            kycStatus: users.kycStatus,
          });

        if (!user) {
          throw new Error('Failed to create user record.');
        }

        await tx.insert(emailVerificationTokens).values({
          userId: user.id,
          tokenHash,
          expiresAt,
        });

        return user;
      },
    );

    const webUrl = this.configService.getOrThrow<string>('APP_WEB_URL');
    const verifyUrl = `${webUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;

    await this.emailProvider.sendEmail({
      to: createdUser.email,
      subject: 'Welcome to PaySplit — Verify your email',
      text: `Hi ${createdUser.firstName}, verify your PaySplit email by visiting: ${verifyUrl}`,
      html: `<p>Hi ${createdUser.firstName},</p><p>Verify your PaySplit email address to get started:</p><p><a href="${verifyUrl}">Verify Email</a></p>`,
      idempotencyKey: `welcome-verify:${createdUser.id}`,
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: createdUser.id,
      action: 'USER_REGISTERED',
      resourceType: 'user',
      resourceId: createdUser.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return {
      user: {
        id: createdUser.id,
        firstName: createdUser.firstName,
        lastName: createdUser.lastName,
        email: createdUser.email,
        emailVerified: false,
        kycStatus: createdUser.kycStatus,
      },
      message:
        'Account created. Please check your email to verify your address before continuing.',
    };
  }

  async verifyEmail(dto: VerifyEmailDto, meta: RequestMetadata) {
    const tokenHash = sha256Hex(dto.token);
    const now = new Date();

    const [record] = await this.databaseService.db
      .select({
        id: emailVerificationTokens.id,
        userId: emailVerificationTokens.userId,
        expiresAt: emailVerificationTokens.expiresAt,
        consumedAt: emailVerificationTokens.consumedAt,
      })
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.tokenHash, tokenHash))
      .limit(1);

    if (!record || record.consumedAt !== null || record.expiresAt <= now) {
      throw new BadRequestException({
        code: 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN',
        message: 'Verification link or token is invalid or has expired.',
      });
    }

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(emailVerificationTokens)
        .set({ consumedAt: now })
        .where(eq(emailVerificationTokens.id, record.id));

      await tx
        .update(users)
        .set({ emailVerifiedAt: now, updatedAt: now })
        .where(
          and(eq(users.id, record.userId), isNull(users.emailVerifiedAt)),
        );
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: record.userId,
      action: 'EMAIL_VERIFIED',
      resourceType: 'user',
      resourceId: record.userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return {
      verified: true,
      message: 'Email verified successfully. You can now sign in.',
    };
  }

  async resendVerification(dto: ResendVerificationDto, meta: RequestMetadata) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        firstName: users.firstName,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .where(eq(users.email, dto.email))
      .limit(1);

    if (user && user.emailVerifiedAt === null) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = sha256Hex(rawToken);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + EMAIL_VERIFY_TTL_MS);

      await this.databaseService.db.transaction(async (tx) => {
        await tx
          .update(emailVerificationTokens)
          .set({ consumedAt: now })
          .where(
            and(
              eq(emailVerificationTokens.userId, user.id),
              isNull(emailVerificationTokens.consumedAt),
            ),
          );

        await tx.insert(emailVerificationTokens).values({
          userId: user.id,
          tokenHash,
          expiresAt,
        });
      });

      const webUrl = this.configService.getOrThrow<string>('APP_WEB_URL');
      const verifyUrl = `${webUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;

      await this.emailProvider.sendEmail({
        to: user.email,
        subject: 'PaySplit — Verify your email address',
        text: `Hi ${user.firstName}, verify your PaySplit email by visiting: ${verifyUrl}`,
        html: `<p>Hi ${user.firstName},</p><p><a href="${verifyUrl}">Verify Email</a></p>`,
        idempotencyKey: `resend-verify:${user.id}:${tokenHash.slice(0, 16)}`,
      });

      await this.auditLogger.record({
        actorType: 'customer',
        actorId: user.id,
        action: 'EMAIL_VERIFICATION_RESENT',
        resourceType: 'user',
        resourceId: user.id,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });
    }

    return {
      message:
        'If an unverified account exists for that email, a new verification link has been sent.',
    };
  }

  async login(dto: LoginDto, meta: RequestMetadata) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        passwordHash: users.passwordHash,
        emailVerifiedAt: users.emailVerifiedAt,
        countryCode: users.countryCode,
        phoneNumber: users.phoneNumber,
        expectedSalaryDay: users.expectedSalaryDay,
        kycStatus: users.kycStatus,
      })
      .from(users)
      .where(eq(users.email, dto.email))
      .limit(1);

    if (
      !user ||
      !(await this.passwordService.verify(user.passwordHash, dto.password))
    ) {
      await this.auditLogger.record({
        actorType: 'customer',
        actorId: user?.id,
        action: 'USER_LOGIN_FAILED',
        resourceType: 'user',
        resourceId: user?.id,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });

      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email address or password.',
      });
    }

    if (user.emailVerifiedAt === null) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Please verify your email address before signing in.',
      });
    }

    const tokens = await this.issueSessionTokens(
      {
        sub: user.id,
        email: user.email,
        tokenType: 'customer',
        emailVerified: true,
        kycStatus: user.kycStatus,
      },
      meta,
    );

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: user.id,
      action: 'USER_LOGIN_SUCCESS',
      resourceType: 'user',
      resourceId: user.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return {
      ...tokens,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        emailVerified: true,
        countryCode: user.countryCode,
        phoneNumber: user.phoneNumber,
        expectedSalaryDay: user.expectedSalaryDay,
        kycStatus: user.kycStatus,
      },
    };
  }

  async refresh(dto: RefreshTokenDto, meta: RequestMetadata) {
    const tokenHash = sha256Hex(dto.refreshToken);
    const now = new Date();

    const [existing] = await this.databaseService.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!existing) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid.',
      });
    }

    // Refresh token reuse detection: revoke the whole token family immediately
    if (existing.revokedAt !== null) {
      await this.databaseService.db
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(refreshTokens.familyId, existing.familyId),
            isNull(refreshTokens.revokedAt),
          ),
        );

      await this.auditLogger.record({
        actorType: 'customer',
        actorId: existing.userId,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        resourceType: 'refresh_token_family',
        resourceId: existing.familyId,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });

      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Session invalidated for security. Please sign in again.',
      });
    }

    if (existing.expiresAt <= now) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Refresh token has expired. Please sign in again.',
      });
    }

    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        kycStatus: users.kycStatus,
      })
      .from(users)
      .where(eq(users.id, existing.userId))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: 'Account no longer exists.',
      });
    }

    const nextRawRefresh = generateOpaqueToken(48);
    const nextTokenHash = sha256Hex(nextRawRefresh);
    const nextExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

    await this.databaseService.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(refreshTokens)
        .values({
          userId: user.id,
          familyId: existing.familyId,
          tokenHash: nextTokenHash,
          expiresAt: nextExpiresAt,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
        })
        .returning({ id: refreshTokens.id });

      await tx
        .update(refreshTokens)
        .set({
          revokedAt: now,
          replacedByTokenId: inserted?.id ?? null,
        })
        .where(eq(refreshTokens.id, existing.id));
    });

    const accessToken = await this.signAccessToken({
      sub: user.id,
      email: user.email,
      tokenType: 'customer',
      emailVerified: user.emailVerifiedAt !== null,
      kycStatus: user.kycStatus,
    });

    return {
      accessToken,
      refreshToken: nextRawRefresh,
      expiresIn: this.configService.getOrThrow<string>('JWT_ACCESS_EXPIRES_IN'),
    };
  }

  async logout(dto: RefreshTokenDto, meta: RequestMetadata) {
    const tokenHash = sha256Hex(dto.refreshToken);
    const now = new Date();

    const [existing] = await this.databaseService.db
      .select({
        userId: refreshTokens.userId,
        familyId: refreshTokens.familyId,
      })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (existing) {
      await this.databaseService.db
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(refreshTokens.familyId, existing.familyId),
            isNull(refreshTokens.revokedAt),
          ),
        );

      await this.auditLogger.record({
        actorType: 'customer',
        actorId: existing.userId,
        action: 'USER_LOGOUT',
        resourceType: 'refresh_token_family',
        resourceId: existing.familyId,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });
    }

    return { message: 'Logged out successfully.' };
  }

  async forgotPassword(dto: ForgotPasswordDto, meta: RequestMetadata) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        firstName: users.firstName,
        email: users.email,
      })
      .from(users)
      .where(eq(users.email, dto.email))
      .limit(1);

    if (user) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = sha256Hex(rawToken);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);

      await this.databaseService.db.transaction(async (tx) => {
        await tx
          .update(passwordResetTokens)
          .set({ consumedAt: now })
          .where(
            and(
              eq(passwordResetTokens.userId, user.id),
              isNull(passwordResetTokens.consumedAt),
            ),
          );

        await tx.insert(passwordResetTokens).values({
          userId: user.id,
          tokenHash,
          expiresAt,
        });
      });

      const webUrl = this.configService.getOrThrow<string>('APP_WEB_URL');
      const resetUrl = `${webUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

      await this.emailProvider.sendEmail({
        to: user.email,
        subject: 'PaySplit — Password reset request',
        text: `Hi ${user.firstName}, reset your PaySplit password here: ${resetUrl}`,
        html: `<p>Hi ${user.firstName},</p><p><a href="${resetUrl}">Reset Password</a></p>`,
        idempotencyKey: `pwd-reset:${user.id}:${tokenHash.slice(0, 16)}`,
      });

      await this.auditLogger.record({
        actorType: 'customer',
        actorId: user.id,
        action: 'PASSWORD_RESET_REQUESTED',
        resourceType: 'user',
        resourceId: user.id,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
      });
    }

    return {
      message:
        'If an account exists for that email, a password reset link has been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMetadata) {
    const tokenHash = sha256Hex(dto.token);
    const now = new Date();

    const [record] = await this.databaseService.db
      .select({
        id: passwordResetTokens.id,
        userId: passwordResetTokens.userId,
      })
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.consumedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!record) {
      throw new BadRequestException({
        code: 'INVALID_OR_EXPIRED_RESET_TOKEN',
        message: 'Password reset token is invalid or has expired.',
      });
    }

    const newHash = await this.passwordService.hash(dto.newPassword);

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(passwordResetTokens)
        .set({ consumedAt: now })
        .where(eq(passwordResetTokens.id, record.id));

      await tx
        .update(users)
        .set({ passwordHash: newHash, updatedAt: now })
        .where(eq(users.id, record.userId));

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(refreshTokens.userId, record.userId),
            isNull(refreshTokens.revokedAt),
          ),
        );
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: record.userId,
      action: 'PASSWORD_RESET_COMPLETED',
      resourceType: 'user',
      resourceId: record.userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return { message: 'Password reset successfully. Please sign in.' };
  }

  async getMe(userId: string) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        countryCode: users.countryCode,
        phoneNumber: users.phoneNumber,
        expectedSalaryDay: users.expectedSalaryDay,
        kycStatus: users.kycStatus,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Customer account not found.',
      });
    }

    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      countryCode: user.countryCode,
      phoneNumber: user.phoneNumber,
      expectedSalaryDay: user.expectedSalaryDay,
      kycStatus: user.kycStatus,
      onboardingStep: this.computeOnboardingStep(user),
      createdAt: user.createdAt,
    };
  }

  async setupProfile(
    userId: string,
    dto: SetupProfileDto,
    meta: RequestMetadata,
  ) {
    const normalizedPhone = normalizeCountryPhone(
      dto.countryCode,
      dto.phoneNumber,
    );
    if (!normalizedPhone) {
      throw new BadRequestException({
        code: 'INVALID_PHONE_NUMBER',
        message: 'Phone number does not match the selected country format.',
      });
    }

    const now = new Date();
    const [updated] = await this.databaseService.db
      .update(users)
      .set({
        countryCode: dto.countryCode,
        phoneNumber: normalizedPhone,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        countryCode: users.countryCode,
        phoneNumber: users.phoneNumber,
        kycStatus: users.kycStatus,
      });

    if (!updated) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Customer account not found.',
      });
    }

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'PROFILE_SETUP_UPDATED',
      resourceType: 'user',
      resourceId: userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: { countryCode: updated.countryCode },
    });

    return updated;
  }

  async updateExpectedSalaryDate(
    userId: string,
    dto: ExpectedSalaryDateDto,
    meta: RequestMetadata,
  ) {
    const now = new Date();
    const [updated] = await this.databaseService.db
      .update(users)
      .set({
        expectedSalaryDay: dto.expectedSalaryDay,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        expectedSalaryDay: users.expectedSalaryDay,
      });

    if (!updated) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Customer account not found.',
      });
    }

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'EXPECTED_SALARY_DAY_UPDATED',
      resourceType: 'user',
      resourceId: userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: { expectedSalaryDay: updated.expectedSalaryDay },
    });

    return {
      ...updated,
      note: 'Expected salary date is an estimate and does not independently trigger a split.',
    };
  }

  private computeOnboardingStep(user: {
    emailVerifiedAt: Date | null;
    countryCode: string | null;
    phoneNumber: string | null;
    kycStatus: string;
  }): 'verify_email' | 'profile_setup' | 'kyc_verification' | 'completed' {
    if (!user.emailVerifiedAt) {
      return 'verify_email';
    }
    if (!user.countryCode || !user.phoneNumber) {
      return 'profile_setup';
    }
    if (user.kycStatus !== 'approved') {
      return 'kyc_verification';
    }
    return 'completed';
  }

  private async issueSessionTokens(
    payload: AuthenticatedCustomer,
    meta: RequestMetadata,
  ) {
    const accessToken = await this.signAccessToken(payload);
    const rawRefresh = generateOpaqueToken(48);
    const tokenHash = sha256Hex(rawRefresh);
    const familyId = randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.databaseService.db.insert(refreshTokens).values({
      userId: payload.sub,
      familyId,
      tokenHash,
      expiresAt,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
    });

    return {
      accessToken,
      refreshToken: rawRefresh,
      expiresIn: this.configService.getOrThrow<string>('JWT_ACCESS_EXPIRES_IN'),
    };
  }

  private async signAccessToken(
    payload: AuthenticatedCustomer,
  ): Promise<string> {
    const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const expiresIn = this.configService.getOrThrow<string>(
      'JWT_ACCESS_EXPIRES_IN',
    );
    return this.jwtService.signAsync(payload, {
      secret,
      expiresIn: expiresIn as never,
    });
  }
}
