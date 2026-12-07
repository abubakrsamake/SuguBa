import {
  BadRequestException,
  Controller,
  Post,
  SetMetadata,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ROLES_KEY, RolesGuard } from '../common/guards/roles.guard';

type UploadedImage = {
  mimetype: string;
  originalname: string;
  size: number;
  buffer: Buffer;
};

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

@Controller('uploads')
@SetMetadata(ROLES_KEY, [Role.ADMIN, Role.MERCHANT])
@UseGuards(JwtAuthGuard, RolesGuard)
export class UploadsController {
  constructor(private readonly configService: ConfigService) {}

  @Post('images')
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      limits: { fileSize: 5 * 1024 * 1024, files: 10 },
    }),
  )
  async uploadImages(@UploadedFiles() files: UploadedImage[]) {
    if (!files?.length) throw new BadRequestException('Aucune image reçue.');
    const invalid = files.find(
      (file) =>
        !MIME_EXTENSIONS[file.mimetype] ||
        !this.hasValidSignature(file.mimetype, file.buffer),
    );
    if (invalid) {
      throw new BadRequestException('Image invalide. Formats acceptés: JPG, PNG et WebP.');
    }

    const directory = join(process.cwd(), 'uploads');
    await mkdir(directory, { recursive: true });
    const publicBaseUrl = this.configService.get<string>(
      'PUBLIC_API_URL',
      'http://localhost:3000',
    );

    return Promise.all(
      files.map(async (file) => {
        const filename = `${randomUUID()}${MIME_EXTENSIONS[file.mimetype]}`;
        await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
        return {
          url: `${publicBaseUrl.replace(/\/$/, '')}/uploads/${filename}`,
          originalName: file.originalname,
        };
      }),
    );
  }

  private hasValidSignature(mimetype: string, buffer: Buffer) {
    if (mimetype === 'image/jpeg') {
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimetype === 'image/png') {
      const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      return buffer.subarray(0, signature.length).equals(signature);
    }
    if (mimetype === 'image/webp') {
      return buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP';
    }
    return false;
  }
}
