import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import {
  beneficiaryCategoryEnum,
  salaryAccountStatusEnum,
  walletCategoryEnum,
} from './enums';

export const salaryAccounts = pgTable(
  'salary_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'restrict' }),
    provider: varchar('provider', { length: 64 }).notNull(),
    providerAccountId: varchar('provider_account_id', { length: 160 }),
    accountName: varchar('account_name', { length: 160 }),
    accountNumber: varchar('account_number', { length: 32 }),
    bankName: varchar('bank_name', { length: 120 }),
    bankCode: varchar('bank_code', { length: 32 }),
    currency: varchar('currency', { length: 3 }).default('NGN').notNull(),
    status: salaryAccountStatusEnum('status').default('pending').notNull(),
    failureReason: text('failure_reason'),
    provisionedAt: timestamp('provisioned_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('salary_accounts_account_number_idx').on(table.accountNumber),
  ],
);

export const wallets = pgTable(
  'wallets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    category: walletCategoryEnum('category').notNull(),
    description: text('description'),
    currency: varchar('currency', { length: 3 }).default('NGN').notNull(),
    targetAmountMinor: bigint('target_amount_minor', { mode: 'bigint' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      'wallets_target_amount_positive',
      sql`${table.targetAmountMinor} IS NULL OR ${table.targetAmountMinor} > 0`,
    ),
    index('wallets_user_idx').on(table.userId),
  ],
);

export const beneficiaries = pgTable(
  'beneficiaries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    category: beneficiaryCategoryEnum('category').notNull(),
    bankName: varchar('bank_name', { length: 120 }).notNull(),
    bankCode: varchar('bank_code', { length: 32 }).notNull(),
    accountNumberEncrypted: text('account_number_encrypted').notNull(),
    accountNumberMasked: varchar('account_number_masked', {
      length: 32,
    }).notNull(),
    accountNumberHash: varchar('account_number_hash', { length: 64 }).notNull(),
    accountName: varchar('account_name', { length: 160 }).notNull(),
    narration: varchar('narration', { length: 200 }),
    currency: varchar('currency', { length: 3 }).default('NGN').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('beneficiaries_user_idx').on(table.userId),
    index('beneficiaries_account_hash_idx').on(
      table.userId,
      table.bankCode,
      table.accountNumberHash,
    ),
  ],
);
