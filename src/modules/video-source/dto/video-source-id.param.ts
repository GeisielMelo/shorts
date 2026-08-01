import { IsUUID } from 'class-validator'

export class VideoSourceIdParam {
  @IsUUID('4')
  id!: string
}
