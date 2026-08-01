import { EventEmitter } from 'events'

jest.mock(
  'ffprobe-static',
  () => ({
    path: '/mock/ffprobe',
  }),
  { virtual: true },
)

jest.mock('child_process', () => ({
  spawn: jest.fn(),
}))

import { FfprobeService } from './ffprobe.service'
import { spawn } from 'child_process'

const mockSpawn = jest.mocked(spawn)

function createMockProcess(options: {
  stdoutData?: string
  stderrData?: string
  exitCode?: number
  emitError?: Error
  delayMs?: number
}) {
  const proc = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter
    stderr: EventEmitter
    kill: ReturnType<typeof jest.fn>
  }
  proc.stdout = new EventEmitter()
  proc.stderr = new EventEmitter()
  proc.kill = jest.fn()

  const {
    stdoutData,
    stderrData,
    exitCode = 0,
    emitError,
    delayMs = 0,
  } = options

  const emit = () => {
    if (emitError) {
      proc.emit('error', emitError)
      return
    }
    if (stderrData) {
      proc.stderr.emit('data', Buffer.from(stderrData))
    }
    if (stdoutData) {
      proc.stdout.emit('data', Buffer.from(stdoutData))
    }
    proc.emit('close', exitCode)
  }

  if (delayMs > 0) {
    setTimeout(emit, delayMs)
  } else {
    setImmediate(emit)
  }

  return proc
}

describe('FfprobeService', () => {
  let service: FfprobeService

  beforeEach(() => {
    service = new FfprobeService()
    jest.clearAllMocks()
  })

  it('should resolve with durationSeconds on successful probe', async () => {
    const jsonOutput = JSON.stringify({
      format: { duration: '120.5' },
    })
    mockSpawn.mockReturnValue(
      createMockProcess({ stdoutData: jsonOutput }) as any,
    )

    const result = await service.probe('https://example.com/video.mp4')

    expect(result.durationSeconds).toBe(120.5)
    expect(mockSpawn).toHaveBeenCalledWith(
      '/mock/ffprobe',
      [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        'https://example.com/video.mp4',
      ],
      { shell: false },
    )
  })

  it('should reject with a clear human-readable message when ffprobe exits with non-zero code', async () => {
    mockSpawn.mockReturnValue(
      createMockProcess({ stderrData: 'No such file', exitCode: 1 }) as any,
    )

    await expect(service.probe('https://example.com/bad.mp4')).rejects.toThrow(
      'Could not determine video duration — ffprobe exited with code 1',
    )
  })

  it('should reject with a clear message when ffprobe returns invalid JSON', async () => {
    mockSpawn.mockReturnValue(
      createMockProcess({ stdoutData: 'not-json', exitCode: 0 }) as any,
    )

    await expect(
      service.probe('https://example.com/video.mp4'),
    ).rejects.toThrow(
      'Could not determine video duration — ffprobe output was not valid JSON',
    )
  })

  it('should reject with a clear message when ffprobe returns no valid duration', async () => {
    const jsonOutput = JSON.stringify({ format: {} })
    mockSpawn.mockReturnValue(
      createMockProcess({ stdoutData: jsonOutput, exitCode: 0 }) as any,
    )

    await expect(
      service.probe('https://example.com/video.mp4'),
    ).rejects.toThrow(
      'Could not determine video duration — ffprobe returned no valid duration value',
    )
  })

  it('should reject when ffprobe times out and kill the process', async () => {
    jest.useFakeTimers()

    const proc = createMockProcess({ delayMs: 99999 })
    mockSpawn.mockReturnValue(proc as any)

    const probePromise = service.probe(
      'https://slow.example.com/video.mp4',
      100,
    )

    jest.advanceTimersByTime(200)

    await expect(probePromise).rejects.toThrow(
      'ffprobe timed out after 100ms for URL: https://slow.example.com/video.mp4',
    )
    expect(proc.kill).toHaveBeenCalled()

    jest.useRealTimers()
  })

  it('should reject with the spawn error when process fails to start', async () => {
    mockSpawn.mockReturnValue(
      createMockProcess({ emitError: new Error('spawn ENOENT') }) as any,
    )

    await expect(
      service.probe('https://example.com/video.mp4'),
    ).rejects.toThrow('spawn ENOENT')
  })
})
