import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { randomUUID } from 'node:crypto'
import { mkdir, rename, unlink } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { YoutubeService } from '@common/services/youtube/youtube.service'
import { FfprobeService } from '@common/services/ffprobe/ffprobe.service'
import { PaginatedResponse } from '@common/dto/paginated-response.dto'
import { buildPagination, paginationToSkipTake } from '@common/utils/pagination'
import { Prisma, video_source } from '@database/prisma/generated/client'
import type { TConfigSchema } from '@config/config.schema'
import { CreateVideoSourceDto } from './dto/create-video-source.dto'
import { ImportVideoSourceDto } from './dto/import-video-source.dto'
import { ListVideoSourceDto } from './dto/list-video-source.dto'
import { UpdateVideoSourceDto } from './dto/update-video-source.dto'

export interface VideoSourceListItem extends video_source {
  clips_count: number
  generated_count: number
}

/**
 * Minimal shape of a multer disk-storage upload — only the fields this
 * service touches. Avoids pulling @types/multer into the restricted
 * tsconfig `types` list for a single decorator payload.
 */
export interface UploadedVideoFile {
  /** Absolute path of the temp file multer wrote to TEMP_DIR/uploads. */
  path: string
  /** Client-supplied file name (multer decodes it as latin1). */
  originalname: string
}

/**
 * Multer decodes the incoming filename as latin1, mangling UTF-8 names
 * ("vídeo" becomes "vÃ­deo"). Re-interpret the bytes as UTF-8 and keep the
 * result only when it round-trips without replacement characters.
 */
function decodeOriginalName(name: string): string {
  const decoded = Buffer.from(name, 'latin1').toString('utf8')
  return decoded.includes('�') ? name : decoded
}

@Injectable()
export class VideoSourceService {
  constructor(
    private readonly prisma: PrismaClientService,
    private readonly youtube: YoutubeService,
    private readonly ffprobe: FfprobeService,
    private readonly config: ConfigService<TConfigSchema, true>,
  ) {}

  async create(dto: CreateVideoSourceDto): Promise<video_source> {
    const meta = await this.youtube.getMetadata(dto.youtube_url)

    try {
      return await this.prisma.video_source.create({
        data: {
          youtube_url: meta.url,
          youtube_id: meta.videoId,
          title: meta.title,
          total_duration_seconds: meta.durationSeconds,
        },
      })
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `video_source with youtube_id ${meta.videoId} already exists`,
        )
      }
      throw err
    }
  }

  /**
   * Register an uploaded local file as a ready-to-use source: probe it with
   * ffprobe (the real format gate — browser mimetypes are not trusted), move
   * it from TEMP_DIR/uploads into TEMP_DIR/sources alongside the yt-dlp
   * downloads, and create the row already marked `downloaded`. The multer
   * temp file is always removed on failure.
   */
  async importFromFile(
    file: UploadedVideoFile | undefined,
    dto: ImportVideoSourceDto,
  ): Promise<video_source> {
    if (!file) {
      throw new BadRequestException(
        'missing "file" field — send the video as multipart/form-data',
      )
    }

    try {
      const probe = await this.ffprobe.probe(file.path).catch((err) => {
        const msg = err instanceof Error ? err.message : String(err)
        throw new BadRequestException(
          `uploaded file is not a readable video: ${msg}`,
        )
      })
      if (!probe.width || !probe.height) {
        throw new BadRequestException(
          'uploaded file has no video stream, so it cannot be used as a background',
        )
      }

      const sourcesDir = join(
        this.config.getOrThrow<string>('TEMP_DIR'),
        'sources',
      )
      await mkdir(sourcesDir, { recursive: true })
      const originalName = decodeOriginalName(file.originalname)
      const ext = extname(originalName).toLowerCase() || '.mp4'
      const destPath = join(sourcesDir, `import-${randomUUID()}${ext}`)
      await rename(file.path, destPath)

      try {
        const fallbackTitle = basename(originalName, extname(originalName))
        return await this.prisma.video_source.create({
          data: {
            title:
              dto.title?.trim() || fallbackTitle.trim() || 'Imported video',
            total_duration_seconds: probe.durationSeconds,
            width: probe.width,
            height: probe.height,
            source_path: destPath,
            downloaded: true,
          },
        })
      } catch (err) {
        await unlink(destPath).catch(() => undefined)
        throw err
      }
    } catch (err) {
      await unlink(file.path).catch(() => undefined)
      throw err
    }
  }

  async findAll(
    query: ListVideoSourceDto,
  ): Promise<PaginatedResponse<VideoSourceListItem>> {
    const { skip, take } = paginationToSkipTake(query.page, query.page_size)
    const where: Prisma.video_sourceWhereInput = {}
    if (typeof query.exhausted === 'boolean') where.exhausted = query.exhausted
    if (typeof query.downloaded === 'boolean')
      where.downloaded = query.downloaded
    if (typeof query.quarantined === 'boolean')
      where.quarantined = query.quarantined
    if (query.q && query.q.length > 0) {
      where.title = { contains: query.q }
    }

    const [rows, total] = await Promise.all([
      this.prisma.video_source.findMany({
        skip,
        take,
        where,
        orderBy: { created_at: 'desc' },
        include: {
          _count: { select: { clips: true } },
          clips: {
            where: { generated_videos: { some: {} } },
            select: { id: true },
          },
        },
      }),
      this.prisma.video_source.count({ where }),
    ])

    const items: VideoSourceListItem[] = rows.map((row) => {
      const { _count, clips, ...rest } = row
      return {
        ...rest,
        clips_count: _count.clips,
        generated_count: clips.length,
      }
    })

    return buildPagination(items, total, query.page, query.page_size)
  }

  async findOne(id: string): Promise<video_source> {
    const item = await this.prisma.video_source.findUnique({ where: { id } })
    if (!item) throw new NotFoundException(`video_source ${id} not found`)
    return item
  }

  async update(id: string, dto: UpdateVideoSourceDto): Promise<video_source> {
    await this.findOne(id)
    return this.prisma.video_source.update({
      where: { id },
      data: { quarantined: dto.quarantined },
    })
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id)
    await this.prisma.video_source.delete({ where: { id } })
  }
}
