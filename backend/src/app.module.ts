import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { ShopsModule } from './shops/shops.module';
import { ProductsModule } from './products/products.module';
import { CatalogModule } from './catalog/catalog.module';
import { OrdersModule } from './orders/orders.module';
import { MerchantOnboardingModule } from './merchant-onboarding/merchant-onboarding.module';
import { UsersModule } from './users/users.module';
import { RolesGuard } from './common/guards/roles.guard';
import { CategoriesModule } from './categories/categories.module';
import { UploadsModule } from './uploads/uploads.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    ShopsModule,
    ProductsModule,
    CatalogModule,
    OrdersModule,
    MerchantOnboardingModule,
    UsersModule,
    CategoriesModule,
    UploadsModule,
  ],
  controllers: [],
  providers: [RolesGuard],
})
export class AppModule {}
