import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RequestMetadata } from '../auth/auth.service';
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import { KycApprovedGuard } from '../common/guards/kyc-approved.guard';
import {
  SubmitKycIdentityDto,
  SubmitLivenessDto,
  VerifyKycCodeDto,
} from './dto/kyc.dto';
import { KycService } from './kyc.service';

function extractMeta(req: CustomerRequest): RequestMetadata {
  return {
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
  };
}

@ApiTags('KYC & Eligibility')
@ApiBearerAuth('customer-jwt')
@UseGuards(CustomerAuthGuard)
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Get('requirements')
  @ApiOperation({
    summary: 'Get regional KYC fields required for the customer (FR-04)',
  })
  getRequirements(@Req() req: CustomerRequest) {
    return this.kycService.getRequirements(req.user!.sub);
  }

  @Get('status')
  @ApiOperation({
    summary: 'Get authoritative KYC & liveness status and next steps (FR-05)',
  })
  getStatus(@Req() req: CustomerRequest) {
    return this.kycService.getStatus(req.user!.sub);
  }

  @Post('verify-identity')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Submit regional identity details (BVN or NIN for NG) (FR-04)',
  })
  submitIdentity(
    @Body() dto: SubmitKycIdentityDto,
    @Req() req: CustomerRequest,
  ) {
    return this.kycService.submitIdentity(
      req.user!.sub,
      dto,
      extractMeta(req),
    );
  }

  @Post('verify-code')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Submit provider verification code when required (FR-04)',
  })
  verifyCode(@Body() dto: VerifyKycCodeDto, @Req() req: CustomerRequest) {
    return this.kycService.verifyCode(req.user!.sub, dto, extractMeta(req));
  }

  @Post('liveness')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Submit liveness check stage (FR-04)' })
  submitLiveness(
    @Body() dto: SubmitLivenessDto,
    @Req() req: CustomerRequest,
  ) {
    return this.kycService.submitLiveness(
      req.user!.sub,
      dto,
      extractMeta(req),
    );
  }

  @Get('eligibility-check')
  @UseGuards(KycApprovedGuard)
  @ApiOperation({
    summary:
      'Verifies backend KYC gating for restricted financial actions (FR-06)',
  })
  checkFinancialEligibility(@Req() req: CustomerRequest) {
    return {
      eligible: true,
      userId: req.user!.sub,
      kycStatus: req.user!.kycStatus,
    };
  }
}
