import { Controller, Get, Render } from '@nestjs/common'
import { DashboardService } from './dashboard.service'

@Controller()
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @Render('dashboard')
  async page() {
    const [summary, recent] = await Promise.all([
      this.dashboard.summary(),
      this.dashboard.recentJobs(20),
    ])
    return { summary, recent_jobs: recent.items }
  }

  @Get('api/dashboard/summary.json')
  summary() {
    return this.dashboard.summary()
  }

  @Get('api/dashboard/recent-jobs.json')
  recentJobs() {
    return this.dashboard.recentJobs(20)
  }
}
