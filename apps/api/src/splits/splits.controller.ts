import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RequestMetadata } from '../auth/auth.service';
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import { KycApprovedGuard } from '../common/guards/kyc-approved.guard';
import { RunNowSplitDto } from './dto/split-rules.dto';
import { SplitExecutionService } from './split-execution.service';

function extractMeta(req: CustomerRequest): RequestMetadata {
  return {
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
  };
}

@ApiTags('Split Execution & History')
@ApiBearerAuth('customer-jwt')
@UseGuards(CustomerAuthGuard)
@Controller('splits')
export class SplitsController {
  constructor(private readonly splitExecutionService: SplitExecutionService) {}

  @Get('run-now/preview')
  @UseGuards(KycApprovedGuard)
  @ApiOperation({
    summary: 'Preview expected allocations before confirming manual Run Now (FR-18)',
  })
  previewRunNow(@Req() req: CustomerRequest) {
    return this.splitExecutionService.previewRunNow(req.user!.sub);
  }

  @Post('run-now')
  @HttpCode(HttpStatus.OK)
  @UseGuards(KycApprovedGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Unique key preventing duplicate manual split execution',
  })
  @ApiOperation({
    summary:
      'Execute active split rules manually against eligible unallocated salary funds (FR-18)',
  })
  runNow(
    @Body() dto: RunNowSplitDto,
    @Headers('idempotency-key') headerKey: string | undefined,
    @Req() req: CustomerRequest,
  ) {
    return this.splitExecutionService.executeManualRunNow(
      req.user!.sub,
      headerKey ?? dto.idempotencyKey,
      extractMeta(req),
    );
  }

  @Get('executions')
  @ApiOperation({ summary: 'List split execution history (FR-20)' })
  listExecutions(@Req() req: CustomerRequest) {
    return this.splitExecutionService.listExecutions(req.user!.sub);
  }

  @Get('executions/:id')
  @ApiOperation({ summary: 'View full breakdown of a split execution (FR-20)' })
  getExecutionDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.splitExecutionService.getExecutionDetail(req.user!.sub, id);
  }
}
