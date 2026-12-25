import {
  Body,
  Controller,
  Delete,
  Get,
  Query,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  StreamableFile,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { mkdirSync, existsSync, createReadStream, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { z } from 'zod';
import { CashCollectionStatus } from '@prisma/client';

interface UploadedDeliveryProofFile { path: string; filename: string; mimetype: string; size: number; }
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestUser } from '../common/types/request-user.type';
import { DeliveryService } from './delivery.service';

@Controller('delivery/orders')
@UseGuards(JwtAuthGuard)
export class DeliveryController {
  constructor(private readonly deliveryService: DeliveryService) {}

  @Get('cash-collections')
  listCashCollections(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(z.object({
      status: z.nativeEnum(CashCollectionStatus).optional(),
      driverId: z.string().uuid().optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      page: z.coerce.number().int().positive().max(100000).default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      search: z.string().trim().min(1).max(120).optional(),
    }).refine((value) => !value.from || !value.to || value.from <= value.to, {
      message: 'La date de début doit précéder la date de fin.',
      path: ['to'],
    }))) filters: {
      status?: CashCollectionStatus;
      driverId?: string;
      from?: Date;
      to?: Date;
      page: number;
      limit: number;
      search?: string;
    },
  ) {
    return this.deliveryService.listCashCollections(user, filters);
  }

  @Get('cash-collections/reconciliation')
  reconcileCashCollections(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(z.object({
      status: z.nativeEnum(CashCollectionStatus).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      page: z.coerce.number().int().positive().max(100000).default(1),
      limit: z.coerce.number().int().positive().max(100).default(50),
    }).refine((value) => !value.from || !value.to || value.from <= value.to, {
      message: 'La date de début doit précéder la date de fin.',
      path: ['to'],
    }))) filters: { status?: CashCollectionStatus; from?: Date; to?: Date; page: number; limit: number },
  ) {
    return this.deliveryService.reconcileCashCollections(user, filters);
  }

  @Get('cash-collections/mine')
  listMyCashCollections(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(z.object({
      page: z.coerce.number().int().positive().max(100000).default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
    }))) filters: { page: number; limit: number },
  ) {
    return this.deliveryService.listMyCashCollections(user, filters.page, filters.limit);
  }

  @Post('cash-collections/:id/review-notes')
  addCashCollectionReviewNote(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      action: z.enum(['ACKNOWLEDGED', 'INVESTIGATION_OPENED', 'RESOLVED']),
      note: z.string().trim().min(5).max(500),
    }))) body: { action: 'ACKNOWLEDGED' | 'INVESTIGATION_OPENED' | 'RESOLVED'; note: string },
  ) {
    return this.deliveryService.addCashCollectionReviewNote(user, id, body.action, body.note);
  }

  @Get('cash-collections/:id')
  getCashCollection(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deliveryService.getCashCollection(user, id);
  }

  @Post(':id/cash-collection/declaration')
  declareCashCollection(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      amount: z.number().int().positive().safe(),
      note: z.string().trim().max(500).optional(),
    }))) body: { amount: number; note?: string },
  ) {
    return this.deliveryService.declareCashCollection(user, id, body.amount, body.note);
  }

  @Post('cash-collections/:id/dispute')
  disputeCashCollection(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      reason: z.string().trim().min(5).max(500),
    }))) body: { reason: string },
  ) {
    return this.deliveryService.disputeCashCollection(user, id, body.reason);
  }

  @Post('cash-collections/:id/adjustments')
  recordCashCollectionAdjustment(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      amount: z.number().int().positive().safe(),
      reason: z.string().trim().min(5).max(500),
      reference: z.string().trim().max(120).optional(),
    }))) body: { amount: number; reason: string; reference?: string },
  ) {
    return this.deliveryService.recordCashCollectionAdjustment(
      user,
      id,
      body.amount,
      body.reason,
      body.reference,
    );
  }

  @Post('cash-collections/:id/verify')
  verifyCashCollection(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deliveryService.verifyCashCollection(user, id);
  }

  @Post('cash-collections/:id/remittance')
  remitCashCollection(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      amount: z.number().int().positive().safe(),
      reference: z.string().trim().max(120).optional(),
    }))) body: { amount: number; reference?: string },
  ) {
    return this.deliveryService.remitCashCollection(user, id, body.amount, body.reference);
  }

  @Post(':id/delivery-authorization')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  authorizeUnattendedDeposit(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      depositAddress: z.string().trim().min(5).max(500),
      depositInstructions: z.string().trim().max(2000).optional(),
      latitude: z.number().finite().min(-90).max(90).optional(),
      longitude: z.number().finite().min(-180).max(180).optional(),
      recipientName: z.string().trim().min(2).max(160).optional(),
      recipientPhone: z.string().trim().min(6).max(32).optional(),
    }).refine((value) =>
      (value.latitude === undefined) === (value.longitude === undefined), {
      message: 'La latitude et la longitude doivent être renseignées ensemble.',
      path: ['longitude'],
    }))) body: {
      depositAddress: string;
      depositInstructions?: string;
      latitude?: number;
      longitude?: number;
      recipientName?: string;
      recipientPhone?: string;
    },
  ) {
    return this.deliveryService.authorizeUnattendedDeposit(user, id, body);
  }

  @Get(':id/delivery-authorization')
  getUnattendedDepositAuthorization(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deliveryService.getUnattendedDepositAuthorization(user, id);
  }

  @Delete(':id/delivery-authorization')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  revokeUnattendedDepositAuthorization(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deliveryService.revokeUnattendedDepositAuthorization(user, id);
  }

  @Get(':id/confirmation')
  getDeliveryConfirmation(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deliveryService.getDeliveryConfirmation(user, id);
  }

  @Post(':id/unattended-proof')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @UseInterceptors(FileInterceptor('photo', {
    storage: diskStorage({
      destination: (_req, _file, callback) => {
        const directory = join(process.cwd(), 'private-uploads', 'delivery-proofs');
        if (!existsSync(directory)) mkdirSync(directory, { recursive: true });
        callback(null, directory);
      },
      filename: (_req, _file, callback) => callback(null, randomUUID()),
    }),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
      const allowed = ['image/jpeg', 'image/png'];
      callback(allowed.includes(file.mimetype) ? null : new BadRequestException('Formats acceptés : JPG et PNG.'), allowed.includes(file.mimetype));
    },
  }))
  async submitUnattendedProof(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedDeliveryProofFile,
    @Body(new ZodValidationPipe(z.object({
      latitude: z.coerce.number().finite().min(-90).max(90),
      longitude: z.coerce.number().finite().min(-180).max(180),
      capturedAt: z.coerce.date(),
      attestation: z.string().trim().min(20).max(2000),
      idempotencyKey: z.string().trim().min(16).max(128),
    }))) body: { latitude: number; longitude: number; capturedAt: Date; attestation: string; idempotencyKey: string },
  ) {
    if (!file) throw new BadRequestException('La photo de remise est obligatoire.');
    const bytes = readFileSync(file.path);
    const validJpeg = file.mimetype === 'image/jpeg' && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const validPng = file.mimetype === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (!validJpeg && !validPng) {
      unlinkSync(file.path);
      throw new BadRequestException('Le contenu du fichier ne correspond pas à une image JPG ou PNG valide.');
    }
    try {
      const result = await this.deliveryService.submitUnattendedDeliveryProof(
        user, id, { filename: file.filename, mimetype: file.mimetype, size: file.size }, body,
      );
      if (result.alreadyProcessed && existsSync(file.path)) unlinkSync(file.path);
      return result;
    } catch (error) {
      if (existsSync(file.path)) unlinkSync(file.path);
      throw error;
    }
  }

  @Get(':id/proofs/:proofId/file')
  async downloadDeliveryProof(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('proofId', ParseUUIDPipe) proofId: string,
  ) {
    const proof = await this.deliveryService.getDeliveryProofFile(user, id, proofId);
    const filePath = join(process.cwd(), 'private-uploads', 'delivery-proofs', proof.storageKey);
    return new StreamableFile(createReadStream(filePath), {
      type: proof.mimeType,
      disposition: 'inline',
    });
  }

  @Post(':id/handover-signature')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  submitHandoverSignature(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      signaturePngBase64: z.string().min(100).max(1_500_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
      capturedAt: z.coerce.date(),
      idempotencyKey: z.string().trim().min(16).max(128),
    }))) body: { signaturePngBase64: string; capturedAt: Date; idempotencyKey: string },
  ) {
    const bytes = Buffer.from(body.signaturePngBase64, 'base64');
    const validPng = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (!validPng) throw new BadRequestException('La signature doit être une image PNG valide.');
    const directory = join(process.cwd(), 'private-uploads', 'delivery-proofs');
    if (!existsSync(directory)) mkdirSync(directory, { recursive: true });
    const filename = randomUUID();
    const filePath = join(directory, filename);
    writeFileSync(filePath, bytes, { flag: 'wx' });
    return this.deliveryService.submitHandoverSignature(
      user, id, { filename, mimetype: 'image/png', size: bytes.length }, body.capturedAt, body.idempotencyKey,
    ).then((result) => {
      if (result.alreadyProcessed && existsSync(filePath)) unlinkSync(filePath);
      return result;
    }).catch((error) => {
      if (existsSync(filePath)) unlinkSync(filePath);
      throw error;
    });
  }

  @Post(':id/customer-confirmation')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  confirmByCustomer(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deliveryService.confirmDeliveryByCustomer(user, id);
  }

  @Post(':id/dispute')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  disputeDelivery(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({ reason: z.string().trim().min(10).max(2000) })))
    body: { reason: string },
  ) {
    return this.deliveryService.disputeDelivery(user, id, body.reason);
  }

  @Post(':id/admin-review')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  reviewDeliveryConfirmation(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      note: z.string().trim().min(5).max(1000),
    }))) body: { decision: 'APPROVE' | 'REJECT'; note: string },
  ) {
    return this.deliveryService.reviewDeliveryConfirmation(user, id, body.decision, body.note);
  }

  @Post(':id/confirmation-close')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  closeDeliveryConfirmation(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({ note: z.string().trim().min(5).max(1000) })))
    body: { note: string },
  ) {
    return this.deliveryService.closeDeliveryConfirmation(user, id, body.note);
  }


}
