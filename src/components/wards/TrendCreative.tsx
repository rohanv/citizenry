import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { reduced } from '@/components/wards/TabDesigns'
import type { TrendInfo, TrendState } from '@/lib/wards/trend'
import { chipHoverShadow, chipSelLook, inactiveChipChrome, type ChipSelId, type ChipSurfaceId } from '@/components/wards/ChipSel'

/**
 * Wards lab: creative trend marks (`&trend=c1..c8`). Bespoke 32×20 SVG/HTML sets for
 * rising / steady / falling, with magnitude encoded subtly (size of rise, tilt, step).
 * State changes animate with transform + opacity only (no filter, no stroke-dashoffset):
 *  · lines "draw in" with a nested translateX wipe (outer −100% → 0, inner +100% → 0),
 *  · bars / dots grow with scaleY / scale on HTML spans,
 *  · the gauge needle rotates via a CSS transform transition.
 * Everything is skipped under prefers-reduced-motion.
 */

export type CreativeId = 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'c7' | 'c8'
export const CREATIVE_DESIGNS: { id: CreativeId; name: string; short: string }[] = [
  { id: 'c1', name: 'Aurora', short: 'Smooth area curve, gradient fill, haloed end dot' },
  { id: 'c2', name: 'Steps', short: 'Three level-meter bars; step height = size of change' },
  { id: 'c3', name: 'Echo arrow', short: 'Bold duotone arrow with a motion echo in a B3g pill; steady is =' },
  { id: 'c4', name: 'Baseline', short: 'Line leaves a dashed previous-period baseline' },
  { id: 'c5', name: 'Dial', short: 'Three-zone gauge; needle tilt = size of change' },
  { id: 'c6', name: 'Ridge', short: 'Layered mountain / valley silhouette' },
  { id: 'c7', name: 'Pulse', short: 'Heartbeat that settles higher or lower' },
  { id: 'c8', name: 'Dot matrix', short: 'LED dot-matrix staircase' },
]
export const CREATIVE_IDS = CREATIVE_DESIGNS.map((d) => d.id) as string[]

export type Ink = { line: string; hi: string; soft: string; base: string; track: string; ring: string }
/** Refined state shades. Steady is a warm grey; rising a warm amber-red; falling teal. */
export function ink(state: TrendState, night: boolean): Ink {
  const track = night ? 'rgba(240,235,227,0.14)' : 'rgba(28,25,21,0.10)'
  const base = night ? 'rgba(240,235,227,0.34)' : 'rgba(28,25,21,0.30)'
  const ring = night ? '#1e2229' : '#fffdf9'
  if (state === 'rising') return night ? { line: '#ff9a62', hi: '#ffc285', soft: 'rgba(255,140,80,0.17)', base, track, ring } : { line: '#c2410c', hi: '#f59e0b', soft: 'rgba(234,88,12,0.11)', base, track, ring }
  if (state === 'falling') return night ? { line: '#4fc1b6', hi: '#8fe3d6', soft: 'rgba(79,193,182,0.16)', base, track, ring } : { line: '#0f766e', hi: '#2bb3a3', soft: 'rgba(15,118,110,0.10)', base, track, ring }
  return night ? { line: '#a8a197', hi: '#c9c2b7', soft: 'rgba(240,235,227,0.08)', base, track, ring } : { line: '#857c72', hi: '#a89f94', soft: 'rgba(28,25,21,0.055)', base, track, ring }
}

/** 0 for steady; otherwise 0.2–1 from |%| (≥80% or "new" is full). */
export function magnitude(t: Pick<TrendInfo, 'state' | 'pct'>) {
  if (t.state === 'steady') return 0
  if (t.pct === null) return 1
  return Math.min(1, Math.max(0.2, Math.abs(t.pct) / 80))
}
const level = (m: number) => (m === 0 ? 0 : m < 0.4 ? 1 : m < 0.75 ? 2 : 3)

const W = 32
const H = 20
const EASE = 'cubic-bezier(0.3, 0.7, 0.2, 1)'
const sid = (s: string) => s.replace(/[^a-zA-Z0-9]/g, '')

function useEnter(play: boolean, fn: () => void) {
  const done = useRef(false) // once per mount, even when StrictMode re-runs effects
  useLayoutEffect(() => {
    if (done.current) return
    done.current = true
    if (play && !reduced()) fn()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Left-to-right reveal using only transforms: outer slides in from −100%, inner counter-slides. */
function Wipe({ play, children, delayDot }: { play: boolean; children: ReactNode; delayDot?: boolean }) {
  const outer = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  useEnter(play, () => {
    const o = { duration: 460, easing: EASE }
    outer.current?.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }], o)
    inner.current?.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], o)
    if (delayDot) outer.current?.querySelectorAll('[data-end]').forEach((d) => (d as SVGElement).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 320, fill: 'backwards' }))
  })
  return (
    <span ref={outer} className="block overflow-hidden" style={{ width: W, height: H }}>
      <span ref={inner} className="block" style={{ width: W, height: H }}>
        {children}
      </span>
    </span>
  )
}

function EndDot({ x, y, c, hollow, pulse }: { x: number; y: number; c: Ink; hollow?: boolean; pulse?: boolean }) {
  const ref = useRef<SVGGElement>(null)
  const was = useRef(false)
  useLayoutEffect(() => {
    const on = !!pulse
    const el = ref.current
    if (on && !was.current && el && !reduced()) {
      el.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.4)' }, { transform: 'scale(1)' }],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
    }
    was.current = on
  }, [pulse])
  return (
    <g ref={ref} data-end style={{ transformOrigin: 'center', transformBox: 'fill-box' }}>
      {!hollow && <circle cx={x} cy={y} r={4.2} fill={c.line} opacity={0.16} />}
      <circle cx={x} cy={y} r={hollow ? 2 : 2.3} fill={hollow ? c.ring : c.line} stroke={hollow ? c.line : c.ring} strokeWidth={hollow ? 1.4 : 1.1} />
    </g>
  )
}

type P = { state: TrendState; m: number; night: boolean; play: boolean; palette?: Ink; emphasis?: number; pulse?: boolean }

/* c1 Aurora — smooth area curve with a vertical gradient and a haloed end dot. */
function Aurora({ state, m, night, play, palette, emphasis, pulse }: P) {
  const c = palette ?? ink(state, night)
  const id = sid(useId())
  const rise = 4.5 + 6 * m
  const y0 = state === 'rising' ? 14.5 : state === 'falling' ? 5.5 : 10.5
  const y1 = state === 'rising' ? y0 - rise : state === 'falling' ? y0 + rise : y0
  const x0 = 2.5, x1 = 27.5
  const line = state === 'steady' ? `M${x0} ${y0}L${x1} ${y1}` : `M${x0} ${y0}C${x0 + 10} ${y0} ${x1 - 9} ${y1} ${x1} ${y1}`
  return (
    <Wipe play={play} delayDot>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden className="overflow-visible">
        <defs>
          <linearGradient id={`a${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="19.5">
            <stop offset="0" stopColor={c.hi} stopOpacity={state === 'steady' ? 0.18 : night ? 0.42 : 0.34} />
            <stop offset="1" stopColor={c.hi} stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`l${id}`} gradientUnits="userSpaceOnUse" x1="2.5" y1="0" x2="27.5" y2="0">
            <stop offset="0" stopColor={c.line} stopOpacity={0.45} />
            <stop offset="1" stopColor={c.line} />
          </linearGradient>
        </defs>
        {state !== 'steady' && <path d={`${line}L${x1} 19.5L${x0} 19.5Z`} fill={`url(#a${id})`} />}
        <path d={line} stroke={`url(#l${id})`} strokeWidth={2 * (emphasis ?? 1)} strokeLinecap="round" />
        <EndDot x={x1} y={y1} c={c} hollow={state === 'steady'} pulse={pulse} />
      </svg>
    </Wipe>
  )
}

/* c2 Steps — three level-meter bars on faint tracks; HTML so scaleY is Safari-solid. */
function Steps({ state, m, night, play, palette }: P) {
  const c = palette ?? ink(state, night)
  const ref = useRef<HTMLSpanElement>(null)
  const lo = 5, hi = lo + 4 + 9 * m
  const hs = state === 'steady' ? [8, 8, 8] : state === 'rising' ? [lo, (lo + hi) / 2, hi] : [hi, (lo + hi) / 2, lo]
  const ops = state === 'steady' ? [0.55, 0.75, 1] : [0.38, 0.62, 1]
  useEnter(play, () => {
    ref.current?.querySelectorAll('[data-bar]').forEach((b, i) =>
      (b as HTMLElement).animate([{ transform: 'scaleY(0.15)', opacity: 0 }, { transform: 'scaleY(1)', opacity: 1 }], { duration: 380, delay: i * 55, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.15)', fill: 'backwards' }),
    )
  })
  return (
    <span ref={ref} className="flex items-end justify-center gap-[3px]" style={{ width: W, height: H, paddingBottom: 1 }}>
      {hs.map((h, i) => (
        <span key={i} className="relative w-[6px] rounded-[2px]" style={{ height: 18, background: c.track }}>
          <span
            data-bar
            className="absolute inset-x-0 bottom-0 rounded-[2px]"
            style={{
              height: h,
              transformOrigin: '50% 100%',
              background: i === 2 && state !== 'steady' ? `linear-gradient(to top, ${c.line}, ${c.hi})` : c.line,
              opacity: ops[i],
            }}
          />
        </span>
      ))}
    </span>
  )
}

/* c3 Echo arrow — bold rounded arrow with a lighter motion echo, in a B3g-ratio tinted pill. Steady = calm "=" */
function Echo({ state, m, night, play, palette }: P) {
  const c = palette ?? ink(state, night)
  const ref = useRef<HTMLSpanElement>(null)
  const ang = state === 'rising' ? -(22 + 26 * m) : state === 'falling' ? 22 + 26 * m : 0
  useEnter(play, () => {
    ref.current?.animate([{ transform: 'translateX(-5px)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 380, easing: EASE })
  })
  return (
    <span className="relative grid place-items-center" style={{ width: 30, height: 20, borderRadius: 5.3, background: c.soft, boxShadow: `inset 0 0 0 0.5px ${state === 'steady' ? c.base : c.line + '55'}, inset 0 1px 0 ${night ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.6)'}` }}>
      <span className="block" style={{ transform: `rotate(${ang}deg)` }}>
        <span ref={ref} className="block">
          <svg width={20} height={14} viewBox="0 0 20 14" fill="none" aria-hidden>
            {state === 'steady' ? (
              <>
                <path d="M5 5H15" stroke={c.line} strokeWidth={2.2} strokeLinecap="round" />
                <path d="M5 9.2H15" stroke={c.line} strokeWidth={2.2} strokeLinecap="round" opacity={0.55} />
              </>
            ) : (
              <>
                <path d="M2.5 7H7.5M9 4.4L11.8 7L9 9.6" stroke={c.line} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" opacity={0.28} />
                <path d="M6.5 7H15" stroke={c.line} strokeWidth={2.4} strokeLinecap="round" />
                <path d="M12.1 3.2L16.6 7L12.1 10.8Z" fill={c.line} stroke={c.line} strokeWidth={1.6} strokeLinejoin="round" />
              </>
            )}
          </svg>
        </span>
      </span>
    </span>
  )
}

/* c4 Baseline — grey previous half on a dashed baseline; current half lifts above or dips below. */
function Baseline({ state, m, night, play, palette }: P) {
  const c = palette ?? ink(state, night)
  const id = sid(useId())
  const by = 10.5
  const off = 3.5 + 5 * m
  const y1 = state === 'rising' ? by - off : state === 'falling' ? by + off : by
  const cur = `M13 ${by}C18 ${by} 20.5 ${y1} 27.5 ${y1}`
  return (
    <Wipe play={play} delayDot>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden className="overflow-visible">
        <defs>
          <linearGradient id={`b${id}`} x1="0" y1={state === 'falling' ? 1 : 0} x2="0" y2={state === 'falling' ? 0 : 1}>
            <stop offset="0" stopColor={c.hi} stopOpacity={night ? 0.4 : 0.3} />
            <stop offset="1" stopColor={c.hi} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <path d={`M2.5 ${by}H29.5`} stroke={c.base} strokeWidth={1} strokeDasharray="1.6 2" strokeLinecap="round" />
        {state !== 'steady' && <path d={`${cur}L27.5 ${by}Z`} fill={`url(#b${id})`} />}
        <path d={`M2.5 ${by}H13`} stroke={c.base} strokeWidth={1.8} strokeLinecap="round" />
        <path d={state === 'steady' ? `M13 ${by}H27.5` : cur} stroke={c.line} strokeWidth={2} strokeLinecap="round" />
        <EndDot x={27.5} y={y1} c={c} hollow={state === 'steady'} />
      </svg>
    </Wipe>
  )
}

/* c5 Dial — teal / grey / amber zones; the needle rotates (HTML transform) by the size of change. */
function Dial({ state, m, night, play, palette }: P) {
  const c = palette ?? ink(state, night)
  const ang = state === 'rising' ? 18 + 54 * m : state === 'falling' ? -(18 + 54 * m) : 0
  const needle = useRef<HTMLSpanElement>(null)
  // intro only (state changes rotate through the CSS transition): swing up from level
  useEnter(play, () => {
    needle.current?.animate([{ transform: 'rotate(0deg)', opacity: 0.4 }, { transform: `rotate(${ang}deg)`, opacity: 1 }], { duration: 560, easing: 'cubic-bezier(0.34, 1.45, 0.5, 1)' })
  })
  const cx = 16, cy = 17.5, r = 12.5
  const pt = (deg: number) => [cx + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)]
  const arc = (a: number, b: number) => {
    const [x0, y0] = pt(a), [x1, y1] = pt(b)
    return `M${x0!.toFixed(2)} ${y0!.toFixed(2)}A${r} ${r} 0 0 1 ${x1!.toFixed(2)} ${y1!.toFixed(2)}`
  }
  const zone = (s: TrendState) => (s === state ? 1 : 0.22)
  return (
    <span className="relative block" style={{ width: W, height: H }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden className="absolute inset-0 overflow-visible">
        <path d={arc(-86, -22)} stroke={ink('falling', night).line} strokeWidth={2.6} strokeLinecap="round" style={{ opacity: zone('falling'), transition: 'opacity 260ms ease' }} className="motion-reduce:transition-none" />
        <path d={arc(-12, 12)} stroke={ink('steady', night).line} strokeWidth={2.6} strokeLinecap="round" style={{ opacity: zone('steady'), transition: 'opacity 260ms ease' }} className="motion-reduce:transition-none" />
        <path d={arc(22, 86)} stroke={ink('rising', night).line} strokeWidth={2.6} strokeLinecap="round" style={{ opacity: zone('rising'), transition: 'opacity 260ms ease' }} className="motion-reduce:transition-none" />
      </svg>
      <span
        ref={needle}
        className="absolute rounded-full transition-[transform] duration-[520ms] ease-[cubic-bezier(0.34,1.45,0.5,1)] motion-reduce:transition-none"
        style={{ left: cx - 1.1, top: cy - 10.5, width: 2.2, height: 10.5, background: c.line, transformOrigin: '50% 100%', transform: `rotate(${ang}deg)` }}
      />
      <span className="absolute rounded-full" style={{ left: cx - 2.6, top: cy - 2.6, width: 5.2, height: 5.2, background: c.line, boxShadow: `0 0 0 1.2px ${c.ring}`, transition: 'background-color 260ms' }} />
    </span>
  )
}

/* c6 Ridge — two layered silhouettes; the near ridge climbs (rising), descends (falling) or rests low. */
function Ridge({ state, m, night, play, palette }: P) {
  const c = palette ?? ink(state, night)
  const id = sid(useId())
  const ref = useRef<HTMLSpanElement>(null)
  useEnter(play, () => {
    ref.current?.animate([{ transform: 'scaleY(0.35)', opacity: 0 }, { transform: 'scaleY(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.1)' })
  })
  const peak = 15 - (5 + 8 * m) // y of the tall peak
  const near =
    state === 'steady'
      ? 'M0 19.5V13.2C5 11.6 9 11.6 13 12.8S21 14 26 12.4 32 12.6 32 12.6V19.5Z'
      : `M0 19.5V15.5C4 15.5 6 12.2 9.5 12.2S14 14.8 17 14.8C21 14.8 24 ${peak} 28 ${peak}C30 ${peak} 31 ${peak + 1.2} 32 ${peak + 2}V19.5Z`
  const far = state === 'steady' ? 'M0 19.5V11C6 9.6 11 9.4 16 10.4S26 10.8 32 10V19.5Z' : 'M0 19.5V13C5 11 8 8.6 12 8.6S18 11.6 22 11.4 29 9 32 9.6V19.5Z'
  const flip = state === 'falling' ? 'scaleX(-1)' : undefined
  return (
    <span ref={ref} className="block overflow-hidden" style={{ width: W, height: H, transformOrigin: '50% 100%', borderRadius: 3 }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden style={{ transform: flip }}>
        <defs>
          <linearGradient id={`r${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c.hi} stopOpacity={night ? 0.75 : 0.62} />
            <stop offset="1" stopColor={c.line} stopOpacity={night ? 0.22 : 0.14} />
          </linearGradient>
        </defs>
        <path d={far} fill={c.line} opacity={night ? 0.16 : 0.12} />
        <path d={near} fill={`url(#r${id})`} />
        <path d={near.replace(/V19\.5Z$/, '').replace(/^M0 19\.5V/, 'M0 ')} stroke={c.line} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </span>
  )
}

/* c7 Pulse — a heartbeat that settles at a higher / lower level; steady is a flat resting line. */
function Pulse({ state, m, night, play, palette }: P) {
  const c = palette ?? ink(state, night)
  const by = 10.5
  const shift = 3 + 4.5 * m
  const s = state === 'rising' ? -1 : 1
  const end = state === 'steady' ? by : by + s * shift
  const d =
    state === 'steady'
      ? `M2.5 ${by}H27.5`
      : `M2.5 ${by}H9L11 ${by - s * 1.6}L13 ${by + s * 3}L15.6 ${by + s * (shift + 5.5)}L18 ${end - s * 1.5}L20 ${end}H27.5`
  return (
    <Wipe play={play} delayDot>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden className="overflow-visible">
        {state !== 'steady' && <path d={`M20 ${by}H27.5`} stroke={c.base} strokeWidth={1} strokeDasharray="1.4 1.8" strokeLinecap="round" />}
        <path d={d} stroke={c.line} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
        <EndDot x={27.5} y={end} c={c} hollow={state === 'steady'} />
      </svg>
    </Wipe>
  )
}

/* c8 Dot matrix — 6×4 LED grid; lit columns form a staircase (height = size of change). */
function Matrix({ state, m, night, play, palette }: P) {
  const c = palette ?? ink(state, night)
  const ref = useRef<HTMLSpanElement>(null)
  const cols = 6, rows = 4
  const top = 1 + Math.round(3 * Math.max(0.34, m)) // tallest column
  const heights = Array.from({ length: cols }, (_, k) => {
    if (state === 'steady') return 2
    const v = Math.max(1, Math.round(1 + ((top - 1) * k) / (cols - 1)))
    return v
  })
  if (state === 'falling') heights.reverse()
  useEnter(play, () => {
    ref.current?.querySelectorAll('[data-lit]').forEach((d) => {
      const k = Number((d as HTMLElement).dataset.col)
      ;(d as HTMLElement).animate([{ transform: 'scale(0.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260, delay: (state === 'falling' ? cols - 1 - k : k) * 38, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.3)', fill: 'backwards' })
    })
  })
  return (
    <span ref={ref} className="grid content-center justify-center" style={{ width: W, height: H, gridTemplateColumns: `repeat(${cols}, 3px)`, gridAutoRows: '3px', columnGap: 1.9, rowGap: 1.6 }}>
      {Array.from({ length: rows }).flatMap((_, r) =>
        Array.from({ length: cols }).map((__, k) => {
          const fromBottom = rows - r
          const lit = fromBottom <= heights[k]!
          const isTop = fromBottom === heights[k]
          return (
            <span
              key={`${r}-${k}`}
              data-lit={lit ? '' : undefined}
              data-col={k}
              className="rounded-full"
              style={{ background: lit ? c.line : c.track, opacity: lit ? (isTop ? 1 : state === 'steady' ? 0.6 : 0.5) : 1 }}
            />
          )
        }),
      )}
    </span>
  )
}

const SETS: Record<CreativeId, (p: P) => ReactNode> = { c1: Aurora, c2: Steps, c3: Echo, c4: Baseline, c5: Dial, c6: Ridge, c7: Pulse, c8: Matrix }

/** The list's load intro: a token that changes on Wards entry / council change, and this row's stagger. */
export type Intro = { token: number; delay: number; inView: boolean }

/** Pushes every animation that just started under `el` back by `delay` (held at its first frame). */
const DELAYED = new WeakSet<Animation>()
export function delayAnimations(el: Element | null, delay: number) {
  if (!el || !delay || typeof el.getAnimations !== 'function') return
  for (const a of el.getAnimations({ subtree: true })) {
    const e = a.effect
    // only fresh WAAPI entrances: skip CSS transitions and anything already delayed (StrictMode re-runs effects)
    if (!e || DELAYED.has(a) || typeof CSSTransition !== 'undefined' && a instanceof CSSTransition) continue
    DELAYED.add(a)
    const t = e.getTiming()
    e.updateTiming({ delay: (Number(t.delay) || 0) + delay, fill: t.fill === 'forwards' || t.fill === 'both' ? 'both' : 'backwards' })
  }
}

/** Specimen-style card behind c1 / c6 in the list (near-white; lighter slate at night). */
const CARDED = new Set<CreativeId>(['c1', 'c6'])
const CARD = { w: 38, h: 24 }
export const isCarded = (d: string) => CARDED.has(d as CreativeId)
function Card({
  night,
  children,
  lead,
  selected,
  chipsel,
  surface,
  state,
  isNew,
}: {
  night: boolean
  children: ReactNode
  lead?: ReactNode
  selected?: boolean
  chipsel?: ChipSelId
  surface?: ChipSurfaceId
  state: TrendState
  isNew?: boolean
}) {
  const off = inactiveChipChrome(night)
  const look = chipsel ? chipSelLook(chipsel, { state, night, ink: ink(state, night), surface, isNew }) : null
  const on = !!(selected && look)
  const r = (CARD.h * 8) / 30 // B3g / T5 ratio (8/30)
  const radius = on && look?.join ? `${r}px ${r}px 0 0` : r
  const fade = 'transition-opacity duration-300 ease-out motion-reduce:transition-none'
  return (
    <span
      className={(lead ? 'relative flex shrink-0 items-stretch overflow-visible' : 'relative grid shrink-0 place-items-center overflow-visible') + ' transition-[color,border-radius] duration-300 ease-out motion-reduce:transition-none'}
      data-trend-card
      data-chipsel={chipsel}
      data-chip-on={on ? 'true' : 'false'}
      style={{
        width: lead ? undefined : CARD.w,
        // The lead cell is the full pocket left of the divider, so the number can sit dead-centre in it.
        paddingLeft: lead ? 0 : undefined,
        paddingRight: lead ? 3 : undefined,
        height: CARD.h,
        borderRadius: radius,
        // Colour lives on overlay layers (crossfade), not on this shell.
        background: 'transparent',
        color: on && look && look.fg !== 'inherit' ? look.fg : undefined,
      }}
    >
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-0 ${fade}`}
        style={{ borderRadius: 'inherit', background: off.bg, boxShadow: off.shadow, opacity: on ? 0 : 1 }}
      />
      {look && (
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-0 ${fade}`}
          data-chip-sel
          style={{ borderRadius: 'inherit', background: look.bg, boxShadow: look.shadow, opacity: on ? 1 : 0 }}
        />
      )}
      {/* Hover rim: only when idle. Subtle lift, never the selected treatment. */}
      <span
        aria-hidden
        data-chip-hover
        className={`pointer-events-none absolute inset-0 opacity-0 ${fade} group-hover/ward:opacity-100`}
        style={{ borderRadius: 'inherit', boxShadow: chipHoverShadow(night), display: on ? 'none' : undefined }}
      />
      {look?.join && (
        <span
          aria-hidden
          data-chip-join
          className={`pointer-events-none absolute top-full right-0 left-0 h-2.5 ${fade}`}
          style={{ background: look.bg, opacity: on ? 1 : 0, boxShadow: look.shadow }}
        />
      )}
      <span className="relative z-[1] flex items-center transition-colors duration-300 ease-out motion-reduce:transition-none">
        {lead && (
          <>
            {lead}
            <span
              className="mr-[5px] h-3.5 w-px shrink-0 self-center transition-colors duration-300 motion-reduce:transition-none"
              style={{ background: on && look ? look.div : night ? 'rgba(240,235,227,0.12)' : 'rgba(28,25,21,0.09)' }}
            />
          </>
        )}
        {children}
      </span>
    </span>
  )
}

/**
 * One creative mark. Keyed by state + magnitude level (and the intro token), so a change
 * remounts and plays the entrance. A token change plays only for rows in view, after `delay`.
 */
export function CreativeMark({
  design,
  t,
  night,
  still,
  intro,
  card,
  lead,
  selected,
  chipsel,
  surface,
  isNew,
}: {
  design: CreativeId
  t: Pick<TrendInfo, 'state' | 'pct'>
  night: boolean
  still?: boolean
  intro?: Intro
  card?: boolean
  lead?: ReactNode
  selected?: boolean
  chipsel?: ChipSelId
  surface?: ChipSurfaceId
  isNew?: boolean
}) {
  const m = magnitude(t)
  const stateKey = `${t.state}-${level(m)}`
  const token = intro?.token ?? 0
  const prev = useRef({ stateKey, token })
  const introNow = prev.current.token !== token
  const play = !still && (prev.current.stateKey !== stateKey || (introNow && !!intro?.inView))
  const root = useRef<HTMLSpanElement>(null)
  // children's layout effects (which start the animations) run first, so delay them here
  useLayoutEffect(() => {
    if (play && introNow && intro?.delay) delayAnimations(root.current, intro.delay)
    prev.current = { stateKey, token }
  })
  const Mark = SETS[design]
  const on = !!(selected && chipsel && card && CARDED.has(design))
  const look = on && chipsel ? chipSelLook(chipsel, { state: t.state, night, ink: ink(t.state, night), surface, isNew }) : null
  // the dial keeps one needle and rotates it on state change; only the intro remounts it
  const key = design === 'c5' ? `i${token}` : `${stateKey}-i${token}`
  const mark = (
    <span ref={root} key={key} className="block" style={{ width: design === 'c3' ? 30 : W, height: H }}>
      <Mark
        state={t.state}
        m={m}
        night={night}
        play={design === 'c5' ? play && introNow : play}
        palette={look?.palette}
        emphasis={look?.emphasis}
        pulse={look?.pulse}
      />
    </span>
  )
  return card && CARDED.has(design) ? (
    <Card night={night} lead={lead} selected={selected} chipsel={chipsel} surface={surface} state={t.state} isNew={isNew}>
      {mark}
    </Card>
  ) : (
    mark
  )
}

/** Lab specimen sheet (`&specimen=trend`): every set's three states at several magnitudes, 3× and 1×. */
export function TrendSpecimen({ night }: { night: boolean }) {
  const cases: { label: string; t: Pick<TrendInfo, 'state' | 'pct'> }[] = [
    { label: 'Rising +60%', t: { state: 'rising', pct: 60 } },
    { label: 'Rising +12%', t: { state: 'rising', pct: 12 } },
    { label: 'Steady', t: { state: 'steady', pct: 2 } },
    { label: 'Falling −12%', t: { state: 'falling', pct: -12 } },
    { label: 'Falling −60%', t: { state: 'falling', pct: -60 } },
  ]
  return (
    <div data-specimen className="fixed inset-0 z-[100] overflow-auto bg-paper p-8 text-ink">
      <div className="mb-5 flex items-baseline gap-3">
        <h1 className="font-serif text-[28px]">Trend marks</h1>
        <span className="text-[13px] text-mist">{night ? 'Dark' : 'Light'} · 3× and actual row size</span>
      </div>
      <div className="grid gap-x-6 gap-y-3" style={{ gridTemplateColumns: `150px repeat(${cases.length}, 128px) 24px repeat(${cases.length}, 52px)` }}>
        <span />
        {cases.map((c) => (
          <span key={c.label} className="text-center text-[12px] font-medium text-mist">{c.label}</span>
        ))}
        <span />
        {cases.map((c) => (
          <span key={`s${c.label}`} className="text-center text-[10.5px] text-mist">{c.label.replace(/ .*/, '')}</span>
        ))}
        {CREATIVE_DESIGNS.map((d) => (
          <div key={d.id} className="contents" data-specimen-row={d.id}>
            <div className="flex flex-col justify-center border-t border-ink/8 pt-2">
              <span className="text-[14px] font-semibold"><span className="mr-1.5 text-mist uppercase">{d.id}</span>{d.name}</span>
              <span className="text-[11px] leading-snug text-mist">{d.short}</span>
            </div>
            {cases.map((c) => (
              <div key={c.label} className="grid h-[84px] place-items-center rounded-[12px] border-t border-ink/8 bg-elevated/60">
                <span className="block" style={{ zoom: 3 }}>
                  <CreativeMark design={d.id} t={c.t} night={night} still />
                </span>
              </div>
            ))}
            <span />
            {cases.map((c) => (
              <div key={`s${c.label}`} className="flex h-[84px] items-center justify-center border-t border-ink/8">
                <span className="flex h-10 w-[52px] items-center justify-end rounded-[7px]">
                  <CreativeMark design={d.id} t={c.t} night={night} still />
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
