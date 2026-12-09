import { pgEnum } from 'drizzle-orm/pg-core';

export const kycStatusEnum = pgEnum('kyc_status', [
  'not_started',
  'in_progress',
  'pending_review',
  'action_required',
  'approved',
  'rejected',
  're_verification_required',
]);

export const kycRegionEnum = pgEnum('kyc_region', [
  'nigeria',
  'international',
]);

export const kycIdTypeEnum = pgEnum('kyc_id_type', [
  'bvn',
  'nin',
  'passport',
  'national_id',
  'drivers_license',
  'other',
]);

export const livenessStatusEnum = pgEnum('liveness_status', [
  'not_started',
  'pending',
  'passed',
  'failed',
  'retry_required',
]);

export const adminRoleEnum = pgEnum('admin_role', ['admin', 'super_admin']);

export const salaryAccountStatusEnum = pgEnum('salary_account_status', [
  'pending',
  'active',
  'failed',
]);

export const walletCategoryEnum = pgEnum('wallet_category', [
  'Savings',
  'Emergency',
  'Rent',
  'Bills',
  'Education',
  'Travel',
  'Investment',
  'Other',
]);

export const beneficiaryCategoryEnum = pgEnum('beneficiary_category', [
  'Family',
  'Personal',
  'Rent',
  'Utilities',
  'Education',
  'Bills',
  'Other',
]);

export const destinationTypeEnum = pgEnum('destination_type', [
  'wallet',
  'beneficiary',
]);

export const allocationMethodEnum = pgEnum('allocation_method', [
  'fixed',
  'percentage',
]);

export const splitRuleStatusEnum = pgEnum('split_rule_status', [
  'draft',
  'active',
  'paused',
  'deleted',
]);

export const ledgerAccountTypeEnum = pgEnum('ledger_account_type', [
  'system_clearing',
  'salary_collection',
  'wallet',
  'payout_clearing',
  'fee_revenue',
]);

export const normalBalanceEnum = pgEnum('normal_balance', ['debit', 'credit']);

export const ledgerEntryTypeEnum = pgEnum('ledger_entry_type', [
  'debit',
  'credit',
]);

export const ledgerTxTypeEnum = pgEnum('ledger_tx_type', [
  'salary_receipt',
  'wallet_allocation',
  'wallet_to_salary',
  'beneficiary_payout',
  'fee',
  'refund',
  'reversal',
]);

export const ledgerTxStatusEnum = pgEnum('ledger_tx_status', [
  'pending',
  'posted',
  'failed',
  'reversed',
]);

export const salaryPaymentStatusEnum = pgEnum('salary_payment_status', [
  'pending',
  'confirmed',
  'split_in_progress',
  'split_completed',
  'failed',
  'reversed',
]);

export const salaryPaymentSourceEnum = pgEnum('salary_payment_source', [
  'provider_webhook',
  'admin_test_payin',
]);

export const splitExecutionTriggerEnum = pgEnum('split_execution_trigger', [
  'automatic',
  'manual_run_now',
  'admin_test',
]);

export const splitExecutionStatusEnum = pgEnum('split_execution_status', [
  'pending',
  'successful',
  'partially_completed',
  'failed',
]);

export const splitExecutionItemStatusEnum = pgEnum(
  'split_execution_item_status',
  [
    'pending',
    'succeeded',
    'skipped_insufficient_funds',
    'failed',
    'retrying',
  ],
);

export const transferStatusEnum = pgEnum('transfer_status', [
  'pending',
  'success',
  'failed',
  'retrying',
  'reversed',
]);

export const webhookStatusEnum = pgEnum('webhook_status', [
  'received',
  'processed',
  'ignored',
  'failed',
]);

export const notificationChannelEnum = pgEnum('notification_channel', [
  'in_app',
  'email',
  'push',
  'sms',
]);

export const notificationStatusEnum = pgEnum('notification_status', [
  'pending',
  'sent',
  'failed',
  'read',
]);

export const auditActorTypeEnum = pgEnum('audit_actor_type', [
  'customer',
  'admin',
  'system',
  'webhook',
]);
