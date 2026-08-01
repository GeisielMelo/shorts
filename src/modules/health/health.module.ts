import { Module } from '@nestjs/common'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { HealthController } from './health.controller'
import { HealthService } from './health.service'

@Module({
  imports: [PrismaClientModule],
  controllers: [HealthController],
  providers: [HealthService],
  exports: [HealthService],
})
export class HealthModule {}
