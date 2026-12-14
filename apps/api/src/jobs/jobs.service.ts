import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, gte, isNotNull, lt, sql } from 'drizzle-orm';
import { PinoLogger } from 'nestjs-pino';
import type { PgBoss } from 'pg-boss';
import { DatabaseService } from '../db/database.service';
import { salaryPayments, splitExecutions, users } from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
import { TransferReconciliationService } from '../payments/transfer-reconciliation.service';
import { computeNextExpectedSalaryDate } from '../salary-accounts/salary-date.utils';

export const QUEUE_RECONCILE_TRANSFERS = 'reconcile-pending-transfers';
export const QUEUE_EXPECTED_SALARY_REMINDER = 'daily-expected-salary-reminder';
export const QUEUE_MONTHLY_SUMMARY = 'monthly-split-summary';

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private boss: PgBoss | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
    private readonly reconciliationService: TransferReconciliationService,
    private readonly notificationsService: NotificationsService,
    @Inject(PinoLogger) private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(JobsService.name);
  }

  async onModuleInit(): Promise<void> {
    const enabled = this.configService.get<boolean>(
      'ENABLE_BACKGROUND_JOBS',
      false,
    );
    if (!enabled) {
      return;
    }

    const connectionString =
      this.configService.getOrThrow<string>('DATABASE_URL');

    const { PgBoss: PgBossCtor } = await import('pg-boss');
    this.boss = new PgBossCtor({ connectionString });
    this.boss.on('error', (err) => {
      this.logger.error({ err }, 'pg-boss runtime error');
    });

    await this.boss.start();

    await this.boss.createQueue(QUEUE_RECONCILE_TRANSFERS);
    await this.boss.createQueue(QUEUE_EXPECTED_SALARY_REMINDER);
    await this.boss.createQueue(QUEUE_MONTHLY_SUMMARY);

    await this.boss.work(QUEUE_RECONCILE_TRANSFERS, async () => {
      await this.reconciliationService.reconcilePendingTransfers();
    });

    await this.boss.work(QUEUE_EXPECTED_SALARY_REMINDER, async () => {
      await this.runExpectedSalaryReminderSweep();
    });

    await this.boss.work(QUEUE_MONTHLY_SUMMARY, async () => {
      await this.runMonthlySummarySweep();
    });

    await this.boss.schedule(QUEUE_RECONCILE_TRANSFERS, '*/2 * * * *');
    await this.boss.schedule(QUEUE_EXPECTED_SALARY_REMINDER, '0 9 * * *');
    await this.boss.schedule(QUEUE_MONTHLY_SUMMARY, '0 8 1 * *');

    this.logger.info('pg-boss worker queues and schedules initialized');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.boss) {
      await this.boss.stop({ graceful: true });
      this.boss = null;
    }
  }

  async enqueueTransferReconciliation(): Promise<void> {
    if (!this.boss) {
      return;
    }
    await this.boss.send(QUEUE_RECONCILE_TRANSFERS, {});
  }

  /**
   * Sends informational expected-salary reminders without ever triggering a split (FR-08).
   */
  async runExpectedSalaryReminderSweep(now: Date = new Date()): Promise<number> {
    const todayIso = now.toISOString().slice(0, 10);
    const monthPrefix = todayIso.slice(0, 7);
    const monthStart = new Date(`${monthPrefix}-01T00:00:00.000Z`);

    const eligibleUsers = await this.databaseService.db
      .select({
        id: users.id,
        expectedSalaryDay: users.expectedSalaryDay,
      })
      .from(users)
      .where(
        and(
          isNotNull(users.expectedSalaryDay),
          eq(users.kycStatus, 'approved'),
        ),
      );

    let sent = 0;

    for (const user of eligibleUsers) {
      const nextDate = computeNextExpectedSalaryDate(
        user.expectedSalaryDay,
        now,
      );
      if (nextDate !== todayIso) {
        continue;
      }

      const [existingThisMonth] = await this.databaseService.db
        .select({ id: salaryPayments.id })
        .from(salaryPayments)
        .where(
          and(
            eq(salaryPayments.userId, user.id),
            gte(salaryPayments.createdAt, monthStart),
            sql`${salaryPayments.status} IN ('confirmed', 'split_in_progress', 'split_completed')`,
          ),
        )
        .limit(1);

      if (existingThisMonth) {
        continue;
      }

      await this.notificationsService.dispatch({
        userId: user.id,
        eventType: 'upcoming_salary_reminder',
        idempotencyKey: `expected-salary:${user.id}:${monthPrefix}`,
        title: 'Expected salary date reached',
        body: `Your expected monthly salary date (${todayIso}) has arrived. Salary is still awaited; automatic splitting will run once payment is confirmed.`,
      });
      sent += 1;
    }

    return sent;
  }

  /**
   * Sends deduplicated monthly split summaries for the prior calendar month (FR-24).
   */
  async runMonthlySummarySweep(now: Date = new Date()): Promise<number> {
    const currentMonthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const prevMonthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
    );
    const periodLabel = prevMonthStart.toISOString().slice(0, 7);

    const activeUsers = await this.databaseService.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.kycStatus, 'approved'));

    let sent = 0;

    for (const user of activeUsers) {
      const execs = await this.databaseService.db
        .select({
          sourceAmountMinor: splitExecutions.sourceAmountMinor,
          allocatedToWalletsMinor: splitExecutions.allocatedToWalletsMinor,
          transferredToBeneficiariesMinor:
            splitExecutions.transferredToBeneficiariesMinor,
        })
        .from(splitExecutions)
        .where(
          and(
            eq(splitExecutions.userId, user.id),
            gte(splitExecutions.createdAt, prevMonthStart),
            lt(splitExecutions.createdAt, currentMonthStart),
          ),
        );

      if (execs.length === 0) {
        continue;
      }

      const totalWallets = execs.reduce(
        (sum, e) => sum + e.allocatedToWalletsMinor,
        0n,
      );
      const totalBeneficiaries = execs.reduce(
        (sum, e) => sum + e.transferredToBeneficiariesMinor,
        0n,
      );

      await this.notificationsService.dispatch({
        userId: user.id,
        eventType: 'monthly_split_summary',
        idempotencyKey: `monthly-summary:${user.id}:${periodLabel}`,
        title: `Monthly split summary (${periodLabel})`,
        body: `In ${periodLabel}, PaySplit completed ${execs.length} split run(s): ${totalWallets.toString()} minor units to Wallets and ${totalBeneficiaries.toString()} minor units to Beneficiaries.`,
        emailSubject: `PaySplit — Monthly split summary (${periodLabel})`,
      });
      sent += 1;
    }

    return sent;
  }
}
