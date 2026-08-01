// src/modules/youtube/youtube.service.ts
import { Injectable, Logger } from '@nestjs/common'
import { spawn } from 'child_process'
import { existsSync, statSync } from 'fs'
import { unlink } from 'fs/promises'
import * as path from 'path'

/**
 * Metadata returned by `yt-dlp --dump-single-json` after narrowing to the
 * fields Shot Fic persists in `video_source`.
 */
export interface YoutubeMetadata {
  videoId: string
  title: string
  durationSeconds: number
  url: string
}

interface YtDlpJson {
  id?: string
  title?: string
  duration?: number
  webpage_url?: string
}

@Injectable()
export class YoutubeService {
  private readonly logger = new Logger(YoutubeService.name)
  private readonly ytDlpPath: string
  private readonly ffmpegDir: string

  constructor() {
    // yt-dlp lives in C:\Packages\yt-dlp\bin (installed out-of-tree).
    // Windows uses .exe; all other platforms use the plain name.
    const binName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
    this.ytDlpPath = path.join('C:\\Packages\\yt-dlp\\bin', binName)

    // yt-dlp needs a DIRECTORY for --ffmpeg-location, not a binary path.
    // ffmpeg-static exports the full path to the binary; take its dirname.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ffmpegStaticPath = require('ffmpeg-static') as string
    this.ffmpegDir = path.dirname(ffmpegStaticPath)
  }

  /**
   * Fetch YouTube metadata (title, duration, uploader, thumbnail, etc.) for a
   * URL via `yt-dlp --dump-single-json --skip-download`. Does NOT download the
   * video. Times out after `timeoutMs` and kills the child on timeout.
   */
  async getMetadata(url: string, timeoutMs = 30_000): Promise<YoutubeMetadata> {
    this.assertBinaryPresent()

    const args = [
      '--dump-single-json',
      '--no-playlist',
      '--skip-download',
      '--no-warnings',
      '--no-call-home',
      '--socket-timeout',
      '30',
      '--retries',
      '3',
      '--no-progress',
      '--',
      url,
    ]

    this.logger.log(`yt-dlp metadata: ${url}`)

    const stdout = await this.spawnYtDlp(args, timeoutMs)

    let parsed: YtDlpJson
    try {
      parsed = JSON.parse(stdout) as YtDlpJson
    } catch {
      throw new Error(
        'yt-dlp returned non-JSON output while fetching metadata.',
      )
    }

    if (!parsed.id || typeof parsed.id !== 'string') {
      throw new Error('yt-dlp metadata missing required field `id` (video id).')
    }
    if (!parsed.title || typeof parsed.title !== 'string') {
      throw new Error('yt-dlp metadata missing required field `title`.')
    }
    if (
      typeof parsed.duration !== 'number' ||
      !isFinite(parsed.duration) ||
      parsed.duration <= 0
    ) {
      throw new Error('yt-dlp metadata missing or invalid `duration`.')
    }
    if (!parsed.webpage_url || typeof parsed.webpage_url !== 'string') {
      throw new Error('yt-dlp metadata missing required field `webpage_url`.')
    }

    return {
      videoId: parsed.id,
      title: parsed.title,
      durationSeconds: parsed.duration,
      url: parsed.webpage_url,
    }
  }

  /**
   * Download a YouTube video to `destPath` as mp4. Uses yt-dlp's format
   * selector to prefer H.264+AAC mp4 so downstream ffmpeg doesn't need to
   * transcode. `--ffmpeg-location` points at the ffmpeg-static directory so
   * yt-dlp can remux `bestvideo+bestaudio` into a single mp4.
   *
   * On timeout or non-zero exit, the partial destination file is unlinked.
   */
  async download(
    url: string,
    destPath: string,
    timeoutMs = 600_000,
  ): Promise<void> {
    this.assertBinaryPresent()

    const args = [
      '-f',
      'bestvideo[ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]/best[ext=mp4]/best',
      '--merge-output-format',
      'mp4',
      '--no-playlist',
      '--no-warnings',
      '--no-call-home',
      '--no-progress',
      '--no-mtime',
      '--socket-timeout',
      '30',
      '--retries',
      '3',
      '--ffmpeg-location',
      this.ffmpegDir,
      '-o',
      destPath,
      '--',
      url,
    ]

    this.logger.log(`yt-dlp download: ${url} -> ${destPath}`)

    try {
      await this.spawnYtDlp(args, timeoutMs)
    } catch (err) {
      // Cleanup partial file on any failure (no half-written mp4 left on disk)
      try {
        await unlink(destPath)
      } catch {
        /* ignore */
      }
      throw err
    }

    if (!existsSync(destPath) || statSync(destPath).size === 0) {
      try {
        await unlink(destPath)
      } catch {
        /* ignore */
      }
      throw new Error(
        `yt-dlp exited successfully but ${destPath} is missing or empty. ` +
          `The URL may point to a video yt-dlp cannot download in the requested format.`,
      )
    }

    this.logger.log(
      `yt-dlp download complete: ${destPath} (${statSync(destPath).size} bytes)`,
    )
  }

  /**
   * Canonical spawn wrapper — mirrors FfprobeService:
   *   { shell: false }, stderr collection, timer-based timeout with proc.kill(),
   *   code === null guard for signal-killed children, non-zero exit rejection
   *   with stderr in the error message.
   */
  private spawnYtDlp(args: string[], timeoutMs: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const proc = spawn(this.ytDlpPath, args, { shell: false })
      const stdoutChunks: Buffer[] = []
      const stderrChunks: Buffer[] = []
      let settled = false

      proc.stdout.on('data', (chunk: Buffer) => stdoutChunks.push(chunk))
      proc.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk))

      const timer = setTimeout(() => {
        settled = true
        proc.kill()
        reject(new Error(`yt-dlp timed out after ${timeoutMs}ms`))
      }, timeoutMs)

      proc.on('error', (err) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        // ENOENT → missing binary; translate to the user-friendly message.
        const msg = err instanceof Error ? err.message : String(err)
        if (/ENOENT/.test(msg)) {
          reject(
            new Error(
              `yt-dlp binary not found at ${this.ytDlpPath}; install yt-dlp into C:\\Packages\\yt-dlp\\bin.`,
            ),
          )
          return
        }
        reject(err)
      })

      proc.on('close', (code) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        // code === null means killed by signal (timeout path already rejected).
        if (code === null) return
        if (code !== 0) {
          const stderr = Buffer.concat(stderrChunks).toString()
          reject(
            new Error(
              `yt-dlp exited with code ${code}. Details: ${stderr.trim() || '(no stderr output)'}`,
            ),
          )
          return
        }
        resolve(Buffer.concat(stdoutChunks).toString())
      })
    })
  }

  /**
   * Fail fast with a clear message if the binary is missing.
   * Caught and rethrown inside the Promise for consistent error shape.
   */
  private assertBinaryPresent(): void {
    if (!existsSync(this.ytDlpPath)) {
      throw new Error(
        `yt-dlp binary not found at ${this.ytDlpPath}; install yt-dlp into C:\\Packages\\yt-dlp\\bin.`,
      )
    }
  }
}
