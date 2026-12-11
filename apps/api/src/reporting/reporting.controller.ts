import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import {
  DashboardQueryDto,
  ReceiptQueryDto,
  StatementQueryDto,
  TransactionHistoryQueryDto,
} from './dto/reporting.dto';
import { ReportingService } from './reporting.service';

@ApiTags('Dashboard, Transactions & Statements')
@ApiBearerAuth('customer-jwt')
@UseGuards(CustomerAuthGuard)
@Controller()
export class ReportingController {
  constructor(private readonly reportingService: ReportingService) {}

  @Get('dashboard')
  @ApiOperation({
    summary:
      'Get customer dashboard summary (balances, expected salary, recent activity, FR-21)',
  })
  getDashboard(
    @Query() query: DashboardQueryDto,
    @Req() req: CustomerRequest,
  ) {
    return this.reportingService.getDashboardSummary(req.user!.sub, query);
  }

  @Get('transactions')
  @ApiOperation({
    summary:
      'Search and filter customer financial transaction history (FR-22)',
  })
  listTransactions(
    @Query() query: TransactionHistoryQueryDto,
    @Req() req: CustomerRequest,
  ) {
    return this.reportingService.listTransactions(req.user!.sub, query);
  }

  @Get('transactions/:id')
  @ApiOperation({
    summary: 'Inspect single transaction detail record (FR-23)',
  })
  getTransactionDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.reportingService.getTransactionDetail(req.user!.sub, id);
  }

  @Get('transactions/:id/receipt')
  @ApiOperation({
    summary:
      'Get JSON or downloadable PDF receipt for completed transactions (FR-23)',
  })
  async getTransactionReceipt(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReceiptQueryDto,
    @Req() req: CustomerRequest,
    @Res() res: Response,
  ) {
    const result = await this.reportingService.getTransactionReceipt(
      req.user!.sub,
      id,
      query.format,
    );

    if ('buffer' in result) {
      res.setHeader('Content-Type', result.contentType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${result.filename}"`,
      );
      res.send(result.buffer);
      return;
    }

    res.json(result);
  }

  @Get('statements')
  @ApiOperation({
    summary:
      'Download reconciled CSV or PDF account statement for a selected date range (FR-22, FR-23)',
  })
  async downloadStatement(
    @Query() query: StatementQueryDto,
    @Req() req: CustomerRequest,
    @Res() res: Response,
  ) {
    const file = await this.reportingService.generateStatement(
      req.user!.sub,
      query,
    );
    res.setHeader('Content-Type', file.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.send(file.buffer);
  }

  @Get('account/export')
  @ApiOperation({
    summary: 'Export authenticated customer account data as JSON (Scope §6)',
  })
  exportAccountData(@Req() req: CustomerRequest) {
    return this.reportingService.exportUserData(req.user!.sub, {
      requestId: req.requestId,
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    });
  }
}
