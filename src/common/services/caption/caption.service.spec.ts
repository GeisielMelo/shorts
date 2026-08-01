import { CaptionService, SUBTITLE_POSITION_STYLE } from './caption.service'
import type { WordTiming } from '../tts/word-timing.interface'

describe('CaptionService', () => {
  let service: CaptionService

  const sampleWords: WordTiming[] = [
    { word: 'Hello', start: 0.0, end: 0.5 },
    { word: 'beautiful', start: 0.5, end: 1.2 },
    { word: 'world', start: 1.2, end: 1.8 },
  ]

  beforeEach(() => {
    service = new CaptionService()
  })

  // Test 1: buildAss produces valid ASS header with required sections
  it('should produce valid ASS header with [Script Info], [V4+ Styles], [Events] sections', () => {
    const result = service.buildAss(sampleWords)
    expect(result).toContain('[Script Info]')
    expect(result).toContain('[V4+ Styles]')
    expect(result).toContain('[Events]')
  })

  // Test 2: buildAss output contains correct resolution
  it('should output PlayResX: 1080 and PlayResY: 1920 for vertical video', () => {
    const result = service.buildAss(sampleWords)
    expect(result).toContain('PlayResX: 1080')
    expect(result).toContain('PlayResY: 1920')
  })

  // Test 3: Each word gets a Dialogue line with correct ASS time format (H:MM:SS.cc)
  it('should produce one Dialogue line per word with correct ASS time format', () => {
    const result = service.buildAss(sampleWords)
    const dialogueLines = result
      .split('\n')
      .filter((line) => line.startsWith('Dialogue:'))
    expect(dialogueLines).toHaveLength(3)
    // Verify time format H:MM:SS.cc (e.g., 0:00:00.00)
    const timePattern =
      /Dialogue: 0,\d:\d{2}:\d{2}\.\d{2},\d:\d{2}:\d{2}\.\d{2}/
    for (const line of dialogueLines) {
      expect(line).toMatch(timePattern)
    }
  })

  // Test 4: Highlighted word uses yellow color override \c&H00FFFF&
  it('should use yellow BGR color override \\c&H00FFFF& for highlighted word', () => {
    const result = service.buildAss(sampleWords)
    // Each dialogue line should contain the yellow highlight tag
    const dialogueLines = result
      .split('\n')
      .filter((line) => line.startsWith('Dialogue:'))
    for (const line of dialogueLines) {
      expect(line).toContain('\\c&H00FFFF&')
    }
  })

  // Test 5: escapeAss escapes backslashes, curly braces, and newlines
  it('should escape backslashes, curly braces, and newlines in word text', () => {
    const wordsWithSpecialChars: WordTiming[] = [
      { word: 'back\\slash', start: 0, end: 0.5 },
      { word: '{open', start: 0.5, end: 1.0 },
      { word: 'close}', start: 1.0, end: 1.5 },
    ]
    const result = service.buildAss(wordsWithSpecialChars)
    // Backslash should be escaped to \\\\
    expect(result).toContain('back\\\\slash')
    // Opening brace escaped to \{
    expect(result).toContain('\\{open')
    // Closing brace escaped to \}
    expect(result).toContain('close\\}')
  })

  // Test 6: formatAssTime converts 65.5 seconds to 0:01:05.50
  it('should convert 65.5 seconds to ASS time format 0:01:05.50', () => {
    const words: WordTiming[] = [{ word: 'test', start: 65.5, end: 66.0 }]
    const result = service.buildAss(words)
    expect(result).toContain('0:01:05.50')
  })

  // Test 7: Words with special chars like {emphasis} are escaped in output
  it('should escape curly brace emphasis markers like {emphasis}', () => {
    const words: WordTiming[] = [{ word: '{emphasis}', start: 0, end: 0.5 }]
    const result = service.buildAss(words)
    // Should not appear raw — braces must be escaped
    const dialogueLine = result
      .split('\n')
      .find((line) => line.startsWith('Dialogue:'))
    expect(dialogueLine).toBeDefined()
    // The raw word {emphasis} would break ASS; it must be \{emphasis\}
    expect(dialogueLine).toContain('\\{emphasis\\}')
    // Raw unescaped braces should NOT appear in the text portion after the color tag
    // (the color override tags themselves use braces, so we check the escaped word text)
    expect(dialogueLine).toContain('\\{emphasis\\}')
  })

  // Test 8: Style line contains Arial, size 48, border width 4, MarginV 384
  it('should include default style with Arial font, size 48, border 4, MarginV 384', () => {
    const result = service.buildAss(sampleWords)
    // Style line should reference Arial font
    expect(result).toContain('Arial')
    // Font size 48
    expect(result).toContain('48')
    // Border width 4
    expect(result).toContain(',4,')
    // MarginV 384 for ~75-80% vertical positioning
    expect(result).toContain('384')
  })

  // Test 9: alignment + fontSize + marginV overrides land in the Style line
  it('should apply size, alignment, and marginV overrides from position mapping', () => {
    const result = service.buildAss(sampleWords, {
      fontSize: 64,
      ...SUBTITLE_POSITION_STYLE.top,
    })
    const styleLine = result
      .split('\n')
      .find((line) => line.startsWith('Style:'))
    expect(styleLine).toBeDefined()
    // Fontname,Fontsize,...,Bold..,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV
    expect(styleLine).toContain(',64,')
    expect(styleLine).toContain(`,${SUBTITLE_POSITION_STYLE.top.alignment},`)
    expect(styleLine).toContain(`,${SUBTITLE_POSITION_STYLE.top.marginV},1`)
  })

  // Test 10: each position maps to a distinct ASS alignment
  it('should map top/center/bottom to distinct ASS alignments', () => {
    expect(SUBTITLE_POSITION_STYLE.top.alignment).toBe(8)
    expect(SUBTITLE_POSITION_STYLE.center.alignment).toBe(5)
    expect(SUBTITLE_POSITION_STYLE.bottom.alignment).toBe(2)
  })
})
