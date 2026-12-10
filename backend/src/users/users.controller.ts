import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  ForbiddenException,
  Patch,
  Post,
  Query,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ROLES_KEY, RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  createUserSchema,
  CreateUserInput,
  updateUserSchema,
  UpdateUserInput,
  userListQuerySchema,
  UserListQueryInput,
} from '../common/validation/schemas';
import { UsersService } from './users.service';
import { z } from 'zod';
import { hasPermission, PERMISSIONS } from '../lib/permissions';

@Controller('users')
@SetMetadata(ROLES_KEY, [Role.ADMIN])
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(userListQuerySchema)) query: UserListQueryInput,
  ) {
    if (!hasPermission(user, PERMISSIONS.users.view_user)) throw new ForbiddenException('Permission manquante pour consulter les utilisateurs.');
    return this.usersService.list(query);
  }

  @Post()
  create(@CurrentUser() user: RequestUser, @Body(new ZodValidationPipe(createUserSchema)) dto: CreateUserInput) {
    return this.usersService.create(dto, user);
  }

  @Get('roles')
  roles(@CurrentUser() user: RequestUser) {
    return this.usersService.listRolePermissions(user);
  }

  @Patch('roles/:role/permissions')
  updateRolePermissions(
    @CurrentUser() user: RequestUser,
    @Param('role') role: Role,
    @Body(new ZodValidationPipe(z.object({ permissions: z.array(z.string().min(1).max(100)).max(100) }))) body: { permissions: string[] },
  ) {
    if (!Object.values(Role).includes(role)) throw new ForbiddenException('Rôle inconnu.');
    return this.usersService.setRolePermissions(role, body.permissions, user);
  }

  @Get('permission-catalog')
  permissionCatalog(@CurrentUser() user: RequestUser) {
    return this.usersService.permissionCatalog(user);
  }

  @Post(':id/permissions')
  setPermissions(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({ permissions: z.array(z.string().min(1).max(100)).max(100) }))) body: { permissions: string[] },
  ) {
    return this.usersService.setPermissions(id, body.permissions, user);
  }

  @Get('admin-sessions')
  adminSessions(@CurrentUser() user: RequestUser) { return this.usersService.adminSessions(user); }

  @Post('admin-sessions/:id/revoke')
  revokeAdminSession(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) { return this.usersService.revokeAdminSession(id, user); }

  @Get('admin-audit')
  adminAuditLogs(@CurrentUser() user: RequestUser) {
    return this.usersService.adminAuditLogs(user);
  }

  @Get(':id/payments')
  customerPayments(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    if (!hasPermission(user, PERMISSIONS.users.view_user)) throw new ForbiddenException('Permission manquante pour consulter les paiements clients.');
    return this.usersService.customerPayments(id);
  }

  @Get(':id/activity')
  customerActivity(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    if (!hasPermission(user, PERMISSIONS.users.view_user)) throw new ForbiddenException('Permission manquante pour consulter l’activité client.');
    return this.usersService.customerActivity(id);
  }

  @Get(':id')
  findOne(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    if (!hasPermission(user, PERMISSIONS.users.view_user)) throw new ForbiddenException('Permission manquante pour consulter les utilisateurs.');
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) dto: UpdateUserInput,
  ) {
    if (dto.status !== undefined && !hasPermission(user, PERMISSIONS.users.manage_user_status)) throw new ForbiddenException('Permission manquante pour modifier le statut.');
    return this.usersService.update(id, dto, user);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    if (!hasPermission(user, PERMISSIONS.users.manage_user_status)) throw new ForbiddenException('Permission manquante pour modifier le statut.');
    return this.usersService.deactivate(id, user);
  }
}
