import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { DatabaseService } from '../../db/database.service';
import { auditLogs } from '../../db/schema';
import { AuditEvent, AuditLoggerPort } from './audit.port';

/**
 * Persists audit events to PostgreSQL `audit_logs` alongside structured logs.
 */
@Injectable()
export class PostgresAuditLogger implements AuditLoggerPort {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(PinoLogger) private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PostgresAuditLogger.name);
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
      },
      `AUDIT: ${event.action}`,
    );

    try {
      await this.databaseService.db.insert(auditLogs).values({
        actorType: event.actorType,
        actorId: event.actorId ?? null,
        action: event.action,
        resourceType: event.resourceType ?? null,
        resourceId: event.resourceId ?? null,
        requestId: event.requestId ?? null,
        ipAddress: event.ipAddress ?? null,
        metadata: event.metadata ?? {},
      });
    } catch (err) {
      this.logger.error(
        { err, action: event.action, requestId: event.requestId ?? null },
        'Failed to persist audit log entry to PostgreSQL',
      );
    }
  }
}
