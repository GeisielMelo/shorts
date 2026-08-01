// src/modules/youtube/youtube.module.ts
import { Module } from '@nestjs/common'
import { YoutubeService } from './youtube.service'

@Module({
  providers: [YoutubeService],
  exports: [YoutubeService],
})
export class YoutubeModule {}
