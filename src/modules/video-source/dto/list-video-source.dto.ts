import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'
import { Transform, Type } from 'class-transformer'

function toOptionalBoolean({ value }: { value: unknown }): unknown {
  if (value === undefined || value === null || value === '') return undefined
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return value
}

export class ListVideoSourceDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  page_size: number = 20

  @IsOptional()
  @Type(() => String)
  @Transform(toOptionalBoolean)
  @IsBoolean()
  exhausted?: boolean

  @IsOptional()
  @Type(() => String)
  @Transform(toOptionalBoolean)
  @IsBoolean()
  downloaded?: boolean

  @IsOptional()
  @Type(() => String)
  @Transform(toOptionalBoolean)
  @IsBoolean()
  quarantined?: boolean

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  q?: string
}
