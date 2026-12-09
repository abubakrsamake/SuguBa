import { Body, Controller, ForbiddenException, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsEnum, IsString, MinLength } from 'class-validator';
import { PaymentProvider, Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from './payments.service';

class InitiatePaymentDto {
  @IsEnum(PaymentProvider) provider!: PaymentProvider;
  @IsString() phone!: string;
  @IsString() @MinLength(12) idempotencyKey!: string;
}

@Controller('orders/:orderId/payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService, private readonly prisma: PrismaService) {}

  @Post()
  async initiate(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: InitiatePaymentDto,
    @CurrentUser() _user: RequestUser,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { customerId: true } });
    if (!order) throw new NotFoundException('Commande introuvable.');
    if (order.customerId !== _user.id && _user.role !== Role.ADMIN) {
      throw new ForbiddenException('Vous ne pouvez payer que votre propre commande.');
    }
    return this.payments.initiate(orderId, dto.provider, dto.phone, dto.idempotencyKey);
  }
}
