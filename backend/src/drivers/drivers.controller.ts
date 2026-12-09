import {
  Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards,
} from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { DriversService } from './drivers.service';

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.nativeEnum(UserStatus).optional(),
});
const availabilitySchema = z.object({ available: z.boolean() });
const locationSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

@Controller('drivers')
@UseGuards(JwtAuthGuard)
export class DriversController {
  constructor(private readonly driversService: DriversService) {}

  @Get()
  list(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(listSchema)) query: z.infer<typeof listSchema>,
  ) {
    return this.driversService.list(user, query);
  }

  @Get(':id')
  findOne(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.driversService.findOne(user, id);
  }

  @Patch(':id/status')
  setAdminStatus(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      status: z.enum(['ACTIVE', 'SUSPENDED']),
      reason: z.string().trim().min(5).max(500),
    }))) body: { status: UserStatus.ACTIVE | UserStatus.SUSPENDED; reason: string },
  ) {
    return this.driversService.setAdminStatus(user, id, body.status, body.reason);
  }

  @Patch(':id/availability')
  setAdminAvailability(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.object({
      available: z.boolean(),
      reason: z.string().trim().min(5).max(500),
    }))) body: { available: boolean; reason: string },
  ) {
    return this.driversService.setAdminAvailability(user, id, body.available, body.reason);
  }

  @Patch('me/availability')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  setAvailability(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(availabilitySchema)) body: z.infer<typeof availabilitySchema>,
  ) {
    return this.driversService.setAvailability(user, body.available);
  }

  @Patch('me/location')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  updateLocation(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(locationSchema)) body: z.infer<typeof locationSchema>,
  ) {
    return this.driversService.updateLocation(user, body.latitude, body.longitude);
  }
}
