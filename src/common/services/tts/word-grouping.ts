// src/modules/tts/word-grouping.ts
import type { WordTiming } from './word-timing.interface'

export interface CharacterAlignment {
  characters: string[]
  characterStartTimesSeconds: number[]
  characterEndTimesSeconds: number[]
}

/**
 * Groups character-level alignment data (as returned by ElevenLabs
 * convertWithTimestamps) into word-level WordTiming objects.
 *
 * The alignment arrays include one entry per character, including space
 * characters between words.  This function iterates the words derived from
 * `text.split(/\s+/)` and walks the character arrays in lockstep, skipping
 * whitespace entries and collecting start/end times for each word.
 */
export function groupCharactersToWords(
  text: string,
  alignment: CharacterAlignment,
): WordTiming[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0)
  if (words.length === 0) return []

  const chars = alignment.characters
  const starts = alignment.characterStartTimesSeconds
  const ends = alignment.characterEndTimesSeconds

  const result: WordTiming[] = []
  let charIndex = 0

  for (const word of words) {
    // Skip whitespace characters in alignment array (spaces between words)
    while (charIndex < chars.length && chars[charIndex].trim() === '') {
      charIndex++
    }

    const wordStart = starts[charIndex] ?? 0
    let wordEnd = ends[charIndex] ?? 0

    // Advance through the remaining characters of this word
    for (let i = 1; i < word.length; i++) {
      charIndex++
      if (charIndex < chars.length) {
        wordEnd = ends[charIndex] ?? wordEnd
      }
    }

    result.push({ word, start: wordStart, end: wordEnd })
    charIndex++ // move past the last character of this word
  }

  return result
}
