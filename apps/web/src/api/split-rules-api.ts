import { unwrapApiResult } from './api-error';
import { customerApi, newIdempotencyKey } from './client';
import type { AllocationMethod, DestinationType } from './setup-api';
import type { components } from './schema';

export type UpdateSplitRulePayload =
  components['schemas']['UpdateSplitRuleDto'];

export type SplitRuleFilter = 'all' | 'active' | 'paused' | 'draft';
export type SplitRuleStatus = 'active' | 'paused' | 'draft' | 'deleted';

export interface SplitRuleItem {
  id: string;
  name: string;
  destinationType: DestinationType;
  destinationId: string | null;
  destination: {
    id: string;
    name: string;
    category: string;
    active: boolean;
  } | null;
  allocationMethod: AllocationMethod;
  fixedAmountMinor: string | null;
  percentageBps: number | null;
  priority: number;
  status: SplitRuleStatus;
  isOperational: boolean;
  nonOperationalReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SplitRuleExecutionHistoryItem {
  id: string;
  executionId: string;
  requestedAmountMinor: string;
  executedAmountMinor: string;
  availableAtEvaluationMinor: string;
  prioritySnapshot: number;
  status: string;
  failureReason: string | null;
  createdAt: string;
}

export interface SplitRuleDetailResponse {
  rule: SplitRuleItem;
  executionHistory: SplitRuleExecutionHistoryItem[];
}

export interface RunNowPreviewItem {
  ruleId: string;
  ruleName: string;
  destinationType: DestinationType;
  destinationId: string | null;
  allocationMethod: AllocationMethod;
  priority: number;
  requestedAmountMinor: string;
  expectedAmountMinor: string;
  availableAtEvaluationMinor: string;
  wouldExecute: boolean;
  skipReason: string | null;
}

export interface RunNowPreviewResponse {
  currency: string;
  availableFundsMinor: string;
  baseSalaryMinor: string;
  projectedAllocatedToWalletsMinor: string;
  projectedTransferredToBeneficiariesMinor: string;
  projectedRemainingMinor: string;
  eligibleToRun: boolean;
  items: RunNowPreviewItem[];
}

/**
 * Formats a split rule's allocation amount or percentage cleanly (`15%` or `₦50,000`).
 */
export function formatSplitRuleValue(rule: {
  allocationMethod: AllocationMethod;
  fixedAmountMinor: string | null;
  percentageBps: number | null;
}): string {
  if (rule.allocationMethod === 'percentage' && rule.percentageBps !== null) {
    const pct = rule.percentageBps / 100;
    return `${Number.isInteger(pct) ? pct : pct.toFixed(2)}%`;
  }

  if (rule.fixedAmountMinor) {
    const whole = BigInt(rule.fixedAmountMinor) / 100n;
    return `₦${Number(whole).toLocaleString('en-NG')}`;
  }

  return 'Configured';
}

export async function listSplitRulesFiltered(
  status: SplitRuleFilter = 'all',
): Promise<SplitRuleItem[]> {
  const result = await customerApi.GET('/api/v1/split-rules', {
    params: { query: { status } },
  });
  const data = unwrapApiResult<{ rules: SplitRuleItem[] }>(
    result,
    'Unable to load split rules.',
  );
  return data.rules ?? [];
}

export async function getSplitRuleDetail(
  ruleId: string,
): Promise<SplitRuleDetailResponse> {
  const result = await customerApi.GET('/api/v1/split-rules/{id}', {
    params: { path: { id: ruleId } },
  });
  return unwrapApiResult<SplitRuleDetailResponse>(
    result,
    'Unable to load split rule details.',
  );
}

export async function updateSplitRule(
  ruleId: string,
  body: UpdateSplitRulePayload,
): Promise<SplitRuleItem> {
  const result = await customerApi.PATCH('/api/v1/split-rules/{id}', {
    params: { path: { id: ruleId } },
    body,
  });
  return unwrapApiResult<SplitRuleItem>(
    result,
    'Unable to update split rule.',
  );
}

export async function activateSplitRule(
  ruleId: string,
): Promise<SplitRuleItem> {
  const result = await customerApi.POST('/api/v1/split-rules/{id}/activate', {
    params: { path: { id: ruleId } },
  });
  return unwrapApiResult<SplitRuleItem>(
    result,
    'Unable to activate split rule.',
  );
}

export async function pauseSplitRule(ruleId: string): Promise<SplitRuleItem> {
  const result = await customerApi.POST('/api/v1/split-rules/{id}/pause', {
    params: { path: { id: ruleId } },
  });
  return unwrapApiResult<SplitRuleItem>(result, 'Unable to pause split rule.');
}

export async function resumeSplitRule(
  ruleId: string,
): Promise<SplitRuleItem> {
  const result = await customerApi.POST('/api/v1/split-rules/{id}/resume', {
    params: { path: { id: ruleId } },
  });
  return unwrapApiResult<SplitRuleItem>(
    result,
    'Unable to resume split rule.',
  );
}

export async function deleteSplitRule(ruleId: string): Promise<void> {
  const result = await customerApi.DELETE('/api/v1/split-rules/{id}', {
    params: { path: { id: ruleId } },
  });
  unwrapApiResult<{ deleted: boolean }>(result, 'Unable to delete split rule.');
}

export async function fetchRunNowPreview(): Promise<RunNowPreviewResponse> {
  const result = await customerApi.GET('/api/v1/splits/run-now/preview');
  return unwrapApiResult<RunNowPreviewResponse>(
    result,
    'Unable to preview split execution.',
  );
}

export async function executeManualRunNow(): Promise<{
  status?: string;
  executionId?: string;
}> {
  const key = newIdempotencyKey();
  const result = await customerApi.POST('/api/v1/splits/run-now', {
    headers: { 'Idempotency-Key': key },
    body: { idempotencyKey: key },
  });
  return unwrapApiResult<{ status?: string; executionId?: string }>(
    result,
    'Unable to execute manual split right now.',
  );
}
