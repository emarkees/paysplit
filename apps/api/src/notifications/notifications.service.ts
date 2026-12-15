import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { notifications, users } from '../db/schema';
import { EMAIL_PROVIDER, EmailProvider } from './email.port';
import { UpdateNotificationPreferencesDto } from './dto/notifications.dto';

export type NotificationEventType =
  | 'salary_received'
  | 'disbursement_receipt'
  | 'failed_transfer_alert'
  | 'monthly_split_summary'
  | 'upcoming_salary_reminder'
  | 'security_notice'
  | 'wallet_created'
  | 'beneficiary_added'
  | 'split_rule_created';

export interface DispatchNotificationInput {
  userId: string;
  eventType: NotificationEventType;
  idempotencyKey: string;
  title: string;
  body: string;
  emailSubject?: string;
  emailHtml?: string;
  mandatory?: boolean;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
  ) {}

  async dispatch(input: DispatchNotificationInput): Promise<void> {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        notificationPreferences: users.notificationPreferences,
      })
      .from(users)
      .where(eq(users.id, input.userId))
      .limit(1);

    if (!user) {
      return;
    }

    const prefs = user.notificationPreferences;
    const isMandatory = input.mandatory === true;

    if (isMandatory || prefs.inAppUpdates) {
      await this.databaseService.db
        .insert(notifications)
        .values({
          userId: user.id,
          channel: 'in_app',
          eventType: input.eventType,
          idempotencyKey: `inapp:${input.idempotencyKey}`,
          title: input.title,
          body: input.body,
          metadata: input.metadata ?? {},
          status: 'sent',
          sentAt: new Date(),
        })
        .onConflictDoNothing();
    }

    const shouldSendEmail =
      isMandatory ||
      (input.eventType === 'salary_received' && prefs.emailSalaryAlerts) ||
      (input.eventType === 'disbursement_receipt' &&
        prefs.emailDisbursementReceipts) ||
      (input.eventType === 'monthly_split_summary' &&
        prefs.emailMonthlySummary) ||
      input.eventType === 'failed_transfer_alert' ||
      input.eventType === 'security_notice';

    if (!shouldSendEmail) {
      return;
    }

    const emailIdempotency = `email:${input.idempotencyKey}`;
    const [insertedEmailLog] = await this.databaseService.db
      .insert(notifications)
      .values({
        userId: user.id,
        channel: 'email',
        eventType: input.eventType,
        idempotencyKey: emailIdempotency,
        title: input.emailSubject ?? input.title,
        body: input.body,
        metadata: input.metadata ?? {},
        status: 'pending',
      })
      .onConflictDoNothing()
      .returning({ id: notifications.id });

    if (!insertedEmailLog) {
      return;
    }

    try {
      await this.emailProvider.sendEmail({
        to: user.email,
        subject: input.emailSubject ?? input.title,
        text: input.body,
        html:
          input.emailHtml ??
          `<p>Hi ${user.firstName},</p><p>${input.body}</p>`,
        idempotencyKey: emailIdempotency,
      });

      await this.databaseService.db
        .update(notifications)
        .set({ status: 'sent', sentAt: new Date() })
        .where(eq(notifications.id, insertedEmailLog.id));
    } catch {
      await this.databaseService.db
        .update(notifications)
        .set({ status: 'failed' })
        .where(eq(notifications.id, insertedEmailLog.id));
    }
  }

  async listInApp(userId: string) {
    const rows = await this.databaseService.db
      .select({
        id: notifications.id,
        eventType: notifications.eventType,
        title: notifications.title,
        body: notifications.body,
        metadata: notifications.metadata,
        status: notifications.status,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.channel, 'in_app'),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    return { notifications: rows };
  }

  async markRead(userId: string, notificationId: string) {
    const now = new Date();
    const [updated] = await this.databaseService.db
      .update(notifications)
      .set({ status: 'read', readAt: now })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.userId, userId),
          eq(notifications.channel, 'in_app'),
        ),
      )
      .returning({ id: notifications.id, readAt: notifications.readAt });

    if (!updated) {
      throw new NotFoundException({
        code: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found.',
      });
    }

    return updated;
  }

  async markAllRead(userId: string) {
    const now = new Date();
    await this.databaseService.db
      .update(notifications)
      .set({ status: 'read', readAt: now })
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.channel, 'in_app'),
          isNull(notifications.readAt),
        ),
      );

    return { updated: true };
  }

  async getPreferences(userId: string) {
    const [user] = await this.databaseService.db
      .select({ notificationPreferences: users.notificationPreferences })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Customer account not found.',
      });
    }

    const optional = {
      emailSalaryAlerts: user.notificationPreferences.emailSalaryAlerts,
      emailDisbursementReceipts:
        user.notificationPreferences.emailDisbursementReceipts,
      emailMonthlySummary: user.notificationPreferences.emailMonthlySummary,
      inAppUpdates: user.notificationPreferences.inAppUpdates,
      pushNotifications:
        user.notificationPreferences.pushNotifications ??
        user.notificationPreferences.inAppUpdates,
      smsNotifications: user.notificationPreferences.smsNotifications ?? false,
    };

    return {
      optional,
      mandatoryNotices: [
        'security_alerts',
        'verification_updates',
        'failed_transfer_alerts',
      ],
    };
  }

  async updatePreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ) {
    const current = await this.getPreferences(userId);
    const merged = {
      ...current.optional,
      ...(dto.emailSalaryAlerts !== undefined
        ? { emailSalaryAlerts: dto.emailSalaryAlerts }
        : {}),
      ...(dto.emailDisbursementReceipts !== undefined
        ? { emailDisbursementReceipts: dto.emailDisbursementReceipts }
        : {}),
      ...(dto.emailMonthlySummary !== undefined
        ? { emailMonthlySummary: dto.emailMonthlySummary }
        : {}),
      ...(dto.inAppUpdates !== undefined
        ? { inAppUpdates: dto.inAppUpdates }
        : {}),
      ...(dto.pushNotifications !== undefined
        ? { pushNotifications: dto.pushNotifications }
        : {}),
      ...(dto.smsNotifications !== undefined
        ? { smsNotifications: dto.smsNotifications }
        : {}),
    };

    await this.databaseService.db
      .update(users)
      .set({
        notificationPreferences: merged,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    return {
      optional: merged,
      mandatoryNotices: current.mandatoryNotices,
    };
  }
}
