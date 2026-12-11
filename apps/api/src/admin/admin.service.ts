import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { maskPhone } from '../common/security/pii-masker';
import { DatabaseService } from '../db/database.service';
import {
  adminUsers,
  auditLogs,
  beneficiaries,
  kycVerifications,
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  salaryAccounts,
  salaryPayments,
  splitExecutionItems,
  splitExecutions,
  splitRules,
  users,
  wallets,
} from '../db/schema';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from '../payments/ports/payment-provider.port';
import { SalaryPaymentsService } from '../payments/salary-payments.service';
import {
  AdminAuditLogsQueryDto,
  AdminInitiatePayInDto,
  AdminSalaryTransactionsQueryDto,
  AdminUsersQueryDto,
} from './dto/admin.dto';

@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly salaryPaymentsService: SalaryPaymentsService,
    @Inject(PAYMENT_PROVIDER) private readonly paymentProvider: PaymentProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  async getOverview() {
    const [userStats] = await this.databaseService.db
      .select({
        totalUsers: sql<string>`COUNT(*)`,
        verifiedUsers: sql<string>`COUNT(*) FILTER (WHERE ${users.emailVerifiedAt} IS NOT NULL AND ${users.kycStatus} = 'approved')`,
      })
      .from(users);

    const totalRegisteredUsers = Number(userStats?.totalUsers ?? '0');
    const verifiedUsers = Number(userStats?.verifiedUsers ?? '0');
    const unverifiedUsers = Math.max(0, totalRegisteredUsers - verifiedUsers);

    const [salaryStats] = await this.databaseService.db
      .select({
        liveTotal: sql<string>`COALESCE(SUM(${salaryPayments.grossAmountMinor}) FILTER (WHERE ${salaryPayments.isTestMode} = false AND ${salaryPayments.status} IN ('confirmed', 'split_in_progress', 'split_completed')), 0)`,
        testTotal: sql<string>`COALESCE(SUM(${salaryPayments.grossAmountMinor}) FILTER (WHERE ${salaryPayments.isTestMode} = true AND ${salaryPayments.status} IN ('confirmed', 'split_in_progress', 'split_completed')), 0)`,
      })
      .from(salaryPayments);

    const [execCount] = await this.databaseService.db
      .select({ count: sql<string>`COUNT(*)` })
      .from(splitExecutions);

    return {
      totalRegisteredUsers,
      verifiedUsers,
      unverifiedUsers,
      totalConfirmedLiveSalaryMinor: salaryStats?.liveTotal ?? '0',
      totalConfirmedTestSalaryMinor: salaryStats?.testTotal ?? '0',
      totalSplitExecutions: Number(execCount?.count ?? '0'),
    };
  }

  async listUsers(query: AdminUsersQueryDto) {
    const filters = [];
    if (query.kycStatus) {
      filters.push(eq(users.kycStatus, query.kycStatus));
    }
    if (query.q) {
      const pattern = `%${query.q}%`;
      filters.push(
        or(
          ilike(users.email, pattern),
          ilike(users.firstName, pattern),
          ilike(users.lastName, pattern),
        )!,
      );
    }

    const rows = await this.databaseService.db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        countryCode: users.countryCode,
        emailVerifiedAt: users.emailVerifiedAt,
        kycStatus: users.kycStatus,
        createdAt: users.createdAt,
        salaryAccountStatus: salaryAccounts.status,
        salaryAccountNumber: salaryAccounts.accountNumber,
      })
      .from(users)
      .leftJoin(salaryAccounts, eq(salaryAccounts.userId, users.id))
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(users.createdAt));

    const mapped = rows
      .map((u) => {
        const eligibleForTestPayIn =
          u.emailVerifiedAt !== null &&
          u.kycStatus === 'approved' &&
          u.salaryAccountStatus === 'active';
        return {
          id: u.id,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
          countryCode: u.countryCode,
          emailVerified: u.emailVerifiedAt !== null,
          kycStatus: u.kycStatus,
          salaryAccountStatus: u.salaryAccountStatus ?? 'not_provisioned',
          salaryAccountNumber: u.salaryAccountNumber,
          eligibleForTestPayIn,
          createdAt: u.createdAt,
        };
      })
      .filter((u) =>
        query.eligibleForPayIn === undefined
          ? true
          : u.eligibleForTestPayIn === query.eligibleForPayIn,
      );

    const total = mapped.length;
    const offset = (query.page - 1) * query.limit;
    return {
      users: mapped.slice(offset, offset + query.limit),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getUserDetail(userId: string) {
    const [user] = await this.databaseService.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Registered user not found.',
      });
    }

    const [latestKyc] = await this.databaseService.db
      .select({
        id: kycVerifications.id,
        region: kycVerifications.region,
        provider: kycVerifications.provider,
        idType: kycVerifications.idType,
        maskedIdentifier: kycVerifications.maskedIdentifier,
        status: kycVerifications.status,
        livenessStatus: kycVerifications.livenessStatus,
        verifiedAt: kycVerifications.verifiedAt,
      })
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, userId))
      .orderBy(desc(kycVerifications.createdAt))
      .limit(1);

    const [salaryAccount] = await this.databaseService.db
      .select()
      .from(salaryAccounts)
      .where(eq(salaryAccounts.userId, userId))
      .limit(1);

    const userWallets = await this.databaseService.db
      .select()
      .from(wallets)
      .where(and(eq(wallets.userId, userId), isNull(wallets.deletedAt)))
      .orderBy(desc(wallets.createdAt));

    const userBeneficiaries = await this.databaseService.db
      .select({
        id: beneficiaries.id,
        name: beneficiaries.name,
        category: beneficiaries.category,
        bankName: beneficiaries.bankName,
        accountNumberMasked: beneficiaries.accountNumberMasked,
        accountName: beneficiaries.accountName,
        createdAt: beneficiaries.createdAt,
      })
      .from(beneficiaries)
      .where(
        and(eq(beneficiaries.userId, userId), isNull(beneficiaries.deletedAt)),
      )
      .orderBy(desc(beneficiaries.createdAt));

    const rules = await this.databaseService.db
      .select()
      .from(splitRules)
      .where(and(eq(splitRules.userId, userId), ne(splitRules.status, 'deleted')))
      .orderBy(asc(splitRules.priority), asc(splitRules.createdAt));

    const payments = await this.databaseService.db
      .select()
      .from(salaryPayments)
      .where(eq(salaryPayments.userId, userId))
      .orderBy(desc(salaryPayments.createdAt))
      .limit(20);

    const executions = await this.databaseService.db
      .select()
      .from(splitExecutions)
      .where(eq(splitExecutions.userId, userId))
      .orderBy(desc(splitExecutions.createdAt))
      .limit(20);

    const walletWithBalances = await Promise.all(
      userWallets.map(async (w) => {
        const [la] = await this.databaseService.db
          .select({ id: ledgerAccounts.id })
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.walletId, w.id))
          .limit(1);
        const bal = la ? await this.getAccountAvailableBalance(la.id) : 0n;
        return {
          id: w.id,
          name: w.name,
          category: w.category,
          currency: w.currency,
          availableBalanceMinor: bal.toString(),
          targetAmountMinor: w.targetAmountMinor?.toString() ?? null,
        };
      }),
    );

    const ineligibilityReason = this.getPayInIneligibilityReason(
      user.emailVerifiedAt !== null,
      user.kycStatus,
      salaryAccount?.status,
    );

    return {
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        countryCode: user.countryCode,
        phoneNumberMasked: user.phoneNumber ? maskPhone(user.phoneNumber) : null,
        emailVerified: user.emailVerifiedAt !== null,
        kycStatus: user.kycStatus,
        expectedSalaryDay: user.expectedSalaryDay,
        createdAt: user.createdAt,
      },
      eligibleForTestPayIn: ineligibilityReason === null,
      ineligibilityReason,
      latestKyc: latestKyc ?? null,
      salaryAccount: salaryAccount ?? null,
      wallets: walletWithBalances,
      beneficiaries: userBeneficiaries,
      splitRules: rules.map((r) => ({
        id: r.id,
        name: r.name,
        destinationType: r.destinationType,
        destinationId: r.walletId ?? r.beneficiaryId,
        allocationMethod: r.allocationMethod,
        fixedAmountMinor: r.fixedAmountMinor?.toString() ?? null,
        percentageBps: r.percentageBps,
        priority: r.priority,
        status: r.status,
      })),
      salaryTransactions: payments.map((p) => ({
        id: p.id,
        provider: p.provider,
        providerReference: p.providerReference,
        grossAmountMinor: p.grossAmountMinor.toString(),
        currency: p.currency,
        status: p.status,
        source: p.source,
        isTestMode: p.isTestMode,
        confirmedAt: p.confirmedAt,
        createdAt: p.createdAt,
      })),
      splitExecutions: executions.map((e) => ({
        id: e.id,
        salaryPaymentId: e.salaryPaymentId,
        triggerType: e.triggerType,
        sourceAmountMinor: e.sourceAmountMinor.toString(),
        allocatedToWalletsMinor: e.allocatedToWalletsMinor.toString(),
        transferredToBeneficiariesMinor:
          e.transferredToBeneficiariesMinor.toString(),
        remainingAmountMinor: e.remainingAmountMinor.toString(),
        status: e.status,
        createdAt: e.createdAt,
      })),
    };
  }

  async listSalaryTransactions(query: AdminSalaryTransactionsQueryDto) {
    const filters = [];
    if (query.userId) filters.push(eq(salaryPayments.userId, query.userId));
    if (query.status) filters.push(eq(salaryPayments.status, query.status));
    if (query.isTestMode !== undefined) {
      filters.push(eq(salaryPayments.isTestMode, query.isTestMode));
    }
    if (query.from) {
      filters.push(
        gte(salaryPayments.createdAt, new Date(`${query.from}T00:00:00.000Z`)),
      );
    }
    if (query.to) {
      filters.push(
        lte(salaryPayments.createdAt, new Date(`${query.to}T23:59:59.999Z`)),
      );
    }

    const rows = await this.databaseService.db
      .select({
        id: salaryPayments.id,
        userId: salaryPayments.userId,
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        provider: salaryPayments.provider,
        providerReference: salaryPayments.providerReference,
        grossAmountMinor: salaryPayments.grossAmountMinor,
        currency: salaryPayments.currency,
        status: salaryPayments.status,
        source: salaryPayments.source,
        isTestMode: salaryPayments.isTestMode,
        initiatedByAdminId: salaryPayments.initiatedByAdminId,
        confirmedAt: salaryPayments.confirmedAt,
        createdAt: salaryPayments.createdAt,
      })
      .from(salaryPayments)
      .innerJoin(users, eq(salaryPayments.userId, users.id))
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(salaryPayments.createdAt));

    const total = rows.length;
    const offset = (query.page - 1) * query.limit;
    return {
      salaryTransactions: rows.slice(offset, offset + query.limit).map((r) => ({
        ...r,
        grossAmountMinor: r.grossAmountMinor.toString(),
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getSalaryTransactionDetail(paymentId: string) {
    const [payment] = await this.databaseService.db
      .select()
      .from(salaryPayments)
      .where(eq(salaryPayments.id, paymentId))
      .limit(1);

    if (!payment) {
      throw new NotFoundException({
        code: 'SALARY_TRANSACTION_NOT_FOUND',
        message: 'Salary transaction not found.',
      });
    }

    const [execution] = await this.databaseService.db
      .select()
      .from(splitExecutions)
      .where(eq(splitExecutions.salaryPaymentId, payment.id))
      .limit(1);

    const items = execution
      ? await this.databaseService.db
          .select()
          .from(splitExecutionItems)
          .where(eq(splitExecutionItems.executionId, execution.id))
          .orderBy(asc(splitExecutionItems.prioritySnapshot))
      : [];

    return {
      salaryTransaction: {
        ...payment,
        grossAmountMinor: payment.grossAmountMinor.toString(),
      },
      splitExecution: execution
        ? {
            ...execution,
            sourceAmountMinor: execution.sourceAmountMinor.toString(),
            allocatedToWalletsMinor:
              execution.allocatedToWalletsMinor.toString(),
            transferredToBeneficiariesMinor:
              execution.transferredToBeneficiariesMinor.toString(),
            remainingAmountMinor: execution.remainingAmountMinor.toString(),
          }
        : null,
      items: items.map((i) => ({
        ...i,
        requestedAmountMinor: i.requestedAmountMinor.toString(),
        executedAmountMinor: i.executedAmountMinor.toString(),
        availableAtEvaluationMinor: i.availableAtEvaluationMinor.toString(),
      })),
    };
  }

  async initiateTestSalaryPayIn(
    adminId: string,
    dto: AdminInitiatePayInDto,
    meta: RequestMetadata,
  ) {
    const [user] = await this.databaseService.db
      .select()
      .from(users)
      .where(eq(users.id, dto.userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Target user not found.',
      });
    }

    const [account] = await this.databaseService.db
      .select()
      .from(salaryAccounts)
      .where(eq(salaryAccounts.userId, user.id))
      .limit(1);

    const reason = this.getPayInIneligibilityReason(
      user.emailVerifiedAt !== null,
      user.kycStatus,
      account?.status,
    );

    if (reason || !account?.accountNumber) {
      throw new BadRequestException({
        code: 'USER_NOT_ELIGIBLE_FOR_PAYIN',
        message:
          reason ??
          'User must be verified and have an active salary account before initiating a pay-in.',
      });
    }

    const refKey =
      dto.idempotencyKey ?? `adm_${randomUUID().replace(/-/g, '').slice(0, 16)}`;

    const payInResult = await this.paymentProvider.payIn({
      userId: user.id,
      accountNumber: account.accountNumber,
      amountMinor: dto.amountMinor,
      currency: account.currency,
      reference: refKey,
      isTestMode: true,
    });

    await this.auditLogger.record({
      actorType: 'admin',
      actorId: adminId,
      action: 'ADMIN_TEST_SALARY_PAYIN_INITIATED',
      resourceType: 'salary_account',
      resourceId: account.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        targetUserId: user.id,
        amountMinor: dto.amountMinor.toString(),
        provider: payInResult.provider,
        providerReference: payInResult.providerReference,
        payInStatus: payInResult.status,
      },
    });

    if (payInResult.status === 'failed') {
      throw new BadRequestException({
        code: 'PROVIDER_PAYIN_FAILED',
        message: 'Provider test pay-in could not be completed.',
      });
    }

    if (payInResult.status === 'pending') {
      const [pendingPayment] = await this.databaseService.db
        .insert(salaryPayments)
        .values({
          userId: user.id,
          salaryAccountId: account.id,
          provider: payInResult.provider,
          providerReference: payInResult.providerReference,
          idempotencyKey: `admin-payin:${refKey}`,
          grossAmountMinor: dto.amountMinor,
          currency: account.currency,
          status: 'pending',
          source: 'admin_test_payin',
          initiatedByAdminId: adminId,
          isTestMode: true,
          metadata: payInResult.rawPayload,
        })
        .returning();

      return {
        status: 'pending_provider_confirmation',
        submittedAmountMinor: dto.amountMinor.toString(),
        confirmedAmountMinor: null,
        salaryPayment: {
          ...pendingPayment!,
          grossAmountMinor: pendingPayment!.grossAmountMinor.toString(),
        },
        splitExecution: null,
      };
    }

    const ingested =
      await this.salaryPaymentsService.ingestConfirmedSalaryPayment(
        {
          provider: payInResult.provider,
          providerReference: payInResult.providerReference,
          idempotencyKey: `admin-payin:${refKey}`,
          salaryAccountId: account.id,
          amountMinor: dto.amountMinor,
          currency: account.currency,
          source: 'admin_test_payin',
          initiatedByAdminId: adminId,
          isTestMode: true,
          metadata: { initiatedByAdminId: adminId },
        },
        meta,
      );

    return {
      status: 'confirmed',
      submittedAmountMinor: dto.amountMinor.toString(),
      confirmedAmountMinor: dto.amountMinor.toString(),
      ...ingested,
    };
  }

  async listAdminPayInRuns(page = 1, limit = 20) {
    const rows = await this.databaseService.db
      .select({
        id: salaryPayments.id,
        userId: salaryPayments.userId,
        userEmail: users.email,
        adminId: salaryPayments.initiatedByAdminId,
        adminEmail: adminUsers.email,
        provider: salaryPayments.provider,
        providerReference: salaryPayments.providerReference,
        grossAmountMinor: salaryPayments.grossAmountMinor,
        currency: salaryPayments.currency,
        status: salaryPayments.status,
        isTestMode: salaryPayments.isTestMode,
        confirmedAt: salaryPayments.confirmedAt,
        createdAt: salaryPayments.createdAt,
      })
      .from(salaryPayments)
      .innerJoin(users, eq(salaryPayments.userId, users.id))
      .leftJoin(adminUsers, eq(salaryPayments.initiatedByAdminId, adminUsers.id))
      .where(eq(salaryPayments.source, 'admin_test_payin'))
      .orderBy(desc(salaryPayments.createdAt));

    const total = rows.length;
    const offset = (page - 1) * limit;
    return {
      runs: rows.slice(offset, offset + limit).map((r) => ({
        ...r,
        grossAmountMinor: r.grossAmountMinor.toString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async listAuditLogs(query: AdminAuditLogsQueryDto) {
    const filters = [];
    if (query.actorType) filters.push(eq(auditLogs.actorType, query.actorType));
    if (query.action) filters.push(ilike(auditLogs.action, `%${query.action}%`));

    const rows = await this.databaseService.db
      .select()
      .from(auditLogs)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(auditLogs.createdAt))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return {
      auditLogs: rows,
      pagination: { page: query.page, limit: query.limit },
    };
  }

  private getPayInIneligibilityReason(
    emailVerified: boolean,
    kycStatus: string,
    salaryAccountStatus?: string,
  ): string | null {
    if (!emailVerified) {
      return 'User email is not verified.';
    }
    if (kycStatus !== 'approved') {
      return `User KYC status is "${kycStatus}" (must be approved).`;
    }
    if (salaryAccountStatus !== 'active') {
      return `User salary account is "${salaryAccountStatus ?? 'not_provisioned'}" (must be active).`;
    }
    return null;
  }

  private async getAccountAvailableBalance(accountId: string): Promise<bigint> {
    const [row] = await this.databaseService.db
      .select({
        available: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${ledgerTransactions.status} = 'posted' AND ${ledgerEntries.entryType} = 'credit' THEN ${ledgerEntries.amountMinor}
            WHEN ${ledgerTransactions.status} IN ('posted', 'pending') AND ${ledgerEntries.entryType} = 'debit' THEN -${ledgerEntries.amountMinor}
            ELSE 0
          END
        ), 0)`,
      })
      .from(ledgerEntries)
      .innerJoin(
        ledgerTransactions,
        eq(ledgerEntries.transactionId, ledgerTransactions.id),
      )
      .where(eq(ledgerEntries.accountId, accountId));

    return BigInt(row?.available ?? '0');
  }
}
