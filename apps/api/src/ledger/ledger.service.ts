import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import {
  assertBalancedDoubleEntry,
  assertPositiveMinorUnits,
  LedgerLineInput,
} from '../common/money/money.utils';
import { AppDatabase, DatabaseService } from '../db/database.service';
import {
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
} from '../db/schema';

export type DbTx = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

export type LedgerTxType =
  | 'salary_receipt'
  | 'wallet_allocation'
  | 'wallet_to_salary'
  | 'beneficiary_payout'
  | 'fee'
  | 'refund'
  | 'reversal';

export type LedgerTxStatus = 'pending' | 'posted' | 'failed' | 'reversed';

export interface PostLedgerLine extends LedgerLineInput {
  accountId: string;
}

export interface PostLedgerTransactionInput {
  idempotencyKey: string;
  reference?: string;
  txType: LedgerTxType;
  status: 'pending' | 'posted';
  sourceReference?: string;
  description: string;
  metadata?: Record<string, unknown>;
  entries: PostLedgerLine[];
}

/**
 * Authoritative double-entry ledger engine (PRD FR-27, Scope §5).
 * Every movement is balanced (debits = credits), immutable, and idempotent.
 */
@Injectable()
export class LedgerService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getOrCreateSystemAccount(
    tx: DbTx,
    code: string,
    accountType: 'system_clearing' | 'payout_clearing' | 'fee_revenue',
    normalBalance: 'debit' | 'credit',
    currency = 'NGN',
  ): Promise<string> {
    const [existing] = await tx
      .select({ id: ledgerAccounts.id })
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.code, code))
      .limit(1);

    if (existing) {
      return existing.id;
    }

    const [created] = await tx
      .insert(ledgerAccounts)
      .values({
        code,
        accountType,
        normalBalance,
        currency,
      })
      .onConflictDoNothing()
      .returning({ id: ledgerAccounts.id });

    if (created) {
      return created.id;
    }

    const [raced] = await tx
      .select({ id: ledgerAccounts.id })
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.code, code))
      .limit(1);

    if (!raced) {
      throw new Error(`Failed to resolve system ledger account ${code}`);
    }
    return raced.id;
  }

  /**
   * Computes available balance for credit-normal customer accounts
   * (salary_collection, wallet):
   *   posted credits - posted debits - pending debits.
   * Pending credits are excluded so unconfirmed funds cannot be spent.
   */
  async getAvailableBalance(tx: DbTx, accountId: string): Promise<bigint> {
    const [row] = await tx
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

  async postTransaction(tx: DbTx, input: PostLedgerTransactionInput) {
    assertBalancedDoubleEntry(input.entries);

    const [existing] = await tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.idempotencyKey, input.idempotencyKey))
      .limit(1);

    if (existing) {
      return existing;
    }

    const now = new Date();
    const reference =
      input.reference ?? `TXN_${randomUUID().replace(/-/g, '').slice(0, 20)}`;

    const [transaction] = await tx
      .insert(ledgerTransactions)
      .values({
        reference,
        idempotencyKey: input.idempotencyKey,
        txType: input.txType,
        status: input.status,
        sourceReference: input.sourceReference ?? null,
        description: input.description,
        metadata: input.metadata ?? {},
        postedAt: input.status === 'posted' ? now : null,
      })
      .returning();

    if (!transaction) {
      throw new Error('Failed to create ledger transaction.');
    }

    await tx.insert(ledgerEntries).values(
      input.entries.map((entry) => ({
        transactionId: transaction.id,
        accountId: entry.accountId,
        entryType: entry.entryType,
        amountMinor: entry.amountMinor,
        currency: entry.currency.toUpperCase(),
      })),
    );

    return transaction;
  }

  async finalizePendingTransaction(
    tx: DbTx,
    transactionId: string,
    outcome: 'posted' | 'failed',
  ): Promise<void> {
    const [existing] = await tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.id, transactionId))
      .limit(1);

    if (!existing || existing.status !== 'pending') {
      return;
    }

    const now = new Date();
    await tx
      .update(ledgerTransactions)
      .set({
        status: outcome,
        postedAt: outcome === 'posted' ? now : null,
      })
      .where(
        and(
          eq(ledgerTransactions.id, transactionId),
          eq(ledgerTransactions.status, 'pending'),
        ),
      );
  }

  /**
   * Reverses a posted transaction by creating a balanced opposing journal
   * rather than mutating historical ledger entries (PRD FR-27).
   */
  async reversePostedTransaction(
    tx: DbTx,
    params: {
      transactionId: string;
      idempotencyKey: string;
      description: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const [original] = await tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.id, params.transactionId))
      .limit(1);

    if (!original) {
      throw new Error(`Ledger transaction ${params.transactionId} not found.`);
    }

    if (original.status === 'reversed') {
      const [existingReversal] = await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.reversalOfTransactionId, original.id))
        .limit(1);
      return existingReversal ?? original;
    }

    if (original.status === 'pending') {
      await this.finalizePendingTransaction(tx, original.id, 'failed');
      return { ...original, status: 'failed' as const };
    }

    if (original.status !== 'posted') {
      throw new Error(
        `Cannot reverse ledger transaction in status ${original.status}.`,
      );
    }

    const originalEntries = await tx
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.transactionId, original.id));

    const reversalLines: PostLedgerLine[] = originalEntries.map((line) => ({
      accountId: line.accountId,
      entryType: line.entryType === 'debit' ? 'credit' : 'debit',
      amountMinor: line.amountMinor,
      currency: line.currency,
    }));

    assertBalancedDoubleEntry(reversalLines);

    const now = new Date();
    await tx
      .update(ledgerTransactions)
      .set({ status: 'reversed' })
      .where(eq(ledgerTransactions.id, original.id));

    const [reversal] = await tx
      .insert(ledgerTransactions)
      .values({
        reference: `REV_${randomUUID().replace(/-/g, '').slice(0, 20)}`,
        idempotencyKey: params.idempotencyKey,
        txType: 'reversal',
        status: 'posted',
        reversalOfTransactionId: original.id,
        sourceReference: original.reference,
        description: params.description,
        metadata: params.metadata ?? {},
        postedAt: now,
      })
      .returning();

    await tx.insert(ledgerEntries).values(
      reversalLines.map((line) => ({
        transactionId: reversal!.id,
        accountId: line.accountId,
        entryType: line.entryType,
        amountMinor: line.amountMinor,
        currency: line.currency,
      })),
    );

    return reversal!;
  }

  async recordSalaryReceipt(
    tx: DbTx,
    params: {
      salaryLedgerAccountId: string;
      amountMinor: bigint;
      currency: string;
      idempotencyKey: string;
      sourceReference: string;
      description: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    assertPositiveMinorUnits(params.amountMinor, 'salaryReceipt.amountMinor');
    const clearingAccountId = await this.getOrCreateSystemAccount(
      tx,
      `SYSTEM_SALARY_INFLOW:${params.currency.toUpperCase()}`,
      'system_clearing',
      'debit',
      params.currency.toUpperCase(),
    );

    return this.postTransaction(tx, {
      idempotencyKey: params.idempotencyKey,
      txType: 'salary_receipt',
      status: 'posted',
      sourceReference: params.sourceReference,
      description: params.description,
      metadata: params.metadata,
      entries: [
        {
          accountId: clearingAccountId,
          entryType: 'debit',
          amountMinor: params.amountMinor,
          currency: params.currency,
        },
        {
          accountId: params.salaryLedgerAccountId,
          entryType: 'credit',
          amountMinor: params.amountMinor,
          currency: params.currency,
        },
      ],
    });
  }

  async recordWalletAllocation(
    tx: DbTx,
    params: {
      salaryLedgerAccountId: string;
      walletLedgerAccountId: string;
      amountMinor: bigint;
      currency: string;
      idempotencyKey: string;
      sourceReference: string;
      description: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    assertPositiveMinorUnits(params.amountMinor, 'walletAllocation.amountMinor');
    return this.postTransaction(tx, {
      idempotencyKey: params.idempotencyKey,
      txType: 'wallet_allocation',
      status: 'posted',
      sourceReference: params.sourceReference,
      description: params.description,
      metadata: params.metadata,
      entries: [
        {
          accountId: params.salaryLedgerAccountId,
          entryType: 'debit',
          amountMinor: params.amountMinor,
          currency: params.currency,
        },
        {
          accountId: params.walletLedgerAccountId,
          entryType: 'credit',
          amountMinor: params.amountMinor,
          currency: params.currency,
        },
      ],
    });
  }

  async recordWalletToSalaryMovement(
    tx: DbTx,
    params: {
      walletLedgerAccountId: string;
      salaryLedgerAccountId: string;
      amountMinor: bigint;
      currency: string;
      idempotencyKey: string;
      description: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    assertPositiveMinorUnits(params.amountMinor, 'walletToSalary.amountMinor');
    return this.postTransaction(tx, {
      idempotencyKey: params.idempotencyKey,
      txType: 'wallet_to_salary',
      status: 'posted',
      description: params.description,
      metadata: params.metadata,
      entries: [
        {
          accountId: params.walletLedgerAccountId,
          entryType: 'debit',
          amountMinor: params.amountMinor,
          currency: params.currency,
        },
        {
          accountId: params.salaryLedgerAccountId,
          entryType: 'credit',
          amountMinor: params.amountMinor,
          currency: params.currency,
        },
      ],
    });
  }

  async recordBeneficiaryPayoutPending(
    tx: DbTx,
    params: {
      salaryLedgerAccountId: string;
      amountMinor: bigint;
      currency: string;
      idempotencyKey: string;
      sourceReference: string;
      description: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    assertPositiveMinorUnits(
      params.amountMinor,
      'beneficiaryPayout.amountMinor',
    );
    const payoutClearingId = await this.getOrCreateSystemAccount(
      tx,
      `SYSTEM_PAYOUT_CLEARING:${params.currency.toUpperCase()}`,
      'payout_clearing',
      'credit',
      params.currency.toUpperCase(),
    );

    return this.postTransaction(tx, {
      idempotencyKey: params.idempotencyKey,
      txType: 'beneficiary_payout',
      status: 'pending',
      sourceReference: params.sourceReference,
      description: params.description,
      metadata: params.metadata,
      entries: [
        {
          accountId: params.salaryLedgerAccountId,
          entryType: 'debit',
          amountMinor: params.amountMinor,
          currency: params.currency,
        },
        {
          accountId: payoutClearingId,
          entryType: 'credit',
          amountMinor: params.amountMinor,
          currency: params.currency,
        },
      ],
    });
  }
}
