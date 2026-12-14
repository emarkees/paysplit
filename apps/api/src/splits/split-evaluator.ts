import { calculatePercentageAmountMinor } from '../common/money/money.utils';

export interface EvaluatableRule {
  id: string;
  name: string;
  destinationType: 'wallet' | 'beneficiary';
  walletId: string | null;
  beneficiaryId: string | null;
  allocationMethod: 'fixed' | 'percentage';
  fixedAmountMinor: bigint | null;
  percentageBps: number | null;
  priority: number;
  createdAt: Date;
}

export interface EvaluatedSplitItem {
  rule: EvaluatableRule;
  requestedAmountMinor: bigint;
  executedAmountMinor: bigint;
  availableAtEvaluationMinor: bigint;
  status: 'ready' | 'skipped_insufficient_funds';
  failureReason: string | null;
}

export interface SplitEvaluationPlan {
  baseSalaryMinor: bigint;
  sourceAmountMinor: bigint;
  items: EvaluatedSplitItem[];
  totalPlannedMinor: bigint;
  projectedRemainingMinor: bigint;
}

/**
 * Pure deterministic split rule evaluator implementing PRD FR-15 and FR-19:
 * - Priority 1 (highest) to 10 (lowest); earlier-created rule breaks ties.
 * - Percentage rules compute from the original confirmed salary base.
 * - Insufficient-funds rules are skipped in full (never partial) and evaluation continues.
 */
export function evaluateSplitRules(
  baseSalaryMinor: bigint,
  availableFundsMinor: bigint,
  rules: ReadonlyArray<EvaluatableRule>,
): SplitEvaluationPlan {
  if (baseSalaryMinor < 0n || availableFundsMinor < 0n) {
    throw new Error('Salary and available funds cannot be negative.');
  }

  const ordered = [...rules].sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.id.localeCompare(b.id);
  });

  let remaining = availableFundsMinor;
  let totalPlanned = 0n;
  const items: EvaluatedSplitItem[] = [];

  for (const rule of ordered) {
    const requested =
      rule.allocationMethod === 'fixed'
        ? (rule.fixedAmountMinor ?? 0n)
        : calculatePercentageAmountMinor(
            baseSalaryMinor,
            rule.percentageBps ?? 0,
          );

    const availableAtEval = remaining;

    if (requested <= 0n || remaining < requested) {
      items.push({
        rule,
        requestedAmountMinor: requested,
        executedAmountMinor: 0n,
        availableAtEvaluationMinor: availableAtEval,
        status: 'skipped_insufficient_funds',
        failureReason: `Skipped — Insufficient Funds (requested ${requested.toString()}, available ${availableAtEval.toString()} minor units)`,
      });
      continue;
    }

    remaining -= requested;
    totalPlanned += requested;
    items.push({
      rule,
      requestedAmountMinor: requested,
      executedAmountMinor: requested,
      availableAtEvaluationMinor: availableAtEval,
      status: 'ready',
      failureReason: null,
    });
  }

  return {
    baseSalaryMinor,
    sourceAmountMinor: availableFundsMinor,
    items,
    totalPlannedMinor: totalPlanned,
    projectedRemainingMinor: remaining,
  };
}
