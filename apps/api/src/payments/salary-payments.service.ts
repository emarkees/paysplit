import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { DatabaseService } from '../db/database.service';
import {
  ledgerAccounts,
  salaryAccounts,
  salaryPayments,
  splitExecutions,
  users,
} from '../db/schema';
import { LedgerService } from '../ledger/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SplitExecutionService } from '../splits/split-execution.service';

export interface IngestSalaryPaymentInput {
  provider: string;
  providerReference: string;
  idempotencyKey: string;
  accountNumber?: string;
  salaryAccountId?: string;
  amountMinor: bigint;
  currency: string;
  source: 'provider_webhook' | 'admin_test_payin';
  initiatedByAdminId?: string;
  isTestMode: boolean;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class SalaryPaymentsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly ledgerService: LedgerService,
    private readonly splitExecutionService: SplitExecutionService,
    private readonly notificationsService: NotificationsService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  async ingestConfirmedSalaryPayment(
    input: IngestSalaryPaymentInput,
    meta: RequestMetadata = {},
  ) {
    if (input.amountMinor <= 0n) {
      throw new BadRequestException({
        code: 'INVALID_SALARY_AMOUNT',
        message: 'Salary payment amount must be positive.',
      });
    }

    const account = await this.resolveSalaryAccount(
      input.salaryAccountId,
      input.accountNumber,
    );

    if (account.status !== 'active') {
      throw new BadRequestException({
        code: 'SALARY_ACCOUNT_NOT_ACTIVE',
        message: 'Target salary collection account is not active.',
      });
    }

    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        emailVerifiedAt: users.emailVerifiedAt,
        kycStatus: users.kycStatus,
      })
      .from(users)
      .where(eq(users.id, account.userId))
      .limit(1);

    if (!user || !user.emailVerifiedAt || user.kycStatus !== 'approved') {
      throw new BadRequestException({
        code: 'USER_KYC_NOT_APPROVED',
        message:
          'Customer verification must be approved before receiving and splitting salary funds.',
      });
    }

    const recorded = await this.databaseService.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(salaryPayments)
        .where(eq(salaryPayments.providerReference, input.providerReference))
        .limit(1);

      if (existing) {
        return { deduplicated: true, payment: existing };
      }

      const [salaryLedger] = await tx
        .select({ id: ledgerAccounts.id })
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.salaryAccountId, account.id))
        .limit(1);

      if (!salaryLedger) {
        throw new Error(
          `Missing ledger account for salary account ${account.id}`,
        );
      }

      const ledgerTx = await this.ledgerService.recordSalaryReceipt(tx, {
        salaryLedgerAccountId: salaryLedger.id,
        amountMinor: input.amountMinor,
        currency: input.currency,
        idempotencyKey: `salary-receipt:${input.idempotencyKey}`,
        sourceReference: input.providerReference,
        description:
          input.source === 'admin_test_payin'
            ? `Admin test salary pay-in (${input.providerReference})`
            : `Confirmed salary receipt (${input.providerReference})`,
        metadata: {
          provider: input.provider,
          source: input.source,
          isTestMode: input.isTestMode,
          ...(input.metadata ?? {}),
        },
      });

      const now = new Date();
      const [payment] = await tx
        .insert(salaryPayments)
        .values({
          userId: account.userId,
          salaryAccountId: account.id,
          ledgerTransactionId: ledgerTx.id,
          provider: input.provider,
          providerReference: input.providerReference,
          idempotencyKey: input.idempotencyKey,
          grossAmountMinor: input.amountMinor,
          currency: input.currency.toUpperCase(),
          status: 'confirmed',
          source: input.source,
          initiatedByAdminId: input.initiatedByAdminId ?? null,
          isTestMode: input.isTestMode,
          confirmedAt: now,
          metadata: input.metadata ?? {},
        })
        .returning();

      return { deduplicated: false, payment: payment! };
    });

    if (recorded.deduplicated) {
      const [existingExec] = await this.databaseService.db
        .select({ id: splitExecutions.id })
        .from(splitExecutions)
        .where(eq(splitExecutions.salaryPaymentId, recorded.payment.id))
        .limit(1);

      return {
        deduplicated: true,
        salaryPayment: {
          ...recorded.payment,
          grossAmountMinor: recorded.payment.grossAmountMinor.toString(),
        },
        splitExecution: existingExec
          ? await this.splitExecutionService.getExecutionDetail(
              account.userId,
              existingExec.id,
            )
          : null,
      };
    }

    await this.notificationsService.dispatch({
      userId: account.userId,
      eventType: 'salary_received',
      idempotencyKey: `salary-received:${recorded.payment.id}`,
      title: 'Salary payment received',
      body: `A confirmed salary payment of ${recorded.payment.grossAmountMinor.toString()} ${recorded.payment.currency} minor units was credited to your PaySplit salary account.`,
      emailSubject: 'PaySplit — Salary payment received',
      metadata: {
        salaryPaymentId: recorded.payment.id,
        amountMinor: recorded.payment.grossAmountMinor.toString(),
        currency: recorded.payment.currency,
      },
    });

    let splitExecution: Awaited<
      ReturnType<SplitExecutionService['executeForConfirmedSalaryPayment']>
    > | null = null;
    try {
      splitExecution =
        await this.splitExecutionService.executeForConfirmedSalaryPayment(
          recorded.payment.id,
          input.source === 'admin_test_payin' ? 'admin_test' : 'automatic',
          meta,
        );
    } catch (error) {
      if (
        !(error instanceof BadRequestException) ||
        (error.getResponse() as { code?: string })?.code !==
          'NO_ACTIVE_SPLIT_RULES'
      ) {
        throw error;
      }
    }

    await this.auditLogger.record({
      actorType:
        input.source === 'admin_test_payin' ? 'admin' : 'webhook',
      actorId:
        input.source === 'admin_test_payin'
          ? input.initiatedByAdminId
          : account.userId,
      action: 'SALARY_PAYMENT_CONFIRMED',
      resourceType: 'salary_payment',
      resourceId: recorded.payment.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        provider: input.provider,
        providerReference: input.providerReference,
        amountMinor: input.amountMinor.toString(),
        isTestMode: input.isTestMode,
      },
    });

    return {
      deduplicated: false,
      salaryPayment: {
        ...recorded.payment,
        grossAmountMinor: recorded.payment.grossAmountMinor.toString(),
      },
      splitExecution,
    };
  }

  private async resolveSalaryAccount(
    salaryAccountId?: string,
    accountNumber?: string,
  ) {
    if (salaryAccountId) {
      const [byId] = await this.databaseService.db
        .select()
        .from(salaryAccounts)
        .where(eq(salaryAccounts.id, salaryAccountId))
        .limit(1);
      if (byId) {
        return byId;
      }
    }

    if (accountNumber) {
      const [byAccountNumber] = await this.databaseService.db
        .select()
        .from(salaryAccounts)
        .where(and(eq(salaryAccounts.accountNumber, accountNumber)))
        .limit(1);
      if (byAccountNumber) {
        return byAccountNumber;
      }
    }

    throw new NotFoundException({
      code: 'SALARY_ACCOUNT_NOT_FOUND',
      message: 'No matching dedicated salary collection account was found.',
    });
  }
}
