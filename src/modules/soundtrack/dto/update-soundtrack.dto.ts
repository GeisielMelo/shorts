import { PartialType } from '@nestjs/mapped-types'
import { CreateSoundtrackDto } from './create-soundtrack.dto'

export class UpdateSoundtrackDto extends PartialType(CreateSoundtrackDto) {}
