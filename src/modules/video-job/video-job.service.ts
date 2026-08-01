import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { InjectQueue } from '@nestjs/bullmq'
import { Queue } from 'bullmq'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { PaginatedResponse } from '@common/dto/paginated-response.dto'
import { buildPagination, paginationToSkipTake } from '@common/utils/pagination'
import { Prisma, video_job } from '@database/prisma/generated/client'
import { SocialNetworkService } from '@modules/social-network/social-network.service'
import { VoiceService } from '@modules/voice/voice.service'
import { SettingsService } from '@modules/settings/settings.service'
import { TtsService } from '@common/services/tts/tts.service'
import { CreateJobDto } from './dto/create-job.dto'
import { ListJobDto } from './dto/list-job.dto'

const JOB_INCLUDE = {
  audio_message: true,
  soundtrack: true,
  generated_video: true,
} satisfies Prisma.video_jobInclude

export type VideoJobWithRelations = Prisma.video_jobGetPayload<{
  include: typeof JOB_INCLUDE
}>

@Injectable()
export class VideoJobService {
  constructor(
    private readonly prisma: PrismaClientService,
    private readonly networks: SocialNetworkService,
    private readonly voices: VoiceService,
    private readonly settings: SettingsService,
    private readonly tts: TtsService,
    @InjectQueue('narrated-queue') private readonly queue: Queue,
  ) {}

  async createBatch(
    dto: CreateJobDto,
  ): Promise<{ jobIds: string[]; count: number }> {
    const enabled = await this.networks.findEnabled()
    if (enabled.length === 0)
      throw new BadRequestException(
        'no enabled platforms; enable at least one in Settings',
      )

    // Premium on: the voice must come from the catalog on the Voices page.
    // Premium off: it must be an ElevenLabs premade voice (free tier).
    const { use_premium_voices } = await this.settings.get()
    let voice: { label: string; gender: string }
    if (use_premium_voices) {
      const found = await this.voices.findByVoiceId(dto.voice_id)
      if (!found)
        throw new BadRequestException(
          `voice ${dto.voice_id} is not registered in the voice catalog`,
        )
      voice = found
    } else {
      const premade = await this.tts.getPremadeVoices()
      const found = premade.find((v) => v.voice_id === dto.voice_id)
      if (!found)
        throw new BadRequestException(
          `voice ${dto.voice_id} is not an ElevenLabs premade voice; premium voices are disabled in Settings`,
        )
      voice = found
    }

    const jobIds: string[] = []

    await this.prisma.$transaction(async (tx) => {
      const message = await tx.audio_message.findUniqueOrThrow({
        where: { id: dto.audio_message_id },
      })
      if (message.queued)
        throw new ConflictException(
          `audio_message ${dto.audio_message_id} is already queued`,
        )
      if (message.gender !== voice.gender)
        throw new BadRequestException(
          `voice ${voice.label} is ${voice.gender} but the message expects a ${message.gender} voice`,
        )
      await tx.audio_message.update({
        where: { id: message.id },
        data: { queued: true },
      })
      const jobs = await Promise.all(
        enabled.map((n) =>
          tx.video_job.create({
            data: {
              platform: n.slug,
              voice_id: dto.voice_id,
              audio_message_id: message.id,
              soundtrack_id: dto.soundtrack_id,
            },
          }),
        ),
      )
      jobIds.push(...jobs.map((j) => j.id))
    })

    await Promise.all(
      jobIds.map((id) => this.queue.add('process', { jobId: id })),
    )
    return { jobIds, count: jobIds.length }
  }

  async findAll(
    query: ListJobDto,
  ): Promise<PaginatedResponse<VideoJobWithRelations>> {
    const { skip, take } = paginationToSkipTake(query.page, query.page_size)
    const where: Prisma.video_jobWhereInput = {}
    if (query.status) where.status = query.status
    if (query.platform) where.platform = query.platform
    const [items, total] = await Promise.all([
      this.prisma.video_job.findMany({
        skip,
        take,
        where,
        orderBy: { created_at: 'desc' },
        include: JOB_INCLUDE,
      }),
      this.prisma.video_job.count({ where }),
    ])
    return buildPagination(items, total, query.page, query.page_size)
  }

  async findOne(id: string): Promise<VideoJobWithRelations> {
    const item = await this.prisma.video_job.findUnique({
      where: { id },
      include: JOB_INCLUDE,
    })
    if (!item) throw new NotFoundException(`video_job ${id} not found`)
    return item
  }

  async findOneStatus(id: string) {
    const item = await this.prisma.video_job.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        current_step: true,
        started_at: true,
        completed_at: true,
        updated_at: true,
        error_message: true,
      },
    })
    if (!item) throw new NotFoundException(`video_job ${id} not found`)
    return item
  }

  async findActive() {
    const items = await this.prisma.video_job.findMany({
      where: { status: { in: ['pending', 'processing'] } },
      select: {
        id: true,
        platform: true,
        status: true,
        current_step: true,
        created_at: true,
        started_at: true,
        updated_at: true,
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    })
    return { items, total: items.length }
  }

  async requeue(id: string): Promise<video_job> {
    const job = await this.findOne(id)
    if (job.status !== 'failed') {
      throw new BadRequestException(
        `video_job ${id} is in status ${job.status}; only failed jobs can be requeued`,
      )
    }
    const updated = await this.prisma.video_job.update({
      where: { id },
      data: {
        status: 'pending',
        current_step: 'audio',
        error_message: null,
        started_at: null,
        completed_at: null,
        generated_video_id: null,
      },
    })
    // The original queue entry is gone once BullMQ marks it failed, so the
    // job must be enqueued again — resetting the row alone leaves it pending
    // forever.
    await this.queue.add('process', { jobId: id })
    return updated
  }
}
