import { EvaluatableRule, evaluateSplitRules } from './split-evaluator';

describe('evaluateSplitRules (PRD FR-15 & FR-19)', () => {
  const t1 = new Date('2026-01-01T10:00:00Z');
  const t2 = new Date('2026-01-01T11:00:00Z');

  it('executes in priority order (1-10) with earliest-created tie-breaker', () => {
    const rules: EvaluatableRule[] = [
      {
        id: 'r-p2',
        name: 'Rent',
        destinationType: 'wallet',
        walletId: 'w-rent',
        beneficiaryId: null,
        allocationMethod: 'fixed',
        fixedAmountMinor: 15_000_000n,
        percentageBps: null,
        priority: 2,
        createdAt: t1,
      },
      {
        id: 'r-p1-later',
        name: 'Family Later',
        destinationType: 'beneficiary',
        walletId: null,
        beneficiaryId: 'b-fam',
        allocationMethod: 'fixed',
        fixedAmountMinor: 10_000_000n,
        percentageBps: null,
        priority: 1,
        createdAt: t2,
      },
      {
        id: 'r-p1-earlier',
        name: 'Tithe Earlier',
        destinationType: 'wallet',
        walletId: 'w-tithe',
        beneficiaryId: null,
        allocationMethod: 'percentage',
        fixedAmountMinor: null,
        percentageBps: 1000, // 10%
        priority: 1,
        createdAt: t1,
      },
    ];

    // 600,000 NGN = 60,000,000 kobo
    const plan = evaluateSplitRules(60_000_000n, 60_000_000n, rules);

    expect(plan.items.map((i) => i.rule.id)).toEqual([
      'r-p1-earlier',
      'r-p1-later',
      'r-p2',
    ]);
    // 10% of 60,000,000 = 6,000,000; + 10,000,000 + 15,000,000 = 31,000,000
    expect(plan.totalPlannedMinor).toBe(31_000_000n);
    expect(plan.projectedRemainingMinor).toBe(29_000_000n);
  });

  it('uses original confirmed salary as percentage base, skips insufficient rules in full, and continues', () => {
    const rules: EvaluatableRule[] = [
      {
        id: 'r1',
        name: 'Priority 1 Fixed 400k',
        destinationType: 'wallet',
        walletId: 'w1',
        beneficiaryId: null,
        allocationMethod: 'fixed',
        fixedAmountMinor: 40_000_000n,
        percentageBps: null,
        priority: 1,
        createdAt: t1,
      },
      {
        id: 'r2',
        name: 'Priority 2 50% of original 600k (=300k, exceeds remaining 200k)',
        destinationType: 'beneficiary',
        walletId: null,
        beneficiaryId: 'b1',
        allocationMethod: 'percentage',
        fixedAmountMinor: null,
        percentageBps: 5000, // 50% of 600k = 300k
        priority: 2,
        createdAt: t1,
      },
      {
        id: 'r3',
        name: 'Priority 3 25% of original 600k (=150k, fits in remaining 200k)',
        destinationType: 'wallet',
        walletId: 'w2',
        beneficiaryId: null,
        allocationMethod: 'percentage',
        fixedAmountMinor: null,
        percentageBps: 2500, // 25% of 600k = 150k
        priority: 3,
        createdAt: t1,
      },
    ];

    const plan = evaluateSplitRules(60_000_000n, 60_000_000n, rules);

    expect(plan.items[0]?.status).toBe('ready');
    expect(plan.items[0]?.executedAmountMinor).toBe(40_000_000n);

    // Priority 2 must calculate 50% of 600k (300k), NOT 50% of remaining 200k,
    // and therefore be skipped rather than partially executed!
    expect(plan.items[1]?.requestedAmountMinor).toBe(30_000_000n);
    expect(plan.items[1]?.executedAmountMinor).toBe(0n);
    expect(plan.items[1]?.availableAtEvaluationMinor).toBe(20_000_000n);
    expect(plan.items[1]?.status).toBe('skipped_insufficient_funds');

    // Priority 3 still executes against the remaining 200k!
    expect(plan.items[2]?.requestedAmountMinor).toBe(15_000_000n);
    expect(plan.items[2]?.executedAmountMinor).toBe(15_000_000n);
    expect(plan.items[2]?.status).toBe('ready');

    // Remainder (50k) stays in salary account
    expect(plan.projectedRemainingMinor).toBe(5_000_000n);
  });
});
