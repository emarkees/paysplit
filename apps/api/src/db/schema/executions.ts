import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { beneficiaries, salaryAccounts, wallets } from './accounts';
import { adminUsers, users } from './auth';
import {
  allocationMethodEnum,
  destinationTypeEnum,
  salaryPaymentSourceEnum,
  salaryPaymentStatusEnum,
  splitExecutionItemStatusEnum,
  splitExecutionStatusEnum,
  splitExecutionTriggerEnum,
  transferStatusEnum,
} from './enums';
import { ledgerTransactions } from './ledger';
import { splitRules } from './splits';

export const salaryPayments = pgTable(
  'salary_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    salaryAccountId: uuid('salary_account_id')
      .notNull()
      .references(() => salaryAccounts.id, { onDelete: 'restrict' }),
    ledgerTransactionId: uuid('ledger_transaction_id').references(
      () => ledgerTransactions.id,
      { onDelete: 'restrict' },
    ),
    provider: varchar('provider', { length: 64 }).notNull(),
    providerReference: varchar('provider_reference', { length: 160 })
      .notNull()
      .unique(),
    idempotencyKey: varchar('idempotency_key', { length: 160 })
      .notNull()
      .unique(),
    grossAmountMinor: bigint('gross_amount_minor', {
      mode: 'bigint',
    }).notNull(),
    currency: varchar('currency', { length: 3 }).default('NGN').notNull(),
    status: salaryPaymentStatusEnum('status').default('pending').notNull(),
    source: salaryPaymentSourceEnum('source')
      .default('provider_webhook')
      .notNull(),
    initiatedByAdminId: uuid('initiated_by_admin_id').references(
      () => adminUsers.id,
      { onDelete: 'restrict' },
    ),
    isTestMode: boolean('is_test_mode').default(true).notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .default(sql`'{}'::jsonb`)
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      'salary_payments_gross_amount_positive',
      sql`${table.grossAmountMinor} > 0`,
    ),
    index('salary_payments_user_created_idx').on(
      table.userId,
      table.createdAt,
    ),
  ],
);

export const splitExecutions = pgTable(
  'split_executions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    salaryPaymentId: uuid('salary_payment_id').references(
      () => salaryPayments.id,
      { onDelete: 'restrict' },
    ),
    triggerType: splitExecutionTriggerEnum('trigger_type').notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 160 })
      .notNull()
      .unique(),
    sourceAmountMinor: bigint('source_amount_minor', {
      mode: 'bigint',
    }).notNull(),
    allocatedToWalletsMinor: bigint('allocated_to_wallets_minor', {
      mode: 'bigint',
    })
      .default(sql`0`)
      .notNull(),
    transferredToBeneficiariesMinor: bigint(
      'transferred_to_beneficiaries_minor',
      { mode: 'bigint' },
    )
      .default(sql`0`)
      .notNull(),
    remainingAmountMinor: bigint('remaining_amount_minor', { mode: 'bigint' })
      .default(sql`0`)
      .notNull(),
    currency: varchar('currency', { length: 3 }).default('NGN').notNull(),
    status: splitExecutionStatusEnum('status').default('pending').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      'split_executions_amounts_non_negative',
      sql`${table.sourceAmountMinor} >= 0 AND ${table.allocatedToWalletsMinor} >= 0 AND ${table.transferredToBeneficiariesMinor} >= 0 AND ${table.remainingAmountMinor} >= 0`,
    ),
    index('split_executions_user_created_idx').on(
      table.userId,
      table.createdAt,
    ),
  ],
);

export const splitExecutionItems = pgTable(
  'split_execution_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    executionId: uuid('execution_id')
      .notNull()
      .references(() => splitExecutions.id, { onDelete: 'restrict' }),
    splitRuleId: uuid('split_rule_id')
      .notNull()
      .references(() => splitRules.id, { onDelete: 'restrict' }),
    ruleNameSnapshot: varchar('rule_name_snapshot', { length: 120 }).notNull(),
    destinationType: destinationTypeEnum('destination_type').notNull(),
    walletId: uuid('wallet_id').references(() => wallets.id, {
      onDelete: 'restrict',
    }),
    beneficiaryId: uuid('beneficiary_id').references(() => beneficiaries.id, {
      onDelete: 'restrict',
    }),
    prioritySnapshot: smallint('priority_snapshot').notNull(),
    allocationMethodSnapshot: allocationMethodEnum(
      'allocation_method_snapshot',
    ).notNull(),
    requestedAmountMinor: bigint('requested_amount_minor', {
      mode: 'bigint',
    }).notNull(),
    executedAmountMinor: bigint('executed_amount_minor', { mode: 'bigint' })
      .default(sql`0`)
      .notNull(),
    availableAtEvaluationMinor: bigint('available_at_evaluation_minor', {
      mode: 'bigint',
    }).notNull(),
    status: splitExecutionItemStatusEnum('status')
      .default('pending')
      .notNull(),
    failureReason: text('failure_reason'),
    ledgerTransactionId: uuid('ledger_transaction_id').references(
      () => ledgerTransactions.id,
      { onDelete: 'restrict' },
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('split_execution_items_exec_idx').on(
      table.executionId,
      table.prioritySnapshot,
    ),
  ],
);

export const externalTransfers = pgTable(
  'external_transfers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    executionItemId: uuid('execution_item_id').references(
      () => splitExecutionItems.id,
      { onDelete: 'restrict' },
    ),
    beneficiaryId: uuid('beneficiary_id')
      .notNull()
      .references(() => beneficiaries.id, { onDelete: 'restrict' }),
    ledgerTransactionId: uuid('ledger_transaction_id').references(
      () => ledgerTransactions.id,
      { onDelete: 'restrict' },
    ),
    provider: varchar('provider', { length: 64 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 160 })
      .notNull()
      .unique(),
    providerReference: varchar('provider_reference', { length: 160 }).unique(),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    feeMinor: bigint('fee_minor', { mode: 'bigint' })
      .default(sql`0`)
      .notNull(),
    currency: varchar('currency', { length: 3 }).default('NGN').notNull(),
    status: transferStatusEnum('status').default('pending').notNull(),
    retryCount: integer('retry_count').default(0).notNull(),
    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }),
    failureReason: text('failure_reason'),
    reconciledAt: timestamp('reconciled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      'external_transfers_amounts_valid',
      sql`${table.amountMinor} > 0 AND ${table.feeMinor} >= 0`,
    ),
    index('external_transfers_user_status_idx').on(
      table.userId,
      table.status,
      table.createdAt,
    ),
    index('external_transfers_reconcile_idx').on(
      table.status,
      table.nextRetryAt,
    ),
  ],
);
