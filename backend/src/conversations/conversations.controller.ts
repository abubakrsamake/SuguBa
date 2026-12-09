import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestUser } from '../common/types/request-user.type';
import { conversationCreateSchema, messageCreateSchema, paginationSchema } from '../common/validation/schemas';
import { ConversationsService } from './conversations.service';

@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Post()
  open(@CurrentUser() user: RequestUser, @Body(new ZodValidationPipe(conversationCreateSchema)) body: { shopId: string }) {
    return this.conversations.open(user, body.shopId);
  }

  @Get()
  list(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(paginationSchema.extend({ shopId: z.string().uuid().optional() })))
    query: { shopId?: string; page: number; limit: number },
  ) {
    return this.conversations.list(user, query.shopId, query.page, query.limit);
  }

  @Get(':id/messages')
  messages(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(paginationSchema)) query: { page: number; limit: number },
  ) {
    return this.conversations.messages(user, id, query.page, query.limit);
  }

  @Post(':id/messages')
  send(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(messageCreateSchema)) body: { body: string },
  ) {
    return this.conversations.send(user, id, body.body);
  }
}
