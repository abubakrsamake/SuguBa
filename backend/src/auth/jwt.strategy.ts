import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { getJwtSecret } from './jwt.config';
import { resolvePermissions } from '../lib/permissions';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService, private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(configService),
    });
  }

  async validate(payload: { sub: string; sid?: string }) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true, phone: true, role: true, status: true, isSuperAdmin: true,
        accessRole: { select: { permissions: { select: { permissionCode: true } } } },
        permissionOverrides: { select: { permissionCode: true, allowed: true } },
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Compte introuvable ou inactif.');
    }

    let sessionId: string | undefined;
    if (user.role === 'ADMIN') {
      if (!payload.sid) throw new UnauthorizedException('Session administrateur invalide. Veuillez vous reconnecter.');
      const session = await this.prisma.adminSession.findFirst({ where: { id: payload.sid, userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } });
      if (!session) throw new UnauthorizedException('Session administrateur révoquée ou expirée.');
      sessionId = session.id;
    }

    return {
      id: user.id,
      ...(sessionId ? { sessionId } : {}),
      phone: user.phone,
      role: user.role,
      status: user.status,
      isSuperAdmin: user.isSuperAdmin,
      permissions: resolvePermissions(
        user.accessRole.permissions.map((permission) => permission.permissionCode),
        user.permissionOverrides,
        user.isSuperAdmin,
      ),
    };
  }
}
