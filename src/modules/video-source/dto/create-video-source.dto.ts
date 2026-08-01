import { IsNotEmpty, IsString, IsUrl, MaxLength } from 'class-validator'

export class CreateVideoSourceDto {
  @IsString()
  @IsNotEmpty()
  @IsUrl()
  @MaxLength(512)
  youtube_url!: string
}
