import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  RawBodyRequest,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { and, eq } from 'drizzle-orm';
import { Request } from 'express';
import { RequestWithContext } from '../common/middleware/request-id.middleware';
import { sha256Hex } from '../common/security/token.utils';
import { DatabaseService } from '../db/database.service';
import { webhookEvents } from '../db/schema';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from './ports/payment-provider.port';
import { SalaryPaymentsService } from './salary-payments.service';
import { TransferReconciliationService } from './transfer-reconciliation.service';

@ApiTags('Webhooks')
@Controller('webhooks/payments')
export class PaymentWebhookController {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(PAYMENT_PROVIDER) private readonly paymentProvider: PaymentProvider,
    private readonly salaryPaymentsService: SalaryPaymentsService,
    private readonly reconciliationService: TransferReconciliationService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Receive and verify payment provider webhooks (salary credits & transfer updates)',
  })
  async handlePaymentWebhook(
    @Body() payload: Record<string, unknown>,
    @Req() req: RawBodyRequest<Request> & RequestWithContext,
  ) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_BODY',
        message: 'Webhook body must be a JSON object.',
      });
    }

    const rawBody =
      req.rawBody ?? Buffer.from(JSON.stringify(payload), 'utf8');

    if (!this.paymentProvider.verifyWebhookSignature(rawBody, req.headers)) {
      throw new UnauthorizedException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Invalid payment webhook signature.',
      });
    }

    const event = this.paymentProvider.parseWebhook(payload);
    if (!event) {
      throw new BadRequestException({
        code: 'INVALID_PAYMENT_WEBHOOK_PAYLOAD',
        message: 'Unsupported or malformed payment webhook payload.',
      });
    }

    const [existingEvent] = await this.databaseService.db
      .select({ id: webhookEvents.id, status: webhookEvents.status })
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.provider, this.paymentProvider.providerName),
          eq(webhookEvents.eventId, event.eventId),
        ),
      )
      .limit(1);

    if (existingEvent) {
      return { deduplicated: true, status: existingEvent.status };
    }

    const payloadHash = sha256Hex(rawBody.toString('utf8'));
    await this.databaseService.db.insert(webhookEvents).values({
      provider: this.paymentProvider.providerName,
      eventId: event.eventId,
      eventType: event.eventType,
      payloadHash,
      status: 'received',
      rawPayload: event.rawPayload,
    });

    try {
      if (
        event.eventType === 'salary_credit' &&
        event.accountNumber &&
        event.amountMinor &&
        event.amountMinor > 0n
      ) {
        await this.salaryPaymentsService.ingestConfirmedSalaryPayment(
          {
            provider: this.paymentProvider.providerName,
            providerReference: event.providerReference,
            idempotencyKey: `webhook-salary:${this.paymentProvider.providerName}:${event.providerReference}`,
            accountNumber: event.accountNumber,
            amountMinor: event.amountMinor,
            currency: event.currency ?? 'NGN',
            source: 'provider_webhook',
            isTestMode: this.paymentProvider.providerName === 'sandbox_payments',
            metadata: { eventId: event.eventId },
          },
          {
            requestId: req.requestId,
            ipAddress: req.ip,
          },
        );
      } else if (
        event.eventType === 'transfer_update' &&
        event.transferStatus
      ) {
        await this.reconciliationService.handleTransferWebhookUpdate({
          providerReference: event.providerReference,
          status: event.transferStatus,
          failureReason: event.failureReason,
          requestId: req.requestId,
        });
      }

      await this.databaseService.db
        .update(webhookEvents)
        .set({ status: 'processed', processedAt: new Date() })
        .where(
          and(
            eq(webhookEvents.provider, this.paymentProvider.providerName),
            eq(webhookEvents.eventId, event.eventId),
          ),
        );

      return { deduplicated: false, status: 'processed' };
    } catch (error) {
      await this.databaseService.db
        .update(webhookEvents)
        .set({
          status: 'failed',
          errorMessage:
            error instanceof Error ? error.message : 'Webhook processing failed',
        })
        .where(
          and(
            eq(webhookEvents.provider, this.paymentProvider.providerName),
            eq(webhookEvents.eventId, event.eventId),
          ),
        );
      throw error;
    }
  }
}
