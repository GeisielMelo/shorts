// src/modules/caption/caption.service.ts
import { Injectable } from '@nestjs/common'
import type { WordTiming } from '../tts/word-timing.interface'
import type { subtitle_position } from '@database/enums'

/**
 * Style configuration for ASS subtitle rendering.
 * Defaults target TikTok/Reels/Shorts retention best practices:
 * white Arial Bold 48pt with black outline, yellow karaoke highlight,
 * anchored bottom-center (Alignment 2) with enough MarginV to clear the
 * platform UI safe zone, on a PlayResY 1920 canvas.
 */
export interface CaptionStyle {
  fontName: string
  fontSize: number
  /** ASS BGRa hex, e.g. &H00FFFFFF for white */
  primaryColor: string
  /** ASS BGRa hex for karaoke highlight, e.g. &H00FFFF& for yellow */
  highlightColor: string
  /** ASS BGRa hex for text outline, e.g. &H00000000 for black */
  outlineColor: string
  /** Outline/border width in pixels */
  borderWidth: number
  /** ASS numpad alignment (2 = bottom-center, 5 = middle-center, 8 = top-center) */
  alignment: number
  /** Vertical margin in ASS resolution units; meaning depends on alignment */
  marginV: number
}

const DEFAULT_STYLE: CaptionStyle = {
  fontName: 'Arial',
  fontSize: 48,
  primaryColor: '&H00FFFFFF',
  highlightColor: '&H00FFFF&',
  outlineColor: '&H00000000',
  borderWidth: 4,
  alignment: 2,
  marginV: 384,
}

/**
 * Maps the user-facing subtitle position to ASS numpad alignment + vertical
 * margin. PlayResY is 1920 (see buildAss): top/bottom margins are measured
 * from their respective edge; middle alignment ignores MarginV.
 */
export const SUBTITLE_POSITION_STYLE: Record<
  subtitle_position,
  Pick<CaptionStyle, 'alignment' | 'marginV'>
> = {
  top: { alignment: 8, marginV: 160 },
  center: { alignment: 5, marginV: 0 },
  bottom: { alignment: 2, marginV: 384 },
}

@Injectable()
export class CaptionService {
  /**
   * Generate an ASS subtitle file string with word-by-word karaoke highlighting.
   *
   * Each word in `words` gets its own Dialogue event, timed to its start/end.
   * The word is shown in yellow (`\c&H00FFFF&`) then reset to white.
   * Special characters in word text are escaped to prevent ASS format injection (T-03-06).
   *
   * Implements PIPE-04 and D-07/D-08 decisions.
   *
   * @param words  Array of WordTiming from TtsService
   * @param style  Optional style overrides (merged with defaults)
   * @returns      Complete ASS file content as a string
   */
  buildAss(words: WordTiming[], style?: Partial<CaptionStyle>): string {
    const s: CaptionStyle = { ...DEFAULT_STYLE, ...style }

    const header = [
      '[Script Info]',
      'ScriptType: v4.00+',
      'PlayResX: 1080',
      'PlayResY: 1920',
      'ScaledBorderAndShadow: yes',
      '',
      '[V4+ Styles]',
      'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
      `Style: Default,${s.fontName},${s.fontSize},${s.primaryColor},&H000000FF,${s.outlineColor},&H00000000,-1,0,0,0,100,100,0,0,1,${s.borderWidth},0,${s.alignment},10,10,${s.marginV},1`,
      '',
      '[Events]',
      'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ].join('\n')

    const events = words
      .map((w) => {
        const start = this.formatAssTime(w.start)
        const end = this.formatAssTime(w.end)
        const escaped = this.escapeAss(w.word)
        // Highlight the word in yellow (BGR: &H00FFFF& = yellow), reset to white after
        return `Dialogue: 0,${start},${end},Default,,0,0,0,,{\\c&H00FFFF&}${escaped}{\\c&HFFFFFF&}`
      })
      .join('\n')

    return header + '\n' + events
  }

  /**
   * Format seconds as ASS time: H:MM:SS.cc (centiseconds, NOT milliseconds).
   *
   * @param seconds  Time in seconds (e.g. 65.5)
   * @returns        ASS time string (e.g. "0:01:05.50")
   */
  private formatAssTime(seconds: number): string {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = Math.floor(seconds % 60)
    const cs = Math.floor((seconds % 1) * 100)
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
  }

  /**
   * Escape user text before embedding in ASS Dialogue lines (T-03-06 / Pitfall 7).
   *
   * ASS treats `{` as the start of a style override block and `\` as an escape prefix.
   * User-provided narration text may contain these characters, which would corrupt
   * subtitle rendering or inject unintended style overrides.
   *
   * Replacement order is critical: backslash must be replaced first, otherwise
   * subsequent replacements would double-escape the added backslashes.
   *
   * @param text  Raw word text from WordTiming
   * @returns     Escaped text safe for embedding in ASS Dialogue
   */
  private escapeAss(text: string): string {
    return text
      .replace(/\\/g, '\\\\') // backslash first — prevents double-escaping
      .replace(/\{/g, '\\{') // opening brace — starts ASS style override
      .replace(/\}/g, '\\}') // closing brace
      .replace(/\n/g, '\\N') // literal newline to ASS hard newline tag
  }
}
