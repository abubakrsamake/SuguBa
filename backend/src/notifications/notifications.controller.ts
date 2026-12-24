import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards, BadRequestException } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Post('devices')
  registerDevice(@CurrentUser() user: RequestUser, @Body() body: { token?: unknown; platform?: unknown; deviceId?: unknown }) {
    if (typeof body.token !== 'string' || body.token.trim().length < 20 || body.token.length > 4096) {
      throw new BadRequestException('Jeton de notification invalide.');
    }
    if (body.platform !== 'ANDROID' && body.platform !== 'IOS') {
      throw new BadRequestException('Plateforme invalide.');
    }
    if (body.deviceId !== undefined && (typeof body.deviceId !== 'string' || body.deviceId.length > 200)) {
      throw new BadRequestException('Identifiant appareil invalide.');
    }
    return this.service.registerDevice(user, { token: body.token, platform: body.platform, deviceId: body.deviceId as string | undefined });
  }

  @Delete('devices')
  revokeDevice(@CurrentUser() user: RequestUser, @Body() body: { token?: unknown }) {
    if (typeof body.token !== 'string' || body.token.length > 4096) {
      throw new BadRequestException('Jeton de notification invalide.');
    }
    return this.service.revokeDevice(user, body.token);
  }

  @Get()
  list(@CurrentUser() user: RequestUser) {
    return this.service.list(user);
  }

  @Patch('read-all')
  markAllRead(@CurrentUser() user: RequestUser) {
    return this.service.markAllRead(user);
  }

  @Patch(':id/read')
  markRead(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.markRead(user, id);
  }
}
