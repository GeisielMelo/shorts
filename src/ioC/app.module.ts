import { AudioMessageModule } from '@modules/audio-message/audio-message.module'
import { VoiceModule } from '@modules/voice/voice.module'
import { VideoSourceModule } from '@modules/video-source/video-source.module'
import { SoundtrackModule } from '@modules/soundtrack/soundtrack.module'
import { VideoJobModule } from '@modules/video-job/video-job.module'
import { DashboardModule } from '@modules/dashboard/dashboard.module'
import { ResultsModule } from '@modules/results/results.module'
import { SocialNetworkModule } from '@modules/social-network/social-network.module'
import { SettingsModule } from '@modules/settings/settings.module'
import { FontModule } from '@modules/font/font.module'
import { NarratedManagementModule } from '@jobs/narrated/narrated-management.module'
import { HealthModule } from '@modules/health/health.module'
import { RedisModule } from '@database/redis/redis.module'
import { ConfigModule } from '@config/config.module'
import { Module } from '@nestjs/common'

@Module({
  imports: [
    ConfigModule,
    RedisModule,
    HealthModule,
    AudioMessageModule,
    VoiceModule,
    VideoSourceModule,
    SoundtrackModule,
    VideoJobModule,
    DashboardModule,
    ResultsModule,
    SocialNetworkModule,
    SettingsModule,
    FontModule,
    NarratedManagementModule,
  ],
})
export class AppModule {}
