import { NestExpressApplication } from '@nestjs/platform-express'
import { HealthService } from '@modules/health/health.service'
import { ConfigService } from '@nestjs/config'
import { AppModule } from '@ioC/app.module'
import { NestFactory } from '@nestjs/core'
import { Logger, ValidationPipe } from '@nestjs/common'
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { registerHbsHelpers } from '@common/utils/hbs-helpers'
import { SocialNetworkService } from '@modules/social-network/social-network.service'
import hbs from 'hbs'

function registerPartialsSync(dir: string): void {
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.hbs')) continue
    const name = basename(file, '.hbs')
    const content = readFileSync(join(dir, file), 'utf8')
    hbs.registerPartial(name, content)
  }
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule)
  app.enableShutdownHooks()
  const projectRoot = join(process.cwd())
  app.setViewEngine('hbs')
  app.setBaseViewsDir(join(projectRoot, 'views'))
  registerPartialsSync(join(projectRoot, 'views', 'partials'))
  // Back the platform badge helpers with the live registry cache; the closure
  // reads current values at render time, so warm-up order does not matter.
  const socialNetworks = app.get(SocialNetworkService)
  registerHbsHelpers({ get: (slug) => socialNetworks.getCached(slug) })
  app.useStaticAssets(join(projectRoot, 'public'))

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  )

  const logger = new Logger('Bootstrap')

  const healthService = app.get(HealthService)
  logger.log('Running startup health checks...')
  const health = await healthService.runAllChecks()

  if (health.status !== 'ok') {
    logger.error(
      { checks: health.checks },
      'Startup health check FAILED. Shutting down.',
    )
    for (const err of health.errors) {
      logger.error(err)
    }
    await app.close()
    process.exit(1)
  }

  logger.log({ checks: health.checks }, 'All startup health checks passed')

  const config = app.get(ConfigService)
  const port = config.get('PORT')

  await app.listen(port)
  logger.log(`Shot Fic is running on port ${port}`)
}

bootstrap().catch((err: unknown) => {
  console.error('Fatal error during bootstrap:', err)
  process.exit(1)
})
