import { PrismaClientService } from '@database/prisma/prisma.service'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

export interface HealthCheckResult {
  status: 'ok' | 'degraded'
  checks: {
    database: 'ok' | 'fail'
    tempDir: 'ok' | 'fail'
  }
  errors: string[]
}

@Injectable()
export class HealthService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaClientService,
  ) {}

  async runAllChecks(): Promise<HealthCheckResult> {
    const errors: string[] = []
    const checks: HealthCheckResult['checks'] = {
      database: 'fail',
      tempDir: 'fail',
    }

    try {
      await this.prisma.$queryRaw`SELECT 1`
      checks.database = 'ok'
    } catch (err) {
      errors.push(
        `database: ${String(err)} — Is the SQLite database at DATABASE_URL accessible? Verify the data directory exists and is writable.`,
      )
    }

    try {
      const tempDir = this.config.getOrThrow<string>('TEMP_DIR')
      await mkdir(tempDir, { recursive: true })
      const probe = join(tempDir, `.health-${process.pid}-${Date.now()}`)
      await writeFile(probe, '')
      await rm(probe)
      checks.tempDir = 'ok'
    } catch (err) {
      const tempDir = this.config.get<string>('TEMP_DIR')
      errors.push(
        `tempDir: ${String(err)} — Could not create or write to TEMP_DIR=${tempDir}. Set TEMP_DIR in .env to a path the process can create and write to.`,
      )
    }

    const status = errors.length === 0 ? 'ok' : 'degraded'
    return { status, checks, errors }
  }
}
