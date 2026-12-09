import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  ForbiddenException,
  ParseUUIDPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RequireRoles } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { ShopsService } from './shops.service';
import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { createShopSchema, updateShopSchema, shopListQuerySchema, paginationSchema } from '../common/validation/schemas';
import { createShopMemberSchema, updateShopMemberSchema } from '../common/validation/schemas';
import { CreateShopMemberDto, UpdateShopMemberDto } from './dto/shop-member.dto';
import { hasPermission, PERMISSIONS } from '../lib/permissions';

@Controller('shops')
@UseGuards(JwtAuthGuard)
export class ShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get('me')
  @RequireRoles(Role.MERCHANT)
  async getMyShop(@CurrentUser() user: RequestUser) {
    return this.shopsService.findByUserId(user.id);
  }

  @Get()
  @RequireRoles(Role.ADMIN, Role.MERCHANT, Role.CLIENT)
  async list(
    @Query(new ZodValidationPipe(shopListQuerySchema)) query: any,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.shopsService.list(query, user);
  }

  @Post()
  @RequireRoles(Role.ADMIN, Role.MERCHANT)
  async create(@CurrentUser() user: RequestUser, @Body(new ZodValidationPipe(createShopSchema)) dto: CreateShopDto) {
    if (!hasPermission(user, PERMISSIONS.shops.add_shop)) throw new ForbiddenException('Permission manquante pour créer une boutique.');
    const ownerId = user.role === Role.ADMIN ? dto.ownerId : user.id;
    if (!ownerId) {
      throw new ForbiddenException('Le propriétaire de la boutique est requis.');
    }
    return this.shopsService.create(ownerId, dto);
  }

  @Get(':shopId/members')
  async listMembers(
    @CurrentUser() user: RequestUser,
    @Param('shopId', ParseUUIDPipe) shopId: string,
  ) {
    return this.shopsService.listMembers(user, shopId);
  }

  @Get(':shopId/stock-alerts')
  stockAlerts(
    @CurrentUser() user: RequestUser,
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Query(new ZodValidationPipe(paginationSchema)) query: { page: number; limit: number },
  ) {
    return this.shopsService.stockAlerts(user, shopId, query.page, query.limit);
  }

  @Get(':shopId/profile')
  managementProfile(@CurrentUser() user: RequestUser, @Param('shopId', ParseUUIDPipe) shopId: string) {
    return this.shopsService.managementProfile(user, shopId);
  }

  @Post(':shopId/members')
  async addMember(
    @CurrentUser() user: RequestUser,
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Body(new ZodValidationPipe(createShopMemberSchema)) dto: CreateShopMemberDto,
  ) {
    return this.shopsService.addMember(user, shopId, dto);
  }

  @Patch(':shopId/members/:memberId')
  async updateMember(
    @CurrentUser() user: RequestUser,
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body(new ZodValidationPipe(updateShopMemberSchema)) dto: UpdateShopMemberDto,
  ) {
    return this.shopsService.updateMember(user, shopId, memberId, dto);
  }

  @Delete(':shopId/members/:memberId')
  async removeMember(
    @CurrentUser() user: RequestUser,
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.shopsService.removeMember(user, shopId, memberId);
  }

  @Get(':id')
  @RequireRoles(Role.ADMIN, Role.MERCHANT, Role.CLIENT)
  async getOne(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.shopsService.findById(user, id);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateShopSchema)) dto: UpdateShopDto,
  ) {
    return this.shopsService.update(user, id, dto);
  }

  @Delete(':id')
  @RequireRoles(Role.ADMIN)
  async remove(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    if (!hasPermission(user, PERMISSIONS.shops.change_shop) || !hasPermission(user, PERMISSIONS.shops.verify_shop)) {
      throw new ForbiddenException('Permissions manquantes pour désactiver une boutique vérifiée.');
    }
    return this.shopsService.deactivate(id);
  }
}
