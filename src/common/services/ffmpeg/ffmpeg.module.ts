// src/modules/ffmpeg/ffmpeg.module.ts
import { Module } from '@nestjs/common'
import { FfmpegService } from './ffmpeg.service'
import { FfprobeModule } from '../ffprobe/ffprobe.module'

@Module({
  imports: [FfprobeModule],
  providers: [FfmpegService],
  exports: [FfmpegService],
})
export class FfmpegModule {}
