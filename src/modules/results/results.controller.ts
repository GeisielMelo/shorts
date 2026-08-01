import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Render,
  Res,
} from '@nestjs/common'
import type { Response } from 'express'
import { ResultsService } from './results.service'
import { ResultFileParam, ResultPlatformParam } from './dto/result-file.param'

@Controller()
export class ResultsController {
  constructor(private readonly results: ResultsService) {}

  @Get('results')
  @Render('results/list')
  async listPage() {
    return this.results.findAll()
  }

  @Get('results/files/:platform/:filename')
  file(@Param() params: ResultFileParam, @Res() res: Response): void {
    // sendFile handles Range requests, so <video> can seek.
    res.sendFile(this.results.resolveFile(params.platform, params.filename))
  }

  @Get('api/results')
  list() {
    return this.results.findAll()
  }

  @Delete('api/results/:platform/:filename')
  @HttpCode(204)
  async removeFile(@Param() params: ResultFileParam): Promise<void> {
    await this.results.deleteFile(params.platform, params.filename)
  }

  @Delete('api/results/:platform')
  removeOrphanGroup(@Param() params: ResultPlatformParam) {
    return this.results.deleteOrphanGroup(params.platform)
  }
}
