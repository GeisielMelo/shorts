import { Module } from '@nestjs/common'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { TtsModule } from '@common/services/tts/tts.module'
import { SettingsModule } from '@modules/settings/settings.module'
import { VoiceController } from './voice.controller'
import { VoiceService } from './voice.service'

@Module({
  imports: [PrismaClientModule, TtsModule, SettingsModule],
  controllers: [VoiceController],
  providers: [VoiceService],
  exports: [VoiceService],
})
export class VoiceModule {}
