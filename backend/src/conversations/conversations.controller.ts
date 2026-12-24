import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UploadedFile, UseGuards, UseInterceptors, StreamableFile, NotFoundException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { mkdirSync, existsSync, createReadStream, readFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import { z } from 'zod';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestUser } from '../common/types/request-user.type';
import { conversationCreateSchema, messageCreateSchema, paginationSchema } from '../common/validation/schemas';
import { ConversationsService } from './conversations.service';


interface UploadedMessageFile { path: string; originalname: string; filename: string; mimetype: string; size: number; }

function validateMessageImage(file: UploadedMessageFile) {
  const bytes = readFileSync(file.path);
  const jpeg = file.mimetype === 'image/jpeg' && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = file.mimetype === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = file.mimetype === 'image/webp' && bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  const mime = file.mimetype.split(';')[0].trim().toLowerCase();
  const audio = mime === 'audio/webm' && bytes.length > 4 && bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
    || mime === 'audio/ogg' && bytes.length > 4 && bytes.subarray(0, 4).toString('ascii') === 'OggS'
    || mime === 'audio/mp4' && bytes.length > 12 && bytes.subarray(4, 8).toString('ascii') === 'ftyp';
  if (!jpeg && !png && !webp && !audio) {
    unlinkSync(file.path);
    throw new BadRequestException('Fichier invalide. Formats acceptés : JPG, PNG, WebP et audio WebM/Ogg/MP4.');
  }
}

@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}



  @Get('attachments/:attachmentId/file')
  async downloadAttachment(@CurrentUser() user: RequestUser, @Param('attachmentId', ParseUUIDPipe) attachmentId: string) {
    const attachment = await this.conversations.getAttachmentFile(user, attachmentId);
    const filePath = join(process.cwd(), 'private-uploads', 'message-attachments', attachment.storageKey);
    if (!existsSync(filePath)) throw new NotFoundException('Fichier indisponible.');
    return new StreamableFile(createReadStream(filePath), {
      type: attachment.mimeType,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
    });
  }

  @Post(':conversationId/messages/:messageId/attachments')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: (_req, _file, callback) => {
        const directory = join(process.cwd(), 'private-uploads', 'message-attachments');
        if (!existsSync(directory)) mkdirSync(directory, { recursive: true });
        callback(null, directory);
      },
      filename: (_req, _file, callback) => callback(null, randomUUID()),
    }),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4'];
      const mime = file.mimetype.split(';')[0].trim().toLowerCase();
      callback(allowed.includes(mime) ? null : new BadRequestException('Formats acceptés : JPG, PNG, WebP et audio WebM/Ogg/MP4.'), allowed.includes(mime));
    },
  }))
  async attachShopMessage(
    @CurrentUser() user: RequestUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @UploadedFile() file: UploadedMessageFile,
  ) {
    if (!file) throw new BadRequestException('Sélectionnez un fichier.');
    validateMessageImage(file);
    try {
      const attachment = await this.conversations.attachShopMessage(user, conversationId, messageId, {
        originalName: file.originalname.slice(0, 255), storageKey: file.filename, mimeType: file.mimetype, size: file.size,
      });
      return { ...attachment, url: `/api/v1/conversations/attachments/${attachment.id}/file` };
    } catch (error) {
      if (existsSync(file.path)) unlinkSync(file.path);
      throw error;
    }
  }

  @Post('orders/:orderId/messages/:messageId/attachments')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: (_req, _file, callback) => {
        const directory = join(process.cwd(), 'private-uploads', 'message-attachments');
        if (!existsSync(directory)) mkdirSync(directory, { recursive: true });
        callback(null, directory);
      },
      filename: (_req, _file, callback) => callback(null, randomUUID()),
    }),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4'];
      const mime = file.mimetype.split(';')[0].trim().toLowerCase();
      callback(allowed.includes(mime) ? null : new BadRequestException('Formats acceptés : JPG, PNG, WebP et audio WebM/Ogg/MP4.'), allowed.includes(mime));
    },
  }))
  async attachOrderMessage(
    @CurrentUser() user: RequestUser,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @UploadedFile() file: UploadedMessageFile,
  ) {
    if (!file) throw new BadRequestException('Sélectionnez une image.');
    validateMessageImage(file);
    try {
      const attachment = await this.conversations.attachOrderMessage(user, orderId, messageId, {
        originalName: file.originalname.slice(0, 255), storageKey: file.filename, mimeType: file.mimetype, size: file.size,
      });
      return { ...attachment, url: `/api/v1/conversations/attachments/${attachment.id}/file` };
    } catch (error) {
      if (existsSync(file.path)) unlinkSync(file.path);
      throw error;
    }
  }

  @Get('orders')
  orderConversations(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(paginationSchema)) query: { page: number; limit: number },
  ) {
    return this.conversations.listOrderConversations(user, query.page, query.limit);
  }

  @Get('orders/:orderId/messages')
  orderMessages(
    @CurrentUser() user: RequestUser,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Query(new ZodValidationPipe(paginationSchema)) query: { page: number; limit: number },
  ) {
    return this.conversations.orderMessages(user, orderId, query.page, query.limit);
  }

  @Post('orders/:orderId/messages')
  sendOrderMessage(
    @CurrentUser() user: RequestUser,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body(new ZodValidationPipe(messageCreateSchema)) body: { body: string },
  ) {
    return this.conversations.sendOrderMessage(user, orderId, body.body);
  }

  @Post()
  open(@CurrentUser() user: RequestUser, @Body(new ZodValidationPipe(conversationCreateSchema)) body: { shopId: string }) {
    return this.conversations.open(user, body.shopId);
  }

  @Get()
  list(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(paginationSchema.extend({ shopId: z.string().uuid().optional() })))
    query: { shopId?: string; page: number; limit: number },
  ) {
    return this.conversations.list(user, query.shopId, query.page, query.limit);
  }

  @Get(':id/messages')
  messages(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(paginationSchema)) query: { page: number; limit: number },
  ) {
    return this.conversations.messages(user, id, query.page, query.limit);
  }

  @Post(':id/messages')
  send(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(messageCreateSchema)) body: { body: string },
  ) {
    return this.conversations.send(user, id, body.body);
  }
}
