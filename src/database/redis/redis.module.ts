import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { BullModule } from '@nestjs/bullmq'
import IORedis from 'ioredis'

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        connection: new IORedis(configService.getOrThrow<string>('REDIS_URL'), {
          maxRetriesPerRequest: null,
        }),
        prefix: configService.getOrThrow<string>('REDIS_PREFIX'),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
          removeOnFail: false,
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue({ name: 'narrated-queue' }),
  ],
  exports: [BullModule],
})
export class RedisModule {}
