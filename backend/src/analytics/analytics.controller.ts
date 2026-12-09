import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestUser } from '../common/types/request-user.type';
import { dashboardQuerySchema } from '../common/validation/schemas';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('admin')
  admin(@CurrentUser() user: RequestUser, @Query(new ZodValidationPipe(dashboardQuerySchema)) query: { days: number }) {
    return this.analytics.admin(user, query.days);
  }

  @Get('shops/:shopId')
  shop(
    @CurrentUser() user: RequestUser,
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Query(new ZodValidationPipe(dashboardQuerySchema)) query: { days: number },
  ) {
    return this.analytics.shop(user, shopId, query.days);
  }
}
