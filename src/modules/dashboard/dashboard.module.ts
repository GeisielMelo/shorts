import { Module } from '@nestjs/common'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { SocialNetworkModule } from '@modules/social-network/social-network.module'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'

@Module({
  imports: [PrismaClientModule, SocialNetworkModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
