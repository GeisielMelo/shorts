import { PartialType } from '@nestjs/mapped-types'
import { CreateAudioMessageDto } from './create-audio-message.dto'

export class UpdateAudioMessageDto extends PartialType(CreateAudioMessageDto) {}
