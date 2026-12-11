import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { DatabaseService } from '../db/database.service';
import {
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  splitRules,
  wallets,
} from '../db/schema';
import { CreateWalletDto, UpdateWalletDto } from './dto/wallets.dto';

@Injectable()
export class WalletsService {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
  ) {}

  async listWallets(userId: string) {
    const rows = await this.databaseService.db
      .select()
      .from(wallets)
      .where(and(eq(wallets.userId, userId), isNull(wallets.deletedAt)))
      .orderBy(desc(wallets.createdAt));

    const results = await Promise.all(
      rows.map(async (wallet) => {
        const metrics = await this.getWalletLedgerMetrics(wallet.id);
        const linkedRule = await this.getLinkedRule(wallet.id);

        return {
          id: wallet.id,
          name: wallet.name,
          category: wallet.category,
          description: wallet.description,
          currency: wallet.currency,
          availableBalanceMinor: metrics.availableBalanceMinor.toString(),
          pendingAmountMinor: metrics.pendingAmountMinor.toString(),
          targetAmountMinor: wallet.targetAmountMinor?.toString() ?? null,
          targetProgressPercent: this.computeTargetProgress(
            metrics.availableBalanceMinor,
            wallet.targetAmountMinor,
          ),
          linkedRule,
          createdAt: wallet.createdAt,
          updatedAt: wallet.updatedAt,
        };
      }),
    );

    return { wallets: results };
  }

  async createWallet(
    userId: string,
    dto: CreateWalletDto,
    meta: RequestMetadata,
  ) {
    const created = await this.databaseService.db.transaction(async (tx) => {
      const [wallet] = await tx
        .insert(wallets)
        .values({
          userId,
          name: dto.name,
          category: dto.category,
          description: dto.description ?? null,
          currency: 'NGN',
          targetAmountMinor: dto.targetAmountMinor ?? null,
        })
        .returning();

      await tx.insert(ledgerAccounts).values({
        userId,
        walletId: wallet!.id,
        accountType: 'wallet',
        currency: wallet!.currency,
        normalBalance: 'credit',
      });

      return wallet!;
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'WALLET_CREATED',
      resourceType: 'wallet',
      resourceId: created.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: { category: created.category },
    });

    return {
      id: created.id,
      name: created.name,
      category: created.category,
      description: created.description,
      currency: created.currency,
      availableBalanceMinor: '0',
      targetAmountMinor: created.targetAmountMinor?.toString() ?? null,
      targetProgressPercent: created.targetAmountMinor ? 0 : null,
      linkedRule: null,
      createdAt: created.createdAt,
    };
  }

  async getWalletDetail(userId: string, walletId: string) {
    const wallet = await this.requireOwnedWallet(userId, walletId);
    const metrics = await this.getWalletLedgerMetrics(wallet.id);
    const linkedRule = await this.getLinkedRule(wallet.id);

    const recentActivity = metrics.ledgerAccountId
      ? await this.databaseService.db
          .select({
            entryId: ledgerEntries.id,
            entryType: ledgerEntries.entryType,
            amountMinor: ledgerEntries.amountMinor,
            currency: ledgerEntries.currency,
            transactionId: ledgerTransactions.id,
            reference: ledgerTransactions.reference,
            txType: ledgerTransactions.txType,
            status: ledgerTransactions.status,
            description: ledgerTransactions.description,
            postedAt: ledgerTransactions.postedAt,
            createdAt: ledgerTransactions.createdAt,
          })
          .from(ledgerEntries)
          .innerJoin(
            ledgerTransactions,
            eq(ledgerEntries.transactionId, ledgerTransactions.id),
          )
          .where(eq(ledgerEntries.accountId, metrics.ledgerAccountId))
          .orderBy(desc(ledgerEntries.createdAt))
          .limit(20)
      : [];

    return {
      id: wallet.id,
      name: wallet.name,
      category: wallet.category,
      description: wallet.description,
      currency: wallet.currency,
      availableBalanceMinor: metrics.availableBalanceMinor.toString(),
      totalAllocatedMinor: metrics.totalAllocatedMinor.toString(),
      totalMovedToSalaryMinor: metrics.totalMovedToSalaryMinor.toString(),
      pendingAmountMinor: metrics.pendingAmountMinor.toString(),
      targetAmountMinor: wallet.targetAmountMinor?.toString() ?? null,
      targetProgressPercent: this.computeTargetProgress(
        metrics.availableBalanceMinor,
        wallet.targetAmountMinor,
      ),
      targetIsInformational: true,
      linkedRule,
      recentActivity: recentActivity.map((item) => ({
        ...item,
        amountMinor: item.amountMinor.toString(),
      })),
      createdAt: wallet.createdAt,
      updatedAt: wallet.updatedAt,
    };
  }

  async updateWallet(
    userId: string,
    walletId: string,
    dto: UpdateWalletDto,
    meta: RequestMetadata,
  ) {
    await this.requireOwnedWallet(userId, walletId);
    const now = new Date();

    const [updated] = await this.databaseService.db
      .update(wallets)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.targetAmountMinor !== undefined
          ? { targetAmountMinor: dto.targetAmountMinor }
          : {}),
        updatedAt: now,
      })
      .where(and(eq(wallets.id, walletId), eq(wallets.userId, userId)))
      .returning();

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'WALLET_UPDATED',
      resourceType: 'wallet',
      resourceId: walletId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: { updatedFields: Object.keys(dto) },
    });

    const metrics = await this.getWalletLedgerMetrics(walletId);
    return {
      id: updated!.id,
      name: updated!.name,
      category: updated!.category,
      description: updated!.description,
      currency: updated!.currency,
      availableBalanceMinor: metrics.availableBalanceMinor.toString(),
      targetAmountMinor: updated!.targetAmountMinor?.toString() ?? null,
      targetProgressPercent: this.computeTargetProgress(
        metrics.availableBalanceMinor,
        updated!.targetAmountMinor,
      ),
      updatedAt: updated!.updatedAt,
    };
  }

  async deleteWallet(
    userId: string,
    walletId: string,
    meta: RequestMetadata,
  ) {
    await this.requireOwnedWallet(userId, walletId);
    const metrics = await this.getWalletLedgerMetrics(walletId);

    if (
      metrics.availableBalanceMinor > 0n ||
      metrics.pendingAmountMinor > 0n
    ) {
      throw new ConflictException({
        code: 'WALLET_NOT_EMPTY',
        message:
          'A Wallet with a non-zero balance or pending transactions cannot be deleted. Move funds back to your salary account first.',
      });
    }

    const now = new Date();
    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(wallets)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(wallets.id, walletId), eq(wallets.userId, userId)));

      await tx
        .update(splitRules)
        .set({ status: 'deleted', updatedAt: now })
        .where(
          and(
            eq(splitRules.walletId, walletId),
            ne(splitRules.status, 'deleted'),
          ),
        );
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'WALLET_DELETED',
      resourceType: 'wallet',
      resourceId: walletId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });

    return { deleted: true, id: walletId };
  }

  private async requireOwnedWallet(userId: string, walletId: string) {
    const [wallet] = await this.databaseService.db
      .select()
      .from(wallets)
      .where(
        and(
          eq(wallets.id, walletId),
          eq(wallets.userId, userId),
          isNull(wallets.deletedAt),
        ),
      )
      .limit(1);

    if (!wallet) {
      throw new NotFoundException({
        code: 'WALLET_NOT_FOUND',
        message: 'Wallet not found.',
      });
    }

    return wallet;
  }

  private async getLinkedRule(walletId: string) {
    const [rule] = await this.databaseService.db
      .select({
        id: splitRules.id,
        name: splitRules.name,
        allocationMethod: splitRules.allocationMethod,
        fixedAmountMinor: splitRules.fixedAmountMinor,
        percentageBps: splitRules.percentageBps,
        priority: splitRules.priority,
        status: splitRules.status,
      })
      .from(splitRules)
      .where(
        and(
          eq(splitRules.walletId, walletId),
          ne(splitRules.status, 'deleted'),
        ),
      )
      .limit(1);

    if (!rule) {
      return null;
    }

    return {
      ...rule,
      fixedAmountMinor: rule.fixedAmountMinor?.toString() ?? null,
    };
  }

  private async getWalletLedgerMetrics(walletId: string) {
    const [ledgerAccount] = await this.databaseService.db
      .select({ id: ledgerAccounts.id })
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.walletId, walletId))
      .limit(1);

    if (!ledgerAccount) {
      return {
        ledgerAccountId: null,
        availableBalanceMinor: 0n,
        totalAllocatedMinor: 0n,
        totalMovedToSalaryMinor: 0n,
        pendingAmountMinor: 0n,
      };
    }

    const [row] = await this.databaseService.db
      .select({
        available: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerTransactions.status} = 'posted' THEN (CASE WHEN ${ledgerEntries.entryType} = 'credit' THEN ${ledgerEntries.amountMinor} ELSE -${ledgerEntries.amountMinor} END) ELSE 0 END), 0)`,
        totalAllocated: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerTransactions.status} = 'posted' AND ${ledgerTransactions.txType} = 'wallet_allocation' AND ${ledgerEntries.entryType} = 'credit' THEN ${ledgerEntries.amountMinor} ELSE 0 END), 0)`,
        totalMoved: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerTransactions.status} = 'posted' AND ${ledgerTransactions.txType} = 'wallet_to_salary' AND ${ledgerEntries.entryType} = 'debit' THEN ${ledgerEntries.amountMinor} ELSE 0 END), 0)`,
        pending: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerTransactions.status} = 'pending' THEN ${ledgerEntries.amountMinor} ELSE 0 END), 0)`,
      })
      .from(ledgerEntries)
      .innerJoin(
        ledgerTransactions,
        eq(ledgerEntries.transactionId, ledgerTransactions.id),
      )
      .where(eq(ledgerEntries.accountId, ledgerAccount.id));

    return {
      ledgerAccountId: ledgerAccount.id,
      availableBalanceMinor: BigInt(row?.available ?? '0'),
      totalAllocatedMinor: BigInt(row?.totalAllocated ?? '0'),
      totalMovedToSalaryMinor: BigInt(row?.totalMoved ?? '0'),
      pendingAmountMinor: BigInt(row?.pending ?? '0'),
    };
  }

  private computeTargetProgress(
    balanceMinor: bigint,
    targetMinor: bigint | null,
  ): number | null {
    if (!targetMinor || targetMinor <= 0n) {
      return null;
    }
    const basisPoints = (balanceMinor * 10000n) / targetMinor;
    return Number(basisPoints) / 100;
  }
}
