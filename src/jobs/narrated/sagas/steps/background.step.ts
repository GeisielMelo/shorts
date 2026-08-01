import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { access, mkdir } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { YoutubeService } from '@common/services/youtube/youtube.service'
import { FfmpegService } from '@common/services/ffmpeg/ffmpeg.service'
import { FfprobeService } from '@common/services/ffprobe/ffprobe.service'
import type { TConfigSchema } from '@config/config.schema'
import { VideoSourceSelector } from '../selectors/video-source.selector'
import type { BackgroundStepResult } from './step-results'

@Injectable()
export class BackgroundStep {
  private readonly logger = new Logger(BackgroundStep.name)

  constructor(
    private readonly prisma: PrismaClientService,
    private readonly config: ConfigService<TConfigSchema, true>,
    private readonly youtube: YoutubeService,
    private readonly ffmpeg: FfmpegService,
    private readonly ffprobe: FfprobeService,
    private readonly selector: VideoSourceSelector,
  ) {}

  async run(
    jobId: string,
    narrationDurationSeconds: number,
  ): Promise<BackgroundStepResult> {
    const reserved = await this.selector.reserveClip(narrationDurationSeconds)
    const source = reserved.source
    const clip = reserved.clip
    this.logger.log(
      `job ${jobId} reserved clip ${clip.id} from source ${source.id} (start=${clip.start_seconds.toFixed(2)}s duration=${clip.duration_seconds.toFixed(2)}s)`,
    )

    const tempDir = this.config.getOrThrow<string>('TEMP_DIR')

    let sourcePath = source.source_path
    if (
      !source.downloaded ||
      !sourcePath ||
      !(await this.fileExists(sourcePath))
    ) {
      // Imported sources have no YouTube URL to re-download from; if their
      // file is gone the only fix is deleting the source and re-importing.
      if (!source.youtube_url || !source.youtube_id) {
        throw new Error(
          `video_source ${source.id} was imported from a local file but its media is missing at ${source.source_path ?? '(no path)'}; delete the source and import the file again`,
        )
      }
      const sourcesDir = join(tempDir, 'sources')
      await mkdir(sourcesDir, { recursive: true })
      sourcePath = join(sourcesDir, `${source.youtube_id}.mp4`)
      this.logger.log(`downloading ${source.youtube_url} -> ${sourcePath}`)
      await this.youtube.download(source.youtube_url, sourcePath)

      const probe = await this.ffprobe.probe(sourcePath)
      await this.prisma.video_source.update({
        where: { id: source.id },
        data: {
          downloaded: true,
          source_path: sourcePath,
          width: probe.width ?? null,
          height: probe.height ?? null,
        },
      })
    } else {
      this.logger.log(`reusing source ${source.id} already at ${sourcePath}`)
    }

    const clipsDir = join(tempDir, 'clips')
    await mkdir(clipsDir, { recursive: true })
    const clipPath = join(clipsDir, `${clip.id}.mp4`)
    this.logger.log(
      `cutting ${clip.duration_seconds.toFixed(2)}s segment from ${sourcePath} -> ${clipPath}`,
    )
    await this.ffmpeg.cutSegment(
      sourcePath,
      clip.start_seconds,
      clip.duration_seconds,
      clipPath,
    )

    await this.prisma.video_clip.update({
      where: { id: clip.id },
      data: { clip_path: clipPath },
    })
    await this.prisma.video_job.update({
      where: { id: jobId },
      data: { current_step: 'aspect' },
    })

    return {
      videoSourceId: source.id,
      videoClipId: clip.id,
      clipPath,
    }
  }

  private async fileExists(path: string): Promise<boolean> {
    try {
      await access(path, constants.F_OK)
      return true
    } catch {
      return false
    }
  }
}
