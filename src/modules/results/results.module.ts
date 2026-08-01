import { Module } from '@nestjs/common'
import { SocialNetworkModule } from '@modules/social-network/social-network.module'
import { ResultsController } from './results.controller'
import { ResultsService } from './results.service'

@Module({
  imports: [SocialNetworkModule],
  controllers: [ResultsController],
  providers: [ResultsService],
})
export class ResultsModule {}
