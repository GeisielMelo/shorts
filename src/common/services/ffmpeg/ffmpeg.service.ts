// src/modules/ffmpeg/ffmpeg.service.ts
import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ChildProcess, spawn } from 'child_process'
import * as path from 'path'
import type { TConfigSchema } from '@config/config.schema'
import { FfprobeService } from '../ffprobe/ffprobe.service'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ffmpegStatic = require('ffmpeg-static') as string

@Injectable()
export class FfmpegService implements OnApplicationShutdown {
  private readonly logger = new Logger(FfmpegService.name)
  private readonly ffmpegPath: string
  private readonly timeoutMs: number
  private readonly activeProcesses = new Set<ChildProcess>()

  constructor(
    private readonly config: ConfigService<TConfigSchema, true>,
    private readonly ffprobeService: FfprobeService,
  ) {
    this.ffmpegPath = ffmpegStatic
    this.timeoutMs = this.config.get('FFMPEG_TIMEOUT_MS')
  }

  private runFfmpeg(
    args: string[],
    timeoutMs: number,
    cwd?: string,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger.debug(`Running ffmpeg with args: ${args.join(' ')}`)
      const proc = spawn(this.ffmpegPath, args, { shell: false, cwd })
      this.activeProcesses.add(proc)

      const stderrChunks: Buffer[] = []

      // Drain stdout to prevent backpressure
      proc.stdout.on('data', () => {})
      proc.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk))

      const timer = setTimeout(() => {
        proc.kill('SIGKILL')
        this.activeProcesses.delete(proc)
        const captured = Buffer.concat(stderrChunks).toString()
        reject(
          new Error(
            `ffmpeg timed out after ${timeoutMs}ms. Partial stderr: ${captured.slice(-300)}`,
          ),
        )
      }, timeoutMs)

      proc.on('error', (err) => {
        this.activeProcesses.delete(proc)
        clearTimeout(timer)
        reject(err)
      })

      proc.on('close', (code) => {
        this.activeProcesses.delete(proc)
        clearTimeout(timer)
        // code !== null check is CRITICAL: SIGKILL on Windows returns code=null
        if (code !== 0 && code !== null) {
          const stderr = Buffer.concat(stderrChunks).toString()
          reject(
            new Error(
              `ffmpeg exited with code ${code}. stderr: ${stderr.slice(-500)}`,
            ),
          )
          return
        }
        resolve()
      })
    })
  }

  /**
   * Convert input video to 9:16 (1080x1920) vertical format.
   * Crops to correct aspect ratio then scales to target resolution.
   * After conversion, validates output dimensions via ffprobe (PIPE-02).
   */
  async convertTo9x16(input: string, output: string): Promise<void> {
    const args = [
      '-y',
      '-i',
      input,
      '-vf',
      'crop=ih*9/16:ih,scale=1080:1920',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'fast',
      '-crf',
      '23',
      output,
    ]
    await this.runFfmpeg(args, this.timeoutMs)

    // Post-conversion validation per D-05 / PIPE-02
    const probeResult = await this.ffprobeService.probe(output)
    if (probeResult.width !== 1080 || probeResult.height !== 1920) {
      throw new Error(
        `convertTo9x16: output dimensions mismatch — expected 1080x1920 but got ${probeResult.width ?? 'unknown'}x${probeResult.height ?? 'unknown'}`,
      )
    }
  }

  /**
   * Merge video and audio streams into a single output file.
   * Uses -c:v copy since video is already encoded from convertTo9x16.
   * Audio is re-encoded to AAC at 44100 Hz with drift prevention flags.
   */
  async mergeAudioVideo(
    videoPath: string,
    audioPath: string,
    output: string,
  ): Promise<void> {
    const args = [
      '-y',
      '-i',
      videoPath,
      '-i',
      audioPath,
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-ar',
      '44100',
      '-async',
      '1',
      '-vsync',
      'cfr',
      output,
    ]
    await this.runFfmpeg(args, this.timeoutMs)
  }

  /**
   * Merge video + narration with an optional looping background soundtrack.
   * Without a soundtrack, delegates to mergeAudioVideo.
   * With a soundtrack, mixes narration (volume 1.0) and soundtrack
   * (volume `soundtrackVolume`) via amix; -shortest ensures the output
   * stops with the narration so the looped track does not overshoot.
   */
  async mergeAudioVideoWithSoundtrack(
    videoPath: string,
    narrationPath: string,
    soundtrackPath: string | undefined,
    output: string,
    soundtrackVolume: number,
  ): Promise<void> {
    if (!soundtrackPath) {
      return this.mergeAudioVideo(videoPath, narrationPath, output)
    }

    const args = [
      '-y',
      '-i',
      videoPath,
      '-i',
      narrationPath,
      '-stream_loop',
      '-1',
      '-i',
      soundtrackPath,
      '-filter_complex',
      `[1:a]volume=1.0[a1];[2:a]volume=${soundtrackVolume}[a2];[a1][a2]amix=inputs=2:duration=first:dropout_transition=0[aout]`,
      '-map',
      '0:v',
      '-map',
      '[aout]',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-ar',
      '44100',
      '-shortest',
      output,
    ]
    await this.runFfmpeg(args, this.timeoutMs)
  }

  /**
   * Burn ASS subtitle captions into the video using libass.
   * Uses cwd=assDir with bare assFilename to avoid Windows path escaping issues
   * with the ffmpeg subtitles= filter (absolute paths with drive letters fail on Windows).
   */
  async burnCaptions(
    videoPath: string,
    assPath: string,
    output: string,
    fontsDir?: string,
  ): Promise<void> {
    const assDir = path.dirname(assPath)
    const assFilename = path.basename(assPath)
    // fontsDir lets libass load a custom font file. It is kept relative (".")
    // and resolved against cwd=assDir to avoid Windows drive-letter escaping
    // in the filtergraph (same reason the .ass path is passed bare).
    const subtitlesFilter = fontsDir
      ? `subtitles=${assFilename}:fontsdir=${fontsDir}`
      : `subtitles=${assFilename}`
    const args = [
      '-y',
      '-i',
      videoPath,
      '-vf',
      subtitlesFilter,
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'fast',
      '-crf',
      '23',
      '-c:a',
      'copy',
      output,
    ]
    await this.runFfmpeg(args, this.timeoutMs, assDir)
  }

  /**
   * Cut the video to the specified duration (narration length).
   * Adds 100ms padding to avoid off-by-one frame issues.
   * Re-encodes (not -c:v copy) for precise duration cut (PIPE-06).
   * Applies -movflags +faststart for streaming-compatible output (PIPE-11).
   */
  async cutToDuration(
    input: string,
    durationSeconds: number,
    output: string,
  ): Promise<void> {
    // 100ms padding per Pitfall 4 to avoid last-frame precision issues
    const safeDuration = durationSeconds + 0.1
    const args = [
      '-y',
      '-i',
      input,
      '-t',
      safeDuration.toString(),
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'fast',
      '-crf',
      '23',
      '-c:a',
      'aac',
      '-ar',
      '44100',
      '-movflags',
      '+faststart',
      output,
    ]
    await this.runFfmpeg(args, this.timeoutMs)
  }

  /**
   * Cut [startSeconds, startSeconds + durationSeconds] from input into output.
   * Re-encodes (not -c copy) so the cut is precise even when start does not
   * land on a keyframe; this is slower but avoids the audio-drift artifacts
   * stream-copy produces on non-keyframe seeks.
   * Validates output duration is within +/-0.5s of the requested length.
   */
  async cutSegment(
    input: string,
    startSeconds: number,
    durationSeconds: number,
    output: string,
  ): Promise<void> {
    const args = [
      '-y',
      '-ss',
      startSeconds.toString(),
      '-i',
      input,
      '-t',
      durationSeconds.toString(),
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-c:a',
      'aac',
      '-ar',
      '44100',
      '-movflags',
      '+faststart',
      output,
    ]
    await this.runFfmpeg(args, this.timeoutMs)

    const probe = await this.ffprobeService.probe(output)
    if (Math.abs(probe.durationSeconds - durationSeconds) > 0.5) {
      throw new Error(
        `cutSegment: output duration mismatch - expected ${durationSeconds.toFixed(2)}s but got ${probe.durationSeconds.toFixed(2)}s`,
      )
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.activeProcesses.size === 0) return

    this.logger.log(
      `Shutdown: waiting for ${this.activeProcesses.size} active ffmpeg process(es)`,
    )

    const waitForAll = Promise.all(
      [...this.activeProcesses].map(
        (proc) =>
          new Promise<void>((resolve) => {
            if (proc.exitCode !== null || proc.killed) {
              resolve()
              return
            }
            proc.on('close', () => resolve())
            proc.on('error', () => resolve())
          }),
      ),
    )

    const timeout = new Promise<void>((resolve) =>
      setTimeout(() => {
        for (const proc of this.activeProcesses) {
          if (!proc.killed) {
            this.logger.warn(`Force-killing ffmpeg process (pid=${proc.pid})`)
            proc.kill('SIGKILL')
          }
        }
        resolve()
      }, this.timeoutMs),
    )

    await Promise.race([waitForAll, timeout])
    this.logger.log('Shutdown: all ffmpeg processes drained')
  }
}
