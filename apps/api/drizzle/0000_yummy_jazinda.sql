CREATE TYPE "public"."admin_role" AS ENUM('admin', 'super_admin');--> statement-breakpoint
CREATE TYPE "public"."allocation_method" AS ENUM('fixed', 'percentage');--> statement-breakpoint
CREATE TYPE "public"."audit_actor_type" AS ENUM('customer', 'admin', 'system', 'webhook');--> statement-breakpoint
CREATE TYPE "public"."beneficiary_category" AS ENUM('Family', 'Personal', 'Rent', 'Utilities', 'Education', 'Bills', 'Other');--> statement-breakpoint
CREATE TYPE "public"."destination_type" AS ENUM('wallet', 'beneficiary');--> statement-breakpoint
CREATE TYPE "public"."kyc_id_type" AS ENUM('bvn', 'nin', 'passport', 'national_id', 'drivers_license', 'other');--> statement-breakpoint
CREATE TYPE "public"."kyc_region" AS ENUM('nigeria', 'international');--> statement-breakpoint
CREATE TYPE "public"."kyc_status" AS ENUM('not_started', 'in_progress', 'pending_review', 'action_required', 'approved', 'rejected', 're_verification_required');--> statement-breakpoint
CREATE TYPE "public"."ledger_account_type" AS ENUM('system_clearing', 'salary_collection', 'wallet', 'payout_clearing', 'fee_revenue');--> statement-breakpoint
CREATE TYPE "public"."ledger_entry_type" AS ENUM('debit', 'credit');--> statement-breakpoint
CREATE TYPE "public"."ledger_tx_status" AS ENUM('pending', 'posted', 'failed', 'reversed');--> statement-breakpoint
CREATE TYPE "public"."ledger_tx_type" AS ENUM('salary_receipt', 'wallet_allocation', 'wallet_to_salary', 'beneficiary_payout', 'fee', 'refund', 'reversal');--> statement-breakpoint
CREATE TYPE "public"."liveness_status" AS ENUM('not_started', 'pending', 'passed', 'failed', 'retry_required');--> statement-breakpoint
CREATE TYPE "public"."normal_balance" AS ENUM('debit', 'credit');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('in_app', 'email', 'push', 'sms');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('pending', 'sent', 'failed', 'read');--> statement-breakpoint
CREATE TYPE "public"."salary_account_status" AS ENUM('pending', 'active', 'failed');--> statement-breakpoint
CREATE TYPE "public"."salary_payment_source" AS ENUM('provider_webhook', 'admin_test_payin');--> statement-breakpoint
CREATE TYPE "public"."salary_payment_status" AS ENUM('pending', 'confirmed', 'split_in_progress', 'split_completed', 'failed', 'reversed');--> statement-breakpoint
CREATE TYPE "public"."split_execution_item_status" AS ENUM('pending', 'succeeded', 'skipped_insufficient_funds', 'failed', 'retrying');--> statement-breakpoint
CREATE TYPE "public"."split_execution_status" AS ENUM('pending', 'successful', 'partially_completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."split_execution_trigger" AS ENUM('automatic', 'manual_run_now', 'admin_test');--> statement-breakpoint
CREATE TYPE "public"."split_rule_status" AS ENUM('draft', 'active', 'paused', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."transfer_status" AS ENUM('pending', 'success', 'failed', 'retrying', 'reversed');--> statement-breakpoint
CREATE TYPE "public"."wallet_category" AS ENUM('Savings', 'Emergency', 'Rent', 'Bills', 'Education', 'Travel', 'Investment', 'Other');--> statement-breakpoint
CREATE TYPE "public"."webhook_status" AS ENUM('received', 'processed', 'ignored', 'failed');--> statement-breakpoint
CREATE TABLE "beneficiaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"category" "beneficiary_category" NOT NULL,
	"bank_name" varchar(120) NOT NULL,
	"bank_code" varchar(32) NOT NULL,
	"account_number_encrypted" text NOT NULL,
	"account_number_masked" varchar(32) NOT NULL,
	"account_number_hash" varchar(64) NOT NULL,
	"account_name" varchar(160) NOT NULL,
	"narration" varchar(200),
	"currency" varchar(3) DEFAULT 'NGN' NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salary_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" varchar(64) NOT NULL,
	"provider_account_id" varchar(160),
	"account_name" varchar(160),
	"account_number" varchar(32),
	"bank_name" varchar(120),
	"bank_code" varchar(32),
	"currency" varchar(3) DEFAULT 'NGN' NOT NULL,
	"status" "salary_account_status" DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"provisioned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salary_accounts_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"category" "wallet_category" NOT NULL,
	"description" text,
	"currency" varchar(3) DEFAULT 'NGN' NOT NULL,
	"target_amount_minor" bigint,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallets_target_amount_positive" CHECK ("wallets"."target_amount_minor" IS NULL OR "wallets"."target_amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "admin_password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_password_reset_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "admin_refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"replaced_by_token_id" uuid,
	"ip_address" varchar(64),
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_refresh_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(100) NOT NULL,
	"email" varchar(320) NOT NULL,
	"phone_number" varchar(32),
	"password_hash" text NOT NULL,
	"role" "admin_role" DEFAULT 'admin' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "email_verification_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_verification_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "password_reset_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"replaced_by_token_id" uuid,
	"ip_address" varchar(64),
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refresh_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(100) NOT NULL,
	"email" varchar(320) NOT NULL,
	"password_hash" text NOT NULL,
	"email_verified_at" timestamp with time zone,
	"country_code" varchar(2),
	"phone_number" varchar(32),
	"expected_salary_day" smallint,
	"kyc_status" "kyc_status" DEFAULT 'not_started' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_expected_salary_day_range" CHECK ("users"."expected_salary_day" IS NULL OR ("users"."expected_salary_day" >= 1 AND "users"."expected_salary_day" <= 31))
);
--> statement-breakpoint
CREATE TABLE "external_transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"execution_item_id" uuid,
	"beneficiary_id" uuid NOT NULL,
	"ledger_transaction_id" uuid,
	"provider" varchar(64) NOT NULL,
	"idempotency_key" varchar(160) NOT NULL,
	"provider_reference" varchar(160),
	"amount_minor" bigint NOT NULL,
	"fee_minor" bigint DEFAULT 0 NOT NULL,
	"currency" varchar(3) DEFAULT 'NGN' NOT NULL,
	"status" "transfer_status" DEFAULT 'pending' NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"next_retry_at" timestamp with time zone,
	"failure_reason" text,
	"reconciled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "external_transfers_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "external_transfers_provider_reference_unique" UNIQUE("provider_reference"),
	CONSTRAINT "external_transfers_amounts_valid" CHECK ("external_transfers"."amount_minor" > 0 AND "external_transfers"."fee_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "salary_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"salary_account_id" uuid NOT NULL,
	"ledger_transaction_id" uuid,
	"provider" varchar(64) NOT NULL,
	"provider_reference" varchar(160) NOT NULL,
	"idempotency_key" varchar(160) NOT NULL,
	"gross_amount_minor" bigint NOT NULL,
	"currency" varchar(3) DEFAULT 'NGN' NOT NULL,
	"status" "salary_payment_status" DEFAULT 'pending' NOT NULL,
	"source" "salary_payment_source" DEFAULT 'provider_webhook' NOT NULL,
	"initiated_by_admin_id" uuid,
	"is_test_mode" boolean DEFAULT true NOT NULL,
	"confirmed_at" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salary_payments_provider_reference_unique" UNIQUE("provider_reference"),
	CONSTRAINT "salary_payments_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "salary_payments_gross_amount_positive" CHECK ("salary_payments"."gross_amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "split_execution_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"execution_id" uuid NOT NULL,
	"split_rule_id" uuid NOT NULL,
	"rule_name_snapshot" varchar(120) NOT NULL,
	"destination_type" "destination_type" NOT NULL,
	"wallet_id" uuid,
	"beneficiary_id" uuid,
	"priority_snapshot" smallint NOT NULL,
	"allocation_method_snapshot" "allocation_method" NOT NULL,
	"requested_amount_minor" bigint NOT NULL,
	"executed_amount_minor" bigint DEFAULT 0 NOT NULL,
	"available_at_evaluation_minor" bigint NOT NULL,
	"status" "split_execution_item_status" DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"ledger_transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "split_executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"salary_payment_id" uuid,
	"trigger_type" "split_execution_trigger" NOT NULL,
	"idempotency_key" varchar(160) NOT NULL,
	"source_amount_minor" bigint NOT NULL,
	"allocated_to_wallets_minor" bigint DEFAULT 0 NOT NULL,
	"transferred_to_beneficiaries_minor" bigint DEFAULT 0 NOT NULL,
	"remaining_amount_minor" bigint DEFAULT 0 NOT NULL,
	"currency" varchar(3) DEFAULT 'NGN' NOT NULL,
	"status" "split_execution_status" DEFAULT 'pending' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "split_executions_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "split_executions_amounts_non_negative" CHECK ("split_executions"."source_amount_minor" >= 0 AND "split_executions"."allocated_to_wallets_minor" >= 0 AND "split_executions"."transferred_to_beneficiaries_minor" >= 0 AND "split_executions"."remaining_amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "kyc_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"region" "kyc_region" NOT NULL,
	"provider" varchar(64) NOT NULL,
	"provider_reference" varchar(160),
	"id_type" "kyc_id_type" NOT NULL,
	"encrypted_identifier" text NOT NULL,
	"masked_identifier" varchar(64) NOT NULL,
	"status" "kyc_status" DEFAULT 'in_progress' NOT NULL,
	"liveness_status" "liveness_status" DEFAULT 'not_started' NOT NULL,
	"action_required_reason" text,
	"provider_payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"submitted_at" timestamp with time zone,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"salary_account_id" uuid,
	"wallet_id" uuid,
	"account_type" "ledger_account_type" NOT NULL,
	"code" varchar(64),
	"currency" varchar(3) DEFAULT 'NGN' NOT NULL,
	"normal_balance" "normal_balance" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_accounts_salary_account_id_unique" UNIQUE("salary_account_id"),
	CONSTRAINT "ledger_accounts_wallet_id_unique" UNIQUE("wallet_id"),
	CONSTRAINT "ledger_accounts_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"entry_type" "ledger_entry_type" NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" varchar(3) DEFAULT 'NGN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_entries_amount_positive" CHECK ("ledger_entries"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "ledger_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" varchar(120) NOT NULL,
	"idempotency_key" varchar(160) NOT NULL,
	"tx_type" "ledger_tx_type" NOT NULL,
	"status" "ledger_tx_status" DEFAULT 'pending' NOT NULL,
	"reversal_of_transaction_id" uuid,
	"source_reference" varchar(160),
	"description" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_transactions_reference_unique" UNIQUE("reference"),
	CONSTRAINT "ledger_transactions_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_type" "audit_actor_type" NOT NULL,
	"actor_id" uuid,
	"action" varchar(120) NOT NULL,
	"resource_type" varchar(80),
	"resource_id" varchar(120),
	"request_id" varchar(64),
	"ip_address" varchar(64),
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"event_type" varchar(120) NOT NULL,
	"idempotency_key" varchar(160) NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "notification_status" DEFAULT 'pending' NOT NULL,
	"sent_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(64) NOT NULL,
	"event_id" varchar(160) NOT NULL,
	"event_type" varchar(120) NOT NULL,
	"payload_hash" varchar(64) NOT NULL,
	"status" "webhook_status" DEFAULT 'received' NOT NULL,
	"raw_payload" jsonb NOT NULL,
	"error_message" text,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "split_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"destination_type" "destination_type" NOT NULL,
	"wallet_id" uuid,
	"beneficiary_id" uuid,
	"allocation_method" "allocation_method" NOT NULL,
	"fixed_amount_minor" bigint,
	"percentage_bps" integer,
	"priority" smallint NOT NULL,
	"status" "split_rule_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "split_rules_priority_range" CHECK ("split_rules"."priority" >= 1 AND "split_rules"."priority" <= 10),
	CONSTRAINT "split_rules_destination_xor" CHECK ((
        ("split_rules"."destination_type" = 'wallet' AND "split_rules"."wallet_id" IS NOT NULL AND "split_rules"."beneficiary_id" IS NULL)
        OR
        ("split_rules"."destination_type" = 'beneficiary' AND "split_rules"."beneficiary_id" IS NOT NULL AND "split_rules"."wallet_id" IS NULL)
      )),
	CONSTRAINT "split_rules_allocation_xor" CHECK ((
        ("split_rules"."allocation_method" = 'fixed' AND "split_rules"."fixed_amount_minor" IS NOT NULL AND "split_rules"."fixed_amount_minor" > 0 AND "split_rules"."percentage_bps" IS NULL)
        OR
        ("split_rules"."allocation_method" = 'percentage' AND "split_rules"."percentage_bps" IS NOT NULL AND "split_rules"."percentage_bps" >= 1 AND "split_rules"."percentage_bps" <= 10000 AND "split_rules"."fixed_amount_minor" IS NULL)
      ))
);
--> statement-breakpoint
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_accounts" ADD CONSTRAINT "salary_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_password_reset_tokens" ADD CONSTRAINT "admin_password_reset_tokens_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_refresh_tokens" ADD CONSTRAINT "admin_refresh_tokens_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_transfers" ADD CONSTRAINT "external_transfers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_transfers" ADD CONSTRAINT "external_transfers_execution_item_id_split_execution_items_id_fk" FOREIGN KEY ("execution_item_id") REFERENCES "public"."split_execution_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_transfers" ADD CONSTRAINT "external_transfers_beneficiary_id_beneficiaries_id_fk" FOREIGN KEY ("beneficiary_id") REFERENCES "public"."beneficiaries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_transfers" ADD CONSTRAINT "external_transfers_ledger_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_salary_account_id_salary_accounts_id_fk" FOREIGN KEY ("salary_account_id") REFERENCES "public"."salary_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_ledger_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_initiated_by_admin_id_admin_users_id_fk" FOREIGN KEY ("initiated_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_execution_items" ADD CONSTRAINT "split_execution_items_execution_id_split_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."split_executions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_execution_items" ADD CONSTRAINT "split_execution_items_split_rule_id_split_rules_id_fk" FOREIGN KEY ("split_rule_id") REFERENCES "public"."split_rules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_execution_items" ADD CONSTRAINT "split_execution_items_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_execution_items" ADD CONSTRAINT "split_execution_items_beneficiary_id_beneficiaries_id_fk" FOREIGN KEY ("beneficiary_id") REFERENCES "public"."beneficiaries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_execution_items" ADD CONSTRAINT "split_execution_items_ledger_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_executions" ADD CONSTRAINT "split_executions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_executions" ADD CONSTRAINT "split_executions_salary_payment_id_salary_payments_id_fk" FOREIGN KEY ("salary_payment_id") REFERENCES "public"."salary_payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_verifications" ADD CONSTRAINT "kyc_verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_salary_account_id_salary_accounts_id_fk" FOREIGN KEY ("salary_account_id") REFERENCES "public"."salary_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_ledger_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ledger_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_reversal_of_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("reversal_of_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_beneficiary_id_beneficiaries_id_fk" FOREIGN KEY ("beneficiary_id") REFERENCES "public"."beneficiaries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "beneficiaries_user_idx" ON "beneficiaries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "beneficiaries_account_hash_idx" ON "beneficiaries" USING btree ("user_id","bank_code","account_number_hash");--> statement-breakpoint
CREATE INDEX "salary_accounts_account_number_idx" ON "salary_accounts" USING btree ("account_number");--> statement-breakpoint
CREATE INDEX "wallets_user_idx" ON "wallets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "admin_password_reset_tokens_admin_idx" ON "admin_password_reset_tokens" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX "admin_refresh_tokens_admin_idx" ON "admin_refresh_tokens" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX "admin_refresh_tokens_family_idx" ON "admin_refresh_tokens" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "email_verification_tokens_user_idx" ON "email_verification_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "password_reset_tokens_user_idx" ON "password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_idx" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family_idx" ON "refresh_tokens" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "users_kyc_status_idx" ON "users" USING btree ("kyc_status");--> statement-breakpoint
CREATE INDEX "external_transfers_user_status_idx" ON "external_transfers" USING btree ("user_id","status","created_at");--> statement-breakpoint
CREATE INDEX "external_transfers_reconcile_idx" ON "external_transfers" USING btree ("status","next_retry_at");--> statement-breakpoint
CREATE INDEX "salary_payments_user_created_idx" ON "salary_payments" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "split_execution_items_exec_idx" ON "split_execution_items" USING btree ("execution_id","priority_snapshot");--> statement-breakpoint
CREATE INDEX "split_executions_user_created_idx" ON "split_executions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "kyc_verifications_user_idx" ON "kyc_verifications" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "kyc_verifications_provider_ref_uidx" ON "kyc_verifications" USING btree ("provider","provider_reference") WHERE "kyc_verifications"."provider_reference" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ledger_accounts_user_idx" ON "ledger_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ledger_entries_tx_idx" ON "ledger_entries" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "ledger_entries_account_idx" ON "ledger_entries" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_transactions_type_status_idx" ON "ledger_transactions" USING btree ("tx_type","status","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_created_idx" ON "audit_logs" USING btree ("actor_type","actor_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_action_created_idx" ON "audit_logs" USING btree ("action","created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_created_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_events_provider_event_uidx" ON "webhook_events" USING btree ("provider","event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "split_rules_one_per_wallet_uidx" ON "split_rules" USING btree ("wallet_id") WHERE "split_rules"."wallet_id" IS NOT NULL AND "split_rules"."status" <> 'deleted';--> statement-breakpoint
CREATE UNIQUE INDEX "split_rules_one_per_beneficiary_uidx" ON "split_rules" USING btree ("beneficiary_id") WHERE "split_rules"."beneficiary_id" IS NOT NULL AND "split_rules"."status" <> 'deleted';--> statement-breakpoint
CREATE INDEX "split_rules_user_priority_idx" ON "split_rules" USING btree ("user_id","status","priority","created_at");