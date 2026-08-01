import { IsNotEmpty, IsString, MaxLength } from 'class-validator'

export class CreateSoundtrackDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  label!: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  audio_path!: string
}
