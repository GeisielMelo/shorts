import type { WordTiming } from '@common/services/tts/word-timing.interface'

export interface AudioStepResult {
  audioMessageId: string
  audioPath: string
  durationSeconds: number
  words: WordTiming[]
}

export interface BackgroundStepResult {
  videoSourceId: string
  videoClipId: string
  clipPath: string
}

export interface AspectStepResult {
  aspectPath: string
}

export interface MountStepResult {
  mountPath: string
}

export interface SubtitlesStepResult {
  outputPath: string
}
