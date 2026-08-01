import { PrismaClientService } from '@database/prisma/prisma.service'
import { Module } from '@nestjs/common'

@Module({
  providers: [PrismaClientService],
  exports: [PrismaClientService],
})
export class PrismaClientModule {}
