/*
  Warnings:

  - Added the required column `neighborhood` to the `shops` table without a default value. This is not possible if the table is not empty.
  - Added the required column `region` to the `shops` table without a default value. This is not possible if the table is not empty.
  - Added the required column `shopPhone` to the `shops` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "SellerType" AS ENUM ('INDIVIDUAL', 'RETAIL_SHOP', 'WHOLESALER', 'MANUFACTURER');

-- AlterTable
ALTER TABLE "shops" ADD COLUMN     "addressLandmark" TEXT,
ADD COLUMN     "bannerUrl" TEXT,
ADD COLUMN     "commune" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "isVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "neighborhood" TEXT NOT NULL,
ADD COLUMN     "openingHours" TEXT,
ADD COLUMN     "payoutPhone" TEXT,
ADD COLUMN     "payoutProvider" TEXT,
ADD COLUMN     "region" TEXT NOT NULL,
ADD COLUMN     "returnPolicy" TEXT,
ADD COLUMN     "sellerType" "SellerType" NOT NULL DEFAULT 'RETAIL_SHOP',
ADD COLUMN     "shopPhone" TEXT NOT NULL,
ADD COLUMN     "whatsappPhone" TEXT;

-- CreateTable
CREATE TABLE "product_images" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_images_productId_position_idx" ON "product_images"("productId", "position");

-- CreateIndex
CREATE INDEX "shops_region_neighborhood_isPublished_idx" ON "shops"("region", "neighborhood", "isPublished");

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
