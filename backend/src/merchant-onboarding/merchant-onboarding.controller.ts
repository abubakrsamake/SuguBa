import { Controller, Post, Body, UseGuards, ConflictException, ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RequireRoles } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { MerchantOnboardingService } from './merchant-onboarding.service';
import { CreateShopDto } from '../shops/dto/create-shop.dto';
import { hasPermission, PERMISSIONS } from '../lib/permissions';

@Controller('merchants')
@UseGuards(JwtAuthGuard)
export class MerchantOnboardingController {
  constructor(private readonly merchantOnboardingService: MerchantOnboardingService) {}

  @Post('onboarding')
  @RequireRoles(Role.MERCHANT)
  async onboard(@CurrentUser() user: RequestUser, @Body() dto: CreateShopDto) {
    if (user.role !== 'MERCHANT') {
      throw new ConflictException('Seuls les marchands peuvent démarrer l’onboarding.');
    }
    if (!hasPermission(user, PERMISSIONS.shops.add_shop)) throw new ForbiddenException('Permission manquante pour créer une boutique.');

    return this.merchantOnboardingService.onboard(user.id, dto);
  }
}
