import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, UploadedFiles, UseGuards, UseInterceptors, StreamableFile } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { mkdir, readFile, unlink } from 'fs/promises';
import { randomUUID } from 'crypto';
import { join } from 'path';
import { ClaimCategory, ClaimPriority, Role } from '@prisma/client';
import { z } from 'zod';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestUser } from '../common/types/request-user.type';
import { ClaimsService } from './claims.service';

const createCustomerClaimSchema = z.object({
  orderId: z.string().uuid().optional(),
  category: z.nativeEnum(ClaimCategory),
  priority: z.nativeEnum(ClaimPriority).optional(),
  subject: z.string().trim().min(4).max(160),
  description: z.string().trim().min(10).max(5000),
  preferredResolution: z.enum(['EXCHANGE', 'REFUND', 'VOUCHER']).optional(),
});


type ClaimUpload = { buffer: Buffer; originalname: string; mimetype: string; size: number };
const allowedMime = ['application/pdf', 'image/jpeg', 'image/png'];
function validSignature(file: ClaimUpload) {
  if (file.mimetype === 'application/pdf') return file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (file.mimetype === 'image/jpeg') return file.buffer.length >= 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
  if (file.mimetype === 'image/png') return file.buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return false;
}
\n@Controller('customer/claims')
@UseGuards(JwtAuthGuard)
export class CustomerClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser) {
    this.assertClient(user);
    return this.claims.list({ page: 1, limit: 50, customerId: user.id });
  }

  @Post()
  create(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createCustomerClaimSchema)) body: z.infer<typeof createCustomerClaimSchema>,
  ) {
    this.assertClient(user);
    return this.claims.create({ ...body, customerId: user.id }, user);
  }


  @Post(':claimId/attachments')
  @UseInterceptors(FilesInterceptor('files', 5, { limits: { fileSize: 5 * 1024 * 1024, files: 5 } }))
  async uploadAttachments(
    @CurrentUser() user: RequestUser,
    @Param('claimId', ParseUUIDPipe) claimId: string,
    @UploadedFiles() files: ClaimUpload[],
  ) {
    this.assertClient(user);
    if (!files?.length) throw new BadRequestException('Sélectionnez au moins une pièce jointe.');
    if (files.some((file) => !allowedMime.includes(file.mimetype) || !validSignature(file))) {
      throw new BadRequestException('Formats acceptés : PDF, JPG et PNG valides.');
    }
    const directory = join(process.cwd(), 'private-claims');
    await mkdir(directory, { recursive: true });
    const stored: Array<{ id: string; storageKey: string; originalName: string; mimeType: string; size: number }> = [];
    try {
      for (const file of files) {
        const extension = file.mimetype === 'application/pdf' ? '.pdf' : file.mimetype === 'image/jpeg' ? '.jpg' : '.png';
        const storageKey = randomUUID() + extension;
        const id = randomUUID();
        const { writeFile } = await import('fs/promises');
        await writeFile(join(directory, storageKey), file.buffer, { flag: 'wx' });
        stored.push({ id, storageKey, originalName: file.originalname.replace(/[\\r\\n]/g, '').slice(0, 255), mimeType: file.mimetype, size: file.size });
      }
      return await this.claims.addCustomerAttachments(claimId, user.id, stored);
    } catch (error) {
      await Promise.all(stored.map((file) => unlink(join(directory, file.storageKey)).catch(() => undefined)));
      throw error;
    }
  }

  @Get(':claimId/attachments/:attachmentId')
  async downloadAttachment(
    @CurrentUser() user: RequestUser,
    @Param('claimId', ParseUUIDPipe) claimId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    this.assertClient(user);
    const attachment = await this.claims.getCustomerAttachment(claimId, attachmentId, user.id);
    const file = await readFile(join(process.cwd(), 'private-claims', attachment.storageKey));
    return new StreamableFile(file, {
      type: attachment.mimeType,
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
    });
  }

  private assertClient(user: RequestUser) {
    if (user.role !== Role.CLIENT) throw new ForbiddenException('Cette fonctionnalité est réservée aux comptes clients.');
  }
}
