import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { TtsService } from '@common/services/tts/tts.service'
import { SettingsService } from '@modules/settings/settings.service'
import type { TConfigSchema } from '@config/config.schema'
import { AudioMessageSelector } from '../selectors/audio-message.selector'
import type { AudioStepResult } from './step-results'
import type { platform } from '@database/enums'

@Injectable()
export class AudioStep {
  private readonly logger = new Logger(AudioStep.name)

  constructor(
    private readonly prisma: PrismaClientService,
    private readonly config: ConfigService<TConfigSchema, true>,
    private readonly tts: TtsService,
    private readonly settings: SettingsService,
    private readonly audioSelector: AudioMessageSelector,
  ) {}

  async run(jobId: string): Promise<AudioStepResult> {
    const job = await this.prisma.video_job.findUniqueOrThrow({
      where: { id: jobId },
    })

    const message = await this.audioSelector.pick(
      job.platform as platform,
      job.audio_message_id,
    )
    this.logger.log(`job ${jobId} audio_message=${message.id}`)

    const voiceId = await this.resolveVoiceId(job.voice_id, message.gender)

    const tempDir = this.config.getOrThrow<string>('TEMP_DIR')
    const audioDir = join(tempDir, 'audio')
    await mkdir(audioDir, { recursive: true })
    const target = join(audioDir, `${message.id}.mp3`)

    this.logger.log(`synthesising audio_message ${message.id} -> ${target}`)
    const result = await this.tts.synthesize(message.value, voiceId, target)

    // Persist the voice actually used: when premium voices are disabled the
    // synthesised voice may differ from the one the job was enqueued with.
    await this.prisma.video_job.update({
      where: { id: jobId },
      data: {
        audio_message_id: message.id,
        voice_id: voiceId,
        current_step: 'background',
      },
    })

    return {
      audioMessageId: message.id,
      audioPath: result.audioPath,
      durationSeconds: result.durationSeconds,
      words: result.words,
    }
  }

  /**
   * Decide which ElevenLabs voice to synthesise with, honouring the
   * "use premium voices" setting at processing time (not enqueue time), so
   * jobs created before the switch was toggled — e.g. ones that failed with a
   * 402 — still resolve to a usable voice on requeue.
   */
  private async resolveVoiceId(
    jobVoiceId: string,
    messageGender: string,
  ): Promise<string> {
    const { use_premium_voices } = await this.settings.get()
    if (use_premium_voices) return jobVoiceId

    const premade = await this.tts.getPremadeVoices()
    if (premade.some((v) => v.voice_id === jobVoiceId)) return jobVoiceId

    const fallback = premade.find((v) => v.gender === messageGender)
    if (!fallback) {
      throw new Error(
        `no ElevenLabs premade voice available for gender ${messageGender}`,
      )
    }
    this.logger.warn(
      `premium voices disabled: replacing voice ${jobVoiceId} with premade ` +
        `${fallback.label} (${fallback.voice_id}) for gender ${messageGender}`,
    )
    return fallback.voice_id
  }
}
