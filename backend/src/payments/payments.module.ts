import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentWebhookController } from './payment-webhook.controller';
import { PaymentsService } from './payments.service';
import { PAYMENT_ADAPTERS } from './payment-provider.port';

@Module({
  controllers: [PaymentsController, PaymentWebhookController],
  providers: [
    PaymentsService,
    // Register real Orange Money, Wave and Moov adapters here after implementing
    // their provider-specific signature, checkout, refund and payout contracts.
    { provide: PAYMENT_ADAPTERS, useValue: [] },
  ],
  exports: [PaymentsService, PAYMENT_ADAPTERS],
})
export class PaymentsModule {}
