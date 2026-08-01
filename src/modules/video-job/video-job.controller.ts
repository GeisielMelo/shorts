import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Render,
} from '@nestjs/common'
import { SocialNetworkService } from '@modules/social-network/social-network.service'
import { VideoJobService } from './video-job.service'
import { CreateJobDto } from './dto/create-job.dto'
import { ListJobDto } from './dto/list-job.dto'
import { JobIdParam } from './dto/job-id.param'

@Controller()
export class VideoJobController {
  constructor(
    private readonly jobs: VideoJobService,
    private readonly networks: SocialNetworkService,
  ) {}

  @Get('jobs')
  @Render('jobs/list')
  async listPage(@Query() query: ListJobDto) {
    const [result, networks] = await Promise.all([
      this.jobs.findAll(query),
      this.networks.findAll(),
    ])
    return {
      items: result.items,
      total: result.total,
      page: result.page,
      page_size: result.page_size,
      total_pages: result.total_pages,
      has_prev: result.page > 1,
      has_next: result.page < result.total_pages,
      prev_page: result.page - 1,
      next_page: result.page + 1,
      filter_status: query.status ?? '',
      filter_platform: query.platform ?? '',
      networks,
    }
  }

  @Get('jobs/:id')
  @Render('jobs/show')
  async showPage(@Param() params: JobIdParam) {
    const item = await this.jobs.findOne(params.id)
    return { item }
  }

  @Get('api/jobs')
  list(@Query() query: ListJobDto) {
    return this.jobs.findAll(query)
  }

  @Get('api/jobs/active.json')
  listActive() {
    return this.jobs.findActive()
  }

  @Get('api/jobs/:id/status.json')
  status(@Param() params: JobIdParam) {
    return this.jobs.findOneStatus(params.id)
  }

  @Post('api/jobs')
  @HttpCode(202)
  async create(@Body() dto: CreateJobDto) {
    return this.jobs.createBatch(dto)
  }

  @Get('api/jobs/:id')
  findOne(@Param() params: JobIdParam) {
    return this.jobs.findOne(params.id)
  }

  @Post('api/jobs/:id/requeue')
  requeue(@Param() params: JobIdParam) {
    return this.jobs.requeue(params.id)
  }
}
