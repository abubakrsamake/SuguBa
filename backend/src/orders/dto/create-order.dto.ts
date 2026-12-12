import { IsString, IsOptional, IsEnum, IsInt, Equals, IsNumber, Min, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { OrderStatus, PaymentMethod } from '@prisma/client';

export class CreateOrderItemDto {
  @IsString()
  variantId!: string;

  @IsInt() @Min(1)
  quantity!: number;

  @IsOptional() @IsNumber() @Min(0)
  expectedUnitPrice?: number;

  @IsOptional() @IsNumber() @Min(0)
  expectedTotalPrice?: number;
}

export class CreateOrderDto {
  @IsOptional() @IsString()
  customerId?: string;

  @IsString()
  shopId!: string;

  @Equals(PaymentMethod.MOBILE_MONEY)
  paymentMethod!: PaymentMethod;

  @IsOptional() @IsString()
  paymentReference?: string;

  @IsOptional() @IsString()
  notes?: string;

  @IsOptional() @IsString()
  promoCode?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}
