import * as os from 'os'
import * as path from 'path'
import * as fs from 'fs/promises'

const mockConvertWithTimestamps = jest.fn()
const mockVoicesSearch = jest.fn()

jest.mock('@elevenlabs/elevenlabs-js', () => {
  class ElevenLabsClient {
    textToSpeech = { convertWithTimestamps: mockConvertWithTimestamps }
    voices = { search: mockVoicesSearch }
  }
  return { ElevenLabsClient }
})

import { TtsService } from './tts.service'
import type { ConfigService } from '@nestjs/config'
import type { TConfigSchema } from '@config/config.schema'

function makeConfigService(overrides: Record<string, unknown> = {}) {
  const defaults: Record<string, unknown> = {
    ELEVENLABS_API_KEY: 'test-key-1234',
    TEMP_DIR: path.join(os.tmpdir(), `tts-spec-${process.pid}`),
  }
  const map = { ...defaults, ...overrides }
  return {
    get: (key: string) => map[key],
  } as unknown as ConfigService<TConfigSchema, true>
}

function fakeMp3Base64(): string {
  return Buffer.from([0xff, 0xfb, 0x90, 0x00, 0x00, 0x00, 0x00, 0x00]).toString(
    'base64',
  )
}

function fakeAlignment(text: string) {
  const chars = text.split('')
  const characterStartTimesSeconds: number[] = []
  const characterEndTimesSeconds: number[] = []
  for (let i = 0; i < chars.length; i++) {
    characterStartTimesSeconds.push(parseFloat((i * 0.1).toFixed(3)))
    characterEndTimesSeconds.push(parseFloat((i * 0.1 + 0.1).toFixed(3)))
  }
  return {
    characters: chars,
    characterStartTimesSeconds,
    characterEndTimesSeconds,
  }
}

describe('TtsService', () => {
  let service: TtsService
  let tempDir: string
  let outputPath: string

  beforeEach(async () => {
    jest.clearAllMocks()

    tempDir = path.join(os.tmpdir(), `tts-spec-${process.pid}`)
    outputPath = path.join(tempDir, 'test-output.mp3')

    service = new TtsService(makeConfigService({ TEMP_DIR: tempDir }))
  })

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true })
  })

  it('synthesize writes MP3 file and returns correct word count', async () => {
    const text = 'hello world'
    const alignment = fakeAlignment(text)

    mockConvertWithTimestamps.mockResolvedValueOnce({
      audioBase64: fakeMp3Base64(),
      alignment,
    })

    const result = await service.synthesize(text, 'voice-1', outputPath)

    const stat = await fs.stat(outputPath)
    expect(stat.size).toBeGreaterThan(0)

    expect(result.audioPath).toBe(outputPath)
    expect(result.words.length).toBe(2)
    expect(result.words[0].word).toBe('hello')
    expect(result.words[1].word).toBe('world')
    expect(result.durationSeconds).toBeGreaterThan(0)
  })

  it('cache hit skips API call (convertWithTimestamps not called second time)', async () => {
    const text = 'cache test'
    const alignment = fakeAlignment(text)

    mockConvertWithTimestamps.mockResolvedValueOnce({
      audioBase64: fakeMp3Base64(),
      alignment,
    })

    const first = await service.synthesize(text, 'voice-1', outputPath)
    expect(mockConvertWithTimestamps).toHaveBeenCalledTimes(1)

    const outputPath2 = path.join(tempDir, 'test-output-2.mp3')
    const second = await service.synthesize(text, 'voice-1', outputPath2)
    expect(mockConvertWithTimestamps).toHaveBeenCalledTimes(1)

    expect(second.words.length).toBe(first.words.length)
    expect(second.durationSeconds).toBe(first.durationSeconds)
  })

  it('429 error produces rate-limit message', async () => {
    mockConvertWithTimestamps.mockRejectedValueOnce(
      Object.assign(new Error('Too Many Requests'), { statusCode: 429 }),
    )

    await expect(
      service.synthesize('hello', 'voice-1', outputPath),
    ).rejects.toThrow('rate limit exceeded')
  })

  it('401 error produces API key message', async () => {
    mockConvertWithTimestamps.mockRejectedValueOnce(
      Object.assign(new Error('Unauthorized'), { statusCode: 401 }),
    )

    await expect(
      service.synthesize('hello', 'voice-1', outputPath),
    ).rejects.toThrow('API key invalid or missing')
  })

  it('422 error produces quota/invalid input message', async () => {
    mockConvertWithTimestamps.mockRejectedValueOnce(
      Object.assign(new Error('Unprocessable Entity'), { statusCode: 422 }),
    )

    await expect(
      service.synthesize('hello', 'voice-1', outputPath),
    ).rejects.toThrow('quota exhausted or invalid input')
  })

  it('missing alignment produces empty words array', async () => {
    mockConvertWithTimestamps.mockResolvedValueOnce({
      audioBase64: fakeMp3Base64(),
      alignment: null,
    })

    const result = await service.synthesize('hello', 'voice-1', outputPath)
    expect(result.words).toEqual([])
  })

  describe('getPremadeVoices', () => {
    it('maps voices, keeps only male/female labels, and paginates', async () => {
      mockVoicesSearch
        .mockResolvedValueOnce({
          voices: [
            { voiceId: 'a', name: 'Sarah', labels: { gender: 'female' } },
            { voiceId: 'b', name: 'River', labels: { gender: 'non-binary' } },
          ],
          hasMore: true,
          nextPageToken: 'tok',
        })
        .mockResolvedValueOnce({
          voices: [{ voiceId: 'c', name: 'Liam', labels: { gender: 'Male' } }],
          hasMore: false,
        })

      const voices = await service.getPremadeVoices()

      expect(voices).toEqual([
        { voice_id: 'a', label: 'Sarah', gender: 'female' },
        { voice_id: 'c', label: 'Liam', gender: 'male' },
      ])
      expect(mockVoicesSearch).toHaveBeenCalledTimes(2)
      expect(mockVoicesSearch).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'premade' }),
      )
    })

    it('caches the list so a second call skips the API', async () => {
      mockVoicesSearch.mockResolvedValueOnce({
        voices: [{ voiceId: 'a', name: 'Sarah', labels: { gender: 'female' } }],
        hasMore: false,
      })

      await service.getPremadeVoices()
      const again = await service.getPremadeVoices()

      expect(mockVoicesSearch).toHaveBeenCalledTimes(1)
      expect(again).toHaveLength(1)
    })

    it('wraps API failures in an actionable error', async () => {
      mockVoicesSearch.mockRejectedValueOnce(new Error('boom'))

      await expect(service.getPremadeVoices()).rejects.toThrow(
        'Failed to list ElevenLabs premade voices: boom',
      )
    })

    it('rejects when no voice has a usable gender label', async () => {
      mockVoicesSearch.mockResolvedValueOnce({
        voices: [{ voiceId: 'b', name: 'River', labels: {} }],
        hasMore: false,
      })

      await expect(service.getPremadeVoices()).rejects.toThrow(
        'no premade voices with a male/female gender label',
      )
    })
  })
})
