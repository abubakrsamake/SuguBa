import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

@Injectable()
export class GoogleIdentityService {
  private readonly client = new OAuth2Client();
  private readonly logger = new Logger(GoogleIdentityService.name);

  constructor(private readonly config: ConfigService) {}

  async verify(idToken: string): Promise<{ subject: string; name: string }> {
    const audiences = (this.config.get<string>('GOOGLE_CLIENT_IDS') ?? '')
      .split(',').map((value) => value.trim()).filter(Boolean);
    if (!audiences.length) {
      throw new ServiceUnavailableException('La connexion Google n’est pas encore configurée.');
    }

    try {
      const ticket = await this.client.verifyIdToken({ idToken, audience: audiences });
      const payload = ticket.getPayload();
      if (!payload?.sub) throw new UnauthorizedException('Compte Google invalide.');
      return { subject: payload.sub, name: payload.name?.trim().slice(0, 100) || 'Client Google' };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      if (error instanceof Error && (error.name === 'GaxiosError' || /ENOTFOUND|ECONN|ETIMEDOUT/.test(error.message))) {
        this.logger.warn('Vérification Google indisponible.');
        throw new ServiceUnavailableException('Vérification Google momentanément indisponible.');
      }
      throw new UnauthorizedException('Connexion Google invalide ou expirée.');
    }
  }
}
