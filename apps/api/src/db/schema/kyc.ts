import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import {
  kycIdTypeEnum,
  kycRegionEnum,
  kycStatusEnum,
  livenessStatusEnum,
} from './enums';

export const kycVerifications = pgTable(
  'kyc_verifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    region: kycRegionEnum('region').notNull(),
    provider: varchar('provider', { length: 64 }).notNull(),
    providerReference: varchar('provider_reference', { length: 160 }),
    idType: kycIdTypeEnum('id_type').notNull(),
    encryptedIdentifier: text('encrypted_identifier').notNull(),
    maskedIdentifier: varchar('masked_identifier', { length: 64 }).notNull(),
    status: kycStatusEnum('status').default('in_progress').notNull(),
    livenessStatus: livenessStatusEnum('liveness_status')
      .default('not_started')
      .notNull(),
    actionRequiredReason: text('action_required_reason'),
    providerPayload: jsonb('provider_payload')
      .$type<Record<string, unknown>>()
      .default(sql`'{}'::jsonb`)
      .notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('kyc_verifications_user_idx').on(table.userId),
    uniqueIndex('kyc_verifications_provider_ref_uidx')
      .on(table.provider, table.providerReference)
      .where(sql`${table.providerReference} IS NOT NULL`),
  ],
);
