import { sql } from 'drizzle-orm';
import {
  AnyPgColumn,
  bigint,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { salaryAccounts, wallets } from './accounts';
import { users } from './auth';
import {
  ledgerAccountTypeEnum,
  ledgerEntryTypeEnum,
  ledgerTxStatusEnum,
  ledgerTxTypeEnum,
  normalBalanceEnum,
} from './enums';

export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'restrict' }),
    salaryAccountId: uuid('salary_account_id')
      .unique()
      .references(() => salaryAccounts.id, { onDelete: 'restrict' }),
    walletId: uuid('wallet_id')
      .unique()
      .references(() => wallets.id, { onDelete: 'restrict' }),
    accountType: ledgerAccountTypeEnum('account_type').notNull(),
    code: varchar('code', { length: 64 }).unique(),
    currency: varchar('currency', { length: 3 }).default('NGN').notNull(),
    normalBalance: normalBalanceEnum('normal_balance').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('ledger_accounts_user_idx').on(table.userId)],
);

export const ledgerTransactions = pgTable(
  'ledger_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reference: varchar('reference', { length: 120 }).notNull().unique(),
    idempotencyKey: varchar('idempotency_key', { length: 160 })
      .notNull()
      .unique(),
    txType: ledgerTxTypeEnum('tx_type').notNull(),
    status: ledgerTxStatusEnum('status').default('pending').notNull(),
    reversalOfTransactionId: uuid('reversal_of_transaction_id').references(
      (): AnyPgColumn => ledgerTransactions.id,
      { onDelete: 'restrict' },
    ),
    sourceReference: varchar('source_reference', { length: 160 }),
    description: text('description').notNull(),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .default(sql`'{}'::jsonb`)
      .notNull(),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ledger_transactions_type_status_idx').on(
      table.txType,
      table.status,
      table.createdAt,
    ),
  ],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: 'restrict' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: 'restrict' }),
    entryType: ledgerEntryTypeEnum('entry_type').notNull(),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: varchar('currency', { length: 3 }).default('NGN').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check('ledger_entries_amount_positive', sql`${table.amountMinor} > 0`),
    index('ledger_entries_tx_idx').on(table.transactionId),
    index('ledger_entries_account_idx').on(table.accountId, table.createdAt),
  ],
);
