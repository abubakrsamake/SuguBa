import { Body, Controller, ForbiddenException, Get, Post, UseGuards } from '@nestjs/common';
import { ClaimCategory, ClaimPriority, Role } from '@prisma/client';
import { z } from 'zod';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestUser } from '../common/types/request-user.type';
import { ClaimsService } from './claims.service';

const createCustomerClaimSchema = z.object({
  orderId: z.string().uuid().optional(),
  category: z.nativeEnum(ClaimCategory),
  priority: z.nativeEnum(ClaimPriority).optional(),
  subject: z.string().trim().min(4).max(160),
  description: z.string().trim().min(10).max(5000),
  preferredResolution: z.enum(['EXCHANGE', 'REFUND', 'VOUCHER']).optional(),
});

@Controller('customer/claims')
@UseGuards(JwtAuthGuard)
export class CustomerClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser) {
    this.assertClient(user);
    return this.claims.list({ page: 1, limit: 50, customerId: user.id });
  }

  @Post()
  create(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createCustomerClaimSchema)) body: z.infer<typeof createCustomerClaimSchema>,
  ) {
    this.assertClient(user);
    return this.claims.create({ ...body, customerId: user.id }, user);
  }

  private assertClient(user: RequestUser) {
    if (user.role !== Role.CLIENT) throw new ForbiddenException('Cette fonctionnalité est réservée aux comptes clients.');
  }
}
