// src/modules/ffprobe/ffprobe.service.ts
import { Injectable } from '@nestjs/common'
import { spawn } from 'child_process'
import { path as ffprobePath } from 'ffprobe-static'

export interface ProbeResult {
  durationSeconds: number
  width?: number
  height?: number
  codecName?: string
  pixFmt?: string
}

@Injectable()
export class FfprobeService {
  async probe(url: string, timeoutMs = 30_000): Promise<ProbeResult> {
    return new Promise((resolve, reject) => {
      const proc = spawn(
        ffprobePath,
        [
          '-v',
          'quiet',
          '-print_format',
          'json',
          '-show_format',
          '-show_streams',
          url,
        ],
        { shell: false },
      )
      const stdoutChunks: Buffer[] = []
      const stderrChunks: Buffer[] = []
      proc.stdout.on('data', (chunk: Buffer) => stdoutChunks.push(chunk))
      proc.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk))
      const timer = setTimeout(() => {
        proc.kill()
        reject(
          new Error(`ffprobe timed out after ${timeoutMs}ms for URL: ${url}`),
        )
      }, timeoutMs)
      proc.on('error', (err) => {
        clearTimeout(timer)
        reject(err)
      })
      proc.on('close', (code) => {
        clearTimeout(timer)
        // code === null means killed by signal (timeout path already rejected)
        if (code === null) return
        if (code !== 0) {
          const stderr = Buffer.concat(stderrChunks).toString()
          reject(
            new Error(
              `Could not determine video duration — ffprobe exited with code ${code}. ` +
                `Check that the URL is a valid, reachable video file. Details: ${stderr || '(no stderr output)'}`,
            ),
          )
          return
        }
        try {
          const data = JSON.parse(Buffer.concat(stdoutChunks).toString()) as {
            format?: { duration?: string }
            streams?: Array<{
              width?: number
              height?: number
              codec_name?: string
              pix_fmt?: string
              codec_type?: string
            }>
          }
          const duration = parseFloat(data?.format?.duration ?? '')
          if (!isFinite(duration) || duration <= 0) {
            reject(
              new Error(
                'Could not determine video duration — ffprobe returned no valid duration value. ' +
                  'The URL may point to a non-video file or an unsupported format.',
              ),
            )
            return
          }
          const result: ProbeResult = { durationSeconds: duration }
          const videoStream = data.streams?.find(
            (s) => s.codec_type === 'video',
          )
          if (videoStream) {
            if (videoStream.width !== undefined)
              result.width = videoStream.width
            if (videoStream.height !== undefined)
              result.height = videoStream.height
            if (videoStream.codec_name !== undefined)
              result.codecName = videoStream.codec_name
            if (videoStream.pix_fmt !== undefined)
              result.pixFmt = videoStream.pix_fmt
          }
          resolve(result)
        } catch {
          reject(
            new Error(
              'Could not determine video duration — ffprobe output was not valid JSON.',
            ),
          )
        }
      })
    })
  }
}
