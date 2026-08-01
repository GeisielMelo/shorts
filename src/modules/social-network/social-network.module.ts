import { Module } from '@nestjs/common'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { SocialNetworkController } from './social-network.controller'
import { SocialNetworkService } from './social-network.service'

@Module({
  imports: [PrismaClientModule],
  controllers: [SocialNetworkController],
  providers: [SocialNetworkService],
  exports: [SocialNetworkService],
})
export class SocialNetworkModule {}
