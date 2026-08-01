import type { WordTiming } from '@common/services/tts/word-timing.interface'
import {
  CaptionService,
  CaptionStyle,
  SUBTITLE_POSITION_STYLE,
} from '@common/services/caption/caption.service'
import { FfmpegService } from '@common/services/ffmpeg/ffmpeg.service'
import { FontService } from '@modules/font/font.service'
import { SettingsService } from '@modules/settings/settings.service'
import type { subtitle_position } from '@database/enums'
import type { TConfigSchema } from '@config/config.schema'
import type { SubtitlesStepResult } from './step-results'
import { Injectable, Logger } from '@nestjs/common'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { ConfigService } from '@nestjs/config'
import { join } from 'node:path'

@Injectable()
export class SubtitlesStep {
  private readonly logger = new Logger(SubtitlesStep.name)

  constructor(
    private readonly config: ConfigService<TConfigSchema, true>,
    private readonly ffmpeg: FfmpegService,
    private readonly captions: CaptionService,
    private readonly fonts: FontService,
    private readonly settings: SettingsService,
  ) {}

  async run(
    jobId: string,
    platform: string,
    mountPath: string,
    words: WordTiming[],
  ): Promise<SubtitlesStepResult> {
    const tempDir = this.config.getOrThrow<string>('TEMP_DIR')
    const assDir = join(tempDir, 'ass')
    await mkdir(assDir, { recursive: true })
    const assPath = join(assDir, `${jobId}.ass`)

    const setting = await this.settings.get()
    // `subtitle_position` is a plain String column; fall back to bottom for
    // any value outside the current enum (e.g. left over from a rollback).
    const positionStyle =
      SUBTITLE_POSITION_STYLE[setting.subtitle_position as subtitle_position] ??
      SUBTITLE_POSITION_STYLE.bottom
    const style: Partial<CaptionStyle> = {
      fontSize: setting.subtitle_size,
      alignment: positionStyle.alignment,
      marginV: positionStyle.marginV,
    }

    // Apply the configured subtitle font, if one is selected. The font file is
    // copied next to the .ass so libass can find it via fontsdir="." (relative
    // to cwd=assDir), avoiding Windows path escaping in the ffmpeg filtergraph.
    const family = this.fonts.getCurrentFamily()
    let fontsDir: string | undefined
    if (family) {
      await copyFile(join(family.dir, family.file), join(assDir, family.file))
      style.fontName = family.label
      fontsDir = '.'
      this.logger.log(`using subtitle font "${family.label}" (${family.file})`)
    }

    const ass = this.captions.buildAss(words, style)
    await writeFile(assPath, ass, 'utf-8')
    this.logger.log(
      `subtitle style: size=${style.fontSize} position=${setting.subtitle_position}`,
    )

    const outputDir = join(
      this.config.getOrThrow<string>('OUTPUT_DIR'),
      platform,
    )
    await mkdir(outputDir, { recursive: true })
    const outputPath = join(outputDir, `${jobId}.mp4`)

    this.logger.log(
      `burning ${words.length}-word ASS into ${mountPath} -> ${outputPath}`,
    )
    await this.ffmpeg.burnCaptions(mountPath, assPath, outputPath, fontsDir)

    return { outputPath }
  }
}
