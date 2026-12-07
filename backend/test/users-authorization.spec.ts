import { ForbiddenException } from '@nestjs/common';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { ROLES_KEY, RolesGuard } from '../src/common/guards/roles.guard';

describe('Users authorization', () => {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue([Role.ADMIN]),
  } as unknown as Reflector;
  const guard = new RolesGuard(reflector);

  function contextWithUser(user: unknown): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as unknown as ExecutionContext;
  }

  it('accepts an authenticated administrator', () => {
    expect(guard.canActivate(contextWithUser({ id: 'admin', role: Role.ADMIN }))).toBe(true);
  });

  it('rejects a non-admin after authentication', () => {
    expect(() =>
      guard.canActivate(contextWithUser({ id: 'client', role: Role.CLIENT })),
    ).toThrow(ForbiddenException);
  });

  it('still rejects requests with no authenticated role', () => {
    expect(() => guard.canActivate(contextWithUser(undefined))).toThrow(
      'Accès refusé : rôle utilisateur manquant.',
    );
  });
});
