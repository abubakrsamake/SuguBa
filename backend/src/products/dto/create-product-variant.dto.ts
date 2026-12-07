import { IsString, IsOptional, IsInt, Min, IsNumber, MaxLength } from 'class-validator';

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
}
