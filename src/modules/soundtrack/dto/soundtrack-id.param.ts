import { IsUUID } from 'class-validator'

export class SoundtrackIdParam {
  @IsUUID('4')
  id!: string
}
