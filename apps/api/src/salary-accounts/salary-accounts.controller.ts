import { Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestMetadata } from '../auth/auth.service';
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import { KycApprovedGuard } from '../common/guards/kyc-approved.guard';
import { SalaryAccountsService } from './salary-accounts.service';

function extractMeta(req: CustomerRequest): RequestMetadata {
  return {
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
  };
}

@ApiTags('Salary Account')
@ApiBearerAuth('customer-jwt')
@UseGuards(CustomerAuthGuard)
@Controller('salary-account')
export class SalaryAccountsController {
  constructor(private readonly salaryAccountsService: SalaryAccountsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Get dedicated salary account details, balance, and expected salary date (FR-07, FR-08)',
  })
  getSalaryAccount(@Req() req: CustomerRequest) {
    return this.salaryAccountsService.getSalaryAccount(req.user!.sub);
  }

  @Post('provision')
  @HttpCode(HttpStatus.OK)
  @UseGuards(KycApprovedGuard)
  @ApiOperation({
    summary:
      'Provision dedicated virtual salary collection account (requires approved KYC, FR-06, FR-07)',
  })
  provisionSalaryAccount(@Req() req: CustomerRequest) {
    return this.salaryAccountsService.provisionSalaryAccount(
      req.user!.sub,
      extractMeta(req),
    );
  }
}
