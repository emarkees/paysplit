import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { and, desc, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { AuthenticatedCustomer } from '../common/guards/auth-context.types';
import { PasswordService } from '../common/security/password.service';
import {
  generateNumericOtp,
  generateOpaqueToken,
  sha256Hex,
} from '../common/security/token.utils';
import { DatabaseService } from '../db/database.service';
import {
  emailVerificationTokens,
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  passwordResetTokens,
  refreshTokens,
  splitRules,
  users,
} from '../db/schema';
import { EMAIL_PROVIDER, EmailProvider } from '../notifications/email.port';
import {
  ChangePasswordDto,
  DeleteAccountDto,
  ExpectedSalaryDateDto,
  ForgotPasswordDto,
  LoginDto,
  normalizeCountryPhone,
  RefreshTokenDto,
  RegisterDto,
  ResendVerificationDto,
  ResetPasswordDto,
  SetupProfileDto,
  UpdateCustomerProfileDto,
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
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly passwordService: PasswordService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  private async dispatchVerificationEmail(
    user: { id: string; firstName: string; email: string },
    otpCode: string,
    tokenHash: string,
    prefix: 'welcome-verify' | 'resend-verify',
  ): Promise<void> {
    const webUrl = this.configService.getOrThrow<string>('APP_WEB_URL');
    const verifyUrl = `${webUrl}/verify-email?email=${encodeURIComponent(user.email)}&token=${encodeURIComponent(otpCode)}`;
    const isResend = prefix === 'resend-verify';

    try {
      await this.emailProvider.sendEmail({
        to: user.email,
        subject: `${otpCode} is your PaySplit verification code`,
        text: `Hi ${user.firstName},\n\n${isResend ? 'Your new 6-digit PaySplit verification code is' : 'Your 6-digit PaySplit verification code is'}: ${otpCode}\n\nOr click this link to verify immediately: ${verifyUrl}`,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;"><p>Hi ${user.firstName},</p><p>${isResend ? 'Your new 6-digit verification code is:' : 'Use this 6-digit code to verify your PaySplit email address:'}</p><div style="margin:20px 0;padding:16px;border-radius:12px;background:#f1f5f9;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#0f172a;">${otpCode}</div><p>Or <a href="${verifyUrl}">verify automatically with one click</a>.</p></div>`,
        idempotencyKey: `${prefix}:${user.id}:${tokenHash.slice(0, 16)}`,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Verification email delivery failed (${prefix}) for user ${user.id}: ${reason}`,
      );
      throw new ServiceUnavailableException({
        code: 'VERIFICATION_EMAIL_FAILED',
        message:
          'Unable to send verification code email right now. Please try again or use resend verification.',
      });
    }
  }

  async register(dto: RegisterDto, meta: RequestMetadata) {
    const [existing] = await this.databaseService.db
      .select({
        id: users.id,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .where(eq(users.email, dto.email))
      .limit(1);

    if (existing && existing.emailVerifiedAt !== null) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'An account with this email address already exists.',
      });
    }

    const passwordHash = await this.passwordService.hash(dto.password);
    const otpCode = generateNumericOtp(6);
    const tokenHash = sha256Hex(`${dto.email}:${otpCode}`);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EMAIL_VERIFY_TTL_MS);

    const createdUser = await this.databaseService.db.transaction(
      async (tx) => {
        let user:
          | {
              id: string;
              firstName: string;
              lastName: string;
              email: string;
              kycStatus: typeof users.$inferSelect.kycStatus;
            }
          | undefined;

        if (existing) {
          // Reuse unverified pending signup so failed email delivery never locks out the email.
          const [updated] = await tx
            .update(users)
            .set({
              firstName: dto.firstName,
              lastName: dto.lastName,
              passwordHash,
              updatedAt: now,
            })
            .where(
              and(eq(users.id, existing.id), isNull(users.emailVerifiedAt)),
            )
            .returning({
              id: users.id,
              firstName: users.firstName,
              lastName: users.lastName,
              email: users.email,
              kycStatus: users.kycStatus,
            });
          user = updated;

          if (user) {
            await tx
              .update(emailVerificationTokens)
              .set({ consumedAt: now })
              .where(
                and(
                  eq(emailVerificationTokens.userId, user.id),
                  isNull(emailVerificationTokens.consumedAt),
                ),
              );
          }
        } else {
          const [inserted] = await tx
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
          user = inserted;
        }

        if (!user) {
          throw new ConflictException({
            code: 'EMAIL_ALREADY_EXISTS',
            message: 'An account with this email address already exists.',
          });
        }

        await tx.insert(emailVerificationTokens).values({
          userId: user.id,
          tokenHash,
          expiresAt,
        });

        return user;
      },
    );

    await this.dispatchVerificationEmail(
      createdUser,
      otpCode,
      tokenHash,
      'welcome-verify',
    );

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: createdUser.id,
      action: existing ? 'USER_REGISTRATION_RETRIED' : 'USER_REGISTERED',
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
    const candidateHashes = dto.email
      ? [sha256Hex(`${dto.email}:${dto.token}`), sha256Hex(dto.token)]
      : [sha256Hex(dto.token)];
    const now = new Date();

    const [record] = await this.databaseService.db
      .select({
        id: emailVerificationTokens.id,
        userId: emailVerificationTokens.userId,
        expiresAt: emailVerificationTokens.expiresAt,
        consumedAt: emailVerificationTokens.consumedAt,
      })
      .from(emailVerificationTokens)
      .where(inArray(emailVerificationTokens.tokenHash, candidateHashes))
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
      const otpCode = generateNumericOtp(6);
      const tokenHash = sha256Hex(`${user.email}:${otpCode}`);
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

      await this.dispatchVerificationEmail(
        user,
        otpCode,
        tokenHash,
        'resend-verify',
      );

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
      const otpCode = generateNumericOtp(6);
      const tokenHash = sha256Hex(`${user.email}:${otpCode}`);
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
      const resetUrl = `${webUrl}/reset-password?email=${encodeURIComponent(user.email)}&token=${encodeURIComponent(otpCode)}`;

      await this.emailProvider.sendEmail({
        to: user.email,
        subject: `${otpCode} is your PaySplit password reset code`,
        text: `Hi ${user.firstName},\n\nYour 6-digit password reset code is: ${otpCode}\n\nOr open this link to reset your password: ${resetUrl}`,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;"><p>Hi ${user.firstName},</p><p>Use this 6-digit code to reset your PaySplit password:</p><div style="margin:20px 0;padding:16px;border-radius:12px;background:#f1f5f9;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#0f172a;">${otpCode}</div><p>Or <a href="${resetUrl}">reset your password directly</a>.</p></div>`,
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
    const candidateHashes = dto.email
      ? [sha256Hex(`${dto.email}:${dto.token}`), sha256Hex(dto.token)]
      : [sha256Hex(dto.token)];
    const now = new Date();

    const [record] = await this.databaseService.db
      .select({
        id: passwordResetTokens.id,
        userId: passwordResetTokens.userId,
      })
      .from(passwordResetTokens)
      .where(
        and(
          inArray(passwordResetTokens.tokenHash, candidateHashes),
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

  async updateCustomerProfile(
    userId: string,
    dto: UpdateCustomerProfileDto,
    meta: RequestMetadata,
  ) {
    let normalizedPhone: string | undefined;
    if (dto.countryCode && dto.phoneNumber) {
      const parsed = normalizeCountryPhone(dto.countryCode, dto.phoneNumber);
      if (!parsed) {
        throw new BadRequestException({
          code: 'INVALID_PHONE_NUMBER',
          message: 'Phone number does not match the selected country format.',
        });
      }
      normalizedPhone = parsed;
    }

    const now = new Date();
    const [updated] = await this.databaseService.db
      .update(users)
      .set({
        ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
        ...(dto.countryCode !== undefined
          ? { countryCode: dto.countryCode }
          : {}),
        ...(normalizedPhone !== undefined
          ? { phoneNumber: normalizedPhone }
          : {}),
        ...(dto.expectedSalaryDay !== undefined
          ? { expectedSalaryDay: dto.expectedSalaryDay }
          : {}),
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning({ id: users.id });

    if (!updated) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Customer account not found.',
      });
    }

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'CUSTOMER_PROFILE_UPDATED',
      resourceType: 'user',
      resourceId: userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return this.getMe(userId);
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: RequestMetadata,
    currentRefreshToken?: string,
  ) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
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

    const matches = await this.passwordService.verify(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!matches) {
      throw new UnauthorizedException({
        code: 'CURRENT_PASSWORD_INCORRECT',
        message: 'Current password is incorrect.',
      });
    }

    const currentFamilyId = await this.resolveSessionFamilyId(
      userId,
      currentRefreshToken,
    );

    const newHash = await this.passwordService.hash(dto.newPassword);
    const now = new Date();

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash: newHash, updatedAt: now })
        .where(eq(users.id, userId));

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          currentFamilyId
            ? and(
                eq(refreshTokens.userId, userId),
                isNull(refreshTokens.revokedAt),
                ne(refreshTokens.familyId, currentFamilyId),
              )
            : and(
                eq(refreshTokens.userId, userId),
                isNull(refreshTokens.revokedAt),
              ),
        );
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'USER_PASSWORD_CHANGED',
      resourceType: 'user',
      resourceId: userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return {
      message: currentFamilyId
        ? 'Password updated successfully. Other active sessions have been signed out.'
        : 'Password updated successfully.',
    };
  }

  async listActiveSessions(userId: string, currentRefreshToken?: string) {
    const now = new Date();
    const currentFamilyId = await this.resolveSessionFamilyId(
      userId,
      currentRefreshToken,
    );

    const rows = await this.databaseService.db
      .select({
        id: refreshTokens.id,
        familyId: refreshTokens.familyId,
        ipAddress: refreshTokens.ipAddress,
        userAgent: refreshTokens.userAgent,
        createdAt: refreshTokens.createdAt,
        expiresAt: refreshTokens.expiresAt,
      })
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.userId, userId),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, now),
        ),
      )
      .orderBy(desc(refreshTokens.createdAt));

    const seenFamilies = new Set<string>();
    const sessions = [];
    for (const row of rows) {
      if (seenFamilies.has(row.familyId)) {
        continue;
      }
      seenFamilies.add(row.familyId);
      sessions.push({
        familyId: row.familyId,
        deviceName: this.formatDeviceLabel(row.userAgent),
        userAgent: row.userAgent,
        ipAddress: row.ipAddress ?? 'Unknown IP',
        lastActiveAt: row.createdAt,
        expiresAt: row.expiresAt,
        isCurrent:
          currentFamilyId !== null
            ? row.familyId === currentFamilyId
            : sessions.length === 0,
      });
    }

    return { sessions };
  }

  async revokeSession(
    userId: string,
    familyId: string,
    meta: RequestMetadata,
  ) {
    const now = new Date();
    const revoked = await this.databaseService.db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(
        and(
          eq(refreshTokens.userId, userId),
          eq(refreshTokens.familyId, familyId),
          isNull(refreshTokens.revokedAt),
        ),
      )
      .returning({ id: refreshTokens.id });

    if (revoked.length === 0) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Active session not found.',
      });
    }

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'SESSION_REVOKED',
      resourceType: 'refresh_token_family',
      resourceId: familyId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return { revoked: true, familyId };
  }

  async logoutAllDevices(userId: string, meta: RequestMetadata) {
    const now = new Date();
    await this.databaseService.db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(
        and(
          eq(refreshTokens.userId, userId),
          isNull(refreshTokens.revokedAt),
        ),
      );

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'ALL_SESSIONS_REVOKED',
      resourceType: 'user',
      resourceId: userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return { message: 'All active devices have been signed out.' };
  }

  async deleteAccount(
    userId: string,
    dto: DeleteAccountDto,
    meta: RequestMetadata,
  ) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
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

    const matches = await this.passwordService.verify(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!matches) {
      throw new UnauthorizedException({
        code: 'CURRENT_PASSWORD_INCORRECT',
        message: 'Current password is incorrect.',
      });
    }

    const nonZeroAccounts = await this.databaseService.db
      .select({
        accountId: ledgerAccounts.id,
        balance: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerEntries.entryType} = 'credit' THEN ${ledgerEntries.amountMinor} ELSE -${ledgerEntries.amountMinor} END), 0)`,
      })
      .from(ledgerAccounts)
      .leftJoin(ledgerEntries, eq(ledgerEntries.accountId, ledgerAccounts.id))
      .leftJoin(
        ledgerTransactions,
        and(
          eq(ledgerEntries.transactionId, ledgerTransactions.id),
          eq(ledgerTransactions.status, 'posted'),
        ),
      )
      .where(eq(ledgerAccounts.userId, userId))
      .groupBy(ledgerAccounts.id);

    const hasRemainingFunds = nonZeroAccounts.some(
      (account) => BigInt(account.balance ?? '0') > 0n,
    );
    if (hasRemainingFunds) {
      throw new ConflictException({
        code: 'ACCOUNT_BALANCE_NON_ZERO',
        message:
          'Please transfer or clear your remaining wallet and salary balances before deleting your account.',
      });
    }

    const now = new Date();
    const disabledPasswordHash = await this.passwordService.hash(
      generateOpaqueToken(48),
    );
    const closedEmail = `closed+${user.id}@deleted.paysplit.local`;

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(splitRules)
        .set({ status: 'paused', updatedAt: now })
        .where(
          and(
            eq(splitRules.userId, userId),
            eq(splitRules.status, 'active'),
          ),
        );

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(refreshTokens.userId, userId),
            isNull(refreshTokens.revokedAt),
          ),
        );

      await tx
        .update(users)
        .set({
          firstName: 'Closed',
          lastName: 'Account',
          email: closedEmail,
          phoneNumber: null,
          passwordHash: disabledPasswordHash,
          updatedAt: now,
        })
        .where(eq(users.id, userId));
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'USER_ACCOUNT_CLOSED',
      resourceType: 'user',
      resourceId: userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return {
      closed: true,
      message: 'Your PaySplit account has been closed.',
    };
  }

  private async resolveSessionFamilyId(
    userId: string,
    rawRefreshToken?: string,
  ): Promise<string | null> {
    if (!rawRefreshToken) {
      return null;
    }

    const tokenHash = sha256Hex(rawRefreshToken);
    const [row] = await this.databaseService.db
      .select({ familyId: refreshTokens.familyId })
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.userId, userId),
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.revokedAt),
        ),
      )
      .limit(1);

    return row?.familyId ?? null;
  }

  private formatDeviceLabel(userAgent: string | null): string {
    if (!userAgent) {
      return 'PaySplit Web Session';
    }
    const ua = userAgent.toLowerCase();
    const browser = ua.includes('edg/')
      ? 'Edge'
      : ua.includes('chrome/')
        ? 'Chrome'
        : ua.includes('firefox/')
          ? 'Firefox'
          : ua.includes('safari/')
            ? 'Safari'
            : 'Browser';
    const os = ua.includes('iphone')
      ? 'iPhone'
      : ua.includes('ipad')
        ? 'iPad'
        : ua.includes('android')
          ? 'Android'
          : ua.includes('windows')
            ? 'Windows'
            : ua.includes('mac os')
              ? 'macOS'
              : ua.includes('linux')
                ? 'Linux'
                : 'Device';
    return `${browser} on ${os}`;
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
