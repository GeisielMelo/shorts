import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'
import { subtitle_position } from '@database/enums'

export class UpdateSettingsDto {
  // Font family folder name, or 'default' for the built-in font.
  @IsOptional()
  @IsString()
  @MaxLength(64)
  font?: string

  // ASS subtitle font size, in the same units as CaptionStyle.fontSize.
  @IsOptional()
  @IsInt()
  @Min(16)
  @Max(120)
  subtitle_size?: number

  @IsOptional()
  @IsEnum(subtitle_position)
  subtitle_position?: subtitle_position

  // When true, narration uses the catalog on the Voices page (may require a
  // paid ElevenLabs plan); when false, only free premade voices are used.
  @IsOptional()
  @IsBoolean()
  use_premium_voices?: boolean
}
