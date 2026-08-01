import {
  IsBoolean,
  IsHexColor,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator'

export class CreateSocialNetworkDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug must be lowercase letters, numbers, or hyphens',
  })
  slug!: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  label!: string

  @IsHexColor()
  color!: string

  @IsOptional()
  @IsBoolean()
  enabled?: boolean
}
