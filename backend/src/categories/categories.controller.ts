import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards, ForbiddenException } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { CategoriesService } from './categories.service';
@Controller('categories')
@UseGuards(JwtAuthGuard)
export class CategoriesController {
 constructor(private readonly categoriesService: CategoriesService) {}
 @Get() list(){ return this.categoriesService.list(); }
 @Post() create(@CurrentUser() user:RequestUser,@Body() dto:{name:string;slug?:string;parentId?:string;attributeTemplates?:unknown[]}) {
  if(!user.isSuperAdmin) throw new ForbiddenException('Seul le superadministrateur peut gérer les catégories globales.');
  return this.categoriesService.create(dto as any);
 }
 @Patch(':id') update(@CurrentUser() user:RequestUser,@Param('id',ParseUUIDPipe) id:string,@Body() dto:{name?:string;slug?:string;parentId?:string|null;attributeTemplates?:unknown[]}) {
  if(!user.isSuperAdmin) throw new ForbiddenException('Seul le superadministrateur peut gérer les catégories globales.');
  return this.categoriesService.update(id,dto as any);
 }
 @Delete(':id') remove(@CurrentUser() user:RequestUser,@Param('id',ParseUUIDPipe) id:string) {
  if(!user.isSuperAdmin) throw new ForbiddenException('Seul le superadministrateur peut gérer les catégories globales.');
  return this.categoriesService.remove(id);
 }
 @Post('proposals') propose(@CurrentUser() user:RequestUser,@Body() dto:{shopId:string;name:string;description?:string}) { return this.categoriesService.propose(user,dto); }
 @Get('proposals') listProposals(@CurrentUser() user:RequestUser) { return this.categoriesService.listProposals(user); }
 @Patch('proposals/:id') review(@CurrentUser() user:RequestUser,@Param('id',ParseUUIDPipe) id:string,@Body() dto:{decision:'APPROVED'|'REJECTED';reviewNote?:string}) {
  if(!user.isSuperAdmin) throw new ForbiddenException('Seul le superadministrateur peut valider les propositions.');
  return this.categoriesService.reviewProposal(user,id,dto);
 }
}