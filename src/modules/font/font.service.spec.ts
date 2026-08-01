jest.mock('@database/prisma/prisma.service', () => ({
  PrismaClientService: class PrismaClientService {},
}))

import { FontService } from './font.service'

// Runs against the real public/assets/fonts directory in the repo.
function makePrisma(font: string) {
  return { app_setting: { findUnique: jest.fn(async () => ({ font })) } }
}

describe('FontService', () => {
  it('discovers families and builds encoded @font-face declarations', async () => {
    const svc = new FontService(makePrisma('Inter') as never)
    await svc.onModuleInit()

    const folders = svc.listFamilies().map((f) => f.folder)
    expect(folders).toContain('Inter')
    expect(folders).toContain('Luckiest_Guy')

    const luckiest = svc.listFamilies().find((f) => f.folder === 'Luckiest_Guy')
    expect(luckiest?.label).toBe('Luckiest Guy')
    expect(luckiest?.file).toBe('LuckiestGuy-Regular.ttf')

    const css = svc.fontFaceCss()
    expect(css).toContain('@font-face')
    expect(css).toContain('format("truetype")')
    // The Inter variable filename has a comma that must be URL-encoded.
    expect(css).toContain('%2C')
  })

  it('exposes the selected family for the subtitle step', async () => {
    const svc = new FontService(makePrisma('Inter') as never)
    await svc.onModuleInit()

    expect(svc.currentFontFolder()).toBe('Inter')
    const family = svc.getCurrentFamily()
    expect(family?.label).toBe('Inter')
    expect(family?.file).toMatch(/VariableFont/i)
    expect(family?.dir).toMatch(/Inter$/)
  })

  it('returns no family for the "default" setting', async () => {
    const svc = new FontService(makePrisma('default') as never)
    await svc.onModuleInit()

    expect(svc.currentFontFolder()).toBe('default')
    expect(svc.getCurrentFamily()).toBeNull()
  })
})
