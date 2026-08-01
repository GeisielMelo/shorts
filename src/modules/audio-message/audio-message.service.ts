import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { unlink } from 'node:fs/promises'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { PaginatedResponse } from '@common/dto/paginated-response.dto'
import { buildPagination, paginationToSkipTake } from '@common/utils/pagination'
import { audio_message, Prisma } from '@database/prisma/generated/client'
import { SocialNetworkService } from '@modules/social-network/social-network.service'
import { CreateAudioMessageDto } from './dto/create-audio-message.dto'
import { UpdateAudioMessageDto } from './dto/update-audio-message.dto'
import { ListAudioMessageDto } from './dto/list-audio-message.dto'

export interface AudioMessageListItem extends audio_message {
  completed_jobs_count: number
  failed_jobs_count: number
  used_platforms: string[]
  total_platforms: number
  exhausted: boolean
}

@Injectable()
export class AudioMessageService {
  constructor(
    private readonly prisma: PrismaClientService,
    private readonly networks: SocialNetworkService,
  ) {}

  async create(dto: CreateAudioMessageDto): Promise<audio_message> {
    try {
      return await this.prisma.audio_message.create({
        data: { label: dto.label, value: dto.value, gender: dto.gender },
      })
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'audio_message with this value already exists',
        )
      }
      throw err
    }
  }

  async findAll(
    query: ListAudioMessageDto,
  ): Promise<PaginatedResponse<AudioMessageListItem>> {
    const { skip, take } = paginationToSkipTake(query.page, query.page_size)
    const where: Prisma.audio_messageWhereInput = {}
    if (query.q && query.q.length > 0) {
      where.OR = [
        { label: { contains: query.q } },
        { value: { contains: query.q } },
      ]
    }

    const [rows, total] = await Promise.all([
      this.prisma.audio_message.findMany({
        skip,
        take,
        where,
        orderBy: { created_at: 'desc' },
        include: {
          video_jobs: {
            select: { status: true },
          },
          platform_usages: {
            select: { platform: true },
          },
        },
      }),
      this.prisma.audio_message.count({ where }),
    ])

    // Exhaustion is measured against the currently enabled platforms only, so
    // disabling or adding a platform changes what counts as "done everywhere".
    const enabledPlatforms = this.networks.enabledSlugs()

    const items: AudioMessageListItem[] = rows.map((row) => {
      const { video_jobs, platform_usages, ...rest } = row
      let completed = 0
      let failed = 0
      for (const job of video_jobs) {
        if (job.status === 'completed') completed++
        else if (job.status === 'failed') failed++
      }
      const used_platforms = enabledPlatforms.filter((p) =>
        platform_usages.some((u) => u.platform === p),
      )
      const exhausted =
        enabledPlatforms.length > 0 &&
        enabledPlatforms.every((p) => used_platforms.includes(p))
      return {
        ...rest,
        completed_jobs_count: completed,
        failed_jobs_count: failed,
        used_platforms,
        total_platforms: enabledPlatforms.length,
        exhausted,
      }
    })

    return buildPagination(items, total, query.page, query.page_size)
  }

  async findOne(id: string): Promise<audio_message> {
    const item = await this.prisma.audio_message.findUnique({ where: { id } })
    if (!item) throw new NotFoundException(`audio_message ${id} not found`)
    return item
  }

  async update(id: string, dto: UpdateAudioMessageDto): Promise<audio_message> {
    await this.findOne(id)
    return this.prisma.audio_message.update({
      where: { id },
      data: { label: dto.label, value: dto.value, gender: dto.gender },
    })
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id)
    // Deleting the message cascades to its video_jobs, generated_videos and
    // platform_usages; the rendered MP4s must be unlinked by hand since the
    // database only stores their paths.
    const videos = await this.prisma.generated_video.findMany({
      where: { audio_message_id: id },
      select: { output_path: true },
    })
    await this.prisma.audio_message.delete({ where: { id } })
    for (const video of videos) {
      await unlink(video.output_path).catch(() => {
        // Best-effort cleanup: a missing or locked file must not fail the
        // request once the database rows are already gone.
      })
    }
  }
}
