import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common'
import { PrismaClientService } from '@database/prisma/prisma.service'
import { Prisma, voice } from '@database/prisma/generated/client'
import { CreateVoiceDto } from './dto/create-voice.dto'

/**
 * Initial catalog entries. Seeded once when the table is empty, so a fresh
 * database starts with one voice per gender and jobs can be enqueued
 * immediately.
 */
const SEED_VOICES = [
  { label: 'Female', voice_id: 'RGymW84CSmfVugnA5tvA', gender: 'female' },
  { label: 'Male', voice_id: 's3TPKV1kjDlVtZbl4Ksh', gender: 'male' },
] as const

@Injectable()
export class VoiceService implements OnModuleInit {
  constructor(private readonly prisma: PrismaClientService) {}

  async onModuleInit(): Promise<void> {
    const count = await this.prisma.voice.count()
    if (count > 0) return
    await this.prisma.voice.createMany({ data: [...SEED_VOICES] })
  }

  findAll(): Promise<voice[]> {
    return this.prisma.voice.findMany({
      orderBy: [{ gender: 'asc' }, { created_at: 'asc' }],
    })
  }

  findByVoiceId(voiceId: string): Promise<voice | null> {
    return this.prisma.voice.findUnique({ where: { voice_id: voiceId } })
  }

  async create(dto: CreateVoiceDto): Promise<voice> {
    try {
      return await this.prisma.voice.create({
        data: { label: dto.label, voice_id: dto.voice_id, gender: dto.gender },
      })
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `voice with voice_id ${dto.voice_id} already exists`,
        )
      }
      throw err
    }
  }

  async remove(id: string): Promise<void> {
    const item = await this.prisma.voice.findUnique({ where: { id } })
    if (!item) throw new NotFoundException(`voice ${id} not found`)
    await this.prisma.voice.delete({ where: { id } })
  }
}
