import {
  groupCharactersToWords,
  type CharacterAlignment,
} from './word-grouping'

/**
 * Builds a mock CharacterAlignment that mirrors the shape returned by
 * ElevenLabs convertWithTimestamps: one array entry per character in the
 * string, including space characters.
 *
 * Timing is generated synthetically: each character occupies 0.1 s.
 */
function buildAlignment(str: string): CharacterAlignment {
  const characters: string[] = str.split('')
  const characterStartTimesSeconds: number[] = []
  const characterEndTimesSeconds: number[] = []
  for (let i = 0; i < characters.length; i++) {
    characterStartTimesSeconds.push(parseFloat((i * 0.1).toFixed(3)))
    characterEndTimesSeconds.push(parseFloat((i * 0.1 + 0.1).toFixed(3)))
  }
  return { characters, characterStartTimesSeconds, characterEndTimesSeconds }
}

describe('groupCharactersToWords', () => {
  it('returns 2 WordTimings for "hello world"', () => {
    const text = 'hello world'
    const alignment = buildAlignment(text)
    const result = groupCharactersToWords(text, alignment)

    expect(result.length).toBe(2)
    expect(result.length).toBe(
      text.split(/\s+/).filter((w) => w.length > 0).length,
    )
    expect(result[0].word).toBe('hello')
    expect(result[1].word).toBe('world')

    // "hello" starts at char 0 (t=0.0) and ends at char 4 (t=0.5)
    expect(result[0].start).toBeCloseTo(0.0, 3)
    expect(result[0].end).toBeCloseTo(0.5, 3)

    // "world" starts at char 6 (t=0.6) and ends at char 10 (t=1.1)
    expect(result[1].start).toBeCloseTo(0.6, 3)
    expect(result[1].end).toBeCloseTo(1.1, 3)
  })

  it('returns 5 WordTimings for "one two three four five"', () => {
    const text = 'one two three four five'
    const alignment = buildAlignment(text)
    const result = groupCharactersToWords(text, alignment)

    const expectedWords = text.split(/\s+/).filter((w) => w.length > 0)
    expect(result.length).toBe(5)
    expect(result.length).toBe(expectedWords.length)

    expectedWords.forEach((word, i) => {
      expect(result[i].word).toBe(word)
    })
  })

  it('returns empty array for empty string', () => {
    const text = ''
    const alignment = buildAlignment(text)
    const result = groupCharactersToWords(text, alignment)

    expect(result).toEqual([])
    expect(result.length).toBe(
      text.split(/\s+/).filter((w) => w.length > 0).length,
    )
  })

  it('returns 1 WordTiming for single word "hello"', () => {
    const text = 'hello'
    const alignment = buildAlignment(text)
    const result = groupCharactersToWords(text, alignment)

    expect(result.length).toBe(1)
    expect(result.length).toBe(
      text.split(/\s+/).filter((w) => w.length > 0).length,
    )
    expect(result[0].word).toBe('hello')
    expect(result[0].start).toBeCloseTo(0.0, 3)
    expect(result[0].end).toBeCloseTo(0.5, 3) // chars 0..4, end of char 4 = 0.5
  })

  it('handles multiple spaces "hello  world" (2 words)', () => {
    const text = 'hello  world'
    // Build alignment manually so the two spaces are separate char entries
    const alignment = buildAlignment(text)
    const result = groupCharactersToWords(text, alignment)

    expect(result.length).toBe(2)
    expect(result.length).toBe(
      text.split(/\s+/).filter((w) => w.length > 0).length,
    )
    expect(result[0].word).toBe('hello')
    expect(result[1].word).toBe('world')
  })

  it('result[i].word always matches the expected word from split', () => {
    const text = 'the quick brown fox'
    const alignment = buildAlignment(text)
    const result = groupCharactersToWords(text, alignment)

    const expectedWords = text.split(/\s+/).filter((w) => w.length > 0)
    expect(result.length).toBe(expectedWords.length)
    result.forEach((wt, i) => {
      expect(wt.word).toBe(expectedWords[i])
    })
  })

  it('start time of each word matches start time of its first character', () => {
    const text = 'ab cd'
    // a=0.0, b=0.1, space=0.2, c=0.3, d=0.4
    const alignment = buildAlignment(text)
    const result = groupCharactersToWords(text, alignment)

    expect(result.length).toBe(2)
    // "ab" starts at char index 0 -> t=0.0
    expect(result[0].start).toBeCloseTo(0.0, 3)
    // "cd" starts at char index 3 -> t=0.3
    expect(result[1].start).toBeCloseTo(0.3, 3)
  })

  it('end time of each word matches end time of its last character', () => {
    const text = 'ab cd'
    // end of 'b' (char index 1) = 0.2; end of 'd' (char index 4) = 0.5
    const alignment = buildAlignment(text)
    const result = groupCharactersToWords(text, alignment)

    expect(result.length).toBe(2)
    expect(result[0].end).toBeCloseTo(0.2, 3)
    expect(result[1].end).toBeCloseTo(0.5, 3)
  })
})
