import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { and, asc, desc, eq, isNull, ne } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { KycStatus } from '../common/guards/auth-context.types';
import { DatabaseService } from '../db/database.service';
import {
  beneficiaries,
  splitExecutionItems,
  splitRules,
  users,
  wallets,
} from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateSplitRuleDto, UpdateSplitRuleDto } from './dto/split-rules.dto';

export type RuleListFilter = 'all' | 'active' | 'paused' | 'draft';

@Injectable()
export class SplitRulesService {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async listRules(userId: string, filter: RuleListFilter = 'all') {
    const [user] = await this.databaseService.db
      .select({
        emailVerifiedAt: users.emailVerifiedAt,
        kycStatus: users.kycStatus,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const kycApproved =
      Boolean(user?.emailVerifiedAt) && user?.kycStatus === 'approved';

    const statusCondition =
      filter === 'all'
        ? ne(splitRules.status, 'deleted')
        : eq(splitRules.status, filter);

    const rows = await this.databaseService.db
      .select()
      .from(splitRules)
      .where(and(eq(splitRules.userId, userId), statusCondition))
      .orderBy(asc(splitRules.priority), asc(splitRules.createdAt));

    const enriched = await Promise.all(
      rows.map((rule) => this.formatRule(rule, kycApproved, user?.kycStatus)),
    );

    return { rules: enriched };
  }

  async createRule(
    userId: string,
    dto: CreateSplitRuleDto,
    kycApproved: boolean,
    meta: RequestMetadata,
  ) {
    if (dto.activate && !kycApproved) {
      throw new ForbiddenException({
        code: 'KYC_APPROVAL_REQUIRED',
        message:
          'Complete identity verification (KYC) before activating a split rule. You may save it as a draft instead.',
      });
    }

    await this.verifyOwnedDestination(
      userId,
      dto.destinationType,
      dto.destinationId,
    );

    const existingRule = await this.findRuleForDestination(
      dto.destinationType,
      dto.destinationId,
    );

    if (existingRule) {
      throw new ConflictException({
        code: 'DESTINATION_RULE_EXISTS',
        message:
          'Each Wallet or Beneficiary can have at most one split rule. Reconfigure the existing rule instead.',
        existingRuleId: existingRule.id,
      });
    }

    const status = dto.activate ? 'active' : 'draft';
    const [created] = await this.databaseService.db
      .insert(splitRules)
      .values({
        userId,
        name: dto.name,
        destinationType: dto.destinationType,
        walletId: dto.destinationType === 'wallet' ? dto.destinationId : null,
        beneficiaryId:
          dto.destinationType === 'beneficiary' ? dto.destinationId : null,
        allocationMethod: dto.allocationMethod,
        fixedAmountMinor:
          dto.allocationMethod === 'fixed' ? dto.fixedAmountMinor! : null,
        percentageBps:
          dto.allocationMethod === 'percentage' ? dto.percentageBps! : null,
        priority: dto.priority,
        status,
      })
      .returning();

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'SPLIT_RULE_CREATED',
      resourceType: 'split_rule',
      resourceId: created!.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        destinationType: created!.destinationType,
        allocationMethod: created!.allocationMethod,
        priority: created!.priority,
        status: created!.status,
      },
    });

    if (this.notificationsService) {
      try {
        await this.notificationsService.dispatch({
          userId,
          eventType: 'split_rule_created',
          idempotencyKey: `split-rule-created:${created!.id}`,
          title: 'Split Rule Created',
          body: `You created a split rule — ${created!.name}.`,
          metadata: { ruleId: created!.id, status: created!.status },
        });
      } catch {
        // Non-blocking in-app alert; rule creation already succeeded.
      }
    }

    return this.formatRule(created!, kycApproved);
  }

  async getRuleDetail(userId: string, ruleId: string) {
    const rule = await this.requireOwnedRule(userId, ruleId);
    const [user] = await this.databaseService.db
      .select({
        emailVerifiedAt: users.emailVerifiedAt,
        kycStatus: users.kycStatus,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const kycApproved =
      Boolean(user?.emailVerifiedAt) && user?.kycStatus === 'approved';

    const executionHistory = await this.databaseService.db
      .select({
        id: splitExecutionItems.id,
        executionId: splitExecutionItems.executionId,
        requestedAmountMinor: splitExecutionItems.requestedAmountMinor,
        executedAmountMinor: splitExecutionItems.executedAmountMinor,
        availableAtEvaluationMinor:
          splitExecutionItems.availableAtEvaluationMinor,
        prioritySnapshot: splitExecutionItems.prioritySnapshot,
        status: splitExecutionItems.status,
        failureReason: splitExecutionItems.failureReason,
        createdAt: splitExecutionItems.createdAt,
      })
      .from(splitExecutionItems)
      .where(eq(splitExecutionItems.splitRuleId, rule.id))
      .orderBy(desc(splitExecutionItems.createdAt))
      .limit(20);

    return {
      rule: await this.formatRule(rule, kycApproved, user?.kycStatus),
      executionHistory: executionHistory.map((item) => ({
        ...item,
        requestedAmountMinor: item.requestedAmountMinor.toString(),
        executedAmountMinor: item.executedAmountMinor.toString(),
        availableAtEvaluationMinor: item.availableAtEvaluationMinor.toString(),
      })),
    };
  }

  async updateRule(
    userId: string,
    ruleId: string,
    dto: UpdateSplitRuleDto,
    meta: RequestMetadata,
  ) {
    const existing = await this.requireOwnedRule(userId, ruleId);

    const nextMethod = dto.allocationMethod ?? existing.allocationMethod;
    const nextFixed =
      nextMethod === 'fixed'
        ? (dto.fixedAmountMinor ?? existing.fixedAmountMinor)
        : null;
    const nextPct =
      nextMethod === 'percentage'
        ? (dto.percentageBps ?? existing.percentageBps)
        : null;

    if (nextMethod === 'fixed' && (!nextFixed || nextFixed <= 0n)) {
      throw new BadRequestException({
        code: 'INVALID_FIXED_AMOUNT',
        message: 'Fixed allocation rule requires a positive fixedAmountMinor.',
      });
    }
    if (
      nextMethod === 'percentage' &&
      (!nextPct || nextPct < 1 || nextPct > 10000)
    ) {
      throw new BadRequestException({
        code: 'INVALID_PERCENTAGE',
        message: 'Percentage allocation rule requires percentageBps (1-10000).',
      });
    }

    const [updated] = await this.databaseService.db
      .update(splitRules)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        allocationMethod: nextMethod,
        fixedAmountMinor: nextFixed,
        percentageBps: nextPct,
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(splitRules.id, ruleId), eq(splitRules.userId, userId)))
      .returning();

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'SPLIT_RULE_UPDATED',
      resourceType: 'split_rule',
      resourceId: ruleId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: { updatedFields: Object.keys(dto) },
    });

    return this.formatRule(updated!, true);
  }

  async setRuleStatus(
    userId: string,
    ruleId: string,
    nextStatus: 'active' | 'paused',
    meta: RequestMetadata,
  ) {
    const existing = await this.requireOwnedRule(userId, ruleId);
    if (existing.status === nextStatus) {
      return this.formatRule(existing, true);
    }

    const [updated] = await this.databaseService.db
      .update(splitRules)
      .set({
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(splitRules.id, ruleId), eq(splitRules.userId, userId)))
      .returning();

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action:
        nextStatus === 'active' ? 'SPLIT_RULE_ACTIVATED' : 'SPLIT_RULE_PAUSED',
      resourceType: 'split_rule',
      resourceId: ruleId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return this.formatRule(updated!, true);
  }

  async deleteRule(userId: string, ruleId: string, meta: RequestMetadata) {
    await this.requireOwnedRule(userId, ruleId);

    await this.databaseService.db
      .update(splitRules)
      .set({
        status: 'deleted',
        updatedAt: new Date(),
      })
      .where(and(eq(splitRules.id, ruleId), eq(splitRules.userId, userId)));

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'SPLIT_RULE_DELETED',
      resourceType: 'split_rule',
      resourceId: ruleId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return { deleted: true, id: ruleId };
  }

  private async requireOwnedRule(userId: string, ruleId: string) {
    const [rule] = await this.databaseService.db
      .select()
      .from(splitRules)
      .where(
        and(
          eq(splitRules.id, ruleId),
          eq(splitRules.userId, userId),
          ne(splitRules.status, 'deleted'),
        ),
      )
      .limit(1);

    if (!rule) {
      throw new NotFoundException({
        code: 'SPLIT_RULE_NOT_FOUND',
        message: 'Split rule not found.',
      });
    }

    return rule;
  }

  private async verifyOwnedDestination(
    userId: string,
    destinationType: 'wallet' | 'beneficiary',
    destinationId: string,
  ): Promise<void> {
    if (destinationType === 'wallet') {
      const [wallet] = await this.databaseService.db
        .select({ id: wallets.id })
        .from(wallets)
        .where(
          and(
            eq(wallets.id, destinationId),
            eq(wallets.userId, userId),
            isNull(wallets.deletedAt),
          ),
        )
        .limit(1);

      if (!wallet) {
        throw new NotFoundException({
          code: 'WALLET_NOT_FOUND',
          message: 'Target Wallet not found.',
        });
      }
      return;
    }

    const [beneficiary] = await this.databaseService.db
      .select({ id: beneficiaries.id })
      .from(beneficiaries)
      .where(
        and(
          eq(beneficiaries.id, destinationId),
          eq(beneficiaries.userId, userId),
          isNull(beneficiaries.deletedAt),
        ),
      )
      .limit(1);

    if (!beneficiary) {
      throw new NotFoundException({
        code: 'BENEFICIARY_NOT_FOUND',
        message: 'Target Beneficiary not found.',
      });
    }
  }

  private async findRuleForDestination(
    destinationType: 'wallet' | 'beneficiary',
    destinationId: string,
  ) {
    const condition =
      destinationType === 'wallet'
        ? eq(splitRules.walletId, destinationId)
        : eq(splitRules.beneficiaryId, destinationId);

    const [existing] = await this.databaseService.db
      .select({ id: splitRules.id })
      .from(splitRules)
      .where(and(condition, ne(splitRules.status, 'deleted')))
      .limit(1);

    return existing ?? null;
  }

  private async formatRule(
    rule: typeof splitRules.$inferSelect,
    kycApproved: boolean,
    kycStatus?: KycStatus,
  ) {
    let destination: {
      id: string;
      name: string;
      category: string;
      active: boolean;
    } | null = null;

    if (rule.destinationType === 'wallet' && rule.walletId) {
      const [w] = await this.databaseService.db
        .select({
          id: wallets.id,
          name: wallets.name,
          category: wallets.category,
          deletedAt: wallets.deletedAt,
        })
        .from(wallets)
        .where(eq(wallets.id, rule.walletId))
        .limit(1);
      if (w) {
        destination = {
          id: w.id,
          name: w.name,
          category: w.category,
          active: w.deletedAt === null,
        };
      }
    } else if (rule.destinationType === 'beneficiary' && rule.beneficiaryId) {
      const [b] = await this.databaseService.db
        .select({
          id: beneficiaries.id,
          name: beneficiaries.name,
          category: beneficiaries.category,
          deletedAt: beneficiaries.deletedAt,
        })
        .from(beneficiaries)
        .where(eq(beneficiaries.id, rule.beneficiaryId))
        .limit(1);
      if (b) {
        destination = {
          id: b.id,
          name: b.name,
          category: b.category,
          active: b.deletedAt === null,
        };
      }
    }

    let nonOperationalReason: string | null = null;
    if (rule.status === 'active') {
      if (!kycApproved) {
        nonOperationalReason = `KYC verification (${kycStatus ?? 'pending'}) must be approved before execution.`;
      } else if (!destination?.active) {
        nonOperationalReason = 'Destination is no longer active.';
      }
    }

    return {
      id: rule.id,
      name: rule.name,
      destinationType: rule.destinationType,
      destinationId: rule.walletId ?? rule.beneficiaryId,
      destination,
      allocationMethod: rule.allocationMethod,
      fixedAmountMinor: rule.fixedAmountMinor?.toString() ?? null,
      percentageBps: rule.percentageBps,
      priority: rule.priority,
      status: rule.status,
      isOperational: rule.status === 'active' && nonOperationalReason === null,
      nonOperationalReason,
      createdAt: rule.createdAt,
      updatedAt: rule.updatedAt,
    };
  }
}
