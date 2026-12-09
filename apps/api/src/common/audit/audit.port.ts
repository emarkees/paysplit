import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

export const AUDIT_LOGGER = Symbol('AUDIT_LOGGER');

export type AuditActorType = 'customer' | 'admin' | 'system' | 'webhook';

export interface AuditEvent {
  actorType: AuditActorType;
  actorId?: string;
  action: string;
  resourceType?: string;
  resourceId?: string;
  requestId?: string;
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Provider-agnostic audit port so sensitive customer, rule, transfer,
 * verification, and admin actions are recorded consistently (PRD FR-26/FR-29, Scope §6).
 */
export interface AuditLoggerPort {
  record(event: AuditEvent): Promise<void>;
}

/**
 * Baseline structured audit logger used until Step 2 adds persistent PostgreSQL audit_logs.
 */
@Injectable()
export class StructuredAuditLogger implements AuditLoggerPort {
  constructor(
    @Inject(PinoLogger) private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StructuredAuditLogger.name);
  }

  async record(event: AuditEvent): Promise<void> {
    this.logger.info(
      {
        audit: true,
        actorType: event.actorType,
        actorId: event.actorId ?? null,
        action: event.action,
        resourceType: event.resourceType ?? null,
        resourceId: event.resourceId ?? null,
        requestId: event.requestId ?? null,
        ipAddress: event.ipAddress ?? null,
        metadata: event.metadata ?? {},
      },
      `AUDIT: ${event.action}`,
    );
  }
}
