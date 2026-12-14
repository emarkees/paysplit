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
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import { RequestWithContext } from '../common/middleware/request-id.middleware';
import { AuthService, RequestMetadata } from './auth.service';
import {
  ChangePasswordDto,
  DeleteAccountDto,
  ExpectedSalaryDateDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResendVerificationDto,
  ResetPasswordDto,
  SetupProfileDto,
  UpdateCustomerProfileDto,
  VerifyEmailDto,
} from './dto/auth.dto';

function extractMeta(req: RequestWithContext): RequestMetadata {
  return {
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
  };
}

@ApiTags('Customer Auth & Profile')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Register a new PaySplit customer account' })
  register(@Body() dto: RegisterDto, @Req() req: RequestWithContext) {
    return this.authService.register(dto, extractMeta(req));
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @ApiOperation({ summary: 'Verify customer email using 6-digit OTP code or token' })
  verifyEmail(@Body() dto: VerifyEmailDto, @Req() req: RequestWithContext) {
    return this.authService.verifyEmail(dto, extractMeta(req));
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Resend email verification message' })
  resendVerification(
    @Body() dto: ResendVerificationDto,
    @Req() req: RequestWithContext,
  ) {
    return this.authService.resendVerification(dto, extractMeta(req));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Sign in as a verified PaySplit customer' })
  login(@Body() dto: LoginDto, @Req() req: RequestWithContext) {
    return this.authService.login(dto, extractMeta(req));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Rotate customer refresh token and issue new JWT' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: RequestWithContext) {
    return this.authService.refresh(dto, extractMeta(req));
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke customer refresh token session family' })
  logout(@Body() dto: RefreshTokenDto, @Req() req: RequestWithContext) {
    return this.authService.logout(dto, extractMeta(req));
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Request customer password reset email' })
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: RequestWithContext,
  ) {
    return this.authService.forgotPassword(dto, extractMeta(req));
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Reset customer password using single-use token' })
  resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: RequestWithContext,
  ) {
    return this.authService.resetPassword(dto, extractMeta(req));
  }

  @Get('me')
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @ApiOperation({ summary: 'Get authenticated customer profile & onboarding state' })
  getMe(@Req() req: CustomerRequest) {
    return this.authService.getMe(req.user!.sub);
  }

  @Patch('profile')
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @ApiOperation({ summary: 'Set up customer country and phone number (FR-03)' })
  setupProfile(@Body() dto: SetupProfileDto, @Req() req: CustomerRequest) {
    return this.authService.setupProfile(req.user!.sub, dto, extractMeta(req));
  }

  @Patch('expected-salary-date')
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @ApiOperation({ summary: 'Set or update expected monthly salary day 1-31 (FR-08)' })
  updateExpectedSalaryDate(
    @Body() dto: ExpectedSalaryDateDto,
    @Req() req: CustomerRequest,
  ) {
    return this.authService.updateExpectedSalaryDate(
      req.user!.sub,
      dto,
      extractMeta(req),
    );
  }

  @Patch('me')
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @ApiOperation({ summary: 'Update customer profile details and payday estimate' })
  updateCustomerProfile(
    @Body() dto: UpdateCustomerProfileDto,
    @Req() req: CustomerRequest,
  ) {
    return this.authService.updateCustomerProfile(
      req.user!.sub,
      dto,
      extractMeta(req),
    );
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Change authenticated customer password' })
  changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() req: CustomerRequest,
  ) {
    return this.authService.changePassword(
      req.user!.sub,
      dto,
      extractMeta(req),
      req.header('x-refresh-token'),
    );
  }

  @Get('sessions')
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @ApiOperation({ summary: 'List active signed-in device sessions' })
  listActiveSessions(@Req() req: CustomerRequest) {
    return this.authService.listActiveSessions(
      req.user!.sub,
      req.header('x-refresh-token'),
    );
  }

  @Delete('sessions/:familyId')
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @ApiOperation({ summary: 'Sign out a specific active device session' })
  revokeSession(
    @Param('familyId', ParseUUIDPipe) familyId: string,
    @Req() req: CustomerRequest,
  ) {
    return this.authService.revokeSession(
      req.user!.sub,
      familyId,
      extractMeta(req),
    );
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @ApiOperation({ summary: 'Sign out all active devices for the customer' })
  logoutAllDevices(@Req() req: CustomerRequest) {
    return this.authService.logoutAllDevices(req.user!.sub, extractMeta(req));
  }

  @Post('delete-account')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('customer-jwt')
  @ApiOperation({ summary: 'Close customer account after password & zero-balance verification' })
  deleteAccount(
    @Body() dto: DeleteAccountDto,
    @Req() req: CustomerRequest,
  ) {
    return this.authService.deleteAccount(
      req.user!.sub,
      dto,
      extractMeta(req),
    );
  }
}
