import { IsUUID } from 'class-validator'

export class SocialNetworkIdParam {
  @IsUUID('4')
  id!: string
}
