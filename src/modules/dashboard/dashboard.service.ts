import { Injectable } from '@nestjs/common'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { SocialNetworkService } from '@modules/social-network/social-network.service'
import { video_job_status } from '@database/enums'

const MS_PER_DAY = 24 * 60 * 60 * 1000

type StatusCount = Record<video_job_status, number>

const countBySlug = (
  rows: { platform: string; _count: { _all: number } }[],
): Map<string, number> => new Map(rows.map((r) => [r.platform, r._count._all]))

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaClientService,
    private readonly networks: SocialNetworkService,
  ) {}

  async summary() {
    const now = new Date()
    const since24h = new Date(now.getTime() - MS_PER_DAY)
    const since7d = new Date(now.getTime() - 7 * MS_PER_DAY)

    const [
      jobsByStatus,
      jobsLast24h,
      jobsLast7d,
      jobsByPlatform,
      recentFailures,
      completedDurations,
      videoSourcesActive,
      messagesPendingNarration,
      usageByPlatform,
      registeredNetworks,
    ] = await Promise.all([
      this.prisma.video_job.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.video_job.count({ where: { created_at: { gte: since24h } } }),
      this.prisma.video_job.count({ where: { created_at: { gte: since7d } } }),
      this.prisma.video_job.groupBy({
        by: ['platform'],
        _count: { _all: true },
      }),
      this.prisma.video_job.findMany({
        where: { status: 'failed' },
        select: {
          id: true,
          platform: true,
          current_step: true,
          error_message: true,
          completed_at: true,
          created_at: true,
        },
        orderBy: { completed_at: 'desc' },
        take: 10,
      }),
      this.prisma.video_job.findMany({
        where: {
          status: 'completed',
          started_at: { not: null },
          completed_at: { not: null },
        },
        select: { started_at: true, completed_at: true },
        orderBy: { completed_at: 'desc' },
        take: 100,
      }),
      this.prisma.video_source.findMany({
        where: {
          exhausted: false,
          quarantined: false,
          total_duration_seconds: { gt: 0 },
        },
        select: {
          id: true,
          title: true,
          youtube_url: true,
          next_offset_seconds: true,
          total_duration_seconds: true,
        },
      }),
      this.prisma.audio_message.count({
        where: { platform_usages: { none: {} } },
      }),
      this.prisma.platform_usage.groupBy({
        by: ['platform'],
        _count: { _all: true },
      }),
      this.networks.findAll(),
    ])

    const statusCounts: StatusCount = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
    }
    for (const row of jobsByStatus) statusCounts[row.status] = row._count._all

    // One row per registered platform (enabled + disabled), so history stays
    // visible; counts come from the groupBy results keyed by slug.
    const jobCounts = countBySlug(jobsByPlatform)
    const usageCounts = countBySlug(usageByPlatform)
    const platform_stats = registeredNetworks.map((n) => ({
      slug: n.slug,
      label: n.label,
      color: n.color,
      enabled: n.enabled,
      jobs: jobCounts.get(n.slug) ?? 0,
      usage: usageCounts.get(n.slug) ?? 0,
    }))

    const totalOutcome = statusCounts.completed + statusCounts.failed
    const successRate =
      totalOutcome > 0 ? statusCounts.completed / totalOutcome : null

    const avgJobDurationSeconds =
      completedDurations.length > 0
        ? completedDurations.reduce((sum, j) => {
            const s = j.started_at?.getTime()
            const c = j.completed_at?.getTime()
            if (!s || !c || c < s) return sum
            return sum + (c - s) / 1000
          }, 0) / completedDurations.length
        : null

    const sourcesNearExhaustion = videoSourcesActive
      .map((s) => ({
        id: s.id,
        title: s.title,
        youtube_url: s.youtube_url,
        used_ratio:
          s.total_duration_seconds > 0
            ? s.next_offset_seconds / s.total_duration_seconds
            : 0,
        next_offset_seconds: s.next_offset_seconds,
        total_duration_seconds: s.total_duration_seconds,
      }))
      .sort((a, b) => b.used_ratio - a.used_ratio)
      .slice(0, 5)

    return {
      jobs_by_status: statusCounts,
      jobs_last_24h: jobsLast24h,
      jobs_last_7d: jobsLast7d,
      success_rate: successRate,
      avg_job_duration_seconds: avgJobDurationSeconds,
      platform_stats,
      recent_failures: recentFailures.map((r) => ({
        id: r.id,
        platform: r.platform,
        current_step: r.current_step,
        error_message: r.error_message ? r.error_message.slice(0, 240) : null,
        completed_at: r.completed_at,
        created_at: r.created_at,
      })),
      sources_near_exhaustion: sourcesNearExhaustion,
      messages_pending_narration: messagesPendingNarration,
      generated_at: now,
    }
  }

  async recentJobs(limit = 20) {
    const items = await this.prisma.video_job.findMany({
      select: {
        id: true,
        platform: true,
        status: true,
        current_step: true,
        created_at: true,
        completed_at: true,
      },
      orderBy: { created_at: 'desc' },
      take: limit,
    })
    return { items }
  }
}
