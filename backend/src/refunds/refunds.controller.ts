import { Body, Controller, ForbiddenException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { RefundsService } from './refunds.service';

class CreateRefundDto {
  @IsInt() @Min(0) productAmount!: number;
  @IsInt() @Min(0) deliveryAmount!: number;
  @IsOptional() @IsString() reason?: string;
  @IsString() @MinLength(12) idempotencyKey!: string;
}

@Controller('admin/orders')
@UseGuards(JwtAuthGuard)
export class RefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @Post(':orderId/refunds')
  async create(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateRefundDto,
    @CurrentUser() user: RequestUser,
  ) {
    if (user.role !== Role.ADMIN && !user.isSuperAdmin) {
      throw new ForbiddenException('Les remboursements sont réservés aux administrateurs.');
    }
    return this.refunds.refund({ ...dto, orderId, requestedById: user.id });
  }
}
