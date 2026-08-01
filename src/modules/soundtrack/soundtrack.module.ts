import { Module } from '@nestjs/common'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { SoundtrackController } from './soundtrack.controller'
import { SoundtrackService } from './soundtrack.service'

@Module({
  imports: [PrismaClientModule],
  controllers: [SoundtrackController],
  providers: [SoundtrackService],
  exports: [SoundtrackService],
})
export class SoundtrackModule {}
