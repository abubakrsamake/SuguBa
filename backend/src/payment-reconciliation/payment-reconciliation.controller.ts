import { BadRequestException, Controller, ForbiddenException, Get, Param, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PaymentProvider, Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { PaymentReconciliationService } from './payment-reconciliation.service';

@Controller('admin/payment-reconciliation')
@UseGuards(JwtAuthGuard)
export class PaymentReconciliationController {
 constructor(private readonly reconciliation:PaymentReconciliationService){}
 private assertAdmin(user:RequestUser){if(user.role!==Role.ADMIN)throw new ForbiddenException('Accès réservé aux administrateurs.');}
 @Get() list(@CurrentUser() user:RequestUser){this.assertAdmin(user);return this.reconciliation.list();}
 @Get(':id') async detail(@CurrentUser() user:RequestUser,@Param('id') id:string){this.assertAdmin(user);return this.reconciliation.detail(id);}
 @Post('import') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:5*1024*1024,files:1}}))
 async import(@CurrentUser() user:RequestUser,@Query('provider') provider:string,@UploadedFile() file?:{buffer:Buffer;originalname:string;size:number}){
  this.assertAdmin(user);
  if(!Object.values(PaymentProvider).includes(provider as PaymentProvider))throw new BadRequestException('Opérateur invalide.');
  return this.reconciliation.import(provider as PaymentProvider,file as any,user);
 }
}
