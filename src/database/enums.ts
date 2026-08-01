/*
 * Domain enums.
 *
 * SQLite (via Prisma) has no native enum type, so these columns are stored as
 * plain strings. These const objects preserve the closed set of allowed values
 * for TypeScript typing and class-validator `@IsEnum(...)` validation at the
 * application boundary.
 */

export const platform = {
  kwai: 'kwai',
  shorts: 'shorts',
  tiktok: 'tiktok',
} as const

export type platform = (typeof platform)[keyof typeof platform]

export const video_job_status = {
  pending: 'pending',
  processing: 'processing',
  completed: 'completed',
  failed: 'failed',
} as const

export type video_job_status =
  (typeof video_job_status)[keyof typeof video_job_status]

export const video_job_step = {
  audio: 'audio',
  background: 'background',
  aspect: 'aspect',
  mount: 'mount',
  subtitles: 'subtitles',
  completed: 'completed',
} as const

export type video_job_step =
  (typeof video_job_step)[keyof typeof video_job_step]

export const voice_gender = {
  female: 'female',
  male: 'male',
} as const

export type voice_gender = (typeof voice_gender)[keyof typeof voice_gender]

export const subtitle_position = {
  top: 'top',
  center: 'center',
  bottom: 'bottom',
} as const

export type subtitle_position =
  (typeof subtitle_position)[keyof typeof subtitle_position]
