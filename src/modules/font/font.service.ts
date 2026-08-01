import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PrismaClientService } from '@database/prisma/prisma.service'

export interface FontFamily {
  /** Folder name under public/assets/fonts, and the stored setting value. */
  folder: string
  /** Display name + ASS Fontname (folder with underscores as spaces). */
  label: string
  /** Absolute path to the family folder (used as libass fontsdir source). */
  dir: string
  /** The chosen .ttf filename inside the folder. */
  file: string
}

/** Pick the best .ttf in a family folder: variable, then Regular, then any. */
function pickFontFile(folderPath: string): string | null {
  let files: string[]
  try {
    files = readdirSync(folderPath).filter((f) => /\.ttf$/i.test(f))
  } catch {
    return null
  }
  if (files.length === 0) return null
  const nonItalic = files.filter((f) => !/italic/i.test(f))
  const pool = nonItalic.length > 0 ? nonItalic : files
  return (
    pool.find((f) => /variablefont/i.test(f)) ??
    pool.find((f) => /regular/i.test(f)) ??
    pool[0]
  )
}

/**
 * Discovers the local font families in public/assets/fonts and tracks the one
 * currently selected in settings. The selected font is used by the subtitles
 * step to render burned-in captions with ffmpeg/libass; the discovered
 * @font-face block is also served to the settings page for a live preview.
 */
@Injectable()
export class FontService implements OnModuleInit {
  private readonly logger = new Logger(FontService.name)
  private readonly fontsDir = join(process.cwd(), 'public', 'assets', 'fonts')

  private families: FontFamily[] = []
  private faceCss = ''
  private currentFolder = 'default'

  constructor(private readonly prisma: PrismaClientService) {}

  async onModuleInit(): Promise<void> {
    this.discover()
    const setting = await this.prisma.app_setting.findUnique({
      where: { id: 'app' },
    })
    this.setCurrent(setting?.font ?? 'default')
    this.logger.log(
      `Discovered ${this.families.length} font families; current: ${this.currentFolder}`,
    )
  }

  /** Scan the fonts directory, building the family list + preview @font-face. */
  private discover(): void {
    let entries: { name: string; isDirectory: () => boolean }[]
    try {
      entries = readdirSync(this.fontsDir, { withFileTypes: true })
    } catch {
      entries = []
    }

    const families: FontFamily[] = []
    const faces: string[] = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const folder = entry.name
      const file = pickFontFile(join(this.fontsDir, folder))
      if (!file) continue

      const label = folder.replace(/_/g, ' ')
      const isVariable = /variablefont/i.test(file)
      const url = `/assets/fonts/${folder}/${encodeURIComponent(file)}`
      faces.push(
        `@font-face{font-family:"${label}";src:url("${url}") format("truetype");` +
          `font-weight:${isVariable ? '100 900' : '400'};font-style:normal;font-display:swap;}`,
      )
      families.push({
        folder,
        label,
        dir: join(this.fontsDir, folder),
        file,
      })
    }

    this.families = families
    this.faceCss = faces.join('\n')
  }

  /** Track the selected family folder ('default' or unknown => no custom font). */
  setCurrent(folder: string): void {
    this.currentFolder = this.families.some((f) => f.folder === folder)
      ? folder
      : 'default'
  }

  listFamilies(): FontFamily[] {
    return this.families
  }

  /** @font-face declarations for every discovered family (settings preview). */
  fontFaceCss(): string {
    return this.faceCss
  }

  currentFontFolder(): string {
    return this.currentFolder
  }

  /** The selected family, or null when using the ASS default (Arial). */
  getCurrentFamily(): FontFamily | null {
    return this.families.find((f) => f.folder === this.currentFolder) ?? null
  }
}
