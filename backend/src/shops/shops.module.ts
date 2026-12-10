import { Module } from '@nestjs/common';
import { ShopsController } from './shops.controller';
import { ShopsService } from './shops.service';
import { NotificationDeliveryService } from '../notifications/notification-delivery.service';

@Module({
  controllers: [ShopsController],
  providers: [ShopsService, NotificationDeliveryService],
})
export class ShopsModule {}
