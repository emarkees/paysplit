import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { KycStatus } from '../common/guards/auth-context.types';
import { EncryptionService } from '../common/security/encryption.service';
import { maskGovernmentId } from '../common/security/pii-masker';
import { sha256Hex } from '../common/security/token.utils';
import { DatabaseService } from '../db/database.service';
import { kycVerifications, users, webhookEvents } from '../db/schema';
import { EMAIL_PROVIDER, EmailProvider } from '../notifications/email.port';
import {
  SubmitKycIdentityDto,
  SubmitLivenessDto,
  VerifyKycCodeDto,
} from './dto/kyc.dto';
import { VerificationRegionRouter } from './verification-region.router';
import { KycIdType } from './ports/verification-provider.port';

@Injectable()
export class KycService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly encryptionService: EncryptionService,
    private readonly regionRouter: VerificationRegionRouter,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  async getRequirements(userId: string) {
    const user = await this.requireProfileUser(userId);
    const region = this.regionRouter.resolveRegion(user.countryCode);

    if (region === 'nigeria') {
      return {
        countryCode: user.countryCode,
        region,
        selectionMode: 'single_choice',
        allowedIdTypes: ['bvn', 'nin'],
        fieldsByIdType: {
          bvn: [{ name: 'idNumber', label: 'Bank Verification Number (BVN)', format: '11 digits' }],
          nin: [{ name: 'idNumber', label: 'National Identification Number (NIN)', format: '11 digits' }],
        },
        livenessRequired: true,
      };
    }

    return {
      countryCode: user.countryCode,
      region,
      selectionMode: 'single_choice',
      allowedIdTypes: ['passport', 'national_id', 'drivers_license'],
      requiredFields: ['idType', 'idNumber', 'legalName', 'dateOfBirth', 'residentialAddress'],
      livenessRequired: true,
    };
  }

  async getStatus(userId: string) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        countryCode: users.countryCode,
        phoneNumber: users.phoneNumber,
        emailVerifiedAt: users.emailVerifiedAt,
        kycStatus: users.kycStatus,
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

    const [latest] = await this.databaseService.db
      .select({
        id: kycVerifications.id,
        region: kycVerifications.region,
        provider: kycVerifications.provider,
        idType: kycVerifications.idType,
        maskedIdentifier: kycVerifications.maskedIdentifier,
        status: kycVerifications.status,
        livenessStatus: kycVerifications.livenessStatus,
        actionRequiredReason: kycVerifications.actionRequiredReason,
        submittedAt: kycVerifications.submittedAt,
        verifiedAt: kycVerifications.verifiedAt,
      })
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, userId))
      .orderBy(desc(kycVerifications.createdAt))
      .limit(1);

    return {
      kycStatus: user.kycStatus,
      profileCompleted: Boolean(user.countryCode && user.phoneNumber),
      emailVerified: user.emailVerifiedAt !== null,
      financialActionsUnlocked:
        user.emailVerifiedAt !== null && user.kycStatus === 'approved',
      latestVerification: latest ?? null,
      nextStep: this.describeNextStep(
        user.emailVerifiedAt !== null,
        Boolean(user.countryCode && user.phoneNumber),
        user.kycStatus,
        latest?.livenessStatus,
        latest?.actionRequiredReason,
      ),
    };
  }

  async submitIdentity(
    userId: string,
    dto: SubmitKycIdentityDto,
    meta: RequestMetadata,
  ) {
    const user = await this.requireProfileUser(userId);
    if (user.kycStatus === 'approved') {
      throw new ConflictException({
        code: 'KYC_ALREADY_APPROVED',
        message: 'Your identity verification is already approved.',
      });
    }

    const region = this.regionRouter.resolveRegion(user.countryCode);
    this.validateRegionalFields(region, dto);

    const adapter = this.regionRouter.getAdapterForCountry(user.countryCode);
    const result = await adapter.startKyc({
      userId: user.id,
      region,
      countryCode: user.countryCode,
      idType: dto.idType,
      idNumber: dto.idNumber,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      legalName: dto.legalName,
      dateOfBirth: dto.dateOfBirth,
      residentialAddress: dto.residentialAddress,
    });

    const encryptedIdentifier = this.encryptionService.encrypt(dto.idNumber);
    const maskedIdentifier = maskGovernmentId(dto.idNumber);
    const now = new Date();

    const verification = await this.databaseService.db.transaction(
      async (tx) => {
        const [inserted] = await tx
          .insert(kycVerifications)
          .values({
            userId: user.id,
            region,
            provider: result.provider,
            providerReference: result.providerReference,
            idType: dto.idType,
            encryptedIdentifier,
            maskedIdentifier,
            status: result.status,
            livenessStatus: result.livenessStatus,
            actionRequiredReason: result.actionRequiredReason ?? null,
            providerPayload: result.rawPayload,
            submittedAt: now,
          })
          .returning({
            id: kycVerifications.id,
            region: kycVerifications.region,
            provider: kycVerifications.provider,
            idType: kycVerifications.idType,
            maskedIdentifier: kycVerifications.maskedIdentifier,
            status: kycVerifications.status,
            livenessStatus: kycVerifications.livenessStatus,
            actionRequiredReason: kycVerifications.actionRequiredReason,
          });

        await tx
          .update(users)
          .set({ kycStatus: result.status, updatedAt: now })
          .where(eq(users.id, user.id));

        return inserted;
      },
    );

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: user.id,
      action: 'KYC_IDENTITY_SUBMITTED',
      resourceType: 'kyc_verification',
      resourceId: verification?.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        region,
        provider: result.provider,
        idType: dto.idType,
        status: result.status,
      },
    });

    return {
      verification,
      challengeRequired: result.challengeRequired,
      challengeMessage: result.challengeMessage ?? null,
    };
  }

  async verifyCode(
    userId: string,
    dto: VerifyKycCodeDto,
    meta: RequestMetadata,
  ) {
    const [record] = await this.databaseService.db
      .select()
      .from(kycVerifications)
      .where(
        and(
          eq(kycVerifications.id, dto.verificationId),
          eq(kycVerifications.userId, userId),
        ),
      )
      .limit(1);

    if (!record || !record.providerReference) {
      throw new NotFoundException({
        code: 'KYC_VERIFICATION_NOT_FOUND',
        message: 'Verification record not found.',
      });
    }

    const adapter = this.regionRouter.getAdapterByProviderName(record.provider);
    const result = await adapter.verifyChallenge({
      providerReference: record.providerReference,
      code: dto.code,
    });

    if (result.status === 'action_required' && result.challengeRequired) {
      throw new BadRequestException({
        code: 'INVALID_KYC_VERIFICATION_CODE',
        message:
          result.actionRequiredReason ?? 'Invalid or expired verification code.',
      });
    }

    const now = new Date();
    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(kycVerifications)
        .set({
          status: result.status,
          livenessStatus: result.livenessStatus,
          actionRequiredReason: result.actionRequiredReason ?? null,
          providerPayload: result.rawPayload,
          updatedAt: now,
        })
        .where(eq(kycVerifications.id, record.id));

      await tx
        .update(users)
        .set({ kycStatus: result.status, updatedAt: now })
        .where(eq(users.id, userId));
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'KYC_CHALLENGE_VERIFIED',
      resourceType: 'kyc_verification',
      resourceId: record.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: { status: result.status },
    });

    return {
      verificationId: record.id,
      status: result.status,
      livenessStatus: result.livenessStatus,
      nextStep: this.describeNextStep(
        true,
        true,
        result.status,
        result.livenessStatus,
        result.actionRequiredReason,
      ),
    };
  }

  async submitLiveness(
    userId: string,
    dto: SubmitLivenessDto,
    meta: RequestMetadata,
  ) {
    const [record] = await this.databaseService.db
      .select()
      .from(kycVerifications)
      .where(
        and(
          eq(kycVerifications.id, dto.verificationId),
          eq(kycVerifications.userId, userId),
        ),
      )
      .limit(1);

    if (!record || !record.providerReference) {
      throw new NotFoundException({
        code: 'KYC_VERIFICATION_NOT_FOUND',
        message: 'Verification record not found.',
      });
    }

    if (record.status === 'rejected') {
      throw new BadRequestException({
        code: 'KYC_VERIFICATION_REJECTED',
        message:
          'This verification was rejected. Please start a new identity verification.',
      });
    }

    if (
      record.status === 'action_required' &&
      record.livenessStatus === 'not_started'
    ) {
      throw new BadRequestException({
        code: 'KYC_CHALLENGE_PENDING',
        message:
          'Complete the pending identity verification code step before liveness.',
      });
    }

    const adapter = this.regionRouter.getAdapterByProviderName(record.provider);
    const decryptedIdNumber = record.encryptedIdentifier
      ? this.encryptionService.decrypt(record.encryptedIdentifier)
      : undefined;
    const liveness = await adapter.submitLiveness({
      providerReference: record.providerReference,
      captureToken: dto.captureToken,
      idType: record.idType as KycIdType,
      idNumber: decryptedIdNumber,
    });

    // Overall KYC becomes approved ONLY when liveness passed AND provider result is approved (PRD FR-04 / §9.5)
    const overallStatus: KycStatus =
      liveness.livenessStatus === 'passed' && liveness.status === 'approved'
        ? 'approved'
        : liveness.status;

    const now = new Date();
    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(kycVerifications)
        .set({
          status: overallStatus,
          livenessStatus: liveness.livenessStatus,
          actionRequiredReason: liveness.actionRequiredReason ?? null,
          providerPayload: liveness.rawPayload,
          verifiedAt: overallStatus === 'approved' ? now : null,
          updatedAt: now,
        })
        .where(eq(kycVerifications.id, record.id));

      await tx
        .update(users)
        .set({ kycStatus: overallStatus, updatedAt: now })
        .where(eq(users.id, userId));
    });

    if (overallStatus === 'approved' || overallStatus === 'rejected') {
      await this.sendVerificationResultEmail(userId, overallStatus);
    }

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'KYC_LIVENESS_SUBMITTED',
      resourceType: 'kyc_verification',
      resourceId: record.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        status: overallStatus,
        livenessStatus: liveness.livenessStatus,
      },
    });

    return {
      verificationId: record.id,
      kycStatus: overallStatus,
      livenessStatus: liveness.livenessStatus,
      financialActionsUnlocked: overallStatus === 'approved',
      actionRequiredReason: liveness.actionRequiredReason ?? null,
    };
  }

  async handleWebhook(
    providerSlug: string,
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
    payload: Record<string, unknown>,
    meta: RequestMetadata,
  ) {
    const adapter = this.regionRouter.getAdapterByProviderName(providerSlug);
    if (!adapter.verifyWebhookSignature(rawBody, headers)) {
      throw new UnauthorizedException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Invalid KYC webhook signature.',
      });
    }

    const event = adapter.parseWebhook(payload);
    if (!event) {
      throw new BadRequestException({
        code: 'INVALID_KYC_WEBHOOK_PAYLOAD',
        message: 'Unsupported or malformed KYC webhook payload.',
      });
    }

    const payloadHash = sha256Hex(rawBody.toString('utf8'));
    const [existingEvent] = await this.databaseService.db
      .select({ id: webhookEvents.id, status: webhookEvents.status })
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.provider, adapter.providerName),
          eq(webhookEvents.eventId, event.eventId),
        ),
      )
      .limit(1);

    if (existingEvent) {
      return { deduplicated: true, status: existingEvent.status };
    }

    const [verification] = await this.databaseService.db
      .select()
      .from(kycVerifications)
      .where(
        and(
          eq(kycVerifications.provider, adapter.providerName),
          eq(kycVerifications.providerReference, event.providerReference),
        ),
      )
      .limit(1);

    const now = new Date();
    await this.databaseService.db.transaction(async (tx) => {
      await tx.insert(webhookEvents).values({
        provider: adapter.providerName,
        eventId: event.eventId,
        eventType: event.eventType,
        payloadHash,
        status: verification ? 'processed' : 'ignored',
        rawPayload: event.rawPayload,
        processedAt: now,
      });

      if (verification) {
        await tx
          .update(kycVerifications)
          .set({
            status: event.status,
            ...(event.livenessStatus
              ? { livenessStatus: event.livenessStatus }
              : {}),
            actionRequiredReason: event.actionRequiredReason ?? null,
            verifiedAt: event.status === 'approved' ? now : verification.verifiedAt,
            updatedAt: now,
          })
          .where(eq(kycVerifications.id, verification.id));

        await tx
          .update(users)
          .set({ kycStatus: event.status, updatedAt: now })
          .where(eq(users.id, verification.userId));
      }
    });

    if (
      verification &&
      (event.status === 'approved' || event.status === 'rejected')
    ) {
      await this.sendVerificationResultEmail(verification.userId, event.status);
    }

    await this.auditLogger.record({
      actorType: 'webhook',
      actorId: verification?.userId,
      action: 'KYC_WEBHOOK_PROCESSED',
      resourceType: 'kyc_verification',
      resourceId: verification?.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        provider: adapter.providerName,
        eventId: event.eventId,
        status: event.status,
      },
    });

    return { deduplicated: false, status: verification ? 'processed' : 'ignored' };
  }

  private async requireProfileUser(userId: string) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        countryCode: users.countryCode,
        phoneNumber: users.phoneNumber,
        kycStatus: users.kycStatus,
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

    if (!user.emailVerifiedAt) {
      throw new BadRequestException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email before starting KYC.',
      });
    }

    if (!user.countryCode || !user.phoneNumber) {
      throw new BadRequestException({
        code: 'PROFILE_SETUP_REQUIRED',
        message:
          'Complete country and phone number setup before starting identity verification.',
      });
    }

    return {
      ...user,
      countryCode: user.countryCode,
      phoneNumber: user.phoneNumber,
    };
  }

  private validateRegionalFields(
    region: 'nigeria' | 'international',
    dto: SubmitKycIdentityDto,
  ): void {
    if (region === 'nigeria') {
      if (dto.idType !== 'bvn' && dto.idType !== 'nin') {
        throw new BadRequestException({
          code: 'INVALID_NIGERIA_ID_TYPE',
          message: 'For Nigeria verification, choose either BVN or NIN.',
        });
      }
      if (!/^\d{11}$/.test(dto.idNumber)) {
        throw new BadRequestException({
          code: 'INVALID_NIGERIA_ID_NUMBER',
          message: `${dto.idType.toUpperCase()} must be exactly 11 digits.`,
        });
      }
      return;
    }

    if (dto.idType === 'bvn' || dto.idType === 'nin') {
      throw new BadRequestException({
        code: 'INVALID_INTERNATIONAL_ID_TYPE',
        message:
          'Select an international identity document (passport, national_id, drivers_license, or other).',
      });
    }

    if (!dto.legalName || !dto.dateOfBirth || !dto.residentialAddress) {
      throw new BadRequestException({
        code: 'INTERNATIONAL_KYC_FIELDS_REQUIRED',
        message:
          'Legal name, date of birth, and residential address are required for international verification.',
      });
    }
  }

  private async sendVerificationResultEmail(
    userId: string,
    status: 'approved' | 'rejected',
  ): Promise<void> {
    const [user] = await this.databaseService.db
      .select({ email: users.email, firstName: users.firstName })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      return;
    }

    const approved = status === 'approved';
    await this.emailProvider.sendEmail({
      to: user.email,
      subject: approved
        ? 'PaySplit — Identity verification approved'
        : 'PaySplit — Identity verification update',
      text: approved
        ? `Hi ${user.firstName}, your KYC verification is approved. You can now access full PaySplit financial features.`
        : `Hi ${user.firstName}, your KYC verification could not be approved. Please sign in to view next steps.`,
      html: approved
        ? `<p>Hi ${user.firstName},</p><p>Your identity verification has been <strong>approved</strong>.</p>`
        : `<p>Hi ${user.firstName},</p><p>Your identity verification was not approved. Please check your PaySplit dashboard for next steps.</p>`,
      idempotencyKey: `kyc-result:${userId}:${status}`,
    });
  }

  private describeNextStep(
    emailVerified: boolean,
    profileCompleted: boolean,
    kycStatus: KycStatus,
    livenessStatus?: string,
    reason?: string | null,
  ): string {
    if (!emailVerified) {
      return 'Verify your email address.';
    }
    if (!profileCompleted) {
      return 'Complete profile setup with your country and phone number.';
    }
    if (kycStatus === 'approved') {
      return 'Identity verification is complete.';
    }
    if (kycStatus === 'pending_review') {
      return 'Your verification is pending provider review.';
    }
    if (kycStatus === 'action_required') {
      return reason ?? 'Additional verification action is required.';
    }
    if (kycStatus === 'rejected') {
      return reason ?? 'Verification was rejected. Submit updated details.';
    }
    if (livenessStatus === 'pending') {
      return 'Complete the liveness check to finalize verification.';
    }
    return 'Submit your identity details to begin verification.';
  }
}
