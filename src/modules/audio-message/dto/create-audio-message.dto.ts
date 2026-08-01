import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator'
import { voice_gender } from '@database/enums'

export class CreateAudioMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  label!: string

  @IsString()
  @IsNotEmpty()
  value!: string

  // Decides whether narration uses a male or a female voice.
  @IsEnum(voice_gender)
  gender!: voice_gender
}
