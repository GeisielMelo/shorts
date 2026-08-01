import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { SocialNetworkModule } from '@modules/social-network/social-network.module'
import { VoiceModule } from '@modules/voice/voice.module'
import { SettingsModule } from '@modules/settings/settings.module'
import { TtsModule } from '@common/services/tts/tts.module'
import { VideoJobController } from './video-job.controller'
import { VideoJobService } from './video-job.service'

@Module({
  imports: [
    PrismaClientModule,
    SocialNetworkModule,
    VoiceModule,
    SettingsModule,
    TtsModule,
    BullModule.registerQueue({ name: 'narrated-queue' }),
  ],
  controllers: [VideoJobController],
  providers: [VideoJobService],
  exports: [VideoJobService],
})
export class VideoJobModule {}
