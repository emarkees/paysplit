export interface LedgerLineInput {
  entryType: 'debit' | 'credit';
  amountMinor: bigint;
  currency: string;
}

/**
 * Ensures monetary values are strictly positive integer minor units (e.g. kobo/cents).
 */
export function assertPositiveMinorUnits(
  amountMinor: bigint,
  label = 'amountMinor',
): void {
  if (amountMinor <= 0n) {
    throw new Error(`${label} must be greater than zero minor units.`);
  }
}

/**
 * Calculates a percentage allocation from the original confirmed salary using
 * basis points (100 bps = 1.00%, 10000 bps = 100.00%).
 * Uses integer floor division so rounding never exceeds available funds (PRD FR-19).
 */
export function calculatePercentageAmountMinor(
  originalSalaryMinor: bigint,
  percentageBps: number,
): bigint {
  if (originalSalaryMinor < 0n) {
    throw new Error('originalSalaryMinor cannot be negative.');
  }
  if (!Number.isInteger(percentageBps) || percentageBps < 1 || percentageBps > 10000) {
    throw new Error('percentageBps must be an integer between 1 and 10000.');
  }
  return (originalSalaryMinor * BigInt(percentageBps)) / 10000n;
}

/**
 * Enforces the double-entry accounting invariant: every transaction has at least
 * two positive lines and total debits equal total credits per currency (PRD FR-27).
 */
export function assertBalancedDoubleEntry(
  entries: ReadonlyArray<LedgerLineInput>,
): void {
  if (entries.length < 2) {
    throw new Error('Double-entry transaction requires at least two entries.');
  }

  const netByCurrency = new Map<string, bigint>();

  for (const entry of entries) {
    assertPositiveMinorUnits(entry.amountMinor, 'entry.amountMinor');
    const currency = entry.currency.trim().toUpperCase();
    if (currency.length !== 3) {
      throw new Error(`Invalid ISO currency code: ${entry.currency}`);
    }
    const prev = netByCurrency.get(currency) ?? 0n;
    const delta =
      entry.entryType === 'debit' ? entry.amountMinor : -entry.amountMinor;
    netByCurrency.set(currency, prev + delta);
  }

  for (const [currency, net] of netByCurrency.entries()) {
    if (net !== 0n) {
      throw new Error(
        `Unbalanced double-entry ledger transaction for ${currency}: net delta ${net.toString()} minor units.`,
      );
    }
  }
}
