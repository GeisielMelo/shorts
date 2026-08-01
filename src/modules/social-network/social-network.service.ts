import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { social_network } from '@database/prisma/generated/client'
import { CreateSocialNetworkDto } from './dto/create-social-network.dto'
import { UpdateSocialNetworkDto } from './dto/update-social-network.dto'

/** Lightweight view of a registered platform, used for badge rendering. */
export interface PlatformMeta {
  slug: string
  label: string
  color: string
  enabled: boolean
}

@Injectable()
export class SocialNetworkService implements OnModuleInit {
  private cache = new Map<string, PlatformMeta>()

  constructor(private readonly prisma: PrismaClientService) {}

  async onModuleInit(): Promise<void> {
    await this.refreshCache()
  }

  /** Reload the in-memory slug -> meta cache from the database. */
  async refreshCache(): Promise<void> {
    const rows = await this.prisma.social_network.findMany()
    const next = new Map<string, PlatformMeta>()
    for (const r of rows) {
      next.set(r.slug, {
        slug: r.slug,
        label: r.label,
        color: r.color,
        enabled: r.enabled,
      })
    }
    this.cache = next
  }

  /** Cached metadata for a slug, or undefined for an unknown/retired one. */
  getCached(slug: string): PlatformMeta | undefined {
    return this.cache.get(slug)
  }

  /** Enabled slugs from the cache (used by hbs helpers and quick checks). */
  enabledSlugs(): string[] {
    return [...this.cache.values()].filter((n) => n.enabled).map((n) => n.slug)
  }

  findAll(): Promise<social_network[]> {
    return this.prisma.social_network.findMany({
      orderBy: { created_at: 'asc' },
    })
  }

  /** Enabled networks straight from the DB, for job fan-out. */
  findEnabled(): Promise<social_network[]> {
    return this.prisma.social_network.findMany({
      where: { enabled: true },
      orderBy: { created_at: 'asc' },
    })
  }

  async create(dto: CreateSocialNetworkDto): Promise<social_network> {
    const existing = await this.prisma.social_network.findUnique({
      where: { slug: dto.slug },
    })
    if (existing)
      throw new ConflictException(`social_network ${dto.slug} already exists`)

    const created = await this.prisma.social_network.create({
      data: {
        slug: dto.slug,
        label: dto.label,
        color: dto.color,
        enabled: dto.enabled ?? true,
      },
    })
    await this.refreshCache()
    return created
  }

  async update(
    id: string,
    dto: UpdateSocialNetworkDto,
  ): Promise<social_network> {
    await this.findOneOrThrow(id)
    const updated = await this.prisma.social_network.update({
      where: { id },
      data: { label: dto.label, color: dto.color, enabled: dto.enabled },
    })
    await this.refreshCache()
    return updated
  }

  private async findOneOrThrow(id: string): Promise<social_network> {
    const item = await this.prisma.social_network.findUnique({ where: { id } })
    if (!item) throw new NotFoundException(`social_network ${id} not found`)
    return item
  }
}
