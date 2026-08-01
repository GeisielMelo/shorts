import hbs from 'hbs'

type HbsBlock = {
  fn: (ctx: unknown) => string
  inverse: (ctx: unknown) => string
}

/** Resolves a platform slug to its display metadata for badge helpers. */
export interface PlatformResolver {
  get(slug: string): { label: string; color: string } | undefined
}

/** Neutral fallback for unknown/retired platform slugs. */
const FALLBACK_PLATFORM_COLOR = '#8a8a8a'

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && isFinite(value)
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return isFinite(value.getTime()) ? value : null
  if (typeof value === 'string' && value.length > 0) {
    const d = new Date(value)
    return isFinite(d.getTime()) ? d : null
  }
  return null
}

function formatDuration(seconds: unknown): string {
  if (!isNumber(seconds) || seconds < 0) return '-'
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

function formatDate(value: unknown): string {
  const d = toDate(value)
  if (!d) return '-'
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatCount(value: unknown): string {
  if (!isNumber(value)) return '-'
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`
  return String(value)
}

function formatPercent(numerator: unknown, denominator: unknown): string {
  if (!isNumber(numerator) || !isNumber(denominator) || denominator <= 0)
    return '0%'
  const pct = Math.max(0, Math.min(100, (numerator / denominator) * 100))
  return `${pct.toFixed(0)}%`
}

function hasValue(this: unknown, value: unknown, options: HbsBlock): string {
  const present = value !== null && value !== undefined && value !== ''
  return present ? options.fn(this) : options.inverse(this)
}

const STEP_ORDER = ['audio', 'background', 'aspect', 'mount', 'subtitles']

function stepState(
  stepName: unknown,
  currentStep: unknown,
  jobStatus: unknown,
): string {
  const name = typeof stepName === 'string' ? stepName : ''
  const current = typeof currentStep === 'string' ? currentStep : ''
  const status = typeof jobStatus === 'string' ? jobStatus : ''
  const i = STEP_ORDER.indexOf(name)
  if (i === -1) return 'pending'
  if (status === 'completed' || current === 'completed') return 'done'
  if (status === 'pending') return 'pending'
  const c = STEP_ORDER.indexOf(current)
  if (c === -1) return 'pending'
  if (i < c) return 'done'
  if (i === c && status === 'failed') return 'failed'
  if (i === c && status === 'processing') return 'current'
  return 'pending'
}

function formatBytes(value: unknown): string {
  if (!isNumber(value) || value < 0) return '-'
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(2)} GB`
  if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(1)} MB`
  if (value >= 1024) return `${(value / 1024).toFixed(0)} KB`
  return `${value} B`
}

function formatRelativeTime(value: unknown): string {
  const d = toDate(value)
  if (!d) return '-'
  const diffMs = Date.now() - d.getTime()
  if (diffMs < 0) return 'just now'
  const s = Math.floor(diffMs / 1000)
  if (s < 45) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const days = Math.floor(h / 24)
  if (days < 7) return `${days}d ago`
  const weeks = Math.floor(days / 7)
  if (weeks < 5) return `${weeks}w ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months}mo ago`
  const years = Math.floor(days / 365)
  return `${years}y ago`
}

export function registerHbsHelpers(resolver?: PlatformResolver): void {
  hbs.registerHelper('platformColor', function (slug: unknown) {
    const meta = typeof slug === 'string' ? resolver?.get(slug) : undefined
    return meta?.color ?? FALLBACK_PLATFORM_COLOR
  })
  hbs.registerHelper('platformLabel', function (slug: unknown) {
    const meta = typeof slug === 'string' ? resolver?.get(slug) : undefined
    return meta?.label ?? (typeof slug === 'string' ? slug : '')
  })
  hbs.registerHelper(
    'ifEquals',
    function (this: unknown, a: unknown, b: unknown, options: HbsBlock) {
      return a === b ? options.fn(this) : options.inverse(this)
    },
  )
  hbs.registerHelper('truncate', function (str: string, len: number) {
    if (!str) return ''
    return str.length > len ? str.substring(0, len) + '...' : str
  })
  hbs.registerHelper('join', function (arr: string[], separator: string) {
    if (!arr || !Array.isArray(arr)) return ''
    return arr.join(separator)
  })
  hbs.registerHelper('formatDuration', formatDuration)
  hbs.registerHelper('formatDate', formatDate)
  hbs.registerHelper('formatCount', formatCount)
  hbs.registerHelper('formatPercent', formatPercent)
  hbs.registerHelper('hasValue', hasValue)
  hbs.registerHelper('stepState', stepState)
  hbs.registerHelper('formatRelativeTime', formatRelativeTime)
  hbs.registerHelper('formatBytes', formatBytes)
  // Serialise data for inline <script type="application/json"> islands; "<" is
  // escaped so a value can never terminate the surrounding script tag.
  hbs.registerHelper('json', function (value: unknown) {
    return JSON.stringify(value ?? null).replace(/</g, '\\u003c')
  })
}
