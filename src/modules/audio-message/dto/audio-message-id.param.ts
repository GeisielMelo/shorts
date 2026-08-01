import { IsUUID } from 'class-validator'

export class AudioMessageIdParam {
  @IsUUID('4')
  id!: string
}
