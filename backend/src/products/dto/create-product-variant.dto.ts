import { IsString, IsOptional, IsInt, Min, IsNumber, MaxLength, IsArray, IsEnum } from 'class-validator';
import { BulkPricingMode } from '@prisma/client';

export class CreateProductVariantDto {
  @IsOptional() @IsString() @MaxLength(30)
  size?: string;

  @IsOptional() @IsString() @MaxLength(30)
  color?: string;

  @IsOptional() @IsString() @MaxLength(50)
  sku?: string;

  @IsNumber()
  price!: number;

  @IsInt() @Min(0)
  stockQty!: number;

  @IsOptional() @IsEnum(BulkPricingMode)
  pricingMode?: BulkPricingMode;

  @IsOptional() @IsArray()
  priceTiers?: Array<{ minQuantity: number; price: number }>;
}
