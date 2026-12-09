import { IsOptional, IsString, IsInt, Min, IsBoolean } from 'class-validator';

export class CatalogQueryDto {
  @IsOptional() @IsString()
  q?: string;

  @IsOptional() @IsString()
  categoryId?: string;

  @IsOptional() @IsString()
  shopId?: string;

  @IsOptional() @IsString()
  neighborhood?: string;

  @IsOptional() @IsInt() @Min(1)
  page?: number = 1;

  @IsOptional() @IsInt() @Min(1)
  pageSize?: number = 20;

  @IsOptional() @IsBoolean()
  inStockOnly?: boolean = false;
}
