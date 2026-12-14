import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, lte, or } from 'drizzle-orm';
import { PinoLogger } from 'nestjs-pino';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { EncryptionService } from '../common/security/encryption.service';
import { DatabaseService } from '../db/database.service';
import {
  beneficiaries,
  externalTransfers,
  splitExecutionItems,
  splitExecutions,
} from '../db/schema';
import { LedgerService } from '../ledger/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SplitExecutionService } from '../splits/split-execution.service';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from './ports/payment-provider.port';

export type PersistedTransferStatus =
  | 'pending'
  | 'success'
  | 'failed'
  | 'retrying'
  | 'reversed';

const MAX_TRANSFER_RETRIES = 5;

/**
 * Enforces non-regression of finalized transfer statuses (PRD §11.2).
 */
export function canTransitionTransferStatus(
  current: PersistedTransferStatus,
  next: PersistedTransferStatus,
): boolean {
  if (current === next) {
    return true;
  }
  switch (current) {
    case 'pending':
    case 'retrying':
      return next !== 'reversed';
    case 'success':
      return next === 'reversed';
    case 'failed':
    case 'reversed':
      return false;
  }
}

@Injectable()
export class TransferReconciliationService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly ledgerService: LedgerService,
    private readonly splitExecutionService: SplitExecutionService,
    private readonly notificationsService: NotificationsService,
    private readonly encryptionService: EncryptionService,
    @Inject(PAYMENT_PROVIDER) private readonly paymentProvider: PaymentProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
    @Inject(PinoLogger) private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TransferReconciliationService.name);
  }

  async handleTransferWebhookUpdate(params: {
    providerReference: string;
    status: 'pending' | 'success' | 'failed' | 'retrying' | 'reversed';
    failureReason?: string;
    requestId?: string;
  }) {
    const [transfer] = await this.databaseService.db
      .select()
      .from(externalTransfers)
      .where(
        or(
          eq(externalTransfers.providerReference, params.providerReference),
          eq(externalTransfers.idempotencyKey, params.providerReference),
        ),
      )
      .limit(1);

    if (!transfer) {
      return { found: false, updated: false };
    }

    return this.applyTransferOutcome(transfer.id, {
      status: params.status,
      providerReference: transfer.providerReference ?? params.providerReference,
      failureReason: params.failureReason,
      requestId: params.requestId,
    });
  }

  async reconcilePendingTransfers(limit = 25): Promise<{
    checked: number;
    updated: number;
  }> {
    const now = new Date();
    const candidates = await this.databaseService.db
      .select()
      .from(externalTransfers)
      .where(
        and(
          inArray(externalTransfers.status, ['pending', 'retrying']),
          or(
            isNull(externalTransfers.nextRetryAt),
            lte(externalTransfers.nextRetryAt, now),
          ),
        ),
      )
      .limit(limit);

    let updated = 0;

    for (const transfer of candidates) {
      try {
        const changed = await this.reconcileSingleTransfer(transfer);
        if (changed) {
          updated += 1;
        }
      } catch (error) {
        this.logger.error(
          { err: error, transferId: transfer.id },
          'Failed reconciling external transfer',
        );
      }
    }

    return { checked: candidates.length, updated };
  }

  private async reconcileSingleTransfer(
    transfer: typeof externalTransfers.$inferSelect,
  ): Promise<boolean> {
    if (transfer.providerReference) {
      const providerCheck = await this.paymentProvider.getTransferStatus(
        transfer.providerReference,
      );

      if (
        providerCheck.status === 'success' ||
        providerCheck.status === 'failed'
      ) {
        const res = await this.applyTransferOutcome(transfer.id, {
          status: providerCheck.status,
          providerReference:
            providerCheck.providerReference ?? transfer.providerReference,
          failureReason: providerCheck.failureReason,
        });
        return res.updated;
      }
    }

    if (transfer.retryCount >= MAX_TRANSFER_RETRIES) {
      const res = await this.applyTransferOutcome(transfer.id, {
        status: 'failed',
        providerReference: transfer.providerReference,
        failureReason:
          transfer.failureReason ??
          'Maximum transfer reconciliation retries exceeded.',
      });
      return res.updated;
    }

    const [beneficiary] = await this.databaseService.db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.id, transfer.beneficiaryId))
      .limit(1);

    if (!beneficiary) {
      const res = await this.applyTransferOutcome(transfer.id, {
        status: 'failed',
        providerReference: transfer.providerReference,
        failureReason: 'Beneficiary record missing during retry.',
      });
      return res.updated;
    }

    const plainAccount = this.encryptionService.decrypt(
      beneficiary.accountNumberEncrypted,
    );

    const retryRes = await this.paymentProvider.transfer({
      idempotencyKey: transfer.idempotencyKey,
      amountMinor: transfer.amountMinor,
      currency: transfer.currency,
      bankCode: beneficiary.bankCode,
      accountNumber: plainAccount,
      accountName: beneficiary.accountName,
      narration: beneficiary.narration ?? 'PaySplit transfer retry',
    });

    if (retryRes.status === 'success' || retryRes.status === 'failed') {
      const applied = await this.applyTransferOutcome(transfer.id, {
        status: retryRes.status,
        providerReference:
          retryRes.providerReference ?? transfer.providerReference,
        failureReason: retryRes.failureReason,
      });
      return applied.updated;
    }

    const nextCount = transfer.retryCount + 1;
    const backoffMs = Math.min(60, Math.pow(2, nextCount) * 2) * 60 * 1000;
    await this.databaseService.db
      .update(externalTransfers)
      .set({
        status: 'retrying',
        retryCount: nextCount,
        nextRetryAt: new Date(Date.now() + backoffMs),
        providerReference:
          retryRes.providerReference ?? transfer.providerReference,
        updatedAt: new Date(),
      })
      .where(eq(externalTransfers.id, transfer.id));

    return true;
  }

  async applyTransferOutcome(
    transferId: string,
    outcome: {
      status: PersistedTransferStatus;
      providerReference: string | null;
      failureReason?: string;
      requestId?: string;
    },
  ) {
    const result = await this.databaseService.db.transaction(async (tx) => {
      const [transfer] = await tx
        .select()
        .from(externalTransfers)
        .where(eq(externalTransfers.id, transferId))
        .limit(1);

      if (!transfer) {
        return { found: false as const, updated: false as const };
      }

      if (!canTransitionTransferStatus(transfer.status, outcome.status)) {
        return {
          found: true as const,
          updated: false as const,
          transfer,
        };
      }

      if (transfer.status === outcome.status) {
        return {
          found: true as const,
          updated: false as const,
          transfer,
        };
      }

      const now = new Date();
      await tx
        .update(externalTransfers)
        .set({
          status: outcome.status,
          providerReference:
            outcome.providerReference ?? transfer.providerReference,
          failureReason: outcome.failureReason ?? transfer.failureReason,
          reconciledAt: now,
          updatedAt: now,
        })
        .where(eq(externalTransfers.id, transfer.id));

      let executionId: string | null = null;
      let salaryPaymentId: string | null = null;

      if (transfer.executionItemId) {
        const [item] = await tx
          .select()
          .from(splitExecutionItems)
          .where(eq(splitExecutionItems.id, transfer.executionItemId))
          .limit(1);

        if (item) {
          executionId = item.executionId;
          const itemStatus =
            outcome.status === 'success'
              ? 'succeeded'
              : outcome.status === 'retrying'
                ? 'retrying'
                : outcome.status === 'pending'
                  ? 'pending'
                  : 'failed';

          await tx
            .update(splitExecutionItems)
            .set({
              status: itemStatus,
              executedAmountMinor:
                outcome.status === 'success' ? transfer.amountMinor : 0n,
              failureReason: outcome.failureReason ?? null,
              updatedAt: now,
            })
            .where(eq(splitExecutionItems.id, item.id));

          const [execRow] = await tx
            .select({ salaryPaymentId: splitExecutions.salaryPaymentId })
            .from(splitExecutions)
            .where(eq(splitExecutions.id, item.executionId))
            .limit(1);
          salaryPaymentId = execRow?.salaryPaymentId ?? null;
        }
      }

      if (transfer.ledgerTransactionId) {
        if (outcome.status === 'success') {
          await this.ledgerService.finalizePendingTransaction(
            tx,
            transfer.ledgerTransactionId,
            'posted',
          );
        } else if (outcome.status === 'failed') {
          await this.ledgerService.finalizePendingTransaction(
            tx,
            transfer.ledgerTransactionId,
            'failed',
          );
        } else if (outcome.status === 'reversed') {
          await this.ledgerService.reversePostedTransaction(tx, {
            transactionId: transfer.ledgerTransactionId,
            idempotencyKey: `transfer-reversal:${transfer.id}`,
            description: `Reversal for external transfer ${transfer.providerReference ?? transfer.id}`,
            metadata: {
              transferId: transfer.id,
              reason: outcome.failureReason ?? 'Provider transfer reversal',
            },
          });
        }
      }

      return {
        found: true as const,
        updated: true as const,
        transfer,
        executionId,
        salaryPaymentId,
      };
    });

    if (!result.found || !result.updated) {
      return { found: result.found, updated: false };
    }

    if (result.executionId) {
      await this.splitExecutionService.recomputeExecutionSummary(
        result.transfer.userId,
        result.executionId,
        result.salaryPaymentId,
      );
    }

    if (outcome.status === 'success') {
      await this.notificationsService.dispatch({
        userId: result.transfer.userId,
        eventType: 'disbursement_receipt',
        idempotencyKey: `disbursement-receipt:${result.transfer.id}`,
        title: 'Beneficiary transfer completed',
        body: `Your transfer of ${result.transfer.amountMinor.toString()} ${result.transfer.currency} minor units succeeded (ref: ${outcome.providerReference ?? result.transfer.idempotencyKey}).`,
        emailSubject: 'PaySplit — Transfer receipt',
      });
    } else if (
      outcome.status === 'failed' ||
      outcome.status === 'reversed'
    ) {
      await this.notificationsService.dispatch({
        userId: result.transfer.userId,
        eventType: 'failed_transfer_alert',
        idempotencyKey: `failed-transfer:${result.transfer.id}:${outcome.status}`,
        title:
          outcome.status === 'reversed'
            ? 'Transfer reversed'
            : 'Beneficiary transfer failed',
        body: `Transfer of ${result.transfer.amountMinor.toString()} ${result.transfer.currency} minor units ${outcome.status}: ${outcome.failureReason ?? 'Check your transaction details.'}`,
        emailSubject: 'PaySplit — Transfer status alert',
        mandatory: true,
      });
    }

    await this.auditLogger.record({
      actorType: 'system',
      actorId: result.transfer.userId,
      action: `TRANSFER_STATUS_${outcome.status.toUpperCase()}`,
      resourceType: 'external_transfer',
      resourceId: result.transfer.id,
      requestId: outcome.requestId,
      metadata: {
        providerReference: outcome.providerReference,
        failureReason: outcome.failureReason ?? null,
      },
    });

    return { found: true, updated: true };
  }
}
