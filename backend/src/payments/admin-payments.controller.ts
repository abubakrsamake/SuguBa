import {
  BadRequestException, Controller, ForbiddenException, Get, Param,
  ParseUUIDPipe, Query, UseGuards,
} from '@nestjs/common';
import { PaymentProvider, PaymentTransactionStatus, Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { PaymentsService } from './payments.service';

@Controller('admin/payments')
@UseGuards(JwtAuthGuard)
export class AdminPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  private assertAdmin(user: RequestUser) {
    if (user.role !== Role.ADMIN) {
      throw new ForbiddenException('Accès réservé aux administrateurs.');
    }
  }

  @Get('dashboard')
  async dashboard(@CurrentUser() user: RequestUser, @Query('days') days?: string) {
    this.assertAdmin(user);
    const parsed = days === undefined ? 30 : Number(days);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
      throw new BadRequestException('La période doit être comprise entre 1 et 365 jours.');
    }
    return this.payments.getAdminDashboard(parsed);
  }

  @Get()
  async list(@CurrentUser() user: RequestUser, @Query() query: Record<string, string | undefined>) {
    this.assertAdmin(user);
    const page = query.page === undefined ? 1 : Number(query.page);
    const limit = query.limit === undefined ? 20 : Number(query.limit);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('Pagination invalide.');
    }
    if (query.status && !Object.values(PaymentTransactionStatus).includes(query.status as PaymentTransactionStatus)) {
      throw new BadRequestException('Statut de paiement invalide.');
    }
    if (query.provider && !Object.values(PaymentProvider).includes(query.provider as PaymentProvider)) {
      throw new BadRequestException('Opérateur de paiement invalide.');
    }
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      throw new BadRequestException('Période de dates invalide.');
    }
    if (from && to && from > to) throw new BadRequestException('La date de début doit précéder la date de fin.');
    return this.payments.listAdminTransactions({
      page, limit,
      status: query.status as PaymentTransactionStatus | undefined,
      provider: query.provider as PaymentProvider | undefined,
      from, to, search: query.search?.trim().slice(0, 100) || undefined,
    });
  }

  @Get(':id')
  async detail(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    this.assertAdmin(user);
    return this.payments.getAdminTransaction(id);
  }
}
