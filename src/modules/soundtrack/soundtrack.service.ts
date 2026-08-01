import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { PaginatedResponse } from '@common/dto/paginated-response.dto'
import { buildPagination, paginationToSkipTake } from '@common/utils/pagination'
import { soundtrack } from '@database/prisma/generated/client'
import { CreateSoundtrackDto } from './dto/create-soundtrack.dto'
import { UpdateSoundtrackDto } from './dto/update-soundtrack.dto'
import { ListSoundtrackDto } from './dto/list-soundtrack.dto'

@Injectable()
export class SoundtrackService {
  constructor(private readonly prisma: PrismaClientService) {}

  async create(dto: CreateSoundtrackDto): Promise<soundtrack> {
    return this.prisma.soundtrack.create({
      data: { label: dto.label, audio_path: dto.audio_path },
    })
  }

  async findAll(
    query: ListSoundtrackDto,
  ): Promise<PaginatedResponse<soundtrack>> {
    const { skip, take } = paginationToSkipTake(query.page, query.page_size)
    const [items, total] = await Promise.all([
      this.prisma.soundtrack.findMany({
        skip,
        take,
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.soundtrack.count(),
    ])
    return buildPagination(items, total, query.page, query.page_size)
  }

  async findOne(id: string): Promise<soundtrack> {
    const item = await this.prisma.soundtrack.findUnique({ where: { id } })
    if (!item) throw new NotFoundException(`soundtrack ${id} not found`)
    return item
  }

  async update(id: string, dto: UpdateSoundtrackDto): Promise<soundtrack> {
    await this.findOne(id)
    return this.prisma.soundtrack.update({
      where: { id },
      data: { label: dto.label, audio_path: dto.audio_path },
    })
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id)
    await this.prisma.soundtrack.delete({ where: { id } })
  }
}
