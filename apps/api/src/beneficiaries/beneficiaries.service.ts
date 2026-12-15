import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { and, desc, eq, isNull, ne } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { EncryptionService } from '../common/security/encryption.service';
import { maskAccountNumber } from '../common/security/pii-masker';
import { sha256Hex } from '../common/security/token.utils';
import { DatabaseService } from '../db/database.service';
import {
  beneficiaries,
  externalTransfers,
  splitRules,
} from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from '../payments/ports/payment-provider.port';
import {
  CreateBeneficiaryDto,
  LookupBankAccountDto,
  UpdateBeneficiaryDto,
} from './dto/beneficiaries.dto';

@Injectable()
export class BeneficiariesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly encryptionService: EncryptionService,
    @Inject(PAYMENT_PROVIDER) private readonly paymentProvider: PaymentProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async listBanks(countryCode = 'NG') {
    const banks = await this.paymentProvider.listBanks(countryCode);
    return { banks };
  }

  async lookupAccount(dto: LookupBankAccountDto) {
    return this.paymentProvider.resolveBankAccount(
      dto.bankCode,
      dto.accountNumber,
    );
  }

  async listBeneficiaries(userId: string) {
    const rows = await this.databaseService.db
      .select()
      .from(beneficiaries)
      .where(
        and(eq(beneficiaries.userId, userId), isNull(beneficiaries.deletedAt)),
      )
      .orderBy(desc(beneficiaries.createdAt));

    const results = await Promise.all(
      rows.map(async (item) => {
        const linkedRule = await this.getLinkedRule(item.id);
        return {
          id: item.id,
          name: item.name,
          category: item.category,
          bankName: item.bankName,
          bankCode: item.bankCode,
          accountNumberMasked: item.accountNumberMasked,
          accountName: item.accountName,
          narration: item.narration,
          currency: item.currency,
          linkedRule,
          createdAt: item.createdAt,
        };
      }),
    );

    return { beneficiaries: results };
  }

  async createBeneficiary(
    userId: string,
    dto: CreateBeneficiaryDto,
    meta: RequestMetadata,
  ) {
    const resolved = await this.paymentProvider.resolveBankAccount(
      dto.bankCode,
      dto.accountNumber,
    );

    const accountNumberHash = sha256Hex(
      `${userId}:${dto.bankCode}:${dto.accountNumber}`,
    );

    const [duplicate] = await this.databaseService.db
      .select({ id: beneficiaries.id })
      .from(beneficiaries)
      .where(
        and(
          eq(beneficiaries.userId, userId),
          eq(beneficiaries.bankCode, dto.bankCode),
          eq(beneficiaries.accountNumberHash, accountNumberHash),
          isNull(beneficiaries.deletedAt),
        ),
      )
      .limit(1);

    if (duplicate) {
      throw new ConflictException({
        code: 'BENEFICIARY_ALREADY_EXISTS',
        message: 'A beneficiary with these bank account details already exists.',
      });
    }

    const encrypted = this.encryptionService.encrypt(dto.accountNumber);
    const masked = maskAccountNumber(dto.accountNumber);

    const [created] = await this.databaseService.db
      .insert(beneficiaries)
      .values({
        userId,
        name: dto.name,
        category: dto.category,
        bankName: dto.bankName,
        bankCode: dto.bankCode,
        accountNumberEncrypted: encrypted,
        accountNumberMasked: masked,
        accountNumberHash,
        accountName: resolved.accountName,
        narration: dto.narration ?? null,
        currency: 'NGN',
      })
      .returning();

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'BENEFICIARY_CREATED',
      resourceType: 'beneficiary',
      resourceId: created!.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        category: created!.category,
        bankCode: created!.bankCode,
      },
    });

    if (this.notificationsService) {
      try {
        await this.notificationsService.dispatch({
          userId,
          eventType: 'beneficiary_added',
          idempotencyKey: `beneficiary-added:${created!.id}`,
          title: 'Beneficiary Added',
          body: `You added ${created!.name} (${created!.bankName}) as a payout destination.`,
          metadata: { beneficiaryId: created!.id },
        });
      } catch {
        // Non-blocking in-app alert; beneficiary creation already succeeded.
      }
    }

    return {
      id: created!.id,
      name: created!.name,
      category: created!.category,
      bankName: created!.bankName,
      bankCode: created!.bankCode,
      accountNumberMasked: created!.accountNumberMasked,
      accountName: created!.accountName,
      narration: created!.narration,
      currency: created!.currency,
      linkedRule: null,
      createdAt: created!.createdAt,
    };
  }

  async getBeneficiaryDetail(userId: string, beneficiaryId: string) {
    const beneficiary = await this.requireOwnedBeneficiary(
      userId,
      beneficiaryId,
    );
    const linkedRule = await this.getLinkedRule(beneficiary.id);

    const recentTransfers = await this.databaseService.db
      .select({
        id: externalTransfers.id,
        provider: externalTransfers.provider,
        providerReference: externalTransfers.providerReference,
        amountMinor: externalTransfers.amountMinor,
        feeMinor: externalTransfers.feeMinor,
        currency: externalTransfers.currency,
        status: externalTransfers.status,
        failureReason: externalTransfers.failureReason,
        createdAt: externalTransfers.createdAt,
      })
      .from(externalTransfers)
      .where(
        and(
          eq(externalTransfers.beneficiaryId, beneficiary.id),
          eq(externalTransfers.userId, userId),
        ),
      )
      .orderBy(desc(externalTransfers.createdAt))
      .limit(20);

    return {
      id: beneficiary.id,
      name: beneficiary.name,
      category: beneficiary.category,
      bankName: beneficiary.bankName,
      bankCode: beneficiary.bankCode,
      accountNumberMasked: beneficiary.accountNumberMasked,
      accountName: beneficiary.accountName,
      narration: beneficiary.narration,
      currency: beneficiary.currency,
      linkedRule,
      recentTransfers: recentTransfers.map((t) => ({
        ...t,
        amountMinor: t.amountMinor.toString(),
        feeMinor: t.feeMinor.toString(),
      })),
      createdAt: beneficiary.createdAt,
      updatedAt: beneficiary.updatedAt,
    };
  }

  async updateBeneficiary(
    userId: string,
    beneficiaryId: string,
    dto: UpdateBeneficiaryDto,
    meta: RequestMetadata,
  ) {
    const existing = await this.requireOwnedBeneficiary(userId, beneficiaryId);

    const nextBankCode = dto.bankCode ?? existing.bankCode;
    const bankOrAccountChanged =
      dto.bankCode !== undefined || dto.accountNumber !== undefined;

    let accountUpdates: {
      accountNumberEncrypted?: string;
      accountNumberMasked?: string;
      accountNumberHash?: string;
      accountName?: string;
    } = {};

    if (bankOrAccountChanged) {
      const plainAccountNumber =
        dto.accountNumber ??
        this.encryptionService.decrypt(existing.accountNumberEncrypted);

      const resolved = await this.paymentProvider.resolveBankAccount(
        nextBankCode,
        plainAccountNumber,
      );

      accountUpdates = {
        accountNumberEncrypted:
          this.encryptionService.encrypt(plainAccountNumber),
        accountNumberMasked: maskAccountNumber(plainAccountNumber),
        accountNumberHash: sha256Hex(
          `${userId}:${nextBankCode}:${plainAccountNumber}`,
        ),
        accountName: resolved.accountName,
      };
    }

    const now = new Date();
    const [updated] = await this.databaseService.db
      .update(beneficiaries)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.bankName !== undefined ? { bankName: dto.bankName } : {}),
        ...(dto.bankCode !== undefined ? { bankCode: dto.bankCode } : {}),
        ...(dto.narration !== undefined ? { narration: dto.narration } : {}),
        ...accountUpdates,
        updatedAt: now,
      })
      .where(
        and(
          eq(beneficiaries.id, beneficiaryId),
          eq(beneficiaries.userId, userId),
        ),
      )
      .returning();

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'BENEFICIARY_UPDATED',
      resourceType: 'beneficiary',
      resourceId: beneficiaryId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        updatedFields: Object.keys(dto),
        revalidated: bankOrAccountChanged,
      },
    });

    return {
      id: updated!.id,
      name: updated!.name,
      category: updated!.category,
      bankName: updated!.bankName,
      bankCode: updated!.bankCode,
      accountNumberMasked: updated!.accountNumberMasked,
      accountName: updated!.accountName,
      narration: updated!.narration,
      updatedAt: updated!.updatedAt,
    };
  }

  async deleteBeneficiary(
    userId: string,
    beneficiaryId: string,
    meta: RequestMetadata,
  ) {
    await this.requireOwnedBeneficiary(userId, beneficiaryId);
    const now = new Date();

    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(beneficiaries)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          and(
            eq(beneficiaries.id, beneficiaryId),
            eq(beneficiaries.userId, userId),
          ),
        );

      await tx
        .update(splitRules)
        .set({ status: 'deleted', updatedAt: now })
        .where(
          and(
            eq(splitRules.beneficiaryId, beneficiaryId),
            ne(splitRules.status, 'deleted'),
          ),
        );
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'BENEFICIARY_DELETED',
      resourceType: 'beneficiary',
      resourceId: beneficiaryId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return { deleted: true, id: beneficiaryId };
  }

  private async requireOwnedBeneficiary(userId: string, beneficiaryId: string) {
    const [beneficiary] = await this.databaseService.db
      .select()
      .from(beneficiaries)
      .where(
        and(
          eq(beneficiaries.id, beneficiaryId),
          eq(beneficiaries.userId, userId),
          isNull(beneficiaries.deletedAt),
        ),
      )
      .limit(1);

    if (!beneficiary) {
      throw new NotFoundException({
        code: 'BENEFICIARY_NOT_FOUND',
        message: 'Beneficiary not found.',
      });
    }

    return beneficiary;
  }

  private async getLinkedRule(beneficiaryId: string) {
    const [rule] = await this.databaseService.db
      .select({
        id: splitRules.id,
        name: splitRules.name,
        allocationMethod: splitRules.allocationMethod,
        fixedAmountMinor: splitRules.fixedAmountMinor,
        percentageBps: splitRules.percentageBps,
        priority: splitRules.priority,
        status: splitRules.status,
      })
      .from(splitRules)
      .where(
        and(
          eq(splitRules.beneficiaryId, beneficiaryId),
          ne(splitRules.status, 'deleted'),
        ),
      )
      .limit(1);

    if (!rule) {
      return null;
    }

    return {
      ...rule,
      fixedAmountMinor: rule.fixedAmountMinor?.toString() ?? null,
    };
  }
}
