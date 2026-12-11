import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { maskGovernmentId, maskPhone } from '../common/security/pii-masker';
import { DatabaseService } from '../db/database.service';
import {
  beneficiaries,
  externalTransfers,
  kycVerifications,
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  notifications,
  salaryAccounts,
  salaryPayments,
  splitExecutions,
  splitRules,
  users,
  wallets,
} from '../db/schema';
import { computeNextExpectedSalaryDate } from '../salary-accounts/salary-date.utils';
import {
  DashboardQueryDto,
  StatementQueryDto,
  TransactionHistoryQueryDto,
} from './dto/reporting.dto';
import {
  buildCsvDocument,
  buildPdfDocument,
} from './utils/document-export.utils';

function formatMinorToMajor(minor: bigint, currency: string): string {
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${currency} ${whole.toString()}.${frac}`;
}

function resolveDateRange(
  from?: string,
  to?: string,
): { start: Date; end: Date; fromLabel: string; toLabel: string } {
  const now = new Date();
  const defaultStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0),
  );
  const defaultEnd = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      23,
      59,
      59,
      999,
    ),
  );

  const start = from ? new Date(`${from}T00:00:00.000Z`) : defaultStart;
  const end = to ? new Date(`${to}T23:59:59.999Z`) : defaultEnd;

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new BadRequestException({
      code: 'INVALID_DATE_RANGE',
      message: 'Invalid date range provided.',
    });
  }
  if (start > end) {
    throw new BadRequestException({
      code: 'INVALID_DATE_RANGE',
      message: '"from" date cannot be after "to" date.',
    });
  }

  return {
    start,
    end,
    fromLabel: start.toISOString().slice(0, 10),
    toLabel: end.toISOString().slice(0, 10),
  };
}

@Injectable()
export class ReportingService {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  async getDashboardSummary(userId: string, query: DashboardQueryDto) {
    const { start, end, fromLabel, toLabel } = resolveDateRange(
      query.from,
      query.to,
    );

    const [user] = await this.databaseService.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Customer account not found.',
      });
    }

    const [salaryAccount] = await this.databaseService.db
      .select()
      .from(salaryAccounts)
      .where(eq(salaryAccounts.userId, userId))
      .limit(1);

    const userLedgerAccounts = await this.databaseService.db
      .select()
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.userId, userId));

    const salaryLedgerAccount = userLedgerAccounts.find(
      (a) => a.salaryAccountId === salaryAccount?.id,
    );

    const salaryAvailableMinor = salaryLedgerAccount
      ? await this.getAccountAvailableBalance(salaryLedgerAccount.id)
      : 0n;

    const [confirmedSalaryAgg] = await this.databaseService.db
      .select({
        total: sql<string>`COALESCE(SUM(${salaryPayments.grossAmountMinor}), 0)`,
      })
      .from(salaryPayments)
      .where(
        and(
          eq(salaryPayments.userId, userId),
          gte(salaryPayments.createdAt, start),
          lte(salaryPayments.createdAt, end),
          sql`${salaryPayments.status} IN ('confirmed', 'split_in_progress', 'split_completed')`,
        ),
      );

    const walletRows = await this.databaseService.db
      .select()
      .from(wallets)
      .where(and(eq(wallets.userId, userId), isNull(wallets.deletedAt)))
      .orderBy(desc(wallets.createdAt));

    let totalWalletBalanceMinor = 0n;
    const walletSummaries = await Promise.all(
      walletRows.map(async (w) => {
        const la = userLedgerAccounts.find((a) => a.walletId === w.id);
        const bal = la ? await this.getAccountAvailableBalance(la.id) : 0n;
        totalWalletBalanceMinor += bal;
        return {
          id: w.id,
          name: w.name,
          category: w.category,
          currency: w.currency,
          availableBalanceMinor: bal.toString(),
          targetAmountMinor: w.targetAmountMinor?.toString() ?? null,
          targetProgressPercent:
            w.targetAmountMinor && w.targetAmountMinor > 0n
              ? Number((bal * 10000n) / w.targetAmountMinor) / 100
              : null,
        };
      }),
    );

    const [allocatedAgg] = await this.databaseService.db
      .select({
        walletsTotal: sql<string>`COALESCE(SUM(${splitExecutions.allocatedToWalletsMinor}), 0)`,
        beneficiariesTotal: sql<string>`COALESCE(SUM(${splitExecutions.transferredToBeneficiariesMinor}), 0)`,
      })
      .from(splitExecutions)
      .where(
        and(
          eq(splitExecutions.userId, userId),
          gte(splitExecutions.createdAt, start),
          lte(splitExecutions.createdAt, end),
        ),
      );

    const totalAllocatedMinor =
      BigInt(allocatedAgg?.walletsTotal ?? '0') +
      BigInt(allocatedAgg?.beneficiariesTotal ?? '0');

    const [activeRuleCountRow] = await this.databaseService.db
      .select({ count: sql<string>`COUNT(*)` })
      .from(splitRules)
      .where(
        and(eq(splitRules.userId, userId), eq(splitRules.status, 'active')),
      );
    const activeRuleCount = Number(activeRuleCountRow?.count ?? '0');

    const recentSplits = await this.databaseService.db
      .select()
      .from(splitExecutions)
      .where(eq(splitExecutions.userId, userId))
      .orderBy(desc(splitExecutions.createdAt))
      .limit(5);

    const recentTx = await this.listTransactions(userId, {
      page: 1,
      limit: 10,
    });

    const nextExpectedSalaryDate = computeNextExpectedSalaryDate(
      user.expectedSalaryDay,
    );
    const salaryReceivedMinor = BigInt(confirmedSalaryAgg?.total ?? '0');
    const kycApproved =
      user.emailVerifiedAt !== null && user.kycStatus === 'approved';

    const onboardingPrompts: string[] = [];
    if (!user.countryCode || !user.phoneNumber) {
      onboardingPrompts.push('Complete profile setup (country and phone).');
    } else if (!kycApproved) {
      onboardingPrompts.push(
        `Complete identity verification (current status: ${user.kycStatus}).`,
      );
    } else if (!salaryAccount || salaryAccount.status !== 'active') {
      onboardingPrompts.push('Provision your dedicated salary collection account.');
    }

    return {
      period: { from: fromLabel, to: toLabel },
      salaryAccount: salaryAccount
        ? {
            id: salaryAccount.id,
            status: salaryAccount.status,
            accountName: salaryAccount.accountName,
            accountNumber: salaryAccount.accountNumber,
            bankName: salaryAccount.bankName,
            currency: salaryAccount.currency,
            availableBalanceMinor: salaryAvailableMinor.toString(),
          }
        : null,
      summary: {
        currency: salaryAccount?.currency ?? 'NGN',
        salaryReceivedMinor: salaryReceivedMinor.toString(),
        totalAllocatedMinor: totalAllocatedMinor.toString(),
        totalWalletBalanceMinor: totalWalletBalanceMinor.toString(),
        salaryRemainingMinor: salaryAvailableMinor.toString(),
      },
      schedule: {
        expectedSalaryDay: user.expectedSalaryDay,
        nextExpectedSalaryDate,
        nextExpectedSplitDate: nextExpectedSalaryDate,
        isEstimate: true,
        salaryStatusForPeriod:
          user.expectedSalaryDay === null
            ? 'not_configured'
            : salaryReceivedMinor > 0n
              ? 'received'
              : 'awaited',
      },
      eligibleToRunNow:
        kycApproved &&
        salaryAccount?.status === 'active' &&
        salaryAvailableMinor > 0n &&
        activeRuleCount > 0,
      wallets: walletSummaries,
      recentSplits: recentSplits.map((s) => ({
        id: s.id,
        triggerType: s.triggerType,
        sourceAmountMinor: s.sourceAmountMinor.toString(),
        allocatedToWalletsMinor: s.allocatedToWalletsMinor.toString(),
        transferredToBeneficiariesMinor:
          s.transferredToBeneficiariesMinor.toString(),
        remainingAmountMinor: s.remainingAmountMinor.toString(),
        currency: s.currency,
        status: s.status,
        createdAt: s.createdAt,
      })),
      recentTransactions: recentTx.transactions,
      onboardingPrompts,
    };
  }

  async listTransactions(userId: string, query: TransactionHistoryQueryDto) {
    const userLedgerAccounts = await this.databaseService.db
      .select()
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.userId, userId));

    if (userLedgerAccounts.length === 0) {
      return {
        transactions: [],
        pagination: {
          page: query.page,
          limit: query.limit,
          total: 0,
          totalPages: 0,
        },
      };
    }

    const accountIds = userLedgerAccounts.map((a) => a.id);
    const filters = [inArray(ledgerEntries.accountId, accountIds)];

    if (query.txType) {
      filters.push(eq(ledgerTransactions.txType, query.txType));
    }
    if (query.status) {
      filters.push(eq(ledgerTransactions.status, query.status));
    }
    if (query.q) {
      const pattern = `%${query.q}%`;
      filters.push(
        or(
          ilike(ledgerTransactions.reference, pattern),
          ilike(ledgerTransactions.description, pattern),
        )!,
      );
    }
    if (query.walletId) {
      const walletAcc = userLedgerAccounts.find(
        (a) => a.walletId === query.walletId,
      );
      if (!walletAcc) {
        return {
          transactions: [],
          pagination: {
            page: query.page,
            limit: query.limit,
            total: 0,
            totalPages: 0,
          },
        };
      }
      filters.push(eq(ledgerEntries.accountId, walletAcc.id));
    }
    if (query.from) {
      filters.push(
        gte(ledgerTransactions.createdAt, new Date(`${query.from}T00:00:00.000Z`)),
      );
    }
    if (query.to) {
      filters.push(
        lte(ledgerTransactions.createdAt, new Date(`${query.to}T23:59:59.999Z`)),
      );
    }
    if (query.beneficiaryId) {
      filters.push(
        sql`EXISTS (
          SELECT 1 FROM external_transfers et
          WHERE et.ledger_transaction_id = ${ledgerTransactions.id}
            AND et.beneficiary_id = ${query.beneficiaryId}
        )`,
      );
    }

    const matchingTxIdsRows = await this.databaseService.db
      .selectDistinct({
        id: ledgerTransactions.id,
        createdAt: ledgerTransactions.createdAt,
      })
      .from(ledgerTransactions)
      .innerJoin(
        ledgerEntries,
        eq(ledgerEntries.transactionId, ledgerTransactions.id),
      )
      .where(and(...filters))
      .orderBy(desc(ledgerTransactions.createdAt));

    const total = matchingTxIdsRows.length;
    const offset = (query.page - 1) * query.limit;
    const pageIds = matchingTxIdsRows
      .slice(offset, offset + query.limit)
      .map((r) => r.id);

    if (pageIds.length === 0) {
      return {
        transactions: [],
        pagination: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: Math.ceil(total / query.limit),
        },
      };
    }

    const enriched = await this.enrichTransactions(userId, pageIds);
    return {
      transactions: enriched,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getTransactionDetail(userId: string, transactionId: string) {
    const owned = await this.verifyOwnedTransaction(userId, transactionId);
    if (!owned) {
      throw new NotFoundException({
        code: 'TRANSACTION_NOT_FOUND',
        message: 'Transaction record not found.',
      });
    }

    const [detail] = await this.enrichTransactions(userId, [transactionId]);
    if (!detail) {
      throw new NotFoundException({
        code: 'TRANSACTION_NOT_FOUND',
        message: 'Transaction record not found.',
      });
    }

    return detail;
  }

  async getTransactionReceipt(
    userId: string,
    transactionId: string,
    format: 'json' | 'pdf',
  ) {
    const detail = await this.getTransactionDetail(userId, transactionId);
    if (detail.status !== 'posted') {
      throw new BadRequestException({
        code: 'RECEIPT_UNAVAILABLE_FOR_STATUS',
        message: `Receipts are only available for completed transactions (current status: ${detail.status}).`,
      });
    }

    const receipt = {
      receiptNumber: `RCP-${detail.reference}`,
      transactionId: detail.id,
      reference: detail.reference,
      txType: detail.txType,
      status: detail.status,
      amountMinor: detail.amountMinor,
      feeMinor: detail.feeMinor,
      currency: detail.currency,
      source: detail.source,
      destination: detail.destination,
      providerReference: detail.providerReference,
      description: detail.description,
      date: (detail.postedAt ?? detail.createdAt).toISOString(),
    };

    if (format === 'json') {
      return receipt;
    }

    const buffer = buildPdfDocument({
      title: 'PaySplit Transaction Receipt',
      subtitle: `Receipt #: ${receipt.receiptNumber}`,
      lines: [
        `Transaction Reference: ${receipt.reference}`,
        `Transaction Type: ${receipt.txType}`,
        `Status: ${receipt.status.toUpperCase()}`,
        `Date: ${receipt.date}`,
        `Amount: ${formatMinorToMajor(BigInt(receipt.amountMinor), receipt.currency)}`,
        `Fee: ${formatMinorToMajor(BigInt(receipt.feeMinor), receipt.currency)}`,
        `Source: ${receipt.source}`,
        `Destination: ${receipt.destination}`,
        `Provider Reference: ${receipt.providerReference ?? 'N/A (Internal Ledger)'}`,
        `Description: ${receipt.description}`,
      ],
      footer: 'PaySplit authoritative ledger receipt — generated electronically.',
    });

    return {
      filename: `paysplit-receipt-${detail.reference}.pdf`,
      contentType: 'application/pdf',
      buffer,
    };
  }

  async generateStatement(userId: string, query: StatementQueryDto) {
    const { start, end, fromLabel, toLabel } = resolveDateRange(
      query.from,
      query.to,
    );

    const [user] = await this.databaseService.db
      .select({
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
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

    const history = await this.listTransactions(userId, {
      page: 1,
      limit: 1000,
      from: fromLabel,
      to: toLabel,
    });

    // Reconcile statement totals directly from authoritative transaction rows
    let totalCreditsMinor = 0n;
    let totalDebitsMinor = 0n;
    let currency = 'NGN';

    for (const tx of history.transactions) {
      currency = tx.currency;
      if (tx.status !== 'posted') {
        continue;
      }
      const amt = BigInt(tx.amountMinor);
      if (tx.txType === 'salary_receipt' || tx.txType === 'refund') {
        totalCreditsMinor += amt;
      } else if (tx.txType === 'beneficiary_payout' || tx.txType === 'fee') {
        totalDebitsMinor += amt;
      }
    }

    const netMinor = totalCreditsMinor - totalDebitsMinor;

    if (query.format === 'csv') {
      const headers = [
        'Date',
        'Reference',
        'Type',
        'Status',
        'Description',
        'Source',
        'Destination',
        'Currency',
        'AmountMinor',
        'FeeMinor',
        'ProviderReference',
      ];
      const rows = history.transactions.map((t) => [
        (t.postedAt ?? t.createdAt).toISOString(),
        t.reference,
        t.txType,
        t.status,
        t.description,
        t.source,
        t.destination,
        t.currency,
        t.amountMinor,
        t.feeMinor,
        t.providerReference ?? '',
      ]);
      rows.push([]);
      rows.push([
        'SUMMARY',
        `Period ${fromLabel} to ${toLabel}`,
        `TotalCreditsMinor=${totalCreditsMinor.toString()}`,
        `TotalDebitsMinor=${totalDebitsMinor.toString()}`,
        `NetMinor=${netMinor.toString()}`,
        `Count=${history.transactions.length}`,
      ]);

      return {
        filename: `paysplit-statement-${fromLabel}-to-${toLabel}.csv`,
        contentType: 'text/csv; charset=utf-8',
        buffer: Buffer.from(buildCsvDocument(headers, rows), 'utf8'),
      };
    }

    const lines: string[] = [
      `Account Holder: ${user.firstName} ${user.lastName} (${user.email})`,
      `Statement Period: ${fromLabel} to ${toLabel} (Generated ${new Date().toISOString()})`,
      `Confirmed Inflows: ${formatMinorToMajor(totalCreditsMinor, currency)}`,
      `Confirmed External Payouts/Fees: ${formatMinorToMajor(totalDebitsMinor, currency)}`,
      `Net Flow: ${formatMinorToMajor(netMinor, currency)}`,
      `Transactions (${history.transactions.length}):`,
      '----------------------------------------------------------------------',
    ];

    for (const t of history.transactions) {
      const dateStr = (t.postedAt ?? t.createdAt).toISOString().slice(0, 10);
      lines.push(
        `${dateStr} | ${t.reference} | ${t.txType} | ${t.status} | ${formatMinorToMajor(BigInt(t.amountMinor), t.currency)} | ${t.source} -> ${t.destination}`,
      );
    }

    if (history.transactions.length === 0) {
      lines.push('No transactions recorded during the selected period.');
    }

    return {
      filename: `paysplit-statement-${fromLabel}-to-${toLabel}.pdf`,
      contentType: 'application/pdf',
      buffer: buildPdfDocument({
        title: 'PaySplit Account Statement',
        subtitle: `Period: ${fromLabel} to ${toLabel} (${start.toISOString().slice(0, 10)} - ${end.toISOString().slice(0, 10)})`,
        lines,
        footer: 'Reconciled against PaySplit authoritative double-entry ledger.',
      }),
    };
  }

  async exportUserData(userId: string, meta: RequestMetadata) {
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
        notificationPreferences: users.notificationPreferences,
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

    const kycRecords = await this.databaseService.db
      .select({
        id: kycVerifications.id,
        region: kycVerifications.region,
        provider: kycVerifications.provider,
        idType: kycVerifications.idType,
        maskedIdentifier: kycVerifications.maskedIdentifier,
        status: kycVerifications.status,
        livenessStatus: kycVerifications.livenessStatus,
        submittedAt: kycVerifications.submittedAt,
        verifiedAt: kycVerifications.verifiedAt,
      })
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, userId));

    const [salaryAccount] = await this.databaseService.db
      .select()
      .from(salaryAccounts)
      .where(eq(salaryAccounts.userId, userId))
      .limit(1);

    const userWallets = await this.databaseService.db
      .select()
      .from(wallets)
      .where(eq(wallets.userId, userId));

    const userBeneficiaries = await this.databaseService.db
      .select({
        id: beneficiaries.id,
        name: beneficiaries.name,
        category: beneficiaries.category,
        bankName: beneficiaries.bankName,
        accountNumberMasked: beneficiaries.accountNumberMasked,
        accountName: beneficiaries.accountName,
        narration: beneficiaries.narration,
        createdAt: beneficiaries.createdAt,
        deletedAt: beneficiaries.deletedAt,
      })
      .from(beneficiaries)
      .where(eq(beneficiaries.userId, userId));

    const rules = await this.databaseService.db
      .select()
      .from(splitRules)
      .where(eq(splitRules.userId, userId));

    const executions = await this.databaseService.db
      .select()
      .from(splitExecutions)
      .where(eq(splitExecutions.userId, userId));

    const txHistory = await this.listTransactions(userId, {
      page: 1,
      limit: 1000,
    });

    const userNotifications = await this.databaseService.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId));

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'USER_DATA_EXPORTED',
      resourceType: 'user',
      resourceId: userId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return {
      exportedAt: new Date().toISOString(),
      profile: {
        ...user,
        phoneNumberMasked: user.phoneNumber
          ? maskPhone(user.phoneNumber)
          : null,
        phoneNumber: undefined,
      },
      kycVerifications: kycRecords.map((k) => ({
        ...k,
        maskedIdentifier: maskGovernmentId(k.maskedIdentifier),
      })),
      salaryAccount: salaryAccount ?? null,
      wallets: userWallets.map((w) => ({
        ...w,
        targetAmountMinor: w.targetAmountMinor?.toString() ?? null,
      })),
      beneficiaries: userBeneficiaries,
      splitRules: rules.map((r) => ({
        ...r,
        fixedAmountMinor: r.fixedAmountMinor?.toString() ?? null,
      })),
      splitExecutions: executions.map((e) => ({
        ...e,
        sourceAmountMinor: e.sourceAmountMinor.toString(),
        allocatedToWalletsMinor: e.allocatedToWalletsMinor.toString(),
        transferredToBeneficiariesMinor:
          e.transferredToBeneficiariesMinor.toString(),
        remainingAmountMinor: e.remainingAmountMinor.toString(),
      })),
      transactions: txHistory.transactions,
      notifications: userNotifications,
    };
  }

  private async verifyOwnedTransaction(
    userId: string,
    transactionId: string,
  ): Promise<boolean> {
    const [row] = await this.databaseService.db
      .select({ id: ledgerEntries.id })
      .from(ledgerEntries)
      .innerJoin(
        ledgerAccounts,
        eq(ledgerEntries.accountId, ledgerAccounts.id),
      )
      .where(
        and(
          eq(ledgerEntries.transactionId, transactionId),
          eq(ledgerAccounts.userId, userId),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  private async enrichTransactions(
    userId: string,
    transactionIds: string[],
  ) {
    const txRows = await this.databaseService.db
      .select()
      .from(ledgerTransactions)
      .where(inArray(ledgerTransactions.id, transactionIds))
      .orderBy(desc(ledgerTransactions.createdAt));

    const entryRows = await this.databaseService.db
      .select({
        transactionId: ledgerEntries.transactionId,
        accountId: ledgerEntries.accountId,
        entryType: ledgerEntries.entryType,
        amountMinor: ledgerEntries.amountMinor,
        currency: ledgerEntries.currency,
        accountType: ledgerAccounts.accountType,
        walletId: ledgerAccounts.walletId,
        salaryAccountId: ledgerAccounts.salaryAccountId,
      })
      .from(ledgerEntries)
      .innerJoin(
        ledgerAccounts,
        eq(ledgerEntries.accountId, ledgerAccounts.id),
      )
      .where(inArray(ledgerEntries.transactionId, transactionIds));

    const userWallets = await this.databaseService.db
      .select({ id: wallets.id, name: wallets.name })
      .from(wallets)
      .where(eq(wallets.userId, userId));
    const walletMap = new Map(userWallets.map((w) => [w.id, w.name]));

    const transferRows = await this.databaseService.db
      .select({
        ledgerTransactionId: externalTransfers.ledgerTransactionId,
        providerReference: externalTransfers.providerReference,
        feeMinor: externalTransfers.feeMinor,
        failureReason: externalTransfers.failureReason,
        beneficiaryName: beneficiaries.name,
        accountNumberMasked: beneficiaries.accountNumberMasked,
      })
      .from(externalTransfers)
      .innerJoin(
        beneficiaries,
        eq(externalTransfers.beneficiaryId, beneficiaries.id),
      )
      .where(inArray(externalTransfers.ledgerTransactionId, transactionIds));
    const transferMap = new Map(
      transferRows.map((t) => [t.ledgerTransactionId, t]),
    );

    const paymentRows = await this.databaseService.db
      .select({
        ledgerTransactionId: salaryPayments.ledgerTransactionId,
        providerReference: salaryPayments.providerReference,
        isTestMode: salaryPayments.isTestMode,
      })
      .from(salaryPayments)
      .where(inArray(salaryPayments.ledgerTransactionId, transactionIds));
    const paymentMap = new Map(
      paymentRows.map((p) => [p.ledgerTransactionId, p]),
    );

    return txRows.map((tx) => {
      const entries = entryRows.filter((e) => e.transactionId === tx.id);
      const debit = entries.find((e) => e.entryType === 'debit');
      const credit = entries.find((e) => e.entryType === 'credit');
      const amountMinor = debit?.amountMinor ?? credit?.amountMinor ?? 0n;
      const currency = debit?.currency ?? credit?.currency ?? 'NGN';
      const transfer = transferMap.get(tx.id);
      const payment = paymentMap.get(tx.id);

      const describeAccount = (
        entry?: (typeof entries)[number],
      ): string => {
        if (!entry) return 'External';
        if (entry.accountType === 'salary_collection') return 'Salary Account';
        if (entry.accountType === 'wallet') {
          return `Wallet: ${walletMap.get(entry.walletId ?? '') ?? 'Wallet'}`;
        }
        if (entry.accountType === 'system_clearing') return 'External Pay-In';
        if (entry.accountType === 'payout_clearing') {
          return transfer
            ? `${transfer.beneficiaryName} (${transfer.accountNumberMasked})`
            : 'External Beneficiary';
        }
        return entry.accountType;
      };

      return {
        id: tx.id,
        reference: tx.reference,
        txType: tx.txType,
        status: tx.status,
        description: tx.description,
        amountMinor: amountMinor.toString(),
        feeMinor: transfer?.feeMinor?.toString() ?? '0',
        currency,
        source: describeAccount(debit),
        destination: describeAccount(credit),
        providerReference:
          transfer?.providerReference ?? payment?.providerReference ?? null,
        failureReason: transfer?.failureReason ?? null,
        isTestMode: payment?.isTestMode ?? false,
        postedAt: tx.postedAt,
        createdAt: tx.createdAt,
      };
    });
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
