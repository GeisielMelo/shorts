import { join } from 'node:path'
import { z } from 'zod'

export const ConfigSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().default(3000),
  ELEVENLABS_API_KEY: z
    .string()
    .min(1, 'ELEVENLABS_API_KEY is required for TTS'),
  DATABASE_URL: z
    .string()
    .default('file:./src/database/data/scrolling-down.db'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  REDIS_PREFIX: z.string().default('shortfic'),
  TEMP_DIR: z.string().default(join(process.cwd(), '.temp')),
  OUTPUT_DIR: z.string().default(join(process.cwd(), 'output')),
  WORKER_CONCURRENCY: z.coerce.number().default(2),
  FFMPEG_TIMEOUT_MS: z.coerce.number().default(300_000),
  MIN_CLIP_SECONDS: z.coerce.number().default(30),
  CLIP_PADDING_SECONDS: z.coerce.number().default(2),
  SOUNDTRACK_VOLUME: z.coerce.number().default(0.15),
  JOB_POLL_INTERVAL_MS: z.coerce.number().default(3000),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('info'),
})

export type TConfigSchema = z.infer<typeof ConfigSchema>

export function validate(config: Record<string, unknown>) {
  const result = ConfigSchema.safeParse(config)
  if (!result.success)
    throw new Error(
      `Configuration validation error:\n${result.error.toString()}`,
    )
  return result.data
}
