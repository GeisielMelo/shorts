import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common'
import { SocialNetworkService } from './social-network.service'
import { CreateSocialNetworkDto } from './dto/create-social-network.dto'
import { UpdateSocialNetworkDto } from './dto/update-social-network.dto'
import { SocialNetworkIdParam } from './dto/social-network-id.param'

@Controller()
export class SocialNetworkController {
  constructor(private readonly networks: SocialNetworkService) {}

  @Get('api/social-networks')
  list() {
    return this.networks.findAll()
  }

  @Post('api/social-networks')
  create(@Body() dto: CreateSocialNetworkDto) {
    return this.networks.create(dto)
  }

  @Patch('api/social-networks/:id')
  update(
    @Param() params: SocialNetworkIdParam,
    @Body() dto: UpdateSocialNetworkDto,
  ) {
    return this.networks.update(params.id, dto)
  }
}
