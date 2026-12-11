import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequestMetadata } from '../auth/auth.service';
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import { KycApprovedGuard } from '../common/guards/kyc-approved.guard';
import { CreateSplitRuleDto, UpdateSplitRuleDto } from './dto/split-rules.dto';
import { RuleListFilter, SplitRulesService } from './split-rules.service';

function extractMeta(req: CustomerRequest): RequestMetadata {
  return {
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
  };
}

@ApiTags('Split Rules')
@ApiBearerAuth('customer-jwt')
@UseGuards(CustomerAuthGuard)
@Controller('split-rules')
export class SplitRulesController {
  constructor(private readonly splitRulesService: SplitRulesService) {}

  @Get()
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['all', 'active', 'paused', 'draft'],
  })
  @ApiOperation({
    summary: 'List split rules ordered by priority (1-10) and creation time (FR-15, FR-17)',
  })
  listRules(
    @Req() req: CustomerRequest,
    @Query('status') status?: RuleListFilter,
  ) {
    const valid: RuleListFilter =
      status === 'active' ||
      status === 'paused' ||
      status === 'draft' ||
      status === 'all'
        ? status
        : 'all';
    return this.splitRulesService.listRules(req.user!.sub, valid);
  }

  @Post()
  @ApiOperation({
    summary:
      'Create a split rule (drafts allowed pre-KYC; activation requires KYC approval, max 1 per destination)',
  })
  createRule(@Body() dto: CreateSplitRuleDto, @Req() req: CustomerRequest) {
    const kycApproved =
      req.user!.emailVerified && req.user!.kycStatus === 'approved';
    return this.splitRulesService.createRule(
      req.user!.sub,
      dto,
      kycApproved,
      extractMeta(req),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get split rule configuration and execution history (FR-17)' })
  getRuleDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.splitRulesService.getRuleDetail(req.user!.sub, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit or reconfigure an existing split rule (FR-14, FR-17)' })
  updateRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSplitRuleDto,
    @Req() req: CustomerRequest,
  ) {
    return this.splitRulesService.updateRule(
      req.user!.sub,
      id,
      dto,
      extractMeta(req),
    );
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(KycApprovedGuard)
  @ApiOperation({ summary: 'Confirm and activate a split rule (requires KYC approval, FR-16)' })
  activateRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.splitRulesService.setRuleStatus(
      req.user!.sub,
      id,
      'active',
      extractMeta(req),
    );
  }

  @Post(':id/pause')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause an active split rule (FR-17)' })
  pauseRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.splitRulesService.setRuleStatus(
      req.user!.sub,
      id,
      'paused',
      extractMeta(req),
    );
  }

  @Post(':id/resume')
  @HttpCode(HttpStatus.OK)
  @UseGuards(KycApprovedGuard)
  @ApiOperation({ summary: 'Resume a paused split rule (requires KYC approval, FR-17)' })
  resumeRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.splitRulesService.setRuleStatus(
      req.user!.sub,
      id,
      'active',
      extractMeta(req),
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete a split rule while preserving historical execution records (FR-17)' })
  deleteRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.splitRulesService.deleteRule(
      req.user!.sub,
      id,
      extractMeta(req),
    );
  }
}
