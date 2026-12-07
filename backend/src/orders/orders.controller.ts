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
  ForbiddenException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RequireRoles } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { createOrderSchema, orderListQuerySchema, updateOrderStatusSchema } from '../common/validation/schemas';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  async list(@CurrentUser() user: RequestUser, @Query(new ZodValidationPipe(orderListQuerySchema)) query: any) {
    return this.ordersService.list(user, query);
  }

  @Post()
  async create(@CurrentUser() user: RequestUser, @Body(new ZodValidationPipe(createOrderSchema)) dto: CreateOrderDto) {
    if (user.role !== 'CLIENT' && user.role !== 'MERCHANT' && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Seuls les clients, marchands ou administrateurs autorisés peuvent commander.');
    }
    if (user.role === Role.ADMIN && !dto.customerId) {
      throw new ForbiddenException('Un client est requis pour créer une commande administrative.');
    }
    return this.ordersService.create(dto.customerId ?? user.id, dto);
  }

  @Get(':id')
  async getOne(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.findOne(user, id);
  }

  @Patch(':id/status')
  async updateStatus(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateOrderStatusSchema)) dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(user, id, dto.status);
  }
}
