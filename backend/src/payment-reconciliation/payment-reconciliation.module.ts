import { Module } from '@nestjs/common';
import { PaymentReconciliationController } from './payment-reconciliation.controller';
import { PaymentReconciliationService } from './payment-reconciliation.service';
@Module({controllers:[PaymentReconciliationController],providers:[PaymentReconciliationService]})
export class PaymentReconciliationModule {}
