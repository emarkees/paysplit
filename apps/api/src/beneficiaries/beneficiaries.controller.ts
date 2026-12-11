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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestMetadata } from '../auth/auth.service';
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import { BeneficiariesService } from './beneficiaries.service';
import {
  CreateBeneficiaryDto,
  LookupBankAccountDto,
  UpdateBeneficiaryDto,
} from './dto/beneficiaries.dto';

function extractMeta(req: CustomerRequest): RequestMetadata {
  return {
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
  };
}

@ApiTags('Beneficiaries')
@ApiBearerAuth('customer-jwt')
@UseGuards(CustomerAuthGuard)
@Controller('beneficiaries')
export class BeneficiariesController {
  constructor(private readonly beneficiariesService: BeneficiariesService) {}

  @Get('banks')
  @ApiOperation({ summary: 'List supported banks for Beneficiary setup (FR-12)' })
  listBanks(@Query('countryCode') countryCode?: string) {
    return this.beneficiariesService.listBanks(countryCode ?? 'NG');
  }

  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve Beneficiary bank account name (FR-12)' })
  lookupAccount(@Body() dto: LookupBankAccountDto) {
    return this.beneficiariesService.lookupAccount(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List saved Beneficiaries with masked account numbers (FR-12)' })
  listBeneficiaries(@Req() req: CustomerRequest) {
    return this.beneficiariesService.listBeneficiaries(req.user!.sub);
  }

  @Post()
  @ApiOperation({ summary: 'Save a validated external Beneficiary (FR-12)' })
  createBeneficiary(
    @Body() dto: CreateBeneficiaryDto,
    @Req() req: CustomerRequest,
  ) {
    return this.beneficiariesService.createBeneficiary(
      req.user!.sub,
      dto,
      extractMeta(req),
    );
  }

  @Get(':id')
  @ApiOperation({
    summary: 'View Beneficiary details, linked rule, and transfer history (FR-13)',
  })
  getBeneficiaryDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.beneficiariesService.getBeneficiaryDetail(req.user!.sub, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update Beneficiary details (revalidates changed bank details)' })
  updateBeneficiary(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBeneficiaryDto,
    @Req() req: CustomerRequest,
  ) {
    return this.beneficiariesService.updateBeneficiary(
      req.user!.sub,
      id,
      dto,
      extractMeta(req),
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove Beneficiary while preserving historical transfers (FR-12)' })
  deleteBeneficiary(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.beneficiariesService.deleteBeneficiary(
      req.user!.sub,
      id,
      extractMeta(req),
    );
  }
}
