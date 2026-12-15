import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { EncryptionService } from '../common/security/encryption.service';
import { DatabaseService } from '../db/database.service';
import {
  kycVerifications,
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  salaryAccounts,
  users,
} from '../db/schema';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from '../payments/ports/payment-provider.port';
import { computeNextExpectedSalaryDate } from './salary-date.utils';

@Injectable()
export class SalaryAccountsService {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(PAYMENT_PROVIDER) private readonly paymentProvider: PaymentProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
    @Optional() private readonly encryptionService?: EncryptionService,
  ) {}

  async getSalaryAccount(userId: string) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        emailVerifiedAt: users.emailVerifiedAt,
        kycStatus: users.kycStatus,
        expectedSalaryDay: users.expectedSalaryDay,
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

    const [account] = await this.databaseService.db
      .select()
      .from(salaryAccounts)
      .where(eq(salaryAccounts.userId, userId))
      .limit(1);

    const availableBalanceMinor = account
      ? await this.getSalaryAccountLedgerBalance(account.id)
      : 0n;

    const nextExpectedSalaryDate = computeNextExpectedSalaryDate(
      user.expectedSalaryDay,
    );

    const kycApproved =
      user.emailVerifiedAt !== null && user.kycStatus === 'approved';

    return {
      status: account?.status ?? 'not_provisioned',
      account: account
        ? {
            id: account.id,
            provider: account.provider,
            accountName: account.accountName,
            accountNumber: account.accountNumber,
            bankName: account.bankName,
            currency: account.currency,
            provisionedAt: account.provisionedAt,
            failureReason: account.failureReason,
          }
        : null,
      availableBalanceMinor: availableBalanceMinor.toString(),
      currency: account?.currency ?? 'NGN',
      expectedSalaryDay: user.expectedSalaryDay,
      nextExpectedSalaryDate,
      nextExpectedSplitDate: nextExpectedSalaryDate,
      isExpectedDateEstimate: true,
      capabilities: {
        walletToSalaryAccount:
          this.paymentProvider.supportsWalletToSalaryMovement,
      },
      prompt: !kycApproved
        ? 'Complete identity verification (KYC) to unlock your dedicated salary collection account.'
        : !account
          ? 'Your account is eligible. Provision your dedicated salary collection account to receive salary.'
          : account.status === 'pending'
            ? 'Your salary collection account provisioning is in progress.'
            : account.status === 'failed'
              ? (account.failureReason ??
                'Salary account provisioning failed. Please retry.')
              : null,
    };
  }

  async provisionSalaryAccount(userId: string, meta: RequestMetadata) {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        phoneNumber: users.phoneNumber,
        countryCode: users.countryCode,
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

    if (!user.phoneNumber) {
      throw new BadRequestException({
        code: 'PROFILE_SETUP_REQUIRED',
        message: 'Phone number is required before provisioning a salary account.',
      });
    }

    const [existing] = await this.databaseService.db
      .select()
      .from(salaryAccounts)
      .where(eq(salaryAccounts.userId, userId))
      .limit(1);

    if (existing && existing.status === 'active') {
      const balance = await this.getSalaryAccountLedgerBalance(existing.id);
      return {
        id: existing.id,
        status: existing.status,
        provider: existing.provider,
        accountName: existing.accountName,
        accountNumber: existing.accountNumber,
        bankName: existing.bankName,
        currency: existing.currency,
        availableBalanceMinor: balance.toString(),
        provisionedAt: existing.provisionedAt,
      };
    }

    const currency = user.countryCode === 'NG' ? 'NGN' : 'USD';
    const identity = await this.resolveCustomerIdentity(user.id);
    const result = await this.paymentProvider.provisionVirtualAccount({
      userId: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      currency,
      ...(identity ? { identity } : {}),
    });

    const now = new Date();
    const saved = await this.databaseService.db.transaction(async (tx) => {
      let accountRow;
      if (existing) {
        const [updated] = await tx
          .update(salaryAccounts)
          .set({
            provider: result.provider,
            providerAccountId: result.providerAccountId,
            accountName: result.accountName,
            accountNumber: result.accountNumber,
            bankName: result.bankName,
            bankCode: result.bankCode,
            currency: result.currency,
            status: result.status,
            failureReason: result.failureReason ?? null,
            provisionedAt: result.status === 'active' ? now : null,
            updatedAt: now,
          })
          .where(eq(salaryAccounts.id, existing.id))
          .returning();
        accountRow = updated!;
      } else {
        const [inserted] = await tx
          .insert(salaryAccounts)
          .values({
            userId: user.id,
            provider: result.provider,
            providerAccountId: result.providerAccountId,
            accountName: result.accountName,
            accountNumber: result.accountNumber,
            bankName: result.bankName,
            bankCode: result.bankCode,
            currency: result.currency,
            status: result.status,
            failureReason: result.failureReason ?? null,
            provisionedAt: result.status === 'active' ? now : null,
          })
          .returning();
        accountRow = inserted!;
      }

      const [existingLedger] = await tx
        .select({ id: ledgerAccounts.id })
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.salaryAccountId, accountRow.id))
        .limit(1);

      if (!existingLedger) {
        await tx.insert(ledgerAccounts).values({
          userId: user.id,
          salaryAccountId: accountRow.id,
          accountType: 'salary_collection',
          currency: accountRow.currency,
          normalBalance: 'credit',
        });
      }

      return accountRow;
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action:
        saved.status === 'active'
          ? 'SALARY_ACCOUNT_PROVISIONED'
          : 'SALARY_ACCOUNT_PROVISION_STATUS',
      resourceType: 'salary_account',
      resourceId: saved.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        provider: saved.provider,
        status: saved.status,
      },
    });

    const balance = await this.getSalaryAccountLedgerBalance(saved.id);
    return {
      id: saved.id,
      status: saved.status,
      provider: saved.provider,
      accountName: saved.accountName,
      accountNumber: saved.accountNumber,
      bankName: saved.bankName,
      currency: saved.currency,
      availableBalanceMinor: balance.toString(),
      provisionedAt: saved.provisionedAt,
      failureReason: saved.failureReason,
    };
  }

  private async getSalaryAccountLedgerBalance(
    salaryAccountId: string,
  ): Promise<bigint> {
    const [ledgerAccount] = await this.databaseService.db
      .select({ id: ledgerAccounts.id })
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.salaryAccountId, salaryAccountId))
      .limit(1);

    if (!ledgerAccount) {
      return 0n;
    }

    const [row] = await this.databaseService.db
      .select({
        balance: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerEntries.entryType} = 'credit' THEN ${ledgerEntries.amountMinor} ELSE -${ledgerEntries.amountMinor} END), 0)`,
      })
      .from(ledgerEntries)
      .innerJoin(
        ledgerTransactions,
        eq(ledgerEntries.transactionId, ledgerTransactions.id),
      )
      .where(
        sql`${ledgerEntries.accountId} = ${ledgerAccount.id} AND ${ledgerTransactions.status} = 'posted'`,
      );

    return BigInt(row?.balance ?? '0');
  }

  private async resolveCustomerIdentity(
    userId: string,
  ): Promise<{ type: 'Bvn' | 'Nin'; number: string } | undefined> {
    if (!this.encryptionService) {
      return undefined;
    }

    const [verification] = await this.databaseService.db
      .select({
        idType: kycVerifications.idType,
        encryptedIdentifier: kycVerifications.encryptedIdentifier,
      })
      .from(kycVerifications)
      .where(
        and(
          eq(kycVerifications.userId, userId),
          eq(kycVerifications.status, 'approved'),
        ),
      )
      .orderBy(desc(kycVerifications.verifiedAt), desc(kycVerifications.createdAt))
      .limit(1);

    if (
      !verification ||
      (verification.idType !== 'bvn' && verification.idType !== 'nin')
    ) {
      return undefined;
    }

    try {
      const decrypted = this.encryptionService.decrypt(
        verification.encryptedIdentifier,
      );
      return {
        type: verification.idType === 'bvn' ? 'Bvn' : 'Nin',
        number: decrypted,
      };
    } catch {
      return undefined;
    }
  }
}
