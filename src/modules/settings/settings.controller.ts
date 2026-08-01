import { Body, Controller, Get, Patch, Render } from '@nestjs/common'
import { SocialNetworkService } from '@modules/social-network/social-network.service'
import { FontService } from '@modules/font/font.service'
import { SettingsService } from './settings.service'
import { UpdateSettingsDto } from './dto/update-settings.dto'

@Controller()
export class SettingsController {
  constructor(
    private readonly settings: SettingsService,
    private readonly networks: SocialNetworkService,
    private readonly fonts: FontService,
  ) {}

  @Get('settings')
  @Render('settings')
  async page() {
    const [setting, networks] = await Promise.all([
      this.settings.get(),
      this.networks.findAll(),
    ])
    return {
      current_font: setting.font,
      fonts: this.fonts.listFamilies(),
      // Scoped to the settings page only, to power the live font preview.
      font_face_css: this.fonts.fontFaceCss(),
      subtitle_size: setting.subtitle_size,
      subtitle_position: setting.subtitle_position,
      use_premium_voices: setting.use_premium_voices,
      networks,
    }
  }

  @Get('api/settings')
  get() {
    return this.settings.get()
  }

  @Patch('api/settings')
  async update(@Body() dto: UpdateSettingsDto) {
    const updated = await this.settings.update(dto)
    // Keep the render-time font cache in sync so the change applies immediately.
    if (dto.font !== undefined) this.fonts.setCurrent(dto.font)
    return updated
  }
}
