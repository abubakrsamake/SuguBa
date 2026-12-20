import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestUser } from '../common/types/request-user.type';
import { paginationSchema } from '../common/validation/schemas';
import { ReviewsService } from './reviews.service';

const createReviewSchema = z.object({
  orderId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
  productId: z.string().uuid().optional(),
});

const visibilitySchema = z.object({
  isVisible: z.boolean(),
});

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createReviewSchema)) body: z.infer<typeof createReviewSchema>,
  ) {
    return this.reviews.create(user.id, body);
  }

  @Get('shop/:shopId')
  listByShop(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Query(new ZodValidationPipe(paginationSchema)) query: { page: number; limit: number },
  ) {
    return this.reviews.listByShop(shopId, query.page, query.limit);
  }

  @Get('product/:productId')
  listByProduct(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query(new ZodValidationPipe(paginationSchema)) query: { page: number; limit: number },
  ) {
    return this.reviews.listByProduct(productId, query.page, query.limit);
  }

  @Patch(':id/visibility')
  @UseGuards(JwtAuthGuard)
  setVisibility(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(visibilitySchema)) body: z.infer<typeof visibilitySchema>,
  ) {
    return this.reviews.setVisibility(id, body.isVisible);
  }
}
