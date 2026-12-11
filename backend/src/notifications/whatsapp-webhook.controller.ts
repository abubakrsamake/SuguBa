import {
  Controller,
  Get,
  Post,
  Query,
  Req,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RawBodyRequest } from '@nestjs/common';
import { Request } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';

@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);

  constructor(private readonly config: ConfigService) {}

  @Get()
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') verifyToken: string,
    @Query('hub.challenge') challenge: string,
  ): string {
    const expectedToken = this.config.get<string>('WHATSAPP_VERIFY_TOKEN');

    if (!expectedToken) {
      throw new ServiceUnavailableException('WhatsApp webhook verification is not configured.');
    }

    if (mode !== 'subscribe' || !verifyToken || verifyToken !== expectedToken || !challenge) {
      throw new UnauthorizedException('Invalid WhatsApp webhook verification request.');
    }

    return challenge;
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string,
  ): { received: true } {
    const appSecret = this.config.get<string>('META_APP_SECRET');
    if (!appSecret) {
      throw new ServiceUnavailableException('WhatsApp webhook signature verification is not configured.');
    }

    const rawBody = request.rawBody;
    if (!rawBody) {
      throw new BadRequestException('Raw request body is required to verify the webhook signature.');
    }

    if (!this.isValidSignature(rawBody, signature, appSecret)) {
      throw new UnauthorizedException('Invalid WhatsApp webhook signature.');
    }

    const payload = request.body as { object?: string; entry?: unknown[] };
    if (payload?.object !== 'whatsapp_business_account') {
      throw new BadRequestException('Unsupported webhook object.');
    }

    const entryCount = Array.isArray(payload.entry) ? payload.entry.length : 0;
    this.logger.log(`WhatsApp webhook event received (entries: ${entryCount}).`);

    // Acknowledge verified events. Business processing can be added without
    // coupling webhook delivery to the platform's in-app notification system.
    return { received: true };
  }

  private isValidSignature(rawBody: Buffer, signature: string | undefined, appSecret: string): boolean {
    if (!signature || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;

    const received = Buffer.from(signature.slice('sha256='.length), 'hex');
    const expected = createHmac('sha256', appSecret).update(rawBody).digest();

    return received.length === expected.length && timingSafeEqual(received, expected);
  }
}
