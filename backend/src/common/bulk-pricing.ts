import { BadRequestException } from '@nestjs/common';
import { BulkPricingMode, Prisma } from '@prisma/client';
import { priceTiersSchema } from './validation/schemas';

export type PriceTier = { minQuantity: number; price: number };
type PriceSegment = { quantity: number; unitPrice: Prisma.Decimal };

export function validatePriceTiers(basePrice: Prisma.Decimal, input: unknown): PriceTier[] {
  const tiers = priceTiersSchema.parse(input).sort((a, b) => a.minQuantity - b.minQuantity);
  let previous = basePrice;
  for (const tier of tiers) {
    const price = new Prisma.Decimal(tier.price);
    if (price.greaterThan(previous)) {
      throw new BadRequestException('Les prix de gros ne peuvent pas augmenter avec la quantité.');
    }
    previous = price;
  }
  return tiers;
}

export function calculatePriceSegments(
  basePrice: Prisma.Decimal,
  mode: BulkPricingMode,
  tiers: PriceTier[],
  quantity: number,
): PriceSegment[] {
  const applicable = tiers.filter((tier) => tier.minQuantity <= quantity);
  if (mode === BulkPricingMode.FLAT) {
    return [{ quantity, unitPrice: applicable.length ? new Prisma.Decimal(applicable[applicable.length - 1].price) : basePrice }];
  }

  const segments: PriceSegment[] = [];
  let start = 1;
  let price = basePrice;
  for (const tier of applicable) {
    segments.push({ quantity: tier.minQuantity - start, unitPrice: price });
    start = tier.minQuantity;
    price = new Prisma.Decimal(tier.price);
  }
  segments.push({ quantity: quantity - start + 1, unitPrice: price });
  return segments;
}
