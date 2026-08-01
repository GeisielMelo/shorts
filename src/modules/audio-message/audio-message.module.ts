import { Module } from '@nestjs/common'
import { PrismaClientModule } from '@database/prisma/prisma.module'
import { SocialNetworkModule } from '@modules/social-network/social-network.module'
import { AudioMessageController } from './audio-message.controller'
import { AudioMessageService } from './audio-message.service'

@Module({
  imports: [PrismaClientModule, SocialNetworkModule],
  controllers: [AudioMessageController],
  providers: [AudioMessageService],
  exports: [AudioMessageService],
})
export class AudioMessageModule {}
