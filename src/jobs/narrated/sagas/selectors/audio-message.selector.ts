import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { audio_message } from '@database/prisma/generated/client'
import { platform } from '@database/enums'

@Injectable()
export class AudioMessageSelector {
  constructor(private readonly prisma: PrismaClientService) {}

  async pick(
    targetPlatform: platform,
    requestedId?: string | null,
  ): Promise<audio_message> {
    if (requestedId) {
      const requested = await this.prisma.audio_message.findUnique({
        where: { id: requestedId },
      })
      if (!requested)
        throw new NotFoundException(`audio_message ${requestedId} not found`)
      const used = await this.prisma.platform_usage.findFirst({
        where: { platform: targetPlatform, audio_message_id: requestedId },
      })
      if (used) {
        throw new ConflictException(
          `audio_message ${requestedId} already used on platform ${targetPlatform}`,
        )
      }
      return requested
    }

    const candidate = await this.prisma.audio_message.findFirst({
      where: {
        queued: false,
        platform_usages: { none: { platform: targetPlatform } },
      },
      orderBy: { created_at: 'asc' },
    })

    if (!candidate) {
      throw new NotFoundException(
        `no audio_message available on platform ${targetPlatform}`,
      )
    }
    return candidate
  }
}
