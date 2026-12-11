import { Module } from '@nestjs/common';
import { FinanceClosingController } from './finance-closing.controller';
import { FinanceClosingService } from './finance-closing.service';
@Module({ controllers: [FinanceClosingController], providers: [FinanceClosingService] })
export class FinanceClosingModule {}
