import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Render,
} from '@nestjs/common'
import { TtsService } from '@common/services/tts/tts.service'
import { SettingsService } from '@modules/settings/settings.service'
import { VoiceService } from './voice.service'
import { CreateVoiceDto } from './dto/create-voice.dto'
import { VoiceIdParam } from './dto/voice-id.param'

@Controller()
export class VoiceController {
  constructor(
    private readonly voices: VoiceService,
    private readonly tts: TtsService,
    private readonly settings: SettingsService,
  ) {}

  @Get('voices')
  @Render('voices/list')
  async listPage() {
    const [items, setting] = await Promise.all([
      this.voices.findAll(),
      this.settings.get(),
    ])
    return {
      items,
      total: items.length,
      use_premium_voices: setting.use_premium_voices,
    }
  }

  @Get('api/voices')
  async list() {
    const items = await this.voices.findAll()
    return { items }
  }

  // ElevenLabs premade voices — usable on the free plan; served when the
  // "use premium voices" setting is off.
  @Get('api/voices/premade')
  async listPremade() {
    const items = await this.tts.getPremadeVoices()
    return { items }
  }

  @Post('api/voices')
  create(@Body() dto: CreateVoiceDto) {
    return this.voices.create(dto)
  }

  @Delete('api/voices/:id')
  @HttpCode(204)
  async remove(@Param() params: VoiceIdParam): Promise<void> {
    await this.voices.remove(params.id)
  }
}
