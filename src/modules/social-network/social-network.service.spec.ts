// Mock the Prisma service module so its generated-client import (which uses
// .js extensions jest can't resolve) is never loaded. We inject a plain mock.
jest.mock('@database/prisma/prisma.service', () => ({
  PrismaClientService: class PrismaClientService {},
}))

import { SocialNetworkService } from './social-network.service'

type Row = {
  id: string
  slug: string
  label: string
  color: string
  enabled: boolean
}

function makePrisma(rows: Row[]) {
  return {
    social_network: {
      findMany: jest.fn(async (args?: { where?: { enabled?: boolean } }) =>
        args?.where?.enabled ? rows.filter((r) => r.enabled) : rows,
      ),
      findUnique: jest.fn(
        async (args: { where: { id?: string; slug?: string } }) =>
          rows.find(
            (r) => r.id === args.where.id || r.slug === args.where.slug,
          ) ?? null,
      ),
      create: jest.fn(async (args: { data: Omit<Row, 'id'> }) => ({
        id: 'new',
        ...args.data,
      })),
      update: jest.fn(
        async (args: { where: { id: string }; data: Partial<Row> }) => ({
          ...rows.find((r) => r.id === args.where.id),
          ...args.data,
        }),
      ),
    },
  }
}

const KWAI: Row = {
  id: '1',
  slug: 'kwai',
  label: 'Kwai',
  color: '#f59e0b',
  enabled: true,
}
const DISABLED: Row = {
  id: '2',
  slug: 'x',
  label: 'X',
  color: '#000000',
  enabled: false,
}

describe('SocialNetworkService', () => {
  it('warms the cache and exposes enabled slugs + meta', async () => {
    const prisma = makePrisma([KWAI, DISABLED])
    const svc = new SocialNetworkService(prisma as never)
    await svc.onModuleInit()

    expect(svc.getCached('kwai')).toEqual({
      slug: 'kwai',
      label: 'Kwai',
      color: '#f59e0b',
      enabled: true,
    })
    expect(svc.getCached('unknown')).toBeUndefined()
    expect(svc.enabledSlugs()).toEqual(['kwai'])
  })

  it('findEnabled queries only enabled rows', async () => {
    const prisma = makePrisma([KWAI, DISABLED])
    const svc = new SocialNetworkService(prisma as never)

    const enabled = await svc.findEnabled()

    expect(enabled.map((n) => n.slug)).toEqual(['kwai'])
    expect(prisma.social_network.findMany).toHaveBeenCalledWith({
      where: { enabled: true },
      orderBy: { created_at: 'asc' },
    })
  })

  it('create rejects a duplicate slug and refreshes the cache otherwise', async () => {
    const prisma = makePrisma([KWAI])
    const svc = new SocialNetworkService(prisma as never)

    await expect(
      svc.create({ slug: 'kwai', label: 'Kwai', color: '#f59e0b' }),
    ).rejects.toThrow(/already exists/)

    const created = await svc.create({
      slug: 'tiktok',
      label: 'TikTok',
      color: '#22d3ee',
    })
    expect(created.slug).toBe('tiktok')
    expect(prisma.social_network.create).toHaveBeenCalled()
  })
})
