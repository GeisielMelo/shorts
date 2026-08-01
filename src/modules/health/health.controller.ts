import { Controller, Get, HttpStatus, Res } from '@nestjs/common'
import { HealthService } from './health.service'
import type { Response } from 'express'

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  async check(@Res() res: Response): Promise<void> {
    const result = await this.healthService.runAllChecks()
    const httpStatus =
      result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE
    res.status(httpStatus).json(result)
  }
}
