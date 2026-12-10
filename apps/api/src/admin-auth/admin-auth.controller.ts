import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RequestMetadata } from '../auth/auth.service';
import {
  AdminAuthGuard,
  AdminRequest,
} from '../common/guards/admin-auth.guard';
import { RequestWithContext } from '../common/middleware/request-id.middleware';
import { AdminAuthService } from './admin-auth.service';
import {
  AdminForgotPasswordDto,
  AdminLoginDto,
  AdminRefreshDto,
  AdminResetPasswordDto,
  ChangeAdminPasswordDto,
  UpdateAdminProfileDto,
} from './dto/admin-auth.dto';

function extractMeta(req: RequestWithContext): RequestMetadata {
  return {
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
  };
}

@ApiTags('Admin Auth & Profile')
@Controller('admin')
export class AdminAuthController {
  constructor(private readonly adminAuthService: AdminAuthService) {}

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Sign in as an authorized PaySplit administrator' })
  login(@Body() dto: AdminLoginDto, @Req() req: RequestWithContext) {
    return this.adminAuthService.login(dto, extractMeta(req));
  }

  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Rotate administrator refresh token' })
  refresh(@Body() dto: AdminRefreshDto, @Req() req: RequestWithContext) {
    return this.adminAuthService.refresh(dto, extractMeta(req));
  }

  @Post('auth/logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke administrator refresh token session' })
  logout(@Body() dto: AdminRefreshDto, @Req() req: RequestWithContext) {
    return this.adminAuthService.logout(dto, extractMeta(req));
  }

  @Post('auth/forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Request administrator password reset email' })
  forgotPassword(
    @Body() dto: AdminForgotPasswordDto,
    @Req() req: RequestWithContext,
  ) {
    return this.adminAuthService.forgotPassword(dto, extractMeta(req));
  }

  @Post('auth/reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Reset administrator password using token' })
  resetPassword(
    @Body() dto: AdminResetPasswordDto,
    @Req() req: RequestWithContext,
  ) {
    return this.adminAuthService.resetPassword(dto, extractMeta(req));
  }

  @Get('profile')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth('admin-jwt')
  @ApiOperation({ summary: 'Get authenticated administrator profile' })
  getProfile(@Req() req: AdminRequest) {
    return this.adminAuthService.getProfile(req.admin!.sub);
  }

  @Patch('profile')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth('admin-jwt')
  @ApiOperation({ summary: 'Update administrator profile fields (FR-33)' })
  updateProfile(
    @Body() dto: UpdateAdminProfileDto,
    @Req() req: AdminRequest,
  ) {
    return this.adminAuthService.updateProfile(
      req.admin!.sub,
      dto,
      extractMeta(req),
    );
  }

  @Post('profile/change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth('admin-jwt')
  @ApiOperation({
    summary: 'Change administrator password with current-password confirmation',
  })
  changePassword(
    @Body() dto: ChangeAdminPasswordDto,
    @Req() req: AdminRequest,
  ) {
    return this.adminAuthService.changePassword(
      req.admin!.sub,
      dto,
      extractMeta(req),
    );
  }
}
