import { Module } from '@nestjs/common'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { FontService } from './font.service'

@Module({
  imports: [PrismaClientModule],
  providers: [FontService],
  exports: [FontService],
})
export class FontModule {}
