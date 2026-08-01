import { IsUUID } from 'class-validator'

export class VoiceIdParam {
  @IsUUID('4')
  id!: string
}
