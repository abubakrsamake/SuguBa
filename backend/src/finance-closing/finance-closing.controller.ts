import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { FinanceClosingService } from './finance-closing.service';

@Controller('admin/finance/periods')
@UseGuards(JwtAuthGuard)
export class FinanceClosingController {
  constructor(private readonly closing: FinanceClosingService) {}
  private assertAdmin(user: RequestUser) { if (user.role !== Role.ADMIN) throw new ForbiddenException('Accès réservé aux administrateurs.'); }
  @Get() list(@CurrentUser() user: RequestUser) { this.assertAdmin(user); return this.closing.list(); }
  @Post() create(@CurrentUser() user: RequestUser, @Body() body: { month?: string }) { this.assertAdmin(user); if (!body.month) throw new BadRequestException('Le mois est obligatoire.'); return this.closing.create(body.month, user); }
  @Get(':id/checklist') checklist(@CurrentUser() user: RequestUser, @Param('id') id: string) { this.assertAdmin(user); return this.closing.checklist(id); }
  @Get(':id') detail(@CurrentUser() user: RequestUser, @Param('id') id: string) { this.assertAdmin(user); return this.closing.detail(id); }
  @Post(':id/prepare') prepare(@CurrentUser() user: RequestUser, @Param('id') id: string) { this.assertAdmin(user); return this.closing.prepare(id, user); }
  @Post(':id/approve') approve(@CurrentUser() user: RequestUser, @Param('id') id: string) { this.assertAdmin(user); return this.closing.approve(id, user); }
  @Post(':id/lock') lock(@CurrentUser() user: RequestUser, @Param('id') id: string) { this.assertAdmin(user); return this.closing.lock(id, user); }
}
