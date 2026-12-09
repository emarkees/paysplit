import {
  assertBalancedDoubleEntry,
  calculatePercentageAmountMinor,
} from './money.utils';

describe('money.utils', () => {
  describe('calculatePercentageAmountMinor', () => {
    it('computes exact minor units from basis points using floor rounding', () => {
      // 10% (1000 bps) of 600,000.00 NGN (60,000,000 kobo) = 6,000,000 kobo
      expect(calculatePercentageAmountMinor(60_000_000n, 1000)).toBe(
        6_000_000n,
      );
      // 33.33% (3333 bps) of 100 kobo = 33 kobo (floors rather than exceeding available funds)
      expect(calculatePercentageAmountMinor(100n, 3333)).toBe(33n);
    });

    it('rejects invalid basis points or negative salary', () => {
      expect(() => calculatePercentageAmountMinor(-1n, 1000)).toThrow();
      expect(() => calculatePercentageAmountMinor(1000n, 0)).toThrow();
      expect(() => calculatePercentageAmountMinor(1000n, 10001)).toThrow();
      expect(() => calculatePercentageAmountMinor(1000n, 12.5)).toThrow();
    });
  });

  describe('assertBalancedDoubleEntry', () => {
    it('accepts balanced debit and credit entries', () => {
      expect(() =>
        assertBalancedDoubleEntry([
          { entryType: 'debit', amountMinor: 500_000n, currency: 'NGN' },
          { entryType: 'credit', amountMinor: 300_000n, currency: 'NGN' },
          { entryType: 'credit', amountMinor: 200_000n, currency: 'NGN' },
        ]),
      ).not.toThrow();
    });

    it('rejects unbalanced entries, zero/negative amounts, or single-sided entries', () => {
      expect(() =>
        assertBalancedDoubleEntry([
          { entryType: 'debit', amountMinor: 500_000n, currency: 'NGN' },
          { entryType: 'credit', amountMinor: 499_999n, currency: 'NGN' },
        ]),
      ).toThrow('Unbalanced double-entry ledger transaction');

      expect(() =>
        assertBalancedDoubleEntry([
          { entryType: 'debit', amountMinor: 0n, currency: 'NGN' },
          { entryType: 'credit', amountMinor: 0n, currency: 'NGN' },
        ]),
      ).toThrow();

      expect(() =>
        assertBalancedDoubleEntry([
          { entryType: 'debit', amountMinor: 100n, currency: 'NGN' },
        ]),
      ).toThrow();
    });
  });
});
