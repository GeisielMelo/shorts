import { Module } from '@nestjs/common'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { SocialNetworkModule } from '@modules/social-network/social-network.module'
import { FontModule } from '@modules/font/font.module'
import { SettingsController } from './settings.controller'
import { SettingsService } from './settings.service'

@Module({
  imports: [PrismaClientModule, SocialNetworkModule, FontModule],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
