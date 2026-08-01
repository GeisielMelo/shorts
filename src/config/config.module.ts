import { ConfigModule as NestConfigModule } from '@nestjs/config'
import { Global, Module } from '@nestjs/common'
import { validate } from './config.schema'

@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      validate,
      expandVariables: true,
    }),
  ],
  exports: [NestConfigModule],
})
export class ConfigModule {}
