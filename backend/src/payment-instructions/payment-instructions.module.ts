import { Module } from '@nestjs/common';
import { PaymentInstructionsController } from './payment-instructions.controller';
import { PaymentInstructionsService } from './payment-instructions.service';

@Module({
  controllers: [PaymentInstructionsController],
  providers: [PaymentInstructionsService],
  exports: [PaymentInstructionsService],
})
export class PaymentInstructionsModule {}
