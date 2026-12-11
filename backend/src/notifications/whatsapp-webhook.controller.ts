import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RawBodyRequest } from '@nestjs/common';
import { Request } from 'express';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

type WhatsAppMessage = {
  id?: string;
  from?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: {
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  image?: { caption?: string };
  document?: { caption?: string };
  video?: { caption?: string };
};

type WhatsAppWebhookPayload = {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      value?: {
        metadata?: { phone_number_id?: string };
        contacts?: Array<{
          wa_id?: string;
          profile?: { name?: string };
        }>;
        messages?: WhatsAppMessage[];
      };
    }>;
  }>;
};

@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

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
  async receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string,
  ): Promise<{ received: true; storedMessages: number }> {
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

    const payload = request.body as WhatsAppWebhookPayload;
    if (payload?.object !== 'whatsapp_business_account') {
      throw new BadRequestException('Unsupported webhook object.');
    }

    const messages = (payload.entry ?? []).flatMap((entry) =>
      (entry.changes ?? []).flatMap((change) => {
        const value = change.value;
        if (!value?.messages?.length) return [];

        return value.messages
          .filter((message): message is WhatsAppMessage & { id: string; from: string } =>
            Boolean(message.id && message.from),
          )
          .map((message) => {
            const contact = value.contacts?.find((item) => item.wa_id === message.from);
            const timestamp = message.timestamp ? Number(message.timestamp) : NaN;
            const providerTimestamp = Number.isFinite(timestamp)
              ? new Date(timestamp * 1000)
              : null;

            return {
              id: randomUUID(),
              waMessageId: message.id,
              fromPhone: message.from,
              profileName: contact?.profile?.name ?? null,
              phoneNumberId: value.metadata?.phone_number_id ?? null,
              messageType: message.type ?? 'unknown',
              textBody: this.extractText(message),
              providerTimestamp:
                providerTimestamp && !Number.isNaN(providerTimestamp.getTime())
                  ? providerTimestamp
                  : null,
              payload: JSON.stringify(message),
            };
          });
      }),
    );

    let storedMessages = 0;
    if (messages.length) {
      const results = await this.prisma.$transaction(
        messages.map((message) =>
          this.prisma.$executeRaw`
            INSERT INTO "whatsapp_inbound_messages" (
              "id", "waMessageId", "fromPhone", "profileName", "phoneNumberId",
              "messageType", "textBody", "providerTimestamp", "payload"
            )
            VALUES (
              ${message.id}, ${message.waMessageId}, ${message.fromPhone},
              ${message.profileName}, ${message.phoneNumberId}, ${message.messageType},
              ${message.textBody}, ${message.providerTimestamp}, ${message.payload}::jsonb
            )
            ON CONFLICT ("waMessageId") DO NOTHING
          `,
        ),
      );
      storedMessages = results.reduce((total, count) => total + count, 0);
    }

    const entryCount = Array.isArray(payload.entry) ? payload.entry.length : 0;
    this.logger.log(
      `WhatsApp webhook received (entries: ${entryCount}, messages: ${messages.length}, newly stored: ${storedMessages}).`,
    );

    return { received: true, storedMessages };
  }

  private extractText(message: WhatsAppMessage): string | null {
    if (message.text?.body) return message.text.body;
    if (message.button?.text) return message.button.text;
    if (message.interactive?.button_reply?.title) return message.interactive.button_reply.title;
    if (message.interactive?.list_reply?.title) return message.interactive.list_reply.title;
    if (message.image?.caption) return message.image.caption;
    if (message.document?.caption) return message.document.caption;
    if (message.video?.caption) return message.video.caption;
    return null;
  }

  private isValidSignature(rawBody: Buffer, signature: string | undefined, appSecret: string): boolean {
    if (!signature || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;

    const received = Buffer.from(signature.slice('sha256='.length), 'hex');
    const expected = createHmac('sha256', appSecret).update(rawBody).digest();

    return received.length === expected.length && timingSafeEqual(received, expected);
  }
}
