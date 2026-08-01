// src/modules/tts/tts.module.ts
import { Module } from '@nestjs/common'
import { TtsService } from './tts.service'

@Module({
  providers: [TtsService],
  exports: [TtsService],
})
export class TtsModule {}
