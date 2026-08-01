// src/modules/tts/tts.service.ts
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js'
import { createHash } from 'crypto'
import { readFile, writeFile, mkdir, copyFile, access } from 'fs/promises'
import { constants } from 'fs'
import * as path from 'path'
import type { TConfigSchema } from '@config/config.schema'
import type { WordTiming } from './word-timing.interface'
import {
  groupCharactersToWords,
  type CharacterAlignment,
} from './word-grouping'

export interface SynthesizeResult {
  audioPath: string
  durationSeconds: number
  words: WordTiming[]
}

/** ElevenLabs premade (free-tier) voice, shaped like a catalog `voice` row. */
export interface PremadeVoice {
  voice_id: string
  label: string
  gender: string
}

const PREMADE_CACHE_TTL_MS = 60 * 60 * 1000

// D-10: Cache stored under TEMP_DIR/tts-cache/{sha256}.{mp3|json}
@Injectable()
export class TtsService {
  private readonly logger = new Logger(TtsService.name)
  private readonly client: ElevenLabsClient
  private readonly cacheDir: string
  private premadeCache: { voices: PremadeVoice[]; fetchedAt: number } | null =
    null

  constructor(private readonly config: ConfigService<TConfigSchema, true>) {
    const apiKey = this.config.get('ELEVENLABS_API_KEY', { infer: true })

    // T-02-04: Never log the full API key — only first 4 chars + "..."
    if (!apiKey) {
      this.logger.warn(
        'ELEVENLABS_API_KEY is not set — TTS calls will fail at runtime',
      )
    } else {
      this.logger.log(
        `ElevenLabs client initialised (key: ${apiKey.slice(0, 4)}...)`,
      )
    }

    this.client = new ElevenLabsClient({ apiKey: apiKey ?? '' })
    this.cacheDir = path.join(
      this.config.get('TEMP_DIR', { infer: true }),
      'tts-cache',
    )
  }

  // ---------------------------------------------------------------------------
  // synthesize
  // ---------------------------------------------------------------------------

  /**
   * Synthesise `text` with ElevenLabs using `voiceId` and write the resulting
   * MP3 to `outputPath`.  Returns word-level timings alongside the audio.
   *
   * D-10: Results are cached on disk so repeated calls with the same
   * text + voice never hit the ElevenLabs API more than once.
   */
  async synthesize(
    text: string,
    voiceId: string,
    outputPath: string,
  ): Promise<SynthesizeResult> {
    await mkdir(this.cacheDir, { recursive: true })

    // D-10: cache key = sha256(text + voiceId)
    const hash = createHash('sha256')
      .update(text + voiceId)
      .digest('hex')
    const cachedMp3 = path.join(this.cacheDir, `${hash}.mp3`)
    const cachedJson = path.join(this.cacheDir, `${hash}.json`)

    // D-11: Cache hit — skip API call, copy MP3, deserialise timings
    if (await this.fileExists(cachedMp3)) {
      this.logger.log(`TTS cache hit (hash: ${hash.slice(0, 8)})`)
      await copyFile(cachedMp3, outputPath)
      const raw = await readFile(cachedJson, 'utf-8')
      const { words, durationSeconds } = JSON.parse(raw) as {
        words: WordTiming[]
        durationSeconds: number
      }
      return { audioPath: outputPath, durationSeconds, words }
    }

    // Cache miss — call ElevenLabs
    let response: Awaited<
      ReturnType<typeof this.client.textToSpeech.convertWithTimestamps>
    >
    try {
      response = await this.client.textToSpeech.convertWithTimestamps(voiceId, {
        text,
        // D-09: MP3 at 44.1 kHz, 128 kbps
        outputFormat: 'mp3_44100_128',
      })
    } catch (err: unknown) {
      const status =
        (err as Record<string, unknown>).statusCode ??
        (err as Record<string, unknown>).status
      const message = (err as Error).message ?? String(err)

      // TTS-05: actionable human-readable error messages
      if (status === 429) {
        throw new Error(
          'ElevenLabs rate limit exceeded — wait a moment and retry',
        )
      }
      if (status === 401) {
        throw new Error(
          'ElevenLabs API key invalid or missing — check ELEVENLABS_API_KEY in .env',
        )
      }
      if (status === 422) {
        throw new Error(
          `ElevenLabs quota exhausted or invalid input: ${message}`,
        )
      }
      throw new Error(`ElevenLabs TTS failed (${String(status)}): ${message}`)
    }

    if (!response.audioBase64) {
      throw new Error('ElevenLabs returned no audio data')
    }

    const audioBuffer = Buffer.from(response.audioBase64, 'base64')

    // Write the output file
    const outDir = path.dirname(outputPath)
    await mkdir(outDir, { recursive: true })
    await writeFile(outputPath, audioBuffer)

    // Word-level timings
    let words: WordTiming[] = []
    if (
      !response.alignment ||
      !response.alignment.characters ||
      response.alignment.characters.length === 0
    ) {
      this.logger.warn(
        'ElevenLabs returned no character alignment — word timings will be empty',
      )
    } else {
      const alignment: CharacterAlignment = {
        characters: response.alignment.characters,
        characterStartTimesSeconds:
          response.alignment.characterStartTimesSeconds,
        characterEndTimesSeconds: response.alignment.characterEndTimesSeconds,
      }
      words = groupCharactersToWords(text, alignment)
    }

    // Duration: use last word's end time, or estimate from buffer size
    let durationSeconds = 0
    if (words.length > 0) {
      durationSeconds = words[words.length - 1].end
    } else {
      // Rough estimate: MP3 at 128 kbps = 16 000 bytes/s
      durationSeconds = audioBuffer.byteLength / 16_000
    }

    // D-10: write cache files
    await writeFile(cachedMp3, audioBuffer)
    await writeFile(cachedJson, JSON.stringify({ words, durationSeconds }))

    this.logger.log(
      `TTS synthesised ${words.length} words, ${durationSeconds.toFixed(2)}s`,
    )
    return { audioPath: outputPath, durationSeconds, words }
  }

  // ---------------------------------------------------------------------------
  // Premade (free-tier) voices
  // ---------------------------------------------------------------------------

  /**
   * List ElevenLabs premade voices — the built-in ones every plan (including
   * free) can use via the API. Gender comes from each voice's `labels.gender`;
   * voices without a male/female label are skipped so the result can be
   * matched against `audio_message.gender`.
   */
  async getPremadeVoices(): Promise<PremadeVoice[]> {
    if (
      this.premadeCache &&
      Date.now() - this.premadeCache.fetchedAt < PREMADE_CACHE_TTL_MS
    ) {
      return this.premadeCache.voices
    }

    const voices: PremadeVoice[] = []
    try {
      let nextPageToken: string | undefined
      do {
        const page = await this.client.voices.search({
          category: 'premade',
          pageSize: 100,
          nextPageToken,
        })
        for (const v of page.voices) {
          const gender = (v.labels?.gender ?? '').toLowerCase()
          if (gender !== 'male' && gender !== 'female') continue
          voices.push({
            voice_id: v.voiceId,
            label: v.name ?? v.voiceId,
            gender,
          })
        }
        nextPageToken = page.hasMore ? page.nextPageToken : undefined
      } while (nextPageToken)
    } catch (err: unknown) {
      const message = (err as Error).message ?? String(err)
      throw new Error(`Failed to list ElevenLabs premade voices: ${message}`)
    }

    if (voices.length === 0) {
      throw new Error(
        'ElevenLabs returned no premade voices with a male/female gender label',
      )
    }

    this.premadeCache = { voices, fetchedAt: Date.now() }
    this.logger.log(`Loaded ${voices.length} ElevenLabs premade voices`)
    return voices
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await access(filePath, constants.F_OK)
      return true
    } catch {
      return false
    }
  }
}
