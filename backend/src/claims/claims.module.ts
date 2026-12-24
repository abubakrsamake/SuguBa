import { Module } from '@nestjs/common';
import { ClaimsController } from './claims.controller';
import { CustomerClaimsController } from './customer-claims.controller';
import { ClaimsService } from './claims.service';

@Module({
  controllers: [ClaimsController, CustomerClaimsController],
  providers: [ClaimsService],
  exports: [ClaimsService],
})
export class ClaimsModule {}
