import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { FfmpegService } from '@common/services/ffmpeg/ffmpeg.service'
import type { TConfigSchema } from '@config/config.schema'
import type { MountStepResult } from './step-results'

@Injectable()
export class MountStep {
  private readonly logger = new Logger(MountStep.name)

  constructor(
    private readonly prisma: PrismaClientService,
    private readonly config: ConfigService<TConfigSchema, true>,
    private readonly ffmpeg: FfmpegService,
  ) {}

  async run(
    jobId: string,
    aspectPath: string,
    narrationPath: string,
  ): Promise<MountStepResult> {
    const job = await this.prisma.video_job.findUniqueOrThrow({
      where: { id: jobId },
      include: { soundtrack: true },
    })

    const tempDir = this.config.getOrThrow<string>('TEMP_DIR')
    const mountDir = join(tempDir, 'mount')
    await mkdir(mountDir, { recursive: true })
    const mountPath = join(mountDir, `${jobId}.mp4`)

    const soundtrackPath = job.soundtrack?.audio_path
    const volume = this.config.getOrThrow<number>('SOUNDTRACK_VOLUME')

    this.logger.log(
      `mounting job ${jobId} (video=${aspectPath}, narration=${narrationPath}, soundtrack=${soundtrackPath ?? 'none'})`,
    )
    await this.ffmpeg.mergeAudioVideoWithSoundtrack(
      aspectPath,
      narrationPath,
      soundtrackPath,
      mountPath,
      volume,
    )

    await this.prisma.video_job.update({
      where: { id: jobId },
      data: { current_step: 'subtitles' },
    })

    return { mountPath }
  }
}
