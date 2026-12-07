import { Controller, Post, Body, UseGuards, ConflictException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RequireRoles } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { MerchantOnboardingService } from './merchant-onboarding.service';
import { CreateShopDto } from '../shops/dto/create-shop.dto';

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

    return this.merchantOnboardingService.onboard(user.id, dto);
  }
}
