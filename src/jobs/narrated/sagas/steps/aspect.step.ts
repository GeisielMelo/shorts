import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { access, mkdir } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { FfmpegService } from '@common/services/ffmpeg/ffmpeg.service'
import type { TConfigSchema } from '@config/config.schema'
import type { AspectStepResult } from './step-results'

@Injectable()
export class AspectStep {
  private readonly logger = new Logger(AspectStep.name)

  constructor(
    private readonly prisma: PrismaClientService,
    private readonly config: ConfigService<TConfigSchema, true>,
    private readonly ffmpeg: FfmpegService,
  ) {}

  async run(videoClipId: string, jobId: string): Promise<AspectStepResult> {
    const clip = await this.prisma.video_clip.findUniqueOrThrow({
      where: { id: videoClipId },
    })
    if (!clip.clip_path)
      throw new Error(`video_clip ${videoClipId} has no clip_path`)

    if (clip.aspect_path && (await this.fileExists(clip.aspect_path))) {
      this.logger.log(
        `reusing aspect output ${clip.aspect_path} for clip ${videoClipId}`,
      )
      await this.prisma.video_job.update({
        where: { id: jobId },
        data: { current_step: 'mount' },
      })
      return { aspectPath: clip.aspect_path }
    }

    const tempDir = this.config.getOrThrow<string>('TEMP_DIR')
    const aspectDir = join(tempDir, 'aspect')
    await mkdir(aspectDir, { recursive: true })
    const aspectPath = join(aspectDir, `${clip.id}.mp4`)

    this.logger.log(`converting ${clip.clip_path} to 9x16 -> ${aspectPath}`)
    await this.ffmpeg.convertTo9x16(clip.clip_path, aspectPath)

    await this.prisma.video_clip.update({
      where: { id: clip.id },
      data: { aspect_path: aspectPath },
    })
    await this.prisma.video_job.update({
      where: { id: jobId },
      data: { current_step: 'mount' },
    })

    return { aspectPath }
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
