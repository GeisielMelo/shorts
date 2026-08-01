import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'
import { Transform, Type } from 'class-transformer'
import { video_job_status } from '@database/enums'

const emptyToUndefined = ({ value }: { value: unknown }): unknown =>
  value === '' ? undefined : value

export class ListJobDto {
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
  @Transform(emptyToUndefined)
  @IsEnum(video_job_status)
  status?: video_job_status

  // Platform is now a registry slug (not a fixed enum), so validate loosely.
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(32)
  platform?: string
}
