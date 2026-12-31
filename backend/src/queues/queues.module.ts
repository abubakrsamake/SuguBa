import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';

export const QUEUE_NAMES = {
  NOTIFICATIONS: 'notifications',
  FINANCE: 'finance',
  REPORTS: 'reports',
  MAINTENANCE: 'maintenance',
} as const;

@Module({
  imports: [
    ConfigModule,
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const port = Number(config.get<string>('REDIS_PORT', '6379'));
        const db = Number(config.get<string>('REDIS_DB', '0'));
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          throw new Error('REDIS_PORT doit être un port TCP valide.');
        }
        if (!Number.isInteger(db) || db < 0) {
          throw new Error('REDIS_DB doit être un entier positif ou nul.');
        }
        return {
          connection: {
            host: config.get<string>('REDIS_HOST', '127.0.0.1'),
            port,
            db,
            password: config.get<string>('REDIS_PASSWORD') || undefined,
            // Required by BullMQ workers so a Redis disconnect does not abort blocking commands.
            maxRetriesPerRequest: null,
          },
        };
      },
    }),
    BullModule.registerQueue(
      { name: QUEUE_NAMES.NOTIFICATIONS },
      { name: QUEUE_NAMES.FINANCE },
      { name: QUEUE_NAMES.REPORTS },
      { name: QUEUE_NAMES.MAINTENANCE },
    ),
  ],
  exports: [BullModule],
})
export class QueuesModule {}
