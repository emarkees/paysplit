import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import {
  HealthCheck,
  HealthCheckError,
  HealthCheckResult,
  HealthCheckService,
  MemoryHealthIndicator,
} from '@nestjs/terminus';
import { DatabaseService } from '../db/database.service';

@ApiTags('Health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly memory: MemoryHealthIndicator,
    private readonly databaseService: DatabaseService,
  ) {}

  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'Liveness probe for PaySplit API' })
  checkLiveness(): Promise<HealthCheckResult> {
    const heapLimitBytes =
      process.env.NODE_ENV === 'test'
        ? 1024 * 1024 * 1024
        : 400 * 1024 * 1024;
    return this.health.check([
      () => this.memory.checkHeap('memory_heap', heapLimitBytes),
    ]);
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({
    summary: 'Readiness probe verifying PostgreSQL connectivity',
  })
  checkReadiness(): Promise<HealthCheckResult> {
    return this.health.check([
      async () => {
        try {
          await this.databaseService.ping();
          return { database: { status: 'up' } };
        } catch (err) {
          throw new HealthCheckError('PostgreSQL readiness check failed', {
            database: {
              status: 'down',
              message: err instanceof Error ? err.message : 'Unavailable',
            },
          });
        }
      },
    ]);
  }
}
