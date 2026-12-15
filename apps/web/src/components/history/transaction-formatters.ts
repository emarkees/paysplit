import type { TransactionStatus, TransactionType } from '@/api/history-api';

/**
 * Formats an ISO timestamp for Figma desktop ledger tables (`Nov 21, 2025 | 12:00PM`).
 */
export function formatLedgerDateTime(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return '-';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = date
    .toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    .replace(/\s+/g, '');
  return `${datePart} | ${timePart}`;
}

/**
 * Formats an ISO timestamp for the Transaction Details modal (`Oct 25, 2026 at 09:00 AM`).
 */
export function formatTransactionModalTimestamp(
  isoDate: string | null | undefined,
): string {
  if (!isoDate) {
    return '-';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} at ${timePart}`;
}

/**
 * Cleans internal prefixes (`Wallet: `) for display in desktop tables and modals.
 */
export function formatTransactionDestinationName(tx: {
  destination: string;
  description: string;
}): string {
  if (tx.destination.startsWith('Wallet: ')) {
    return tx.destination.slice('Wallet: '.length);
  }
  if (tx.destination && tx.destination !== 'External') {
    return tx.destination;
  }
  return tx.description;
}

/**
 * Returns Figma amount text color: blue for wallet split, red for beneficiary payout,
 * and emerald green for incoming credits.
 */
export function getLedgerAmountColorClass(txType: TransactionType): string {
  if (txType === 'wallet_allocation') {
    return 'text-[#33A7F5]';
  }
  if (txType === 'beneficiary_payout' || txType === 'fee') {
    return 'text-[#F04438]';
  }
  return 'text-[#12B76A]';
}

/**
 * Returns shared badge color styles for transaction statuses (`posted`, `failed`, `pending`, `reversed`).
 */
export function getLedgerStatusBadgeClass(status: TransactionStatus): string {
  if (status === 'posted') {
    return 'bg-[#ECFDF3] text-[#12B76A]';
  }
  if (status === 'failed') {
    return 'bg-red-50 text-[#F04438]';
  }
  return 'bg-amber-50 text-amber-700';
}

/**
 * Formats a month section heading (e.g. `January`) or `Earlier` for mobile ledger feeds.
 */
export function formatMonthSectionHeading(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Earlier';
  }
  return date.toLocaleDateString('en-US', { month: 'long' });
}

/**
 * Groups chronologically ordered records under month section labels while preserving order.
 */
export function groupByMonthSection<T extends { createdAt: string }>(
  items: readonly T[],
): Array<[string, T[]]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const label = formatMonthSectionHeading(item.createdAt);
    const bucket = grouped.get(label) ?? [];
    bucket.push(item);
    grouped.set(label, bucket);
  }
  return Array.from(grouped.entries());
}
