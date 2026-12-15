import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { RequestMetadata } from '../auth/auth.service';
import { AUDIT_LOGGER, AuditLoggerPort } from '../common/audit/audit.port';
import { DatabaseService } from '../db/database.service';
import {
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  salaryAccounts,
  splitRules,
  wallets,
} from '../db/schema';
import { LedgerService } from '../ledger/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from '../payments/ports/payment-provider.port';
import { MoveWalletToSalaryDto } from '../splits/dto/split-rules.dto';
import { CreateWalletDto, UpdateWalletDto } from './dto/wallets.dto';

@Injectable()
export class WalletsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly ledgerService: LedgerService,
    @Inject(PAYMENT_PROVIDER) private readonly paymentProvider: PaymentProvider,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLoggerPort,
    @Optional() private readonly notificationsService?: NotificationsService,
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

    if (this.notificationsService) {
      try {
        await this.notificationsService.dispatch({
          userId,
          eventType: 'wallet_created',
          idempotencyKey: `wallet-created:${created.id}`,
          title: 'Wallet Created',
          body: `You just created your ${created.name} wallet.`,
          metadata: { walletId: created.id, category: created.category },
        });
      } catch {
        // Non-blocking in-app alert; wallet creation already succeeded.
      }
    }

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

  async moveToSalaryAccount(
    userId: string,
    walletId: string,
    dto: MoveWalletToSalaryDto,
    headerIdempotencyKey: string | undefined,
    meta: RequestMetadata,
  ) {
    if (!this.paymentProvider.supportsWalletToSalaryMovement) {
      throw new BadRequestException({
        code: 'FEATURE_UNSUPPORTED_BY_PROVIDER',
        message:
          'Moving funds from a Wallet back to the salary account is not supported by the active provider.',
      });
    }

    const rawKey =
      headerIdempotencyKey ?? dto.idempotencyKey ?? `wts-${randomUUID()}`;
    const idempotencyKey = `wallet-to-salary:${userId}:${walletId}:${rawKey}`;

    const result = await this.databaseService.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM ledger_accounts WHERE wallet_id = ${walletId} FOR UPDATE`,
      );

      const wallet = await this.requireOwnedWallet(userId, walletId);

      const [walletLedger] = await tx
        .select({ id: ledgerAccounts.id })
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.walletId, wallet.id))
        .limit(1);

      if (!walletLedger) {
        throw new NotFoundException({
          code: 'WALLET_LEDGER_NOT_FOUND',
          message: 'Wallet ledger account not found.',
        });
      }

      const [salaryAccount] = await tx
        .select()
        .from(salaryAccounts)
        .where(eq(salaryAccounts.userId, userId))
        .limit(1);

      if (!salaryAccount || salaryAccount.status !== 'active') {
        throw new BadRequestException({
          code: 'SALARY_ACCOUNT_NOT_ACTIVE',
          message:
            'An active salary collection account is required to move Wallet funds.',
        });
      }

      const [salaryLedger] = await tx
        .select({ id: ledgerAccounts.id })
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.salaryAccountId, salaryAccount.id))
        .limit(1);

      if (!salaryLedger) {
        throw new NotFoundException({
          code: 'SALARY_LEDGER_NOT_FOUND',
          message: 'Salary ledger account not found.',
        });
      }

      const [existingTx] = await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.idempotencyKey, idempotencyKey))
        .limit(1);

      if (existingTx) {
        const walletBalance = await this.ledgerService.getAvailableBalance(
          tx,
          walletLedger.id,
        );
        const salaryBalance = await this.ledgerService.getAvailableBalance(
          tx,
          salaryLedger.id,
        );
        return {
          deduplicated: true,
          transactionId: existingTx.id,
          reference: existingTx.reference,
          status: existingTx.status,
          walletAvailableBalanceMinor: walletBalance.toString(),
          salaryAvailableBalanceMinor: salaryBalance.toString(),
          amountMinor: dto.amountMinor.toString(),
          currency: wallet.currency,
        };
      }

      const walletBalanceBefore = await this.ledgerService.getAvailableBalance(
        tx,
        walletLedger.id,
      );

      if (dto.amountMinor > walletBalanceBefore) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_WALLET_BALANCE',
          message: `Requested amount (${dto.amountMinor.toString()}) exceeds available Wallet balance (${walletBalanceBefore.toString()}).`,
        });
      }

      const ledgerTx = await this.ledgerService.recordWalletToSalaryMovement(
        tx,
        {
          walletLedgerAccountId: walletLedger.id,
          salaryLedgerAccountId: salaryLedger.id,
          amountMinor: dto.amountMinor,
          currency: wallet.currency,
          idempotencyKey,
          description: `Internal transfer from Wallet (${wallet.name}) to Salary Account`,
          metadata: {
            walletId: wallet.id,
            salaryAccountId: salaryAccount.id,
          },
        },
      );

      const walletBalanceAfter = await this.ledgerService.getAvailableBalance(
        tx,
        walletLedger.id,
      );
      const salaryBalanceAfter = await this.ledgerService.getAvailableBalance(
        tx,
        salaryLedger.id,
      );

      return {
        deduplicated: false,
        transactionId: ledgerTx.id,
        reference: ledgerTx.reference,
        status: ledgerTx.status,
        walletAvailableBalanceMinor: walletBalanceAfter.toString(),
        salaryAvailableBalanceMinor: salaryBalanceAfter.toString(),
        amountMinor: dto.amountMinor.toString(),
        currency: wallet.currency,
      };
    });

    await this.auditLogger.record({
      actorType: 'customer',
      actorId: userId,
      action: 'WALLET_MOVED_TO_SALARY',
      resourceType: 'wallet',
      resourceId: walletId,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      metadata: {
        amountMinor: dto.amountMinor.toString(),
        transactionId: result.transactionId,
        deduplicated: result.deduplicated,
      },
    });

    return result;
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
