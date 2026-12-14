import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { RequestWithContext } from '../common/middleware/request-id.middleware';
import { KycService } from './kyc.service';

@ApiTags('Webhooks')
@Controller('webhooks/kyc')
export class KycWebhookController {
  constructor(private readonly kycService: KycService) {}

  @Post(':provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Receive and verify regional KYC provider webhooks',
  })
  handleKycWebhook(
    @Param('provider') provider: string,
    @Body() payload: Record<string, unknown>,
    @Req() req: RawBodyRequest<Request> & RequestWithContext,
  ) {
    const rawBody =
      req.rawBody ?? Buffer.from(JSON.stringify(payload ?? {}), 'utf8');

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_BODY',
        message: 'Webhook body must be a JSON object.',
      });
    }

    return this.kycService.handleWebhook(
      provider,
      rawBody,
      req.headers,
      payload,
      {
        requestId: req.requestId,
        ipAddress: req.ip,
        userAgent: req.header('user-agent'),
      },
    );
  }
}
