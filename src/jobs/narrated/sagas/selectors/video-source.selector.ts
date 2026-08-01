import { Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaClientService } from '@database/prisma/prisma.service'
import type { TConfigSchema } from '@config/config.schema'
import type {
  video_clip,
  video_source,
} from '@database/prisma/generated/client'

export interface ReservedClip {
  source: video_source
  clip: video_clip
}

@Injectable()
export class VideoSourceSelector {
  constructor(
    private readonly prisma: PrismaClientService,
    private readonly config: ConfigService<TConfigSchema, true>,
  ) {}

  /**
   * Pick a non-exhausted source with enough remaining footage for
   * (durationNeeded + CLIP_PADDING_SECONDS), reserve the next interval
   * by creating a video_clip and advancing video_source.next_offset_seconds,
   * then mark the source exhausted if the leftover is below MIN_CLIP_SECONDS.
   * All in a single transaction. SQLite serializes writers at the database
   * level (and the saga processor runs at concurrency 1), so the enclosing
   * transaction is enough to stop concurrent runners from overlapping.
   */
  async reserveClip(durationNeededSeconds: number): Promise<ReservedClip> {
    const padding = this.config.getOrThrow<number>('CLIP_PADDING_SECONDS')
    const minLeftover = this.config.getOrThrow<number>('MIN_CLIP_SECONDS')
    const required = durationNeededSeconds + padding

    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM video_source
        WHERE exhausted = 0
          AND quarantined = 0
          AND (total_duration_seconds - next_offset_seconds) >= ${required}
        ORDER BY created_at ASC
        LIMIT 1
      `
      if (rows.length === 0) {
        throw new NotFoundException(
          `no video_source has at least ${required.toFixed(2)}s of footage left`,
        )
      }

      const source = await tx.video_source.findUniqueOrThrow({
        where: { id: rows[0].id },
      })
      const start = source.next_offset_seconds
      const end = start + required
      const newOffset = end
      const leftover = source.total_duration_seconds - newOffset

      const clip = await tx.video_clip.create({
        data: {
          video_source_id: source.id,
          start_seconds: start,
          end_seconds: end,
          duration_seconds: required,
        },
      })

      const updated = await tx.video_source.update({
        where: { id: source.id },
        data: {
          next_offset_seconds: newOffset,
          exhausted: leftover < minLeftover,
        },
      })

      return { source: updated, clip }
    })
  }
}
