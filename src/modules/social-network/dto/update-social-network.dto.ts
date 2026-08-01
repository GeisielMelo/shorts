import {
  IsBoolean,
  IsHexColor,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator'

// `slug` is intentionally omitted: it is immutable because jobs and usages
// reference it via foreign key.
export class UpdateSocialNetworkDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  label?: string

  @IsOptional()
  @IsHexColor()
  color?: string

  @IsOptional()
  @IsBoolean()
  enabled?: boolean
}
