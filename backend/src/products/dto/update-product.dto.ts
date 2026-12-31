import { IsString, IsOptional, IsInt, Min, MinLength, IsBoolean, MaxLength } from 'class-validator';

export class UpdateProductDto {
  @IsOptional() @IsString() @MaxLength(120)
  categoryId?: string;

  @IsOptional() @IsString() @MaxLength(120)
  shopCategoryId?: string | null;

  @IsOptional() @IsString() @MinLength(2)
  name?: string;

  @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  @IsOptional()
  attributes?: Record<string, string>;

  @IsOptional() @IsInt() @Min(1)
  minOrderQty?: number;

  @IsOptional() @IsBoolean()
  isPublished?: boolean;

  @IsOptional() @IsString() @MinLength(2)
  slug?: string;
}
