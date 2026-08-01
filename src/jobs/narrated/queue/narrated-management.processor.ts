import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common'
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq'
import type { Job, Queue } from 'bullmq'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { AudioStep } from '../sagas/steps/audio.step'
import { BackgroundStep } from '../sagas/steps/background.step'
import { AspectStep } from '../sagas/steps/aspect.step'
import { MountStep } from '../sagas/steps/mount.step'
import { SubtitlesStep } from '../sagas/steps/subtitles.step'

@Injectable()
@Processor('narrated-queue', { concurrency: 1 })
export class NarratedManagementProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(NarratedManagementProcessor.name)

  constructor(
    private readonly prisma: PrismaClientService,
    @InjectQueue('narrated-queue') private readonly queue: Queue,
    private readonly audioStep: AudioStep,
    private readonly backgroundStep: BackgroundStep,
    private readonly aspectStep: AspectStep,
    private readonly mountStep: MountStep,
    private readonly subtitlesStep: SubtitlesStep,
  ) {
    super()
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.recoverInterruptedJobs()
    await this.recoverOrphanedPendingJobs()
  }

  async process(job: Job<{ jobId: string }>): Promise<void> {
    const { jobId } = job.data
    this.logger.log(`processing job ${jobId}`)

    await this.prisma.video_job.update({
      where: { id: jobId },
      data: {
        status: 'processing',
        current_step: 'audio',
        started_at: new Date(),
        error_message: null,
      },
    })

    try {
      const videoJob = await this.prisma.video_job.findUniqueOrThrow({
        where: { id: jobId },
      })

      const audio = await this.audioStep.run(jobId)
      const bg = await this.backgroundStep.run(jobId, audio.durationSeconds)
      const aspect = await this.aspectStep.run(bg.videoClipId, jobId)
      const mount = await this.mountStep.run(
        jobId,
        aspect.aspectPath,
        audio.audioPath,
      )
      const subs = await this.subtitlesStep.run(
        jobId,
        videoJob.platform,
        mount.mountPath,
        audio.words,
      )

      await this.prisma.$transaction(async (tx) => {
        const generated = await tx.generated_video.create({
          data: {
            platform: videoJob.platform,
            audio_message_id: audio.audioMessageId,
            video_clip_id: bg.videoClipId,
            soundtrack_id: videoJob.soundtrack_id,
            output_path: subs.outputPath,
            duration_seconds: audio.durationSeconds,
          },
        })

        await tx.platform_usage.create({
          data: {
            platform: videoJob.platform,
            generated_video_id: generated.id,
            audio_message_id: audio.audioMessageId,
            video_source_id: bg.videoSourceId,
            video_clip_id: bg.videoClipId,
          },
        })

        await tx.video_job.update({
          where: { id: jobId },
          data: {
            status: 'completed',
            current_step: 'completed',
            completed_at: new Date(),
            generated_video_id: generated.id,
          },
        })
      })

      this.logger.log(`job ${jobId} completed -> ${subs.outputPath}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.logger.error(`job ${jobId} failed: ${message}`)
      await this.prisma.video_job.update({
        where: { id: jobId },
        data: {
          status: 'failed',
          error_message: message,
          completed_at: new Date(),
        },
      })
      throw err
    }
  }

  /**
   * Re-enqueue DB-pending jobs that have no matching BullMQ entry. Waiting
   * entries survive restarts in Redis, so an orphan can only appear when a
   * row was reset to pending without a fresh enqueue (e.g. requeues made
   * before requeue() also re-added the job to the queue).
   */
  private async recoverOrphanedPendingJobs(): Promise<void> {
    const pending = await this.prisma.video_job.findMany({
      where: { status: 'pending' },
      select: { id: true },
    })
    if (pending.length === 0) return

    const queued = await this.queue.getJobs([
      'waiting',
      'delayed',
      'active',
      'prioritized',
    ])
    const queuedIds = new Set(
      queued.map((j) => (j.data as { jobId?: string }).jobId),
    )

    const orphans = pending.filter((p) => !queuedIds.has(p.id))
    for (const orphan of orphans) {
      await this.queue.add('process', { jobId: orphan.id })
    }
    if (orphans.length > 0) {
      this.logger.warn(
        `Re-enqueued ${orphans.length} pending job(s) missing from the queue`,
      )
    }
  }

  private async recoverInterruptedJobs(): Promise<void> {
    const result = await this.prisma.video_job.updateMany({
      where: { status: 'processing' },
      data: {
        status: 'failed',
        error_message: 'interrupted by shutdown',
        completed_at: new Date(),
      },
    })
    if (result.count > 0) {
      this.logger.warn(
        `Marked ${result.count} interrupted job(s) as failed at boot`,
      )
    }
  }
}
