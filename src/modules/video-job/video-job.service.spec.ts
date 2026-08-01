jest.mock('@database/prisma/prisma.service', () => ({
  PrismaClientService: class PrismaClientService {},
}))
jest.mock('@modules/voice/voice.service', () => ({
  VoiceService: class VoiceService {},
}))
jest.mock('@modules/settings/settings.service', () => ({
  SettingsService: class SettingsService {},
}))
jest.mock('@common/services/tts/tts.service', () => ({
  TtsService: class TtsService {},
}))

import { BadRequestException } from '@nestjs/common'
import { VideoJobService } from './video-job.service'

type EnabledNetwork = { slug: string }

type BuildOptions = {
  voice?: { voice_id: string; label: string; gender: string } | null
  usePremiumVoices?: boolean
  premadeVoices?: { voice_id: string; label: string; gender: string }[]
}

function build(enabled: EnabledNetwork[], options: BuildOptions = {}) {
  const {
    voice = { voice_id: 'v1', label: 'Female', gender: 'female' },
    usePremiumVoices = true,
    premadeVoices = [],
  } = options
  const tx = {
    audio_message: {
      findUniqueOrThrow: jest.fn(async () => ({
        id: 'msg1',
        queued: false,
        gender: 'female',
      })),
      update: jest.fn(async () => ({})),
    },
    video_job: {
      create: jest.fn(async (args: { data: { platform: string } }) => ({
        id: `job-${args.data.platform}`,
      })),
    },
  }
  const prisma = {
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    video_job: {
      findUnique: jest.fn(async () => null as unknown),
      update: jest.fn(async (args: { where: { id: string } }) => ({
        id: args.where.id,
        status: 'pending',
      })),
    },
  }
  const networks = { findEnabled: jest.fn(async () => enabled) }
  const voices = { findByVoiceId: jest.fn(async () => voice) }
  const settings = {
    get: jest.fn(async () => ({ use_premium_voices: usePremiumVoices })),
  }
  const tts = { getPremadeVoices: jest.fn(async () => premadeVoices) }
  const queue = { add: jest.fn(async () => ({})) }
  const svc = new VideoJobService(
    prisma as never,
    networks as never,
    voices as never,
    settings as never,
    tts as never,
    queue as never,
  )
  return { svc, prisma, networks, voices, settings, tts, queue, tx }
}

const DTO = { voice_id: 'v1', audio_message_id: 'msg1' } as never

describe('VideoJobService.createBatch', () => {
  it('rejects when no platforms are enabled and enqueues nothing', async () => {
    const { svc, prisma, queue } = build([])

    await expect(svc.createBatch(DTO)).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(queue.add).not.toHaveBeenCalled()
  })

  it('rejects a voice that is not in the catalog', async () => {
    const { svc, prisma, queue } = build([{ slug: 'kwai' }], { voice: null })

    await expect(svc.createBatch(DTO)).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(queue.add).not.toHaveBeenCalled()
  })

  it('rejects a voice whose gender does not match the message', async () => {
    const { svc, queue } = build([{ slug: 'kwai' }], {
      voice: { voice_id: 'v1', label: 'Male', gender: 'male' },
    })

    await expect(svc.createBatch(DTO)).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(queue.add).not.toHaveBeenCalled()
  })

  it('creates one job per enabled platform and enqueues each', async () => {
    const { svc, queue, tx } = build([{ slug: 'kwai' }, { slug: 'tiktok' }])

    const result = await svc.createBatch(DTO)

    expect(result.count).toBe(2)
    expect(tx.video_job.create).toHaveBeenCalledTimes(2)
    expect(tx.audio_message.update).toHaveBeenCalledWith({
      where: { id: 'msg1' },
      data: { queued: true },
    })
    expect(queue.add).toHaveBeenCalledTimes(2)
    const platforms = tx.video_job.create.mock.calls.map(
      (c) => c[0].data.platform,
    )
    expect(platforms).toEqual(['kwai', 'tiktok'])
  })

  it('validates against premade voices instead of the catalog when premium is off', async () => {
    const { svc, voices, tts, queue } = build([{ slug: 'kwai' }], {
      usePremiumVoices: false,
      premadeVoices: [{ voice_id: 'v1', label: 'Sarah', gender: 'female' }],
    })

    const result = await svc.createBatch(DTO)

    expect(result.count).toBe(1)
    expect(tts.getPremadeVoices).toHaveBeenCalledTimes(1)
    expect(voices.findByVoiceId).not.toHaveBeenCalled()
    expect(queue.add).toHaveBeenCalledTimes(1)
  })

  it('rejects a non-premade voice when premium is off', async () => {
    const { svc, prisma, queue } = build([{ slug: 'kwai' }], {
      usePremiumVoices: false,
      premadeVoices: [{ voice_id: 'other', label: 'Liam', gender: 'male' }],
    })

    await expect(svc.createBatch(DTO)).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(queue.add).not.toHaveBeenCalled()
  })

  it('rejects a premade voice whose gender does not match the message', async () => {
    const { svc, queue } = build([{ slug: 'kwai' }], {
      usePremiumVoices: false,
      premadeVoices: [{ voice_id: 'v1', label: 'Liam', gender: 'male' }],
    })

    await expect(svc.createBatch(DTO)).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(queue.add).not.toHaveBeenCalled()
  })
})

describe('VideoJobService.requeue', () => {
  it('resets a failed job and re-enqueues it for processing', async () => {
    const { svc, prisma, queue } = build([])
    prisma.video_job.findUnique.mockResolvedValueOnce({
      id: 'job1',
      status: 'failed',
    })

    await svc.requeue('job1')

    expect(prisma.video_job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'job1' },
        data: expect.objectContaining({ status: 'pending' }),
      }),
    )
    expect(queue.add).toHaveBeenCalledWith('process', { jobId: 'job1' })
  })

  it('rejects non-failed jobs and enqueues nothing', async () => {
    const { svc, prisma, queue } = build([])
    prisma.video_job.findUnique.mockResolvedValueOnce({
      id: 'job1',
      status: 'pending',
    })

    await expect(svc.requeue('job1')).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(prisma.video_job.update).not.toHaveBeenCalled()
    expect(queue.add).not.toHaveBeenCalled()
  })
})
