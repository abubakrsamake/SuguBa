import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { AdminPaymentsController } from './admin-payments.controller';
import { PaymentWebhookController } from './payment-webhook.controller';
import { PaymentsService } from './payments.service';
import { PAYMENT_ADAPTERS } from './payment-provider.port';

@Module({
  controllers: [PaymentsController, AdminPaymentsController, PaymentWebhookController],
  providers: [
    PaymentsService,
    // Register only the Orange Money and Moov adapters for the initial Mali rollout,
    // after implementing their provider-specific contracts. Wave is deferred.
    { provide: PAYMENT_ADAPTERS, useValue: [] },
  ],
  exports: [PaymentsService, PAYMENT_ADAPTERS],
})
export class PaymentsModule {}
