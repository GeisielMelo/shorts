import { Injectable } from '@nestjs/common'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { app_setting } from '@database/prisma/generated/client'
import { subtitle_position } from '@database/enums'

const SINGLETON_ID = 'app'

export interface SettingsPatch {
  font?: string
  subtitle_size?: number
  subtitle_position?: subtitle_position
  use_premium_voices?: boolean
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaClientService) {}

  /** Read the singleton settings row, creating it if it does not exist yet. */
  get(): Promise<app_setting> {
    return this.prisma.app_setting.upsert({
      where: { id: SINGLETON_ID },
      create: { id: SINGLETON_ID },
      update: {},
    })
  }

  /** Update the singleton with whichever fields are provided. */
  update(patch: SettingsPatch): Promise<app_setting> {
    const data: SettingsPatch = {}
    if (patch.font !== undefined) data.font = patch.font
    if (patch.subtitle_size !== undefined)
      data.subtitle_size = patch.subtitle_size
    if (patch.subtitle_position !== undefined)
      data.subtitle_position = patch.subtitle_position
    if (patch.use_premium_voices !== undefined)
      data.use_premium_voices = patch.use_premium_voices
    return this.prisma.app_setting.upsert({
      where: { id: SINGLETON_ID },
      create: { id: SINGLETON_ID, ...data },
      update: data,
    })
  }
}
