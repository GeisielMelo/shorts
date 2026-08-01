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
import { AudioMessageService } from './audio-message.service'
import { CreateAudioMessageDto } from './dto/create-audio-message.dto'
import { UpdateAudioMessageDto } from './dto/update-audio-message.dto'
import { ListAudioMessageDto } from './dto/list-audio-message.dto'
import { AudioMessageIdParam } from './dto/audio-message-id.param'

@Controller()
export class AudioMessageController {
  constructor(private readonly audioMessages: AudioMessageService) {}

  @Get('audio-messages')
  @Render('audio-messages/list')
  async listPage(@Query() query: ListAudioMessageDto) {
    const result = await this.audioMessages.findAll(query)
    const viewQuery = {
      q: query.q ?? '',
    }
    const querySuffixParts: string[] = []
    if (viewQuery.q)
      querySuffixParts.push(`q=${encodeURIComponent(viewQuery.q)}`)
    const query_suffix =
      querySuffixParts.length > 0 ? `&${querySuffixParts.join('&')}` : ''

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
      query: viewQuery,
      query_suffix,
    }
  }

  @Get('audio-messages/:id')
  @Render('audio-messages/edit')
  async editPage(@Param() params: AudioMessageIdParam) {
    const item = await this.audioMessages.findOne(params.id)
    return { item }
  }

  @Get('api/audio-messages')
  list(@Query() query: ListAudioMessageDto) {
    return this.audioMessages.findAll(query)
  }

  @Post('api/audio-messages')
  create(@Body() dto: CreateAudioMessageDto) {
    return this.audioMessages.create(dto)
  }

  @Get('api/audio-messages/:id')
  findOne(@Param() params: AudioMessageIdParam) {
    return this.audioMessages.findOne(params.id)
  }

  @Patch('api/audio-messages/:id')
  update(
    @Param() params: AudioMessageIdParam,
    @Body() dto: UpdateAudioMessageDto,
  ) {
    return this.audioMessages.update(params.id, dto)
  }

  @Delete('api/audio-messages/:id')
  @HttpCode(204)
  async remove(@Param() params: AudioMessageIdParam): Promise<void> {
    await this.audioMessages.remove(params.id)
  }
}
