import { IsBoolean, IsOptional } from 'class-validator'

export class UpdateVideoSourceDto {
  // Quarantined sources are never picked for new video generation.
  @IsOptional()
  @IsBoolean()
  quarantined?: boolean
}
