import {
  createSplitRuleSchema,
  moveWalletToSalarySchema,
} from './dto/split-rules.dto';

describe('Split Rules & Wallet Movement DTOs', () => {
  const walletId = '11111111-1111-4111-8111-111111111111';

  it('accepts valid fixed and percentage split rules and rejects mixed/invalid fields', () => {
    expect(
      createSplitRuleSchema.safeParse({
        name: 'Emergency Fund',
        destinationType: 'wallet',
        destinationId: walletId,
        allocationMethod: 'fixed',
        fixedAmountMinor: '5000000',
        priority: 1,
      }).success,
    ).toBe(true);

    expect(
      createSplitRuleSchema.safeParse({
        name: 'Tithe',
        destinationType: 'wallet',
        destinationId: walletId,
        allocationMethod: 'percentage',
        percentageBps: 1000,
        priority: 2,
      }).success,
    ).toBe(true);

    // Mixing fixed + percentage fails
    expect(
      createSplitRuleSchema.safeParse({
        name: 'Mixed',
        destinationType: 'wallet',
        destinationId: walletId,
        allocationMethod: 'fixed',
        fixedAmountMinor: 1000,
        percentageBps: 500,
        priority: 1,
      }).success,
    ).toBe(false);

    // Out-of-range priority fails
    expect(
      createSplitRuleSchema.safeParse({
        name: 'Bad Priority',
        destinationType: 'wallet',
        destinationId: walletId,
        allocationMethod: 'fixed',
        fixedAmountMinor: 1000,
        priority: 11,
      }).success,
    ).toBe(false);
  });

  it('requires positive minor units for Wallet-to-Salary movements', () => {
    expect(
      moveWalletToSalarySchema.safeParse({ amountMinor: '250000' }).success,
    ).toBe(true);
    expect(
      moveWalletToSalarySchema.safeParse({ amountMinor: 0 }).success,
    ).toBe(false);
  });
});
