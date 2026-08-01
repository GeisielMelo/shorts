import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Render,
} from '@nestjs/common'
import { SoundtrackService } from './soundtrack.service'
import { CreateSoundtrackDto } from './dto/create-soundtrack.dto'
import { UpdateSoundtrackDto } from './dto/update-soundtrack.dto'
import { ListSoundtrackDto } from './dto/list-soundtrack.dto'
import { SoundtrackIdParam } from './dto/soundtrack-id.param'

@Controller()
export class SoundtrackController {
  constructor(private readonly soundtracks: SoundtrackService) {}

  @Get('soundtracks')
  @Render('soundtracks/list')
  async listPage(@Query() query: ListSoundtrackDto) {
    const result = await this.soundtracks.findAll(query)
    return {
      items: result.items,
      total: result.total,
      page: result.page,
      page_size: result.page_size,
      total_pages: result.total_pages,
      has_prev: result.page > 1,
      has_next: result.page < result.total_pages,
      prev_page: result.page - 1,
      next_page: result.page + 1,
    }
  }

  @Get('soundtracks/:id')
  @Render('soundtracks/edit')
  async editPage(@Param() params: SoundtrackIdParam) {
    const item = await this.soundtracks.findOne(params.id)
    return { item }
  }

  @Get('api/soundtracks')
  list(@Query() query: ListSoundtrackDto) {
    return this.soundtracks.findAll(query)
  }

  @Post('api/soundtracks')
  create(@Body() dto: CreateSoundtrackDto) {
    return this.soundtracks.create(dto)
  }

  @Get('api/soundtracks/:id')
  findOne(@Param() params: SoundtrackIdParam) {
    return this.soundtracks.findOne(params.id)
  }

  @Patch('api/soundtracks/:id')
  update(@Param() params: SoundtrackIdParam, @Body() dto: UpdateSoundtrackDto) {
    return this.soundtracks.update(params.id, dto)
  }

  @Delete('api/soundtracks/:id')
  @HttpCode(204)
  async remove(@Param() params: SoundtrackIdParam): Promise<void> {
    await this.soundtracks.remove(params.id)
  }
}
