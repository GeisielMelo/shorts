jest.mock('@database/prisma/prisma.service', () => ({
  PrismaClientService: class PrismaClientService {},
}))

import { SettingsService } from './settings.service'

describe('SettingsService', () => {
  it('get upserts to guarantee the singleton row exists', async () => {
    const upsert = jest.fn(async () => ({ id: 'app', font: 'default' }))
    const svc = new SettingsService({ app_setting: { upsert } } as never)

    const res = await svc.get()

    expect(res.id).toBe('app')
    expect(upsert).toHaveBeenCalledWith({
      where: { id: 'app' },
      create: { id: 'app' },
      update: {},
    })
  })

  it('update upserts only the provided fields', async () => {
    const upsert = jest.fn(
      async (args: { update: Record<string, unknown> }) => ({
        id: 'app',
        ...args.update,
      }),
    )
    const svc = new SettingsService({ app_setting: { upsert } } as never)

    await svc.update({ font: 'Luckiest_Guy' })
    expect(upsert).toHaveBeenLastCalledWith({
      where: { id: 'app' },
      create: { id: 'app', font: 'Luckiest_Guy' },
      update: { font: 'Luckiest_Guy' },
    })

    await svc.update({ subtitle_size: 64, subtitle_position: 'top' })
    expect(upsert).toHaveBeenLastCalledWith({
      where: { id: 'app' },
      create: { id: 'app', subtitle_size: 64, subtitle_position: 'top' },
      update: { subtitle_size: 64, subtitle_position: 'top' },
    })

    await svc.update({ use_premium_voices: false })
    expect(upsert).toHaveBeenLastCalledWith({
      where: { id: 'app' },
      create: { id: 'app', use_premium_voices: false },
      update: { use_premium_voices: false },
    })
  })
})
