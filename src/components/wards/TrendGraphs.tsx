import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CategoryIcon } from '@/components/CategoryIcon'
import { reduced } from '@/components/wards/TabDesigns'
import { tone } from '@/components/wards/TrendIcons'
import { cn } from '@/lib/utils'
import { trendLead, type TrendInfo } from '@/lib/wards/trend'

/**
 * Wards lab: glanceable trend graphs inside the e4 joined panel (`&graph=g1..g6`)
 * and surface treatments (`&surface=s1..s4`). Values are labelled on the graphic so
 * the 13-vs-15 comparison is readable at a glance. Lines are monotone-smoothed.
 * Motion (transform/opacity only, plus a number count-up) plays on mount — expand
 * and period change remount the graph — and is off under reduced motion.
 */

export type GraphId = 'g1' | 'g2' | 'g3' | 'g4' | 'g5' | 'g6'
export const GRAPH_DESIGNS: { id: GraphId; name: string; short: string }[] = [
  { id: 'g1', name: 'Compare bars', short: 'Two labelled bars, previous vs current, with a delta badge' },
  { id: 'g2', name: 'Running total', short: 'This period’s running total races the previous period’s' },
  { id: 'g3', name: 'Columns', short: 'This period’s weeks or days, with last period’s typical level' },
  { id: 'g4', name: 'Then and now', short: 'Two points, a slope, and a coloured wedge' },
  { id: 'g5', name: 'Unfolding', short: 'Smoothed area of this period, with an end-value callout' },
  { id: 'g6', name: 'By category', short: 'Stacked previous vs current, with category colours' },
]
export const GRAPH_IDS = GRAPH_DESIGNS.map((d) => d.id) as string[]
export const DEFAULT_GRAPH: GraphId = 'g5'

export type SurfaceId = 's1' | 's2' | 's3' | 's4'
export const SURFACE_DESIGNS: { id: SurfaceId; name: string; short: string }[] = [
  { id: 's1', name: 'White card', short: 'Near-white card, soft drop shadow on the peach panel' },
  { id: 's2', name: 'Frosted', short: 'Warm-white frost, inner highlight and a subtle inset shadow' },
  { id: 's3', name: 'Tonal wash', short: 'Cream-to-peach gradient with a crisp 1px edge' },
  { id: 's4', name: 'Warm stone', short: 'Neutral stone card; only the data carries colour' },
]
export const SURFACE_IDS = SURFACE_DESIGNS.map((d) => d.id) as string[]
export const DEFAULT_SURFACE: SurfaceId = 's3'

export const EASE = 'cubic-bezier(0.3, 0.7, 0.2, 1)'

type Surf = { bg: string; shadow: string; ink: string; muted: string; line: string }
export function surfaceLook(id: SurfaceId, night: boolean): Surf {
  // Text colours are chosen for ≥4.5:1 on each surface (ink on the card, not on peach).
  if (night) {
    if (id === 's2') return { bg: 'linear-gradient(180deg, rgba(48,54,64,0.94), rgba(36,40,48,0.94))', shadow: 'inset 0 1px 0 rgba(255,255,255,0.07), inset 0 0 0 1px rgba(240,235,227,0.08), inset 0 -8px 12px rgba(0,0,0,0.18)', ink: '#f0ebe3', muted: '#c9c3b8', line: 'rgba(240,235,227,0.12)' }
    if (id === 's3') return { bg: 'linear-gradient(180deg, #322820, #2a1f1c)', shadow: 'inset 0 0 0 1px rgba(255,186,140,0.22), 0 1px 2px rgba(0,0,0,0.28)', ink: '#f0ebe3', muted: '#d2c6b8', line: 'rgba(240,235,227,0.12)' }
    if (id === 's4') return { bg: '#2c3038', shadow: 'inset 0 0 0 1px rgba(240,235,227,0.08), 0 1px 2px rgba(0,0,0,0.25)', ink: '#f0ebe3', muted: '#c9c3b8', line: 'rgba(240,235,227,0.12)' }
    return { bg: '#2a2f38', shadow: '0 6px 18px -6px rgba(0,0,0,0.5), 0 1px 0 rgba(255,255,255,0.05), inset 0 0 0 1px rgba(240,235,227,0.06)', ink: '#f0ebe3', muted: '#c9c3b8', line: 'rgba(240,235,227,0.12)' }
  }
  if (id === 's2') return { bg: 'linear-gradient(180deg, rgba(255,253,249,0.88), rgba(255,250,244,0.82))', shadow: 'inset 0 1px 0 rgba(255,255,255,0.92), inset 0 0 0 1px rgba(28,25,21,0.08), inset 0 -10px 14px rgba(28,25,21,0.04)', ink: '#1c1915', muted: '#5c564e', line: 'rgba(28,25,21,0.10)' }
  if (id === 's3') return { bg: 'linear-gradient(165deg, #fff8ef 0%, #fbe8d4 100%)', shadow: 'inset 0 0 0 1px rgba(28,25,21,0.12), 0 1px 2px rgba(28,25,21,0.05)', ink: '#1c1915', muted: '#5c564e', line: 'rgba(28,25,21,0.10)' }
  if (id === 's4') return { bg: '#e9e3d8', shadow: 'inset 0 0 0 1px rgba(28,25,21,0.08), 0 1px 2px rgba(28,25,21,0.05)', ink: '#1c1915', muted: '#5c564e', line: 'rgba(28,25,21,0.10)' }
  return { bg: '#fffdf9', shadow: '0 6px 16px -6px rgba(28,25,21,0.22), 0 1px 3px rgba(28,25,21,0.06), inset 0 0 0 1px rgba(28,25,21,0.05)', ink: '#1c1915', muted: '#5c564e', line: 'rgba(28,25,21,0.10)' }
}

export const fmtN = (n: number) => n.toLocaleString('en-GB')
export const cum = (a: number[]) => {
  const o: number[] = []
  let s = 0
  for (const n of a) o.push((s += n))
  return o
}
/** Pick up to `n` evenly spaced indices, always including first and last. */
function pickTicks(len: number, n = 3) {
  if (len <= n) return Array.from({ length: len }, (_, i) => i)
  const out = [0]
  for (let i = 1; i < n - 1; i++) out.push(Math.round((i * (len - 1)) / (n - 1)))
  out.push(len - 1)
  return [...new Set(out)]
}

/** Monotone cubic (Fritsch–Carlson) so cumulative totals never dip. */
export function monotone(xs: number[], ys: number[]) {
  const n = xs.length
  if (n === 0) return ''
  if (n === 1) return `M${xs[0]} ${ys[0]}`
  if (n === 2) return `M${xs[0]} ${ys[0]}L${xs[1]} ${ys[1]}`
  const delta: number[] = []
  for (let i = 0; i < n - 1; i++) delta[i] = (ys[i + 1]! - ys[i]!) / Math.max(1e-6, xs[i + 1]! - xs[i]!)
  const m = new Array<number>(n)
  m[0] = delta[0]!
  m[n - 1] = delta[n - 2]!
  for (let i = 1; i < n - 1; i++) m[i] = (delta[i - 1]! + delta[i]!) / 2
  for (let i = 0; i < n - 1; i++) {
    if (delta[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
    } else {
      const a = m[i]! / delta[i]!, b = m[i + 1]! / delta[i]!
      const s = a * a + b * b
      if (s > 9) {
        const t = 3 / Math.sqrt(s)
        m[i] = t * a * delta[i]!
        m[i + 1] = t * b * delta[i]!
      }
    }
  }
  let d = `M${xs[0]!.toFixed(1)} ${ys[0]!.toFixed(1)}`
  for (let i = 0; i < n - 1; i++) {
    const h = xs[i + 1]! - xs[i]!
    d += `C${(xs[i]! + h / 3).toFixed(1)} ${(ys[i]! + (m[i]! * h) / 3).toFixed(1)} ${(xs[i + 1]! - h / 3).toFixed(1)} ${(ys[i + 1]! - (m[i + 1]! * h) / 3).toFixed(1)} ${xs[i + 1]!.toFixed(1)} ${ys[i + 1]!.toFixed(1)}`
  }
  return d
}

export function useEnter(play: boolean, fn: () => void) {
  const done = useRef(false)
  useLayoutEffect(() => {
    if (done.current) return
    done.current = true
    if (play && !reduced()) fn()
  }, [play])
}

export function Wipe({ play, children, delayDot = 400, delay = 0 }: { play: boolean; children: ReactNode; delayDot?: number; delay?: number }) {
  const outer = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  useEnter(play, () => {
    const o = { duration: 640, delay, easing: EASE, fill: 'backwards' as const }
    outer.current?.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }], o)
    inner.current?.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], o)
    outer.current?.querySelectorAll('[data-end]').forEach((d) =>
      (d as SVGElement).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: delayDot, fill: 'backwards' }),
    )
  })
  return (
    <span ref={outer} className="block overflow-hidden">
      <span ref={inner} className="block">
        {children}
      </span>
    </span>
  )
}

export function CountUp({ value, play, className, style }: { value: number; play: boolean; className?: string; style?: CSSProperties }) {
  const [n, setN] = useState(play && !reduced() ? 0 : value)
  useEffect(() => {
    if (!play || reduced()) {
      setN(value)
      return
    }
    const start = performance.now()
    const dur = 560
    let id = 0
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / dur)
      const e = 1 - (1 - k) ** 3
      setN(Math.round(value * e))
      if (k < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [value, play])
  return (
    <span className={cn('tabular-nums', className)} style={style}>
      {fmtN(n)}
    </span>
  )
}

function DeltaBadge({ t, night, play }: { t: TrendInfo; night: boolean; play: boolean }) {
  const c = tone(t.state, night)
  const lead = trendLead(t)
  const delta = t.cur - t.prev
  const label = lead.verb === null ? 'New' : `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${fmtN(Math.abs(delta))}${lead.pct !== 'new' && lead.pct !== '0%' ? `  ${lead.pct}` : ''}`
  const ref = useRef<HTMLSpanElement>(null)
  useEnter(play, () => {
    ref.current?.animate(
      [
        { transform: 'scale(0.7)', opacity: 0 },
        { transform: 'scale(1.08)', opacity: 1, offset: 0.7 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 480, delay: 180, easing: EASE, fill: 'backwards' },
    )
  })
  return (
    <span
      ref={ref}
      data-delta-badge
      className="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[12px] font-semibold tabular-nums"
      style={{ color: c.fg, background: night ? 'rgba(0,0,0,0.25)' : '#fffdf9', boxShadow: `inset 0 0 0 1px ${c.rim}` }}
    >
      {t.state === 'rising' || lead.verb === null ? '↗ ' : t.state === 'falling' ? '↘ ' : '→ '}
      {label}
    </span>
  )
}

function periodNoun(t: TrendInfo) {
  if (t.windowId === 'today') return { prev: 'Yesterday', cur: 'Today' }
  if (t.windowId === '7d') return { prev: 'Previous 7 days', cur: 'Past 7 days' }
  if (t.windowId === '1m') return { prev: 'Previous month', cur: 'Past month' }
  if (t.windowId === '3m') return { prev: 'Previous 3 months', cur: 'Past 3 months' }
  if (t.windowId === '6m') return { prev: 'Previous 6 months', cur: 'Past 6 months' }
  if (t.windowId === '1y') return { prev: 'Previous year', cur: 'Past year' }
  return { prev: 'The 12 months before', cur: 'Last 12 months' }
}

function grainEyebrow(t: TrendInfo) {
  if (t.windowId === 'today') return 'Today, in six-hour stretches'
  if (t.windowId === '7d') return 'This week, day by day'
  if (t.windowId === '1m' || t.windowId === '3m') return 'This period, week by week'
  return 'This period, over time'
}

type G = { t: TrendInfo; night: boolean; play: boolean; surf: Surf }

/* ---------- g1 Compare bars ---------- */
function G1({ t, night, play, surf }: G) {
  const c = tone(t.state, night)
  const max = Math.max(1, t.cur, t.prev)
  const names = periodNoun(t)
  const rows = [
    { n: t.prev, label: names.prev, color: night ? 'rgba(240,235,227,0.28)' : 'rgba(28,25,21,0.22)', fg: surf.ink },
    { n: t.cur, label: names.cur, color: c.fg, fg: c.fg },
  ]
  const root = useRef<HTMLDivElement>(null)
  useEnter(play, () => {
    root.current?.querySelectorAll('[data-bar]').forEach((b, i) =>
      (b as HTMLElement).animate([{ transform: 'scaleY(0.06)' }, { transform: 'scaleY(1)' }], { duration: 480, delay: 60 + i * 90, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.1)', fill: 'backwards' }),
    )
  })
  return (
    <div ref={root}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium" style={{ color: surf.muted }}>This period vs the last</span>
        <DeltaBadge t={t} night={night} play={play} />
      </div>
      <div className="flex items-end justify-center gap-8" style={{ height: 86 }}>
        {rows.map((r) => (
          <div key={r.label} className="flex w-[72px] flex-col items-center">
            <CountUp value={r.n} play={play} className="mb-1 text-[18px] font-semibold leading-none" style={{ color: r.fg }} />
            <span className="flex h-[58px] w-[36px] items-end justify-center">
              <span
                data-bar
                className="w-full rounded-[6px]"
                style={{
                  height: `${Math.max(r.n > 0 ? 8 : 3, (r.n / max) * 58)}px`,
                  background: r.color,
                  transformOrigin: '50% 100%',
                  boxShadow: r.n === t.cur ? `0 4px 10px -2px ${c.fg}55` : undefined,
                }}
              />
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-center gap-8 text-center text-[10.5px]" style={{ color: surf.muted }}>
        {rows.map((r) => (
          <span key={r.label} className="w-[72px]">{r.label}</span>
        ))}
      </div>
    </div>
  )
}

/* ---------- g2 Running total (race) ---------- */
function G2({ t, night, play, surf }: G) {
  const c = tone(t.state, night)
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setW((p) => {
      const n = Math.max(80, Math.round(el.getBoundingClientRect().width))
      return Math.abs(p - n) < 2 ? p : n
    })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const h = 84
  const padL = 2, padR = 28, padT = 10, padB = 16
  const prevC = [0, ...cum(t.prevBuckets)]
  const curC = [0, ...cum(t.curBuckets)]
  const max = Math.max(1, ...prevC, ...curC)
  const xs = prevC.map((_, i) => padL + (i * (Math.max(w, 80) - padL - padR)) / Math.max(1, prevC.length - 1))
  const y = (v: number) => padT + (1 - v / max) * (h - padT - padB)
  const prevY = prevC.map(y)
  const curY = curC.map(y)
  const prevD = monotone(xs, prevY)
  const curD = monotone(xs, curY)
  const pt = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`
  // Simple polygon through both series (avoids self-intersecting cubics in the fill).
  const gap = `M${pt(xs[0]!, curY[0]!)}` + curY.slice(1).map((y, i) => `L${pt(xs[i + 1]!, y)}`).join('') +
    [...prevY].map((y, i, a) => `L${pt(xs[a.length - 1 - i]!, y)}`).join('') + 'Z'
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const ticks = pickTicks(t.curLabels.length, 3).map((i) => ({
    x: xs[i + 1] ?? xs[xs.length - 1]!, // +1 because of the leading 0
    label: t.curLabels[i]!,
  }))
  const names = periodNoun(t)
  // Steady uses ink for the current line so it doesn't disappear against the muted ghost.
  const curStroke = t.state === 'steady' ? surf.ink : c.fg
  const last = curY.length - 1
  let curLabelY = curY[last]!, prevLabelY = prevY[last]!
  if (Math.abs(curLabelY - prevLabelY) < 14) {
    const dir = curLabelY <= prevLabelY ? -1 : 1
    curLabelY += dir * 8
    prevLabelY -= dir * 8
  }
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium" style={{ color: surf.muted }}>Running total, this period vs the last</span>
        <DeltaBadge t={t} night={night} play={play} />
      </div>
      <div ref={box} className="relative w-full" style={{ height: h }}>
        {w > 0 && (
          <Wipe play={play} delayDot={480}>
            <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" aria-hidden>
              <defs>
                <linearGradient id={`gap${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1={padT} x2="0" y2={h - padB}>
                  <stop offset="0" stopColor={c.fg} stopOpacity={night ? 0.28 : 0.2} />
                  <stop offset="1" stopColor={c.fg} stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <path d={gap} fill={`url(#gap${uid})`} />
              <path d={prevD} stroke={surf.muted} strokeWidth={2} strokeLinecap="round" opacity={0.75} />
              <path d={curD} stroke={curStroke} strokeWidth={2.4} strokeLinecap="round" />
              <g data-end>
                <circle cx={xs[xs.length - 1]} cy={prevY[prevY.length - 1]} r={2.4} fill={surf.muted} />
                <circle cx={xs[xs.length - 1]} cy={curY[curY.length - 1]} r={3.4} fill={curStroke} stroke={night ? '#1e2229' : '#fffdf9'} strokeWidth={1.2} />
              </g>
            </svg>
            <span data-end className="absolute -translate-y-1/2 pl-1 text-[11px] font-semibold tabular-nums" style={{ left: xs[xs.length - 1], top: prevLabelY, color: surf.muted }}>{fmtN(t.prev)}</span>
            <span data-end className="absolute -translate-y-1/2 pl-1 text-[12.5px] font-semibold tabular-nums" style={{ left: xs[xs.length - 1], top: curLabelY, color: curStroke }}>{fmtN(t.cur)}</span>
          </Wipe>
        )}
        <div className="absolute inset-x-0 bottom-0 flex justify-between pr-7 text-[10px]" style={{ color: surf.muted }}>
          {ticks.map((tk) => (
            <span key={tk.label} className="tabular-nums">{tk.label}</span>
          ))}
        </div>
      </div>
      <div className="mt-0.5 flex items-center gap-3 text-[10.5px]" style={{ color: surf.muted }}>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-3 rounded-full" style={{ background: surf.muted }} />{names.prev}</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-3 rounded-full" style={{ background: t.state === 'steady' ? surf.ink : c.fg }} />{names.cur}</span>
      </div>
    </div>
  )
}

/* ---------- g3 Columns + previous average ---------- */
function G3({ t, night, play, surf }: G) {
  const c = tone(t.state, night)
  const avg = t.prevBuckets.length ? t.prev / t.prevBuckets.length : 0
  const max = Math.max(1, ...t.curBuckets, avg)
  const root = useRef<HTMLDivElement>(null)
  useEnter(play, () => {
    root.current?.querySelectorAll('[data-bar]').forEach((b, i) =>
      (b as HTMLElement).animate([{ transform: 'scaleY(0.06)' }, { transform: 'scaleY(1)' }], { duration: 420, delay: 40 + i * 45, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.1)', fill: 'backwards' }),
    )
  })
  const ticks = new Set(pickTicks(t.curBuckets.length, Math.min(4, t.curBuckets.length)))
  const avgLabel = avg >= 10 ? avg.toFixed(0) : avg.toFixed(1).replace(/\.0$/, '')
  const grain = t.windowId === '7d' || t.windowId === 'today' ? 'day' : 'week'
  return (
    <div ref={root}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium" style={{ color: surf.muted }}>{grainEyebrow(t)}</span>
        <DeltaBadge t={t} night={night} play={play} />
      </div>
      <div className="relative" style={{ height: 84 }}>
        <div className="absolute inset-x-0 top-0" style={{ height: 68 }}>
          <div className="flex h-full items-end gap-[3px]">
            {t.curBuckets.map((n, i) => (
              <div key={i} className="flex min-w-0 flex-1 flex-col items-center justify-end h-full">
                {n === Math.max(...t.curBuckets) && n > 0 && (
                  <span className="mb-0.5 text-[10px] font-semibold tabular-nums" style={{ color: c.fg }}>{n}</span>
                )}
                <span
                  data-bar
                  className="w-full max-w-[22px] rounded-[3px]"
                  style={{ height: `${Math.max(n > 0 ? 6 : 2, (n / max) * 54)}px`, background: c.fg, opacity: 0.88, transformOrigin: '50% 100%' }}
                />
              </div>
            ))}
          </div>
          {avg > 0 && (
            <div className="pointer-events-none absolute inset-x-0" style={{ bottom: (avg / max) * 54 }}>
              <div className="border-t border-dashed" style={{ borderColor: surf.muted }} />
            </div>
          )}
        </div>
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] tabular-nums" style={{ color: surf.muted }}>
        {t.curLabels.map((l, i) => (
          <span key={i} className="min-w-0 flex-1 text-center" style={{ visibility: ticks.has(i) ? 'visible' : 'hidden' }}>{l}</span>
        ))}
      </div>
      {avg > 0 && (
        <div className="mt-0.5 text-[10.5px]" style={{ color: surf.muted }}>
          Dashed line: typical {grain} last time ({avgLabel})
        </div>
      )}
    </div>
  )
}

/* ---------- g4 Then → now slope ---------- */
function G4({ t, night, play, surf }: G) {
  const c = tone(t.state, night)
  const names = periodNoun(t)
  const w = 248, h = 78
  const x0 = 36, x1 = 212, midY = 40
  // slope: rising goes up to the right; the larger number sits higher
  const span = 22
  const y0 = t.cur === t.prev ? midY : t.cur > t.prev ? midY + span : midY - span
  const y1 = t.cur === t.prev ? midY : t.cur > t.prev ? midY - span : midY + span
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const line = `M${x0} ${y0}L${x1} ${y1}`
  const wedge = `M${x0} ${y0}L${x1} ${y1}L${x1} ${y0}Z`
  const root = useRef<HTMLDivElement>(null)
  useEnter(play, () => {
    root.current?.querySelector('[data-slope]')?.animate([{ transform: 'scaleX(0.12)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1 }], { duration: 520, easing: EASE, fill: 'backwards' })
    root.current?.querySelectorAll('[data-end]').forEach((d, i) =>
      (d as HTMLElement).animate([{ opacity: 0, transform: 'scale(0.8)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 280, delay: 200 + i * 80, easing: EASE, fill: 'backwards' }),
    )
  })
  return (
    <div ref={root}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium" style={{ color: surf.muted }}>Then and now</span>
        <DeltaBadge t={t} night={night} play={play} />
      </div>
      <div className="relative mx-auto" style={{ width: w, height: h, transformOrigin: '0 50%' }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" aria-hidden className="overflow-visible" style={{ transformOrigin: '36px 50%' }} data-slope>
          <defs>
            <linearGradient id={`w${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={c.fg} stopOpacity={0.04} />
              <stop offset="1" stopColor={c.fg} stopOpacity={night ? 0.28 : 0.2} />
            </linearGradient>
          </defs>
          {t.cur !== t.prev && <path d={wedge} fill={`url(#w${uid})`} />}
          <path d={line} stroke={c.fg} strokeWidth={2.6} strokeLinecap="round" />
        </svg>
        <span data-end className="absolute flex flex-col items-center" style={{ left: x0, top: y0, transform: 'translate(-50%, -50%)' }}>
          <CountUp value={t.prev} play={play} className="text-[20px] font-semibold leading-none" style={{ color: surf.ink }} />
          <span className="mt-5 max-w-[88px] text-center text-[10.5px] leading-tight" style={{ color: surf.muted }}>{names.prev}</span>
        </span>
        <span data-end className="absolute flex flex-col items-center" style={{ left: x1, top: y1, transform: 'translate(-50%, -50%)' }}>
          <CountUp value={t.cur} play={play} className="text-[20px] font-semibold leading-none" style={{ color: c.fg }} />
          <span className="mt-5 max-w-[88px] text-center text-[10.5px] leading-tight" style={{ color: surf.muted }}>{names.cur}</span>
        </span>
      </div>
    </div>
  )
}

/* ---------- g5 Unfolding area + callout ---------- */
function G5({ t, night, play, surf }: G) {
  const c = tone(t.state, night)
  const box = useRef<HTMLDivElement>(null)
  const callRef = useRef<HTMLSpanElement>(null)
  const [w, setW] = useState(0)
  const [call, setCall] = useState({ left: 0, top: 0 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setW((p) => {
      const n = Math.max(80, Math.round(el.getBoundingClientRect().width))
      return Math.abs(p - n) < 2 ? p : n
    })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // padT reserves a band under the header so the end-of-period max (and its callout)
  // always sit below the title + delta badge. padR keeps the end dot off the card edge.
  const h = 104
  const padL = 4, padR = 14, padT = 32, padB = 18
  const running = cum(t.curBuckets)
  const max = Math.max(1, ...running)
  const xs = running.map((_, i) => padL + (i * (Math.max(w, 80) - padL - padR)) / Math.max(1, running.length - 1))
  const ys = running.map((v) => padT + (1 - v / max) * (h - padT - padB))
  const xEnd = xs[xs.length - 1] ?? padL
  const yEnd = ys[ys.length - 1] ?? padT
  const line = monotone(xs, ys)
  const area = `${line}L${xEnd.toFixed(1)} ${h - padB}L${(xs[0] ?? padL).toFixed(1)} ${h - padB}Z`
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const ticks = pickTicks(t.curLabels.length, 3)
  const peak = Math.max(...t.curBuckets)
  const grain = t.windowId === '7d' || t.windowId === 'today' ? 'day' : 'week'
  useLayoutEffect(() => {
    const el = callRef.current
    if (!el || w === 0) return
    const cw = el.offsetWidth
    const ch = el.offsetHeight
    const gap = 6
    const minL = 2
    const maxL = Math.max(minL, w - cw - 2)
    const minT = 2
    const maxT = Math.max(minT, h - padB - ch - 2)
    // Prefer just above and to the left of the end dot, fully inside the plot.
    let left = xEnd - gap - cw
    let top = yEnd - gap - ch
    left = Math.min(maxL, Math.max(minL, left))
    top = Math.min(maxT, Math.max(minT, top))
    const r = 7.4
    const hitsDot = left < xEnd + r && left + cw > xEnd - r && top < yEnd + r && top + ch > yEnd - r
    if (hitsDot) {
      left = Math.min(maxL, Math.max(minL, xEnd - r - 4 - cw))
      if (left < xEnd + r && left + cw > xEnd - r && top < yEnd + r && top + ch > yEnd - r) {
        top = Math.min(maxT, Math.max(minT, yEnd - r - 4 - ch))
      }
    }
    setCall((p) => (Math.abs(p.left - left) < 0.5 && Math.abs(p.top - top) < 0.5 ? p : { left, top }))
  }, [w, xEnd, yEnd, t.cur, h])
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span data-graph-title className="min-w-0 truncate text-[11px] font-medium" style={{ color: surf.muted }}>How this period added up</span>
        <DeltaBadge t={t} night={night} play={play} />
      </div>
      <div ref={box} className="relative w-full" style={{ height: h }}>
        {w > 0 && (
          <Wipe play={play} delayDot={500}>
            <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" aria-hidden>
              <defs>
                <linearGradient id={`a${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1={padT} x2="0" y2={h - padB}>
                  <stop offset="0" stopColor={c.fg} stopOpacity={night ? 0.42 : 0.32} />
                  <stop offset="1" stopColor={c.fg} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <path d={area} fill={`url(#a${uid})`} />
              <path d={line} stroke={c.fg} strokeWidth={2.3} strokeLinecap="round" />
              <g data-end data-end-dot>
                <circle cx={xEnd} cy={yEnd} r={3.4} fill={c.fg} stroke={night ? '#1e2229' : '#fffdf9'} strokeWidth={1.2} />
              </g>
            </svg>
            <span
              ref={callRef}
              data-end
              data-end-callout
              className="absolute whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11.5px] font-semibold tabular-nums"
              style={{
                left: call.left,
                top: call.top,
                color: c.fg,
                background: night ? 'rgba(20,22,28,0.92)' : '#fffdf9',
                boxShadow: `0 1px 4px rgba(28,25,21,0.12), inset 0 0 0 1px ${c.rim}`,
              }}
            >
              {fmtN(t.cur)} issues
            </span>
          </Wipe>
        )}
        <div data-graph-ticks className="absolute inset-x-0 bottom-0 flex justify-between text-[10px] tabular-nums leading-none pb-0.5" style={{ color: surf.muted }}>
          {t.curLabels.map((l, i) => (
            <span key={i} style={{ visibility: ticks.includes(i) ? 'visible' : 'hidden' }}>{l}</span>
          ))}
        </div>
      </div>
      {peak > 0 && (
        <div data-graph-caption className="mt-1 text-[10.5px] leading-tight" style={{ color: surf.muted }}>
          Busiest {grain}: {peak} issue{peak === 1 ? '' : 's'}
          {t.curLabels[t.curBuckets.indexOf(peak)] ? ` · ${t.curLabels[t.curBuckets.indexOf(peak)]}` : ''}
        </div>
      )}
    </div>
  )
}

/* ---------- g6 Category stacked comparison ---------- */
function G6({ t, night, play, surf }: G) {
  const c = tone(t.state, night)
  const names = periodNoun(t)
  const cats = t.cats.length ? t.cats : []
  const max = Math.max(1, t.cur, t.prev, ...cats.map((x) => Math.max(x.cur, x.prev)))
  const root = useRef<HTMLDivElement>(null)
  useEnter(play, () => {
    root.current?.querySelectorAll('[data-seg]').forEach((b, i) =>
      (b as HTMLElement).animate([{ transform: 'scaleX(0.06)' }, { transform: 'scaleX(1)' }], { duration: 420, delay: 40 + i * 40, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.05)', fill: 'backwards' }),
    )
  })
  const row = (n: number, parts: { color: string; n: number; label: string }[], label: string, total: number, accent?: boolean) => (
    <div className="flex items-center gap-2">
      <span className="w-[72px] shrink-0 text-[11px] leading-tight" style={{ color: surf.muted }}>{label}</span>
      <span className="relative h-3.5 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: night ? 'rgba(240,235,227,0.08)' : 'rgba(28,25,21,0.07)' }}>
        <span className="absolute inset-y-0 left-0 flex" style={{ width: `${(n / max) * 100}%` }}>
          {parts.filter((p) => p.n > 0).map((p) => (
            <span
              key={p.label}
              data-seg
              className="h-full"
              style={{ width: `${(p.n / Math.max(1, n)) * 100}%`, background: p.color, transformOrigin: 'left center', boxShadow: 'inset 0 0 0 0.5px rgba(28,25,21,0.15)' }}
              title={`${p.label} ${p.n}`}
            />
          ))}
        </span>
      </span>
      <span className="w-7 shrink-0 text-right text-[12.5px] font-semibold tabular-nums" style={{ color: accent ? c.fg : surf.ink }}>
        <CountUp value={total} play={play} />
      </span>
    </div>
  )
  return (
    <div ref={root}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium" style={{ color: surf.muted }}>What’s behind the change</span>
        <DeltaBadge t={t} night={night} play={play} />
      </div>
      <div className="flex flex-col gap-2">
        {row(t.prev, cats.map((x) => ({ color: x.color, n: x.prev, label: x.label })), names.prev, t.prev)}
        {row(t.cur, cats.map((x) => ({ color: x.color, n: x.cur, label: x.label })), names.cur, t.cur, true)}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1">
        {cats.map((x) => (
          <span key={x.cat} className="inline-flex items-center gap-1 text-[11px]" style={{ color: surf.ink }}>
            <CategoryIcon category={x.cat} className="size-3.5" />
            <span className="font-medium">{x.label}</span>
            <span className="tabular-nums" style={{ color: x.delta === 0 ? surf.muted : tone(x.delta > 0 ? 'rising' : 'falling', night).fg }}>
              {x.delta > 0 ? '+' : x.delta < 0 ? '−' : ''}
              {x.delta === 0 ? x.cur : Math.abs(x.delta)}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

const SETS: Record<GraphId, (p: G) => ReactNode> = { g1: G1, g2: G2, g3: G3, g4: G4, g5: G5, g6: G6 }

export function TrendGraph({ design, surface, t, night }: { design: GraphId; surface: SurfaceId; t: TrendInfo; night: boolean }) {
  const play = !reduced()
  const surf = surfaceLook(surface, night)
  const Graph = SETS[design]
  return (
    <div
      data-graph={design}
      data-surface={surface}
      className="rounded-[10px] px-2.5 py-2"
      style={{ background: surf.bg, boxShadow: surf.shadow, color: surf.ink }}
    >
      <Graph t={t} night={night} play={play} surf={surf} />
    </div>
  )
}
