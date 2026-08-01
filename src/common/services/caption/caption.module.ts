import { Module } from '@nestjs/common'
import { CaptionService } from './caption.service'

@Module({
  providers: [CaptionService],
  exports: [CaptionService],
})
export class CaptionModule {}
