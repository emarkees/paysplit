import {
  Body,
  Controller,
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
import {
  CustomerAuthGuard,
  CustomerRequest,
} from '../common/guards/customer-auth.guard';
import { UpdateNotificationPreferencesDto } from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications & Preferences')
@ApiBearerAuth('customer-jwt')
@UseGuards(CustomerAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List in-app notifications for customer (Scope §6)' })
  listInApp(@Req() req: CustomerRequest) {
    return this.notificationsService.listInApp(req.user!.sub);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark an in-app notification as read' })
  markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: CustomerRequest,
  ) {
    return this.notificationsService.markRead(req.user!.sub, id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all in-app notifications as read' })
  markAllRead(@Req() req: CustomerRequest) {
    return this.notificationsService.markAllRead(req.user!.sub);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'View optional notification preferences (FR-24)' })
  getPreferences(@Req() req: CustomerRequest) {
    return this.notificationsService.getPreferences(req.user!.sub);
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Update optional notification preferences (FR-24)' })
  updatePreferences(
    @Body() dto: UpdateNotificationPreferencesDto,
    @Req() req: CustomerRequest,
  ) {
    return this.notificationsService.updatePreferences(req.user!.sub, dto);
  }
}
