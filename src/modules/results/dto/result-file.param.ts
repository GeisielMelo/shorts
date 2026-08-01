import { Matches, MaxLength } from 'class-validator'

export class ResultPlatformParam {
  // Platform folders are social-network slugs; the registry is dynamic, so
  // validate the shape instead of a hardcoded enum.
  @Matches(/^[a-z0-9-]{1,32}$/)
  platform!: string
}

export class ResultFileParam extends ResultPlatformParam {
  // Plain file name only — no path separators, so it cannot escape OUTPUT_DIR.
  @MaxLength(255)
  @Matches(/^[A-Za-z0-9._-]+\.mp4$/)
  filename!: string
}
