import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SellerType } from '@prisma/client';

export class UpdateShopDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(/^[a-z0-9-]+$/i, {
    message: 'Le slug ne peut contenir que des lettres, chiffres et tirets.',
  })
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @IsOptional()
  @IsEnum(SellerType)
  sellerType?: SellerType;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  region?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  commune?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  neighborhood?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLandmark?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9+()\-\s]+$/, { message: 'Le téléphone de la boutique est invalide.' })
  @MaxLength(30)
  shopPhone?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9+()\-\s]+$/, { message: 'Le WhatsApp est invalide.' })
  @MaxLength(30)
  whatsappPhone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(128)
  email?: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsBoolean()
  isVerified?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  openingHours?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  returnPolicy?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  payoutProvider?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  payoutPhone?: string;
}
