import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequestMetadata } from '../auth/auth.service';
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import { KycApprovedGuard } from '../common/guards/kyc-approved.guard';
import { MoveWalletToSalaryDto } from '../splits/dto/split-rules.dto';
import { CreateWalletDto, UpdateWalletDto } from './dto/wallets.dto';
import { WalletsService } from './wallets.service';

function extractMeta(req: CustomerRequest): RequestMetadata {
  return {
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
  };
}

@ApiTags('Wallets')
@ApiBearerAuth('customer-jwt')
@UseGuards(CustomerAuthGuard)
@Controller('wallets')
export class WalletsController {
  constructor(private readonly walletsService: WalletsService) {}

  @Get()
  @ApiOperation({ summary: 'List customer Wallets with balances and targets (FR-09)' })
  listWallets(@Req() req: CustomerRequest) {
    return this.walletsService.listWallets(req.user!.sub);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new purpose-based Wallet (FR-09)' })
  createWallet(@Body() dto: CreateWalletDto, @Req() req: CustomerRequest) {
    return this.walletsService.createWallet(
      req.user!.sub,
      dto,
      extractMeta(req),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'View Wallet balance, target progress, rule, and activity (FR-10)' })
  getWalletDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.walletsService.getWalletDetail(req.user!.sub, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update Wallet details or optional target amount (FR-09, FR-10)' })
  updateWallet(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWalletDto,
    @Req() req: CustomerRequest,
  ) {
    return this.walletsService.updateWallet(
      req.user!.sub,
      id,
      dto,
      extractMeta(req),
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an empty Wallet without pending transactions (FR-09)' })
  deleteWallet(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.walletsService.deleteWallet(
      req.user!.sub,
      id,
      extractMeta(req),
    );
  }

  @Post(':id/move-to-salary')
  @HttpCode(HttpStatus.OK)
  @UseGuards(KycApprovedGuard)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Unique key preventing duplicate Wallet-to-Salary movements',
  })
  @ApiOperation({
    summary:
      'Move eligible Wallet funds back to dedicated salary account (requires KYC & provider support, FR-11)',
  })
  moveToSalaryAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveWalletToSalaryDto,
    @Headers('idempotency-key') headerKey: string | undefined,
    @Req() req: CustomerRequest,
  ) {
    return this.walletsService.moveToSalaryAccount(
      req.user!.sub,
      id,
      dto,
      headerKey,
      extractMeta(req),
    );
  }
}
