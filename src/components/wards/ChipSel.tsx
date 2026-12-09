import type { TrendState } from '@/lib/wards/trend'

export type ChipSurfaceId = 's1' | 's2' | 's3' | 's4'

/** Local copy of the card-surface tokens so this module does not import TrendGraphs (cycle). */
function chipSurface(id: ChipSurfaceId, night: boolean): { bg: string; shadow: string; ink: string } {
  if (night) {
    if (id === 's2') return { bg: 'linear-gradient(180deg, rgba(48,54,64,0.94), rgba(36,40,48,0.94))', shadow: 'inset 0 1px 0 rgba(255,255,255,0.07), inset 0 0 0 1px rgba(240,235,227,0.08)', ink: '#f0ebe3' }
    if (id === 's3') return { bg: 'linear-gradient(180deg, #322820, #2a1f1c)', shadow: 'inset 0 0 0 1px rgba(255,186,140,0.22)', ink: '#f0ebe3' }
    if (id === 's4') return { bg: '#2c3038', shadow: 'inset 0 0 0 1px rgba(240,235,227,0.08)', ink: '#f0ebe3' }
    return { bg: '#2a2f38', shadow: 'inset 0 0 0 1px rgba(240,235,227,0.06)', ink: '#f0ebe3' }
  }
  if (id === 's2') return { bg: 'linear-gradient(180deg, rgba(255,253,249,0.88), rgba(255,250,244,0.82))', shadow: 'inset 0 1px 0 rgba(255,255,255,0.92), inset 0 0 0 1px rgba(28,25,21,0.08)', ink: '#1c1915' }
  if (id === 's3') return { bg: 'linear-gradient(165deg, #fff8ef 0%, #fbe8d4 100%)', shadow: 'inset 0 0 0 1px rgba(28,25,21,0.12)', ink: '#1c1915' }
  if (id === 's4') return { bg: '#e9e3d8', shadow: 'inset 0 0 0 1px rgba(28,25,21,0.08)', ink: '#1c1915' }
  return { bg: '#fffdf9', shadow: 'inset 0 0 0 1px rgba(28,25,21,0.05)', ink: '#1c1915' }
}

/** Structural match for TrendCreative's Ink, kept here to avoid a circular import. */
export type ChipInk = { line: string; hi: string; soft: string; base: string; track: string; ring: string }

export type ChipSelId = 'p1' | 'p2' | 'p3' | 'p4' | 'p5'

export const CHIPSEL_IDS: ChipSelId[] = ['p1', 'p2', 'p3', 'p4', 'p5']

/** Default selected-chip treatment: pressed (sunken chip, slightly darker warm fill). */
export const DEFAULT_CHIPSEL: ChipSelId = 'p5'

export const CHIPSEL_DESIGNS: { id: ChipSelId; name: string; note: string }[] = [
  { id: 'p1', name: 'Tinted', note: 'Soft trend-colour wash; number and line recast for contrast' },
  { id: 'p2', name: 'Inverted', note: 'Ink chip, white number, light trend line' },
  { id: 'p3', name: 'Joined tab', note: 'Sits on the card surface and connects down to it' },
  { id: 'p4', name: 'Outline', note: 'White chip, trend-colour ring, a one-shot pulse on the end dot' },
  { id: 'p5', name: 'Pressed', note: 'Sunken chip, slightly darker warm fill' },
]

export function isChipSel(v: string | null): v is ChipSelId {
  return !!v && (CHIPSEL_IDS as string[]).includes(v)
}

export type ChipSelLook = {
  bg: string
  shadow: string
  fg: string
  div: string
  palette?: ChipInk
  /** Hide the card's drop-shadow / lift (p3 tab; p5 inset uses its own). */
  flat?: boolean
  /** Square off the bottom corners so the chip can join the card. */
  join?: boolean
  /** Slightly heavier Aurora stroke. */
  emphasis?: number
  /** Fire a one-shot EndDot pulse when selected becomes true. */
  pulse?: boolean
}

const INACTIVE_BG = { day: 'rgba(255,253,249,0.96)', night: '#2b313b' } as const
const INACTIVE_SH = {
  day: 'inset 0 0 0 1px rgba(28,25,21,0.075), 0 1px 2px rgba(28,25,21,0.06), 0 2px 6px -2px rgba(28,25,21,0.06)',
  night: 'inset 0 0 0 1px rgba(240,235,227,0.09), inset 0 1px 0 rgba(255,255,255,0.04), 0 1px 2px rgba(0,0,0,0.28)',
} as const

export function inactiveChipChrome(night: boolean): { bg: string; shadow: string } {
  return { bg: night ? INACTIVE_BG.night : INACTIVE_BG.day, shadow: night ? INACTIVE_SH.night : INACTIVE_SH.day }
}

/** Light strokes for an inverted chip, or a slightly stronger line on a white chip. */
export function chipPalette(base: ChipInk, state: TrendState, night: boolean, mode: 'tint' | 'invert' | 'bright'): ChipInk {
  if (mode === 'invert') {
    const ring = night ? '#12141a' : '#1c1915'
    if (state === 'falling') return { ...base, line: '#7ee0d6', hi: '#b5f0e8', soft: 'rgba(79,193,182,0.28)', ring }
    if (state === 'steady') return { ...base, line: '#d9d2c8', hi: '#efe9e0', soft: 'rgba(217,210,200,0.22)', ring }
    return { ...base, line: '#ffb086', hi: '#ffd0b0', soft: 'rgba(255,154,98,0.28)', ring }
  }
  if (mode === 'bright') {
    const line = state === 'falling' ? (night ? '#6ee0d4' : '#0b6b63') : state === 'steady' ? (night ? '#cfc7bb' : '#6f675e') : night ? '#ffb086' : '#9a3412'
    return { ...base, line }
  }
  return base
}

export function chipSelLook(
  id: ChipSelId,
  opts: { state: TrendState; night: boolean; ink: ChipInk; surface?: ChipSurfaceId; isNew?: boolean },
): ChipSelLook {
  const { state, night, isNew } = opts
  const c = opts.ink
  const surface = opts.surface ?? 's3'
  const key = isNew && state === 'rising' ? 'new' : state

  if (id === 'p1') {
    const bg = {
      rising: night ? 'linear-gradient(165deg, #5a3224 0%, #3c2018 100%)' : 'linear-gradient(165deg, #ffefe6 0%, #f6c8ae 100%)',
      falling: night ? 'linear-gradient(165deg, #1c3835 0%, #142824 100%)' : 'linear-gradient(165deg, #e7f5f3 0%, #c5e4e0 100%)',
      steady: night ? 'linear-gradient(165deg, #32302c 0%, #262420 100%)' : 'linear-gradient(165deg, #f3efe9 0%, #e4ddd2 100%)',
      new: night ? 'linear-gradient(165deg, #5c3820 0%, #3e2414 100%)' : 'linear-gradient(165deg, #fff4e8 0%, #ffd2a4 100%)',
    }[key]
    const palette = chipPalette(c, state, night, 'tint')
    const fg = night ? palette.line : state === 'falling' ? '#115e59' : state === 'steady' ? '#575048' : '#9a3412'
    const rim = night ? 'rgba(255,220,190,0.22)' : 'rgba(28,25,21,0.08)'
    return {
      bg,
      shadow: `inset 0 0 0 1px ${rim}, inset 0 1px 0 rgba(255,255,255,${night ? 0.06 : 0.45})`,
      fg,
      div: night ? 'rgba(255,255,255,0.14)' : 'rgba(28,25,21,0.12)',
      palette: { ...palette, line: fg },
    }
  }

  if (id === 'p2') {
    const bg = night ? '#12141a' : '#1c1915'
    const palette = chipPalette(c, state, night, 'invert')
    return {
      bg,
      shadow: night
        ? 'inset 0 0 0 1px rgba(240,235,227,0.16), 0 1px 2px rgba(0,0,0,0.4)'
        : 'inset 0 0 0 1px rgba(255,255,255,0.08), 0 1px 2px rgba(28,25,21,0.28)',
      fg: '#fffdf9',
      div: 'rgba(255,253,249,0.16)',
      palette,
    }
  }

  if (id === 'p3') {
    const s = chipSurface(surface, night)
    return {
      bg: s.bg,
      shadow: s.shadow,
      fg: s.ink,
      div: night ? 'rgba(255,186,140,0.22)' : 'rgba(28,25,21,0.1)',
      palette: c,
      flat: true,
      join: true,
    }
  }

  if (id === 'p4') {
    const ring = c.line
    return {
      bg: night ? INACTIVE_BG.night : INACTIVE_BG.day,
      shadow: night
        ? `inset 0 0 0 1px rgba(240,235,227,0.06), 0 0 0 1.5px ${ring}, 0 1px 2px rgba(0,0,0,0.28)`
        : `inset 0 0 0 1px rgba(28,25,21,0.04), 0 0 0 1.5px ${ring}, 0 1px 2px rgba(28,25,21,0.08)`,
      fg: 'inherit',
      div: night ? 'rgba(240,235,227,0.12)' : 'rgba(28,25,21,0.08)',
      palette: chipPalette(c, state, night, 'bright'),
      emphasis: 1.2,
      pulse: true,
    }
  }

  return {
    bg: night ? '#1f242c' : '#e8e0d2',
    // Soft even inset on all sides, plus a slightly darker/deeper top edge (small y-offset).
    shadow: night
      ? 'inset 0 0 3px rgba(0,0,0,0.28), inset 0 1.5px 2px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(240,235,227,0.08)'
      : 'inset 0 0 3px rgba(28,25,21,0.10), inset 0 1.5px 2px rgba(28,25,21,0.22), inset 0 0 0 1px rgba(28,25,21,0.1)',
    fg: night ? 'rgba(240,235,227,0.88)' : '#3f3a34',
    div: night ? 'rgba(240,235,227,0.1)' : 'rgba(28,25,21,0.1)',
    palette: c,
    flat: true,
  }
}

export function chipHoverShadow(night: boolean): string {
  return night
    ? 'inset 0 0 0 1px rgba(240,235,227,0.16), inset 0 1px 0 rgba(255,255,255,0.06), 0 2px 6px rgba(0,0,0,0.32)'
    : 'inset 0 0 0 1px rgba(28,25,21,0.12), 0 2px 6px -1px rgba(28,25,21,0.1), 0 1px 2px rgba(28,25,21,0.06)'
}
