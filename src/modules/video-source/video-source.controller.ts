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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { UploadedVideoFile, VideoSourceService } from './video-source.service'
import { CreateVideoSourceDto } from './dto/create-video-source.dto'
import { ImportVideoSourceDto } from './dto/import-video-source.dto'
import { ListVideoSourceDto } from './dto/list-video-source.dto'
import { UpdateVideoSourceDto } from './dto/update-video-source.dto'
import { VideoSourceIdParam } from './dto/video-source-id.param'

@Controller()
export class VideoSourceController {
  constructor(private readonly videoSources: VideoSourceService) {}

  @Get('video-sources')
  @Render('video-sources/list')
  async listPage(@Query() query: ListVideoSourceDto) {
    const result = await this.videoSources.findAll(query)
    const viewQuery = {
      q: query.q ?? '',
      downloaded:
        typeof query.downloaded === 'boolean' ? String(query.downloaded) : '',
      exhausted:
        typeof query.exhausted === 'boolean' ? String(query.exhausted) : '',
      quarantined:
        typeof query.quarantined === 'boolean' ? String(query.quarantined) : '',
    }
    const querySuffixParts: string[] = []
    if (viewQuery.q)
      querySuffixParts.push(`q=${encodeURIComponent(viewQuery.q)}`)
    if (viewQuery.downloaded)
      querySuffixParts.push(`downloaded=${viewQuery.downloaded}`)
    if (viewQuery.exhausted)
      querySuffixParts.push(`exhausted=${viewQuery.exhausted}`)
    if (viewQuery.quarantined)
      querySuffixParts.push(`quarantined=${viewQuery.quarantined}`)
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

  @Get('api/video-sources')
  list(@Query() query: ListVideoSourceDto) {
    return this.videoSources.findAll(query)
  }

  @Post('api/video-sources')
  create(@Body() dto: CreateVideoSourceDto) {
    return this.videoSources.create(dto)
  }

  @Post('api/video-sources/import')
  @UseInterceptors(FileInterceptor('file'))
  importFile(
    @UploadedFile() file: UploadedVideoFile | undefined,
    @Body() dto: ImportVideoSourceDto,
  ) {
    return this.videoSources.importFromFile(file, dto)
  }

  @Get('api/video-sources/:id')
  findOne(@Param() params: VideoSourceIdParam) {
    return this.videoSources.findOne(params.id)
  }

  @Patch('api/video-sources/:id')
  update(
    @Param() params: VideoSourceIdParam,
    @Body() dto: UpdateVideoSourceDto,
  ) {
    return this.videoSources.update(params.id, dto)
  }

  @Delete('api/video-sources/:id')
  @HttpCode(204)
  async remove(@Param() params: VideoSourceIdParam): Promise<void> {
    await this.videoSources.remove(params.id)
  }
}
