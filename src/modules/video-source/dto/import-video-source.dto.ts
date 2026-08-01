import { IsOptional, IsString, MaxLength } from 'class-validator'

export class ImportVideoSourceDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string
}
