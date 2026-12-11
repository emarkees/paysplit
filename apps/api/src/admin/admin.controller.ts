import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminAuthGuard,
  AdminRequest,
} from '../common/guards/admin-auth.guard';
import { AdminDashboardService } from './admin.service';
import {
  AdminAuditLogsQueryDto,
  AdminInitiatePayInDto,
  AdminSalaryTransactionsQueryDto,
  AdminUsersQueryDto,
} from './dto/admin.dto';

@ApiTags('Admin Dashboard & Operations')
@ApiBearerAuth('admin-jwt')
@UseGuards(AdminAuthGuard)
@Controller('admin')
export class AdminDashboardController {
  constructor(private readonly adminService: AdminDashboardService) {}

  @Get('overview')
  @ApiOperation({
    summary: 'Admin platform overview metrics (FR-30)',
  })
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('users')
  @ApiOperation({
    summary: 'Search and list registered platform users with pay-in eligibility (FR-30)',
  })
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({
    summary:
      'Inspect user verification status, salary account, destinations, rules, and executions (FR-30, FR-31)',
  })
  getUserDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUserDetail(id);
  }

  @Get('salary-transactions')
  @ApiOperation({
    summary: 'List platform-wide salary transactions (FR-31)',
  })
  listSalaryTransactions(@Query() query: AdminSalaryTransactionsQueryDto) {
    return this.adminService.listSalaryTransactions(query);
  }

  @Get('salary-transactions/:id')
  @ApiOperation({
    summary:
      'Inspect salary transaction details and resulting split execution items (FR-31)',
  })
  getSalaryTransactionDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getSalaryTransactionDetail(id);
  }

  @Post('salary-pay-ins')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Initiate isolated test salary pay-in for an eligible verified user (FR-32)',
  })
  initiateTestPayIn(
    @Body() dto: AdminInitiatePayInDto,
    @Req() req: AdminRequest,
  ) {
    return this.adminService.initiateTestSalaryPayIn(req.admin!.sub, dto, {
      requestId: req.requestId,
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    });
  }

  @Get('salary-pay-ins')
  @ApiOperation({
    summary: 'List history of admin-initiated salary pay-in test runs (FR-32)',
  })
  listAdminPayInRuns(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 20));
    return this.adminService.listAdminPayInRuns(p, l);
  }

  @Get('audit-logs')
  @ApiOperation({
    summary: 'View security and financial audit trail (FR-29, FR-33)',
  })
  listAuditLogs(@Query() query: AdminAuditLogsQueryDto) {
    return this.adminService.listAuditLogs(query);
  }
}
