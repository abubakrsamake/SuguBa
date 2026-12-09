import { Controller, Headers, Param, Post, RawBodyRequest, Req, ServiceUnavailableException } from '@nestjs/common';
import { Request } from 'express';
import { PaymentProvider } from '@prisma/client';
import { PAYMENT_ADAPTERS, PaymentProviderAdapter } from './payment-provider.port';
import { Inject } from '@nestjs/common';
import { PaymentsService } from './payments.service';

@Controller('webhooks/mobile-money')
export class PaymentWebhookController {
  private readonly adapters: Map<PaymentProvider, PaymentProviderAdapter>;

  constructor(
    @Inject(PAYMENT_ADAPTERS) adapters: PaymentProviderAdapter[],
    private readonly payments: PaymentsService,
  ) {
    this.adapters = new Map(adapters.map((adapter) => [adapter.provider, adapter]));
  }

  @Post(':provider')
  async receive(
    @Param('provider') providerValue: string,
    @Req() request: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    const provider = providerValue.toUpperCase() as PaymentProvider;
    const adapter = this.adapters.get(provider);
    if (!adapter) throw new ServiceUnavailableException('Connecteur Mobile Money non configuré.');
    if (!request.rawBody) throw new ServiceUnavailableException('Le corps HTTP brut est requis pour vérifier la signature.');
    const verified = await adapter.verifyWebhook(request.rawBody, headers);
    return this.payments.settleVerifiedEvent(provider, verified);
  }
}
