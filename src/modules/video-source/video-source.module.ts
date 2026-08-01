import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { MulterModule } from '@nestjs/platform-express'
import { join } from 'node:path'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { YoutubeModule } from '@common/services/youtube/youtube.module'
import { FfprobeModule } from '@common/services/ffprobe/ffprobe.module'
import type { TConfigSchema } from '@config/config.schema'
import { VideoSourceController } from './video-source.controller'
import { VideoSourceService } from './video-source.service'

@Module({
  imports: [
    PrismaClientModule,
    YoutubeModule,
    FfprobeModule,
    // Uploads land in TEMP_DIR/uploads first (multer creates the directory);
    // the service probes them there and moves valid videos into
    // TEMP_DIR/sources next to the yt-dlp downloads.
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<TConfigSchema, true>) => ({
        dest: join(config.getOrThrow<string>('TEMP_DIR'), 'uploads'),
        limits: { fileSize: 4 * 1024 ** 3 },
      }),
    }),
  ],
  controllers: [VideoSourceController],
  providers: [VideoSourceService],
  exports: [VideoSourceService],
})
export class VideoSourceModule {}
