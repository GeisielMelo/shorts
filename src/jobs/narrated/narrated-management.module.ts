import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { TtsModule } from '@common/services/tts/tts.module'
import { YoutubeModule } from '@common/services/youtube/youtube.module'
import { FfmpegModule } from '@common/services/ffmpeg/ffmpeg.module'
import { FfprobeModule } from '@common/services/ffprobe/ffprobe.module'
import { CaptionModule } from '@common/services/caption/caption.module'
import { FontModule } from '@modules/font/font.module'
import { SettingsModule } from '@modules/settings/settings.module'
import { NarratedManagementProcessor } from './queue/narrated-management.processor'
import { AudioStep } from './sagas/steps/audio.step'
import { BackgroundStep } from './sagas/steps/background.step'
import { AspectStep } from './sagas/steps/aspect.step'
import { MountStep } from './sagas/steps/mount.step'
import { SubtitlesStep } from './sagas/steps/subtitles.step'
import { AudioMessageSelector } from './sagas/selectors/audio-message.selector'
import { VideoSourceSelector } from './sagas/selectors/video-source.selector'

@Module({
  imports: [
    PrismaClientModule,
    TtsModule,
    YoutubeModule,
    FfmpegModule,
    FfprobeModule,
    CaptionModule,
    FontModule,
    SettingsModule,
    BullModule.registerQueue({ name: 'narrated-queue' }),
  ],
  providers: [
    NarratedManagementProcessor,
    AudioStep,
    BackgroundStep,
    AspectStep,
    MountStep,
    SubtitlesStep,
    AudioMessageSelector,
    VideoSourceSelector,
  ],
})
export class NarratedManagementModule {}
