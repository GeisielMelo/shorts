import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import type { TConfigSchema } from '@config/config.schema'
import { readdir, stat, unlink } from 'node:fs/promises'
import { ConfigService } from '@nestjs/config'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { SocialNetworkService } from '@modules/social-network/social-network.service'

export interface ResultFile {
  filename: string
  platform: string
  job_id: string | null
  size_bytes: number
  modified_at: Date
}

export interface ResultGroup {
  platform: string
  label: string
  registered: boolean
  enabled: boolean
  items: ResultFile[]
  count: number
}

export interface ListResultsResponse {
  groups: ResultGroup[]
  orphan_groups: ResultGroup[]
  total: number
  orphan_total: number
  output_dir: string
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SLUG_RE = /^[a-z0-9-]{1,32}$/

@Injectable()
export class ResultsService {
  constructor(
    private readonly config: ConfigService<TConfigSchema, true>,
    private readonly networks: SocialNetworkService,
  ) {}

  private get outputDir(): string {
    return this.config.getOrThrow<string>('OUTPUT_DIR')
  }

  /**
   * Scan the output folder and split results into two buckets: groups for
   * enabled registered networks, and orphan groups whose network is disabled
   * or no longer registered. Orphans are kept out of the main listing but
   * remain deletable.
   */
  async findAll(): Promise<ListResultsResponse> {
    const dir = this.outputDir
    let dirNames: string[] = []
    try {
      const entries = await readdir(dir, { withFileTypes: true })
      dirNames = entries
        .filter((e) => e.isDirectory() && SLUG_RE.test(e.name))
        .map((e) => e.name)
        .sort()
    } catch {
      // Output dir does not exist yet — nothing rendered so far.
    }

    const networks = await this.networks.findAll()
    const bySlug = new Map(networks.map((n) => [n.slug, n]))

    const groups: ResultGroup[] = []
    const orphanGroups: ResultGroup[] = []
    let total = 0
    let orphanTotal = 0

    for (const slug of dirNames) {
      const items = await this.scanPlatformDir(slug)
      if (items.length === 0) continue
      const network = bySlug.get(slug)
      const group: ResultGroup = {
        platform: slug,
        label: network?.label ?? slug,
        registered: !!network,
        enabled: network?.enabled ?? false,
        items,
        count: items.length,
      }
      if (group.enabled) {
        groups.push(group)
        total += items.length
      } else {
        orphanGroups.push(group)
        orphanTotal += items.length
      }
    }

    return {
      groups,
      orphan_groups: orphanGroups,
      total,
      orphan_total: orphanTotal,
      output_dir: dir,
    }
  }

  private async scanPlatformDir(slug: string): Promise<ResultFile[]> {
    const dir = join(this.outputDir, slug)
    let names: string[]
    try {
      names = await readdir(dir)
    } catch {
      return []
    }

    const items: ResultFile[] = []
    for (const name of names) {
      if (!name.toLowerCase().endsWith('.mp4')) continue
      const info = await stat(join(dir, name)).catch(() => null)
      if (!info?.isFile()) continue
      const stem = name.slice(0, -'.mp4'.length)
      items.push({
        filename: name,
        platform: slug,
        job_id: UUID_RE.test(stem) ? stem : null,
        size_bytes: info.size,
        modified_at: info.mtime,
      })
    }

    items.sort((a, b) => b.modified_at.getTime() - a.modified_at.getTime())
    return items
  }

  resolveFile(slug: string, filename: string): string {
    const path = join(this.outputDir, slug, filename)
    if (!existsSync(path))
      throw new NotFoundException(`result file ${slug}/${filename} not found`)
    return path
  }

  async deleteFile(slug: string, filename: string): Promise<void> {
    const path = this.resolveFile(slug, filename)
    await unlink(path)
  }

  /**
   * Delete every rendered MP4 of a platform whose network is disabled or no
   * longer registered. Enabled platforms are refused so an active library
   * cannot be wiped by accident.
   */
  async deleteOrphanGroup(slug: string): Promise<{ deleted: number }> {
    const network = (await this.networks.findAll()).find((n) => n.slug === slug)
    if (network?.enabled) {
      throw new BadRequestException(
        `platform ${slug} is enabled; only disabled or unregistered platforms can be purged`,
      )
    }
    const items = await this.scanPlatformDir(slug)
    for (const item of items) {
      await unlink(join(this.outputDir, slug, item.filename))
    }
    return { deleted: items.length }
  }
}
