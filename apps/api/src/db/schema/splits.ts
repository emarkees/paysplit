import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { beneficiaries, wallets } from './accounts';
import { users } from './auth';
import {
  allocationMethodEnum,
  destinationTypeEnum,
  splitRuleStatusEnum,
} from './enums';

export const splitRules = pgTable(
  'split_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    destinationType: destinationTypeEnum('destination_type').notNull(),
    walletId: uuid('wallet_id').references(() => wallets.id, {
      onDelete: 'restrict',
    }),
    beneficiaryId: uuid('beneficiary_id').references(() => beneficiaries.id, {
      onDelete: 'restrict',
    }),
    allocationMethod: allocationMethodEnum('allocation_method').notNull(),
    fixedAmountMinor: bigint('fixed_amount_minor', { mode: 'bigint' }),
    percentageBps: integer('percentage_bps'),
    priority: smallint('priority').notNull(),
    status: splitRuleStatusEnum('status').default('draft').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      'split_rules_priority_range',
      sql`${table.priority} >= 1 AND ${table.priority} <= 10`,
    ),
    check(
      'split_rules_destination_xor',
      sql`(
        (${table.destinationType} = 'wallet' AND ${table.walletId} IS NOT NULL AND ${table.beneficiaryId} IS NULL)
        OR
        (${table.destinationType} = 'beneficiary' AND ${table.beneficiaryId} IS NOT NULL AND ${table.walletId} IS NULL)
      )`,
    ),
    check(
      'split_rules_allocation_xor',
      sql`(
        (${table.allocationMethod} = 'fixed' AND ${table.fixedAmountMinor} IS NOT NULL AND ${table.fixedAmountMinor} > 0 AND ${table.percentageBps} IS NULL)
        OR
        (${table.allocationMethod} = 'percentage' AND ${table.percentageBps} IS NOT NULL AND ${table.percentageBps} >= 1 AND ${table.percentageBps} <= 10000 AND ${table.fixedAmountMinor} IS NULL)
      )`,
    ),
    uniqueIndex('split_rules_one_per_wallet_uidx')
      .on(table.walletId)
      .where(sql`${table.walletId} IS NOT NULL AND ${table.status} <> 'deleted'`),
    uniqueIndex('split_rules_one_per_beneficiary_uidx')
      .on(table.beneficiaryId)
      .where(
        sql`${table.beneficiaryId} IS NOT NULL AND ${table.status} <> 'deleted'`,
      ),
    index('split_rules_user_priority_idx').on(
      table.userId,
      table.status,
      table.priority,
      table.createdAt,
    ),
  ],
);
