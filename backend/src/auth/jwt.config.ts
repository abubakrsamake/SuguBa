import { ConfigService } from '@nestjs/config';

export function getJwtSecret(configService: ConfigService): string {
  const secret = configService.get<string>('JWT_SECRET')?.trim();

  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET doit être configuré avec au moins 32 caractères.');
  }

  return secret;
}
