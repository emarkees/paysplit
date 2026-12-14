import { unwrapApiResult } from './api-error';
import { customerApi } from './client';

export type TransactionType =
  | 'salary_receipt'
  | 'wallet_allocation'
  | 'wallet_to_salary'
  | 'beneficiary_payout'
  | 'fee'
  | 'refund'
  | 'reversal';

export type TransactionStatus = 'pending' | 'posted' | 'failed' | 'reversed';

export interface TransactionRecord {
  id: string;
  reference: string;
  txType: TransactionType;
  status: TransactionStatus;
  description: string;
  amountMinor: string;
  feeMinor: string;
  currency: string;
  source: string;
  destination: string;
  providerReference: string | null;
  failureReason: string | null;
  isTestMode: boolean;
  postedAt: string | null;
  createdAt: string;
}

export interface TransactionHistoryResponse {
  transactions: TransactionRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface TransactionReceiptJson {
  receiptNumber: string;
  transactionId: string;
  reference: string;
  txType: TransactionType;
  status: TransactionStatus;
  amountMinor: string;
  feeMinor: string;
  currency: string;
  source: string;
  destination: string;
  providerReference: string | null;
  description: string;
  date: string;
}

export interface ListTransactionsQuery {
  page?: number;
  limit?: number;
  q?: string;
  txType?: TransactionType;
  status?: TransactionStatus;
  from?: string;
  to?: string;
}

/**
 * Maps raw ledger statuses (`posted`, `pending`, `failed`, `reversed`) to crisp UI badges.
 */
export function formatTransactionStatusLabel(status: TransactionStatus): string {
  switch (status) {
    case 'posted':
      return 'Success';
    case 'pending':
      return 'Pending';
    case 'failed':
      return 'Failed';
    case 'reversed':
      return 'Reversed';
  }
}

/**
 * Returns the human-friendly category badge shown at the top of Transaction Details.
 */
export function formatTransactionCategoryTag(txType: TransactionType): string {
  switch (txType) {
    case 'salary_receipt':
      return 'Salary Credit';
    case 'wallet_allocation':
      return 'Savings';
    case 'wallet_to_salary':
      return 'Wallet Transfer';
    case 'beneficiary_payout':
      return 'Bank Transfer';
    case 'fee':
      return 'Fee';
    case 'refund':
      return 'Refund';
    case 'reversal':
      return 'Reversal';
  }
}

/**
 * Maps transaction types to the Destination Type shown on the Details card.
 */
export function formatDestinationTypeLabel(txType: TransactionType): string {
  switch (txType) {
    case 'wallet_allocation':
      return 'Wallet';
    case 'beneficiary_payout':
      return 'Beneficiary';
    case 'salary_receipt':
    case 'wallet_to_salary':
      return 'Salary Account';
    default:
      return 'Ledger';
  }
}

/**
 * Returns true when funds leave the customer's salary account or PaySplit ledger.
 */
export function isOutgoingTransaction(txType: TransactionType): boolean {
  return (
    txType === 'wallet_allocation' ||
    txType === 'beneficiary_payout' ||
    txType === 'fee'
  );
}

/**
 * Lists customer ledger transactions with search, category filter, and pagination.
 */
export async function listTransactions(
  query: ListTransactionsQuery = {},
): Promise<TransactionHistoryResponse> {
  const result = await customerApi.GET('/api/v1/transactions', {
    params: { query },
  });
  return unwrapApiResult<TransactionHistoryResponse>(
    result,
    'Unable to load transaction history.',
  );
}

/**
 * Loads full details for a single transaction record owned by the customer.
 */
export async function getTransactionDetail(
  transactionId: string,
): Promise<TransactionRecord> {
  const result = await customerApi.GET('/api/v1/transactions/{id}', {
    params: { path: { id: transactionId } },
  });
  return unwrapApiResult<TransactionRecord>(
    result,
    'Unable to load transaction details.',
  );
}

/**
 * Fetches a structured JSON receipt for a completed (`posted`) transaction.
 */
export async function fetchTransactionReceiptJson(
  transactionId: string,
): Promise<TransactionReceiptJson> {
  const result = await customerApi.GET('/api/v1/transactions/{id}/receipt', {
    params: { path: { id: transactionId }, query: { format: 'json' } },
  });
  return unwrapApiResult<TransactionReceiptJson>(
    result,
    'Receipt is only available for completed transactions.',
  );
}

/**
 * Triggers browser download of a PDF receipt for a completed transaction.
 */
export async function downloadTransactionReceiptPdf(
  transactionId: string,
  reference: string,
): Promise<void> {
  const result = await customerApi.GET('/api/v1/transactions/{id}/receipt', {
    params: { path: { id: transactionId }, query: { format: 'pdf' } },
    parseAs: 'blob',
  });

  const blob = unwrapApiResult<Blob>(result, 'Unable to download PDF receipt.');
  triggerBlobDownload(blob, `receipt-${reference}.pdf`);
}

/**
 * Downloads a reconciled CSV or PDF account statement for the chosen date range.
 */
export async function downloadStatementFile(params: {
  format: 'csv' | 'pdf';
  from: string;
  to: string;
}): Promise<void> {
  const result = await customerApi.GET('/api/v1/statements', {
    params: { query: params },
    parseAs: 'blob',
  });

  const blob = unwrapApiResult<Blob>(
    result,
    'Unable to export statement for that date range.',
  );
  triggerBlobDownload(
    blob,
    `paysplit-statement-${params.from}-to-${params.to}.${params.format}`,
  );
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
