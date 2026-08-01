import {
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator'
import { voice_gender } from '@database/enums'

export class CreateVoiceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  label!: string

  // ElevenLabs voice IDs are short alphanumeric tokens.
  @Matches(/^[A-Za-z0-9]{8,64}$/)
  voice_id!: string

  @IsEnum(voice_gender)
  gender!: voice_gender
}
