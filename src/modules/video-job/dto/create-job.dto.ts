import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator'

export class CreateJobDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  voice_id!: string

  @IsUUID('4')
  audio_message_id!: string

  @IsOptional()
  @IsUUID('4')
  soundtrack_id?: string
}
