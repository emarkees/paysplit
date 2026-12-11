import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { EncryptionService } from '../common/security/encryption.service';
import { DatabaseService } from '../db/database.service';
import {
  beneficiaries,
  externalTransfers,
  ledgerAccounts,
  salaryAccounts,
  salaryPayments,
  splitExecutionItems,
  splitExecutions,
  splitRules,
  wallets,
} from '../db/schema';
import { DbTx, LedgerService } from '../ledger/ledger.service';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from '../payments/ports/payment-provider.port';
import { evaluateSplitRules } from './split-evaluator';

interface PendingTransferDispatch {
  transferId: string;
  executionItemId: string;
  ledgerTransactionId: string;
  idempotencyKey: string;
  amountMinor: bigint;
  currency: string;
  bankCode: string;
  accountNumberEncrypted: string;
  accountName: string;
  narration: string;
}

@Injectable()
export class SplitExecutionService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly ledgerService: LedgerService,
    private readonly encryptionService: EncryptionService,
    @Inject(PAYMENT_PROVIDER) private readonly paymentProvider: PaymentProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  async previewRunNow(userId: string) {
    const context = await this.databaseService.db.transaction(async (tx) => {
      const salaryAccount = await this.requireActiveSalaryAccount(tx, userId);
      const salaryLedgerId = await this.requireSalaryLedgerAccountId(
        tx,
        salaryAccount.id,
      );
      const availableFundsMinor = await this.ledgerService.getAvailableBalance(
        tx,
        salaryLedgerId,
      );
      const baseSalaryMinor = await this.resolveBaseSalaryMinor(
        tx,
        userId,
        availableFundsMinor,
      );
      const rules = await this.getActiveRulesForUser(tx, userId);
      return {
        currency: salaryAccount.currency,
        availableFundsMinor,
        baseSalaryMinor,
        rules,
      };
    });

    const plan = evaluateSplitRules(
      context.baseSalaryMinor,
      context.availableFundsMinor,
      context.rules,
    );

    const projectedWalletMinor = plan.items
      .filter(
        (i) => i.status === 'ready' && i.rule.destinationType === 'wallet',
      )
      .reduce((acc, i) => acc + i.executedAmountMinor, 0n);

    const projectedBeneficiaryMinor = plan.items
      .filter(
        (i) => i.status === 'ready' && i.rule.destinationType === 'beneficiary',
      )
      .reduce((acc, i) => acc + i.executedAmountMinor, 0n);

    return {
      currency: context.currency,
      availableFundsMinor: context.availableFundsMinor.toString(),
      baseSalaryMinor: context.baseSalaryMinor.toString(),
      projectedAllocatedToWalletsMinor: projectedWalletMinor.toString(),
      projectedTransferredToBeneficiariesMinor:
        projectedBeneficiaryMinor.toString(),
      projectedRemainingMinor: plan.projectedRemainingMinor.toString(),
      eligibleToRun:
        context.availableFundsMinor > 0n &&
        plan.items.some((i) => i.status === 'ready'),
      items: plan.items.map((item) => ({
        ruleId: item.rule.id,
        ruleName: item.rule.name,
        destinationType: item.rule.destinationType,
        destinationId: item.rule.walletId ?? item.rule.beneficiaryId,
        allocationMethod: item.rule.allocationMethod,
        priority: item.rule.priority,
        requestedAmountMinor: item.requestedAmountMinor.toString(),
        expectedAmountMinor: item.executedAmountMinor.toString(),
        availableAtEvaluationMinor: item.availableAtEvaluationMinor.toString(),
        wouldExecute: item.status === 'ready',
        skipReason: item.failureReason,
      })),
    };
  }

  async executeManualRunNow(
    userId: string,
    rawIdempotencyKey: string | undefined,
    meta: RequestMetadata,
  ) {
    const key = rawIdempotencyKey ?? `manual-${randomUUID()}`;
    const executionIdempotencyKey = `run-now:${userId}:${key}`;

    return this.executeSplitInternal(
      {
        userId,
        salaryPaymentId: null,
        triggerType: 'manual_run_now',
        idempotencyKey: executionIdempotencyKey,
        overrideBaseSalaryMinor: null,
      },
      meta,
    );
  }

  async executeForConfirmedSalaryPayment(
    salaryPaymentId: string,
    triggerType: 'automatic' | 'admin_test' = 'automatic',
    meta: RequestMetadata = {},
  ) {
    const [payment] = await this.databaseService.db
      .select()
      .from(salaryPayments)
      .where(eq(salaryPayments.id, salaryPaymentId))
      .limit(1);

    if (!payment) {
      throw new NotFoundException({
        code: 'SALARY_PAYMENT_NOT_FOUND',
        message: 'Salary payment record not found.',
      });
    }

    if (
      payment.status !== 'confirmed' &&
      payment.status !== 'split_in_progress'
    ) {
      throw new BadRequestException({
        code: 'SALARY_PAYMENT_NOT_CONFIRMED',
        message: 'Salary payment must be confirmed before executing splits.',
      });
    }

    return this.executeSplitInternal(
      {
        userId: payment.userId,
        salaryPaymentId: payment.id,
        triggerType,
        idempotencyKey: `auto-split:${payment.id}`,
        overrideBaseSalaryMinor: payment.grossAmountMinor,
      },
      meta,
    );
  }

  async listExecutions(userId: string) {
    const rows = await this.databaseService.db
      .select()
      .from(splitExecutions)
      .where(eq(splitExecutions.userId, userId))
      .orderBy(desc(splitExecutions.createdAt))
      .limit(50);

    return {
      executions: rows.map((row) => ({
        id: row.id,
        salaryPaymentId: row.salaryPaymentId,
        triggerType: row.triggerType,
        sourceAmountMinor: row.sourceAmountMinor.toString(),
        allocatedToWalletsMinor: row.allocatedToWalletsMinor.toString(),
        transferredToBeneficiariesMinor:
          row.transferredToBeneficiariesMinor.toString(),
        remainingAmountMinor: row.remainingAmountMinor.toString(),
        currency: row.currency,
        status: row.status,
        startedAt: row.startedAt,
        completedAt: row.completedAt,
      })),
    };
  }

  async getExecutionDetail(userId: string, executionId: string) {
    const [execution] = await this.databaseService.db
      .select()
      .from(splitExecutions)
      .where(
        and(
          eq(splitExecutions.id, executionId),
          eq(splitExecutions.userId, userId),
        ),
      )
      .limit(1);

    if (!execution) {
      throw new NotFoundException({
        code: 'SPLIT_EXECUTION_NOT_FOUND',
        message: 'Split execution record not found.',
      });
    }

    const items = await this.databaseService.db
      .select()
      .from(splitExecutionItems)
      .where(eq(splitExecutionItems.executionId, execution.id))
      .orderBy(asc(splitExecutionItems.prioritySnapshot), asc(splitExecutionItems.createdAt));

    return {
      execution: {
        id: execution.id,
        salaryPaymentId: execution.salaryPaymentId,
        triggerType: execution.triggerType,
        sourceAmountMinor: execution.sourceAmountMinor.toString(),
        allocatedToWalletsMinor: execution.allocatedToWalletsMinor.toString(),
        transferredToBeneficiariesMinor:
          execution.transferredToBeneficiariesMinor.toString(),
        remainingAmountMinor: execution.remainingAmountMinor.toString(),
        currency: execution.currency,
        status: execution.status,
        startedAt: execution.startedAt,
        completedAt: execution.completedAt,
      },
      items: items.map((item) => ({
        id: item.id,
        splitRuleId: item.splitRuleId,
        ruleName: item.ruleNameSnapshot,
        destinationType: item.destinationType,
        walletId: item.walletId,
        beneficiaryId: item.beneficiaryId,
        priority: item.prioritySnapshot,
        allocationMethod: item.allocationMethodSnapshot,
        requestedAmountMinor: item.requestedAmountMinor.toString(),
        executedAmountMinor: item.executedAmountMinor.toString(),
        availableAtEvaluationMinor: item.availableAtEvaluationMinor.toString(),
        status: item.status,
        failureReason: item.failureReason,
        ledgerTransactionId: item.ledgerTransactionId,
      })),
    };
  }

  private async executeSplitInternal(
    params: {
      userId: string;
      salaryPaymentId: string | null;
      triggerType: 'automatic' | 'manual_run_now' | 'admin_test';
      idempotencyKey: string;
      overrideBaseSalaryMinor: bigint | null;
    },
    meta: RequestMetadata,
  ) {
    // Phase 1: Acquire row-level lock on salary_accounts inside ACID transaction,
    // check idempotency, evaluate rules, post wallet allocations, and reserve
    // pending beneficiary payouts before releasing the DB lock.
    const phase1 = await this.databaseService.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM salary_accounts WHERE user_id = ${params.userId} FOR UPDATE`,
      );

      const [existingExec] = await tx
        .select()
        .from(splitExecutions)
        .where(eq(splitExecutions.idempotencyKey, params.idempotencyKey))
        .limit(1);

      if (existingExec) {
        return {
          alreadyExecuted: true as const,
          executionId: existingExec.id,
          dispatches: [] as PendingTransferDispatch[],
        };
      }

      const salaryAccount = await this.requireActiveSalaryAccount(
        tx,
        params.userId,
      );
      const salaryLedgerId = await this.requireSalaryLedgerAccountId(
        tx,
        salaryAccount.id,
      );

      const availableFundsMinor = await this.ledgerService.getAvailableBalance(
        tx,
        salaryLedgerId,
      );

      if (availableFundsMinor <= 0n) {
        throw new BadRequestException({
          code: 'NO_AVAILABLE_SALARY_FUNDS',
          message:
            'There are no eligible unallocated salary funds available to split.',
        });
      }

      const activeRules = await this.getActiveRulesForUser(tx, params.userId);
      if (activeRules.length === 0) {
        throw new BadRequestException({
          code: 'NO_ACTIVE_SPLIT_RULES',
          message: 'Activate at least one split rule before running a split.',
        });
      }

      const baseSalaryMinor =
        params.overrideBaseSalaryMinor ??
        (await this.resolveBaseSalaryMinor(
          tx,
          params.userId,
          availableFundsMinor,
        ));

      const plan = evaluateSplitRules(
        baseSalaryMinor,
        availableFundsMinor,
        activeRules,
      );

      if (params.salaryPaymentId) {
        await tx
          .update(salaryPayments)
          .set({ status: 'split_in_progress', updatedAt: new Date() })
          .where(eq(salaryPayments.id, params.salaryPaymentId));
      }

      const [execution] = await tx
        .insert(splitExecutions)
        .values({
          userId: params.userId,
          salaryPaymentId: params.salaryPaymentId,
          triggerType: params.triggerType,
          idempotencyKey: params.idempotencyKey,
          sourceAmountMinor: availableFundsMinor,
          currency: salaryAccount.currency,
          status: 'pending',
        })
        .returning();

      const dispatches: PendingTransferDispatch[] = [];

      for (const item of plan.items) {
        if (item.status === 'skipped_insufficient_funds') {
          await tx.insert(splitExecutionItems).values({
            executionId: execution!.id,
            splitRuleId: item.rule.id,
            ruleNameSnapshot: item.rule.name,
            destinationType: item.rule.destinationType,
            walletId: item.rule.walletId,
            beneficiaryId: item.rule.beneficiaryId,
            prioritySnapshot: item.rule.priority,
            allocationMethodSnapshot: item.rule.allocationMethod,
            requestedAmountMinor: item.requestedAmountMinor,
            executedAmountMinor: 0n,
            availableAtEvaluationMinor: item.availableAtEvaluationMinor,
            status: 'skipped_insufficient_funds',
            failureReason: item.failureReason,
          });
          continue;
        }

        if (item.rule.destinationType === 'wallet' && item.rule.walletId) {
          const [walletLedger] = await tx
            .select({ id: ledgerAccounts.id })
            .from(ledgerAccounts)
            .where(eq(ledgerAccounts.walletId, item.rule.walletId))
            .limit(1);

          if (!walletLedger) {
            throw new Error(
              `Missing ledger account for wallet ${item.rule.walletId}`,
            );
          }

          const ledgerTx = await this.ledgerService.recordWalletAllocation(tx, {
            salaryLedgerAccountId: salaryLedgerId,
            walletLedgerAccountId: walletLedger.id,
            amountMinor: item.executedAmountMinor,
            currency: salaryAccount.currency,
            idempotencyKey: `split-wallet:${execution!.id}:${item.rule.id}`,
            sourceReference: execution!.id,
            description: `Salary split to Wallet (${item.rule.name})`,
            metadata: {
              executionId: execution!.id,
              splitRuleId: item.rule.id,
              walletId: item.rule.walletId,
            },
          });

          await tx.insert(splitExecutionItems).values({
            executionId: execution!.id,
            splitRuleId: item.rule.id,
            ruleNameSnapshot: item.rule.name,
            destinationType: 'wallet',
            walletId: item.rule.walletId,
            beneficiaryId: null,
            prioritySnapshot: item.rule.priority,
            allocationMethodSnapshot: item.rule.allocationMethod,
            requestedAmountMinor: item.requestedAmountMinor,
            executedAmountMinor: item.executedAmountMinor,
            availableAtEvaluationMinor: item.availableAtEvaluationMinor,
            status: 'succeeded',
            ledgerTransactionId: ledgerTx.id,
          });
          continue;
        }

        if (
          item.rule.destinationType === 'beneficiary' &&
          item.rule.beneficiaryId
        ) {
          const [beneficiary] = await tx
            .select()
            .from(beneficiaries)
            .where(
              and(
                eq(beneficiaries.id, item.rule.beneficiaryId),
                isNull(beneficiaries.deletedAt),
              ),
            )
            .limit(1);

          if (!beneficiary) {
            await tx.insert(splitExecutionItems).values({
              executionId: execution!.id,
              splitRuleId: item.rule.id,
              ruleNameSnapshot: item.rule.name,
              destinationType: 'beneficiary',
              walletId: null,
              beneficiaryId: item.rule.beneficiaryId,
              prioritySnapshot: item.rule.priority,
              allocationMethodSnapshot: item.rule.allocationMethod,
              requestedAmountMinor: item.requestedAmountMinor,
              executedAmountMinor: 0n,
              availableAtEvaluationMinor: item.availableAtEvaluationMinor,
              status: 'failed',
              failureReason: 'Beneficiary is no longer active.',
            });
            continue;
          }

          const payoutIdempotencyKey = `payout:${execution!.id}:${item.rule.id}`;
          const ledgerTx =
            await this.ledgerService.recordBeneficiaryPayoutPending(tx, {
              salaryLedgerAccountId: salaryLedgerId,
              amountMinor: item.executedAmountMinor,
              currency: salaryAccount.currency,
              idempotencyKey: payoutIdempotencyKey,
              sourceReference: execution!.id,
              description: `Salary split transfer to ${beneficiary.name}`,
              metadata: {
                executionId: execution!.id,
                splitRuleId: item.rule.id,
                beneficiaryId: beneficiary.id,
              },
            });

          const [execItem] = await tx
            .insert(splitExecutionItems)
            .values({
              executionId: execution!.id,
              splitRuleId: item.rule.id,
              ruleNameSnapshot: item.rule.name,
              destinationType: 'beneficiary',
              walletId: null,
              beneficiaryId: beneficiary.id,
              prioritySnapshot: item.rule.priority,
              allocationMethodSnapshot: item.rule.allocationMethod,
              requestedAmountMinor: item.requestedAmountMinor,
              executedAmountMinor: 0n,
              availableAtEvaluationMinor: item.availableAtEvaluationMinor,
              status: 'pending',
              ledgerTransactionId: ledgerTx.id,
            })
            .returning();

          const [transferRow] = await tx
            .insert(externalTransfers)
            .values({
              userId: params.userId,
              executionItemId: execItem!.id,
              beneficiaryId: beneficiary.id,
              ledgerTransactionId: ledgerTx.id,
              provider: this.paymentProvider.providerName,
              idempotencyKey: payoutIdempotencyKey,
              amountMinor: item.executedAmountMinor,
              currency: salaryAccount.currency,
              status: 'pending',
            })
            .returning();

          dispatches.push({
            transferId: transferRow!.id,
            executionItemId: execItem!.id,
            ledgerTransactionId: ledgerTx.id,
            idempotencyKey: payoutIdempotencyKey,
            amountMinor: item.executedAmountMinor,
            currency: salaryAccount.currency,
            bankCode: beneficiary.bankCode,
            accountNumberEncrypted: beneficiary.accountNumberEncrypted,
            accountName: beneficiary.accountName,
            narration:
              beneficiary.narration ?? `PaySplit: ${item.rule.name}`,
          });
        }
      }

      return {
        alreadyExecuted: false as const,
        executionId: execution!.id,
        dispatches,
      };
    });

    if (phase1.alreadyExecuted) {
      return this.getExecutionDetail(params.userId, phase1.executionId);
    }

    // Phase 2: Execute external payouts outside DB row locks
    for (const dispatch of phase1.dispatches) {
      await this.dispatchTransfer(dispatch);
    }

    // Phase 3: Compute final authoritative summary and update split_executions
    await this.recomputeExecutionSummary(
      params.userId,
      phase1.executionId,
      params.salaryPaymentId,
    );

    await this.auditLogger.record({
      actorType: params.triggerType === 'admin_test' ? 'admin' : 'customer',
      actorId: params.userId,
      action: 'SPLIT_EXECUTION_COMPLETED',
      resourceType: 'split_execution',
      resourceId: phase1.executionId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        triggerType: params.triggerType,
        salaryPaymentId: params.salaryPaymentId,
      },
    });

    return this.getExecutionDetail(params.userId, phase1.executionId);
  }

  private async dispatchTransfer(dispatch: PendingTransferDispatch) {
    const plainAccount = this.encryptionService.decrypt(
      dispatch.accountNumberEncrypted,
    );

    let outcome: {
      providerReference: string | null;
      status: 'pending' | 'success' | 'failed' | 'retrying';
      feeMinor: bigint;
      failureReason?: string;
    };

    try {
      const res = await this.paymentProvider.transfer({
        idempotencyKey: dispatch.idempotencyKey,
        amountMinor: dispatch.amountMinor,
        currency: dispatch.currency,
        bankCode: dispatch.bankCode,
        accountNumber: plainAccount,
        accountName: dispatch.accountName,
        narration: dispatch.narration,
      });
      outcome = res;
    } catch (error) {
      // Provider timeout or network uncertainty -> mark retrying and keep pending hold
      // so reconciliation verifies status before retrying (PRD FR-28).
      outcome = {
        providerReference: null,
        status: 'retrying',
        feeMinor: 0n,
        failureReason:
          error instanceof Error
            ? `Provider response uncertain: ${error.message}`
            : 'Provider response uncertain; queued for reconciliation.',
      };
    }

    const now = new Date();
    await this.databaseService.db.transaction(async (tx) => {
      if (outcome.status === 'success') {
        await tx
          .update(externalTransfers)
          .set({
            providerReference: outcome.providerReference,
            feeMinor: outcome.feeMinor,
            status: 'success',
            reconciledAt: now,
            updatedAt: now,
          })
          .where(eq(externalTransfers.id, dispatch.transferId));

        await tx
          .update(splitExecutionItems)
          .set({
            executedAmountMinor: dispatch.amountMinor,
            status: 'succeeded',
            updatedAt: now,
          })
          .where(eq(splitExecutionItems.id, dispatch.executionItemId));

        await this.ledgerService.finalizePendingTransaction(
          tx,
          dispatch.ledgerTransactionId,
          'posted',
        );
        return;
      }

      if (outcome.status === 'failed') {
        await tx
          .update(externalTransfers)
          .set({
            providerReference: outcome.providerReference,
            status: 'failed',
            failureReason: outcome.failureReason ?? 'Transfer failed.',
            reconciledAt: now,
            updatedAt: now,
          })
          .where(eq(externalTransfers.id, dispatch.transferId));

        await tx
          .update(splitExecutionItems)
          .set({
            executedAmountMinor: 0n,
            status: 'failed',
            failureReason: outcome.failureReason ?? 'Transfer failed.',
            updatedAt: now,
          })
          .where(eq(splitExecutionItems.id, dispatch.executionItemId));

        await this.ledgerService.finalizePendingTransaction(
          tx,
          dispatch.ledgerTransactionId,
          'failed',
        );
        return;
      }

      // Pending or retrying: preserve pending ledger debit so committed funds cannot be spent twice
      await tx
        .update(externalTransfers)
        .set({
          providerReference: outcome.providerReference,
          status: outcome.status,
          failureReason: outcome.failureReason ?? null,
          nextRetryAt: new Date(now.getTime() + 5 * 60 * 1000),
          updatedAt: now,
        })
        .where(eq(externalTransfers.id, dispatch.transferId));

      await tx
        .update(splitExecutionItems)
        .set({
          status: outcome.status === 'retrying' ? 'retrying' : 'pending',
          failureReason: outcome.failureReason ?? null,
          updatedAt: now,
        })
        .where(eq(splitExecutionItems.id, dispatch.executionItemId));
    });
  }

  async recomputeExecutionSummary(
    userId: string,
    executionId: string,
    salaryPaymentId: string | null,
  ): Promise<void> {
    await this.databaseService.db.transaction(async (tx) => {
      const items = await tx
        .select()
        .from(splitExecutionItems)
        .where(eq(splitExecutionItems.executionId, executionId));

      const allocatedWallets = items
        .filter((i) => i.destinationType === 'wallet' && i.status === 'succeeded')
        .reduce((sum, i) => sum + i.executedAmountMinor, 0n);

      const transferredBeneficiaries = items
        .filter(
          (i) => i.destinationType === 'beneficiary' && i.status === 'succeeded',
        )
        .reduce((sum, i) => sum + i.executedAmountMinor, 0n);

      const salaryAccount = await this.requireActiveSalaryAccount(tx, userId);
      const salaryLedgerId = await this.requireSalaryLedgerAccountId(
        tx,
        salaryAccount.id,
      );
      const remainingAmountMinor = await this.ledgerService.getAvailableBalance(
        tx,
        salaryLedgerId,
      );

      const hasPending = items.some(
        (i) => i.status === 'pending' || i.status === 'retrying',
      );
      const succeededCount = items.filter((i) => i.status === 'succeeded').length;
      const issueCount = items.filter(
        (i) =>
          i.status === 'skipped_insufficient_funds' || i.status === 'failed',
      ).length;

      let status: 'pending' | 'successful' | 'partially_completed' | 'failed';
      if (hasPending) {
        status = 'pending';
      } else if (succeededCount > 0 && issueCount === 0) {
        status = 'successful';
      } else if (succeededCount > 0 && issueCount > 0) {
        status = 'partially_completed';
      } else {
        status = 'failed';
      }

      const now = new Date();
      await tx
        .update(splitExecutions)
        .set({
          allocatedToWalletsMinor: allocatedWallets,
          transferredToBeneficiariesMinor: transferredBeneficiaries,
          remainingAmountMinor:
            remainingAmountMinor >= 0n ? remainingAmountMinor : 0n,
          status,
          completedAt: hasPending ? null : now,
          updatedAt: now,
        })
        .where(eq(splitExecutions.id, executionId));

      if (salaryPaymentId && !hasPending) {
        await tx
          .update(salaryPayments)
          .set({ status: 'split_completed', updatedAt: now })
          .where(eq(salaryPayments.id, salaryPaymentId));
      }
    });
  }

  private async requireActiveSalaryAccount(tx: DbTx, userId: string) {
    const [account] = await tx
      .select()
      .from(salaryAccounts)
      .where(eq(salaryAccounts.userId, userId))
      .limit(1);

    if (!account || account.status !== 'active') {
      throw new BadRequestException({
        code: 'SALARY_ACCOUNT_NOT_ACTIVE',
        message:
          'An active dedicated salary collection account is required before splitting.',
      });
    }

    return account;
  }

  private async requireSalaryLedgerAccountId(
    tx: DbTx,
    salaryAccountId: string,
  ): Promise<string> {
    const [ledgerAccount] = await tx
      .select({ id: ledgerAccounts.id })
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.salaryAccountId, salaryAccountId))
      .limit(1);

    if (!ledgerAccount) {
      throw new Error(
        `Missing ledger account for salaryAccount ${salaryAccountId}`,
      );
    }
    return ledgerAccount.id;
  }

  private async resolveBaseSalaryMinor(
    tx: DbTx,
    userId: string,
    fallbackMinor: bigint,
  ): Promise<bigint> {
    const [latestPayment] = await tx
      .select({ grossAmountMinor: salaryPayments.grossAmountMinor })
      .from(salaryPayments)
      .where(
        and(
          eq(salaryPayments.userId, userId),
          sql`${salaryPayments.status} IN ('confirmed', 'split_in_progress', 'split_completed')`,
        ),
      )
      .orderBy(desc(salaryPayments.confirmedAt), desc(salaryPayments.createdAt))
      .limit(1);

    return latestPayment?.grossAmountMinor ?? fallbackMinor;
  }

  private async getActiveRulesForUser(tx: DbTx, userId: string) {
    return tx
      .select({
        id: splitRules.id,
        name: splitRules.name,
        destinationType: splitRules.destinationType,
        walletId: splitRules.walletId,
        beneficiaryId: splitRules.beneficiaryId,
        allocationMethod: splitRules.allocationMethod,
        fixedAmountMinor: splitRules.fixedAmountMinor,
        percentageBps: splitRules.percentageBps,
        priority: splitRules.priority,
        createdAt: splitRules.createdAt,
      })
      .from(splitRules)
      .where(
        and(eq(splitRules.userId, userId), eq(splitRules.status, 'active')),
      )
      .orderBy(asc(splitRules.priority), asc(splitRules.createdAt));
  }
}
