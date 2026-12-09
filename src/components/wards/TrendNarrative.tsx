import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { CategoryIcon } from '@/components/CategoryIcon'
import { reduced } from '@/components/wards/TabDesigns'
import { tone } from '@/components/wards/TrendIcons'
import { CountUp, EASE, Wipe, cum, fmtN, monotone, surfaceLook, type GraphId, type SurfaceId } from '@/components/wards/TrendGraphs'
import type { TrendInfo } from '@/lib/wards/trend'
import type { TimeWindowId } from '@/types/place'

/**
 * Wards lab: "graph narrative" concepts for the e4 joined panel (`&graph=n1..n6`),
 * plus n6 overlay variants (`&graph=n6a..n6e`) that draw both timeframes on one axis.
 *
 * The brief: one headline story per timeframe, one shape, at most one secondary fact.
 *  - The headline is one natural-language sentence (count + period, then a single comparison line).
 *    Every number appears once: no repeated delta, no repeated count, no "vs … 12 Nov–18 Nov" line.
 *  - The shape uses the period's natural grain: today = 4-hour blocks, 7d = days, 1m = weeks,
 *    3m/6m/1y/all = months. Every shape adds up to the headline number.
 *  - Motion is transform + opacity only (plus a number count-up), tells the period's story,
 *    and is off under reduced motion.
 * Collision scans read the `data-nbox` / `data-ntext` / `data-nline` attributes set below.
 */

export type OverlayId = 'n6a' | 'n6b' | 'n6c' | 'n6d' | 'n6e'
export type NarrativeId = 'n1' | 'n2' | 'n3' | 'n4' | 'n5' | 'n6' | OverlayId
export type AnyGraphId = GraphId | NarrativeId
export const NARRATIVE_DESIGNS: { id: NarrativeId; name: string; short: string }[] = [
  { id: 'n1', name: 'Ghost line', short: 'This period’s running total grows over last period’s faded path' },
  { id: 'n2', name: 'Two ribbons', short: 'This period against last, with only the difference highlighted' },
  { id: 'n3', name: 'Peak and now', short: 'A soft landscape of the period with just the peak and the latest marked' },
  { id: 'n4', name: 'What drove it', short: 'The sentence names the driver; a tiny strip shows the categories' },
  { id: 'n5', name: 'Dot calendar', short: 'One dot per day, week or month, with last period’s rings behind' },
  { id: 'n6', name: 'Big number', short: 'One large number over a quiet area, no axes' },
]
export const OVERLAY_DESIGNS: { id: OverlayId; name: string; short: string }[] = [
  { id: 'n6a', name: 'Dashed ghost', short: 'Previous period as a thin dashed path; this period solid on top' },
  { id: 'n6b', name: 'Ghost area', short: 'Previous period as a light filled area behind the current line' },
  { id: 'n6c', name: 'Shaded gap', short: 'The band between the two running totals, tinted by the trend' },
  { id: 'n6d', name: 'Paired columns', short: 'Per-bucket columns, last period as a light ghost behind this one' },
  { id: 'n6e', name: 'End bracket', short: 'Both lines end in dots, joined by a bracket that shows the difference' },
]
export const OVERLAY_IDS = OVERLAY_DESIGNS.map((d) => d.id) as string[]
export const NARRATIVE_IDS = [...NARRATIVE_DESIGNS.map((d) => d.id), ...OVERLAY_IDS] as string[]
export const isOverlay = (id: string): id is OverlayId => OVERLAY_IDS.includes(id)
export const isNarrative = (id: string): id is NarrativeId => NARRATIVE_IDS.includes(id)

/** Lab-only placements for the previous-period total on n6a / n6c (`&was=w1..w5`). `w0` is the old right-gutter label, kept for the specimen “Before” column. */
export type WasId = 'w0' | 'w1' | 'w2' | 'w3' | 'w4' | 'w5'
export const WAS_DESIGNS: { id: Exclude<WasId, 'w0'>; name: string; short: string }[] = [
  { id: 'w1', name: 'In the sentence', short: 'The previous total sits in the comparison line, as (26)' },
  { id: 'w2', name: 'Inline key', short: 'A tiny key under the headline: This month 29, Last month 26' },
  { id: 'w3', name: 'End pill', short: 'A small label tucked inside the plot, left of the end dot' },
  { id: 'w4', name: 'End tick', short: 'The previous total as a right-edge value tick, inside the plot' },
  { id: 'w5', name: 'Footer key', short: 'No in-plot label; a small key sits opposite Led by' },
]
export const WAS_IDS = WAS_DESIGNS.map((d) => d.id) as string[]
/** Locked a7 lab default. The g-series fallback in TrendGraphs remains DEFAULT_GRAPH (`g5`). See src/lib/wards/LOCKED_DEFAULTS.md. */
export const DEFAULT_LAB_GRAPH: AnyGraphId = 'n6a'
/** Locked a7 lab default for previous-total placement on n6a / n6c. */
export const DEFAULT_WAS: WasId = 'w5'
export const isWas = (id: string): id is WasId => id === 'w0' || WAS_IDS.includes(id)

/* ------------------------------------------------------------------ copy */

const WHEN: Record<TimeWindowId, string> = { today: 'today', '7d': 'in the past 7 days', '1m': 'in the past month', '3m': 'in the past 3 months', '6m': 'in the past 6 months', '1y': 'in the past year', all: 'in the past year' }
const THAN: Record<TimeWindowId, string> = { today: 'yesterday', '7d': 'last week', '1m': 'last month', '3m': 'last 3 months', '6m': 'last 6 months', '1y': 'last year', all: 'last year' }
const CUR_NAME: Record<TimeWindowId, string> = { today: 'Today', '7d': 'Past 7 days', '1m': 'Past month', '3m': 'Past 3 months', '6m': 'Past 6 months', '1y': 'Past year', all: 'Past year' }
const PREV_NAME: Record<TimeWindowId, string> = { today: 'Yesterday', '7d': '7 days before', '1m': 'Month before', '3m': '3 months before', '6m': '6 months before', '1y': 'Year before', all: 'Year before' }
const THIS_L: Record<TimeWindowId, string> = { today: 'Today', '7d': 'This week', '1m': 'This month', '3m': 'These 3 mo', '6m': 'These 6 mo', '1y': 'This year', all: 'This year' }
const LAST_L: Record<TimeWindowId, string> = { today: 'Yesterday', '7d': 'Last week', '1m': 'Last month', '3m': 'Last 3 mo', '6m': 'Last 6 mo', '1y': 'Last year', all: 'Year before' }
const UNIT: Record<'hour' | 'day' | 'week' | 'month', string> = { hour: '4 hours', day: 'a day', week: 'a week', month: 'a month' }

/** One sentence: a headline and a single comparison line. */
export function narrate(t: TrendInfo) {
  const w = t.windowId
  const isNew = t.pct === null && t.cur > 0
  const d = t.cur - t.prev
  const ad = Math.abs(d)
  const pct = t.pct === null ? 0 : Math.round(Math.abs(t.pct))
  // small counts read better as a difference (“2 more”); big ones as a percentage
  const small = t.prev < 20 || ad <= 10
  let sub: string
  if (isNew) sub = `New \u2014 none ${THAN[w]}`
  else if (t.state === 'steady') sub = ad === 0 ? `Same as ${THAN[w]}` : `About the same as ${THAN[w]}`
  else if (t.state === 'rising') sub = small ? `${fmtN(ad)} more than ${THAN[w]}` : `Up ${pct}% vs ${THAN[w]}`
  else sub = small ? `${fmtN(ad)} fewer than ${THAN[w]}` : `Down ${pct}% vs ${THAN[w]}`
  const driver = t.mover ? (t.mover.delta >= 0 ? `led by ${t.mover.label.toLowerCase()}` : `down most in ${t.mover.label.toLowerCase()}`) : null
  return {
    noun: t.cur === 1 ? 'issue' : 'issues',
    when: WHEN[w],
    than: THAN[w],
    curName: CUR_NAME[w],
    prevName: PREV_NAME[w],
    zero: t.cur === 0,
    sub,
    arrow: isNew || t.state === 'rising' ? '\u2197' : t.state === 'falling' ? '\u2198' : '\u2192',
    driver,
  }
}

/** State colour for text on the peach panel / tonal card: ≥4.5:1 on both. */
export function textTone(state: TrendInfo['state'], night: boolean) {
  if (night) return state === 'rising' ? '#ff9a62' : state === 'falling' ? '#4fc1b6' : '#cfc9bf'
  return state === 'rising' ? '#a8350a' : state === 'falling' ? '#0b5f58' : '#4a443c'
}

/* ---------------------------------------------------------------- helpers */

let measureCtx: CanvasRenderingContext2D | null = null
function textW(s: string, px: number, weight = 600) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')
  if (!measureCtx) return s.length * px * 0.6
  measureCtx.font = `${weight} ${px}px ${getComputedStyle(document.body).fontFamily}`
  return measureCtx.measureText(s).width
}

/** Visual gap between the big number's painted glyphs and the text column. */
const BIG_COPY_GAP = 13

/** Right edge of the painted glyphs, from the element's content origin, ignoring side bearing. */
function inkRight(el: HTMLElement, text: string): number {
  const cs = getComputedStyle(el)
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;visibility:hidden;pointer-events:none'
  const node = document.createElementNS(ns, 'text')
  node.setAttribute('x', '0')
  node.setAttribute('y', '0')
  node.style.font = cs.font
  node.style.fontVariantNumeric = cs.fontVariantNumeric
  node.style.fontFeatureSettings = cs.fontFeatureSettings
  node.style.letterSpacing = cs.letterSpacing
  node.textContent = text
  svg.appendChild(node)
  el.appendChild(svg)
  const box = node.getBBox()
  svg.remove()
  const right = box.x + box.width
  return right > 0 ? Math.ceil(right * 2) / 2 : 0
}

function useInkRight(text: string) {
  const ref = useRef<HTMLSpanElement>(null)
  const [w, setW] = useState<number | undefined>(undefined)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => {
      const n = inkRight(el, text)
      if (n > 0) setW((p) => (p != null && Math.abs(p - n) < 0.25 ? p : n))
    }
    read()
    const fonts = document.fonts
    void fonts?.ready.then(read)
    fonts?.addEventListener?.('loadingdone', read)
    return () => fonts?.removeEventListener?.('loadingdone', read)
  }, [text])
  return [ref, w] as const
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () =>
      setW((p) => {
        const n = Math.max(120, Math.round(el.getBoundingClientRect().width))
        return Math.abs(p - n) < 2 ? p : n
      })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** Plays every `[data-in]` element once when `ready` first becomes true (transform + opacity only). */
function useReveal(play: boolean, ready: boolean, ref: RefObject<HTMLElement | null>) {
  const done = useRef(false)
  useLayoutEffect(() => {
    if (!ready || done.current) return
    done.current = true
    if (!play || reduced()) return
    ref.current?.querySelectorAll<HTMLElement | SVGElement>('[data-in]').forEach((el) => {
      const kind = el.getAttribute('data-in')
      const delay = Number(el.getAttribute('data-d') ?? 0)
      const duration = Number(el.getAttribute('data-t') ?? 420)
      const frames: Keyframe[] =
        kind === 'rise'
          ? [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }]
          : kind === 'pop'
            ? [{ opacity: 0, transform: 'scale(0.35)' }, { opacity: 1, transform: 'scale(1.07)', offset: 0.7 }, { opacity: 1, transform: 'scale(1)' }]
            : kind === 'growx'
              ? [{ transform: 'scaleX(0.04)' }, { transform: 'scaleX(1)' }]
              : kind === 'growy'
                ? [{ transform: 'scaleY(0.04)' }, { transform: 'scaleY(1)' }]
                : [{ opacity: 0 }, { opacity: 1 }]
      el.animate(frames, { duration, delay, easing: EASE, fill: 'backwards' })
    })
  }, [ready, play])
}

/** Clamp a pair of label centres so they never touch, however close their points are. */
function sepLabels(a: number, b: number, gap: number, lo: number, hi: number): [number, number] {
  const aTop = a <= b
  let top = Math.min(a, b)
  let bot = Math.max(a, b)
  if (bot - top < gap) {
    const m = (top + bot) / 2
    top = m - gap / 2
    bot = m + gap / 2
  }
  if (bot > hi) {
    bot = hi
    top = Math.min(top, bot - gap)
  }
  if (top < lo) {
    top = lo
    bot = Math.max(bot, top + gap)
  }
  return aTop ? [top, bot] : [bot, top]
}

/** Soft cardinal curve through the points; control points are clamped so it never leaves [lo, hi]. */
function soft(xs: number[], ys: number[], lo: number, hi: number) {
  const n = xs.length
  const f = (v: number) => v.toFixed(1)
  if (n < 2) return `M${f(xs[0] ?? 0)} ${f(ys[0] ?? 0)}`
  const cl = (v: number) => Math.min(hi, Math.max(lo, v))
  let d = `M${f(xs[0]!)} ${f(ys[0]!)}`
  for (let i = 0; i < n - 1; i++) {
    const p0 = i > 0 ? i - 1 : i
    const p3 = i + 2 < n ? i + 2 : i + 1
    d += `C${f(xs[i]! + (xs[i + 1]! - xs[p0]!) / 6)} ${f(cl(ys[i]! + (ys[i + 1]! - ys[p0]!) / 6))} ${f(xs[i + 1]! - (xs[p3]! - xs[i]!) / 6)} ${f(cl(ys[i + 1]! - (ys[p3]! - ys[i]!) / 6))} ${f(xs[i + 1]!)} ${f(ys[i + 1]!)}`
  }
  return d
}

type Surf = ReturnType<typeof surfaceLook>
type S = { t: TrendInfo; night: boolean; play: boolean; surf: Surf; was?: WasId }
const ghostOf = (night: boolean) => (night ? 'rgba(240,235,227,0.4)' : 'rgba(28,25,21,0.3)')

/* --------------------------------------------------------------- headline */

function DriverLine({ t, night, play }: { t: TrendInfo; night: boolean; play: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useReveal(play, true, ref)
  if (!t.mover) return null
  const up = t.mover.delta >= 0
  return (
    <div ref={ref}>
      <div data-nbox data-in="fade" data-d={520} className="mt-2 flex items-center gap-1.5 text-[11.5px]">
        <span className="size-2 shrink-0 rounded-full" style={{ background: t.mover.color }} />
        <span className="text-ink/75">{up ? 'Led by' : 'Biggest fall'}</span>
        <span className="font-medium">{t.mover.label}</span>
        <span className="font-medium tabular-nums" style={{ color: textTone(up ? 'rising' : 'falling', night) }}>
          {up ? '+' : '\u2212'}
          {Math.abs(t.mover.delta)}
        </span>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------------- n1 */
/** Ghost line: the previous period's running total is a faded path; this period grows over it. */
function N1({ t, night, play, surf }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const tt = textTone(t.state, night)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const ghost = ghostOf(night)
  const h = 92, padL = 2, padT = 14, padB = 22
  const cc = [0, ...cum(t.story.cur)]
  const pc = [0, ...cum(t.story.prev)]
  const k = cc.length - 1
  const curTxt = fmtN(t.cur)
  const prevTxt = `was ${fmtN(t.prev)}`
  const gut = Math.ceil(Math.max(textW(curTxt, 15, 700), textW(prevTxt, 11, 500))) + 14
  const plotW = Math.max(40, w - padL - gut)
  const xs = cc.map((_, i) => padL + (i * plotW) / k)
  const base = h - padB
  const max = Math.max(1, cc[k]!, pc[k]!)
  const yOf = (v: number) => padT + (1 - v / max) * (base - padT)
  const ysC = cc.map(yOf)
  const ysP = pc.map(yOf)
  const xE = xs[k]!
  const [lc, lp] = sepLabels(ysC[k]!, ysP[k]!, 17, 9, base - 1)
  const dC = monotone(xs, ysC)
  return (
    <div ref={root}>
      <div ref={box} className="relative w-full" style={{ height: h }}>
        {w > 0 && (
          <>
            <svg className="absolute top-0 left-0" width={w} height={h} fill="none" aria-hidden data-in="fade" data-t={380}>
              <line x1={padL} x2={xE} y1={base} y2={base} stroke={surf.line} />
              <path d={monotone(xs, ysP)} data-nline stroke={ghost} strokeWidth={1.8} strokeLinecap="round" />
              {Math.abs(ysP[k]! - ysC[k]!) >= 10 && <circle cx={xE} cy={ysP[k]} r={2.4} fill={ghost} data-nbox />}
            </svg>
            <div className="absolute top-0 left-0" style={{ width: w, height: h }}>
              <Wipe play={play} delayDot={560} delay={120}>
                <svg width={w} height={h} fill="none" aria-hidden>
                  <defs>
                    <linearGradient id={`n1${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1={padT} x2="0" y2={base}>
                      <stop offset="0" stopColor={c.fg} stopOpacity={night ? 0.44 : 0.34} />
                      <stop offset="1" stopColor={c.fg} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <path d={`${dC}L${xE.toFixed(1)} ${base}L${padL} ${base}Z`} fill={`url(#n1${uid})`} />
                  <path d={dC} data-nline stroke={c.fg} strokeWidth={2.4} strokeLinecap="round" />
                  <g data-end>
                    <circle cx={xE} cy={ysC[k]} r={7} fill={c.fg} opacity={0.16} />
                    <circle cx={xE} cy={ysC[k]} r={3.6} fill={c.fg} stroke={night ? '#1e2229' : '#fffdf9'} strokeWidth={1.2} data-nbox />
                  </g>
                </svg>
              </Wipe>
            </div>
            <span data-nbox data-ntext data-in="fade" data-d={420} className="absolute text-[15px] leading-4 font-semibold whitespace-nowrap tabular-nums" style={{ left: xE + 9, top: lc - 8, color: tt }}>
              <CountUp value={t.cur} play={play} />
            </span>
            <span data-nbox data-ntext data-in="fade" data-d={520} className="absolute text-[11px] leading-[14px] font-medium whitespace-nowrap tabular-nums" style={{ left: xE + 9, top: lp - 7, color: surf.muted }}>
              {prevTxt}
            </span>
            <span data-nbox data-ntext className="absolute bottom-0 text-[10px] leading-none tabular-nums whitespace-nowrap" style={{ left: 0, color: surf.muted }}>{t.story.labels[0]}</span>
            <span data-nbox data-ntext className="absolute bottom-0 text-[10px] leading-none tabular-nums whitespace-nowrap" style={{ left: xE, transform: 'translateX(-100%)', color: surf.muted }}>{t.story.labels[t.story.labels.length - 1]}</span>
          </>
        )}
      </div>
    </div>
  )
}

/* --------------------------------------------------------------------- n2 */
/** Two ribbons: this period against last, on one scale; only the difference is emphasised. */
function N2({ t, night, play, surf }: S) {
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, true, root)
  const c = tone(t.state, night)
  const tt = textTone(t.state, night)
  const nar = narrate(t)
  const max = Math.max(1, t.cur, t.prev)
  const pc = (n: number) => `${(n / max) * 100}%`
  const common = Math.min(t.cur, t.prev)
  const ghost = night ? 'rgba(240,235,227,0.34)' : 'rgba(28,25,21,0.24)'
  const track = night ? 'rgba(240,235,227,0.07)' : 'rgba(28,25,21,0.06)'
  const curColor = t.state === 'steady' ? (night ? '#cfc9bf' : '#6f685f') : c.fg
  const seg = (left: number, width: number, style: CSSProperties, d: number, dur = 460) =>
    width > 0 ? (
      <span data-in="growx" data-d={d} data-t={dur} className="absolute inset-y-0" style={{ left: pc(left), width: pc(width), transformOrigin: 'left center', ...style }} />
    ) : null
  const row = (label: string, n: number, body: ReactNode, color: string) => (
    <div>
      <div data-nbox data-ntext className="mb-1 text-[11px] leading-none" style={{ color: surf.muted }}>{label}</div>
      <div className="flex items-center gap-2">
        <span className="relative h-[14px] min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: track }}>{body}</span>
        <span data-nbox data-ntext className="w-9 shrink-0 text-right text-[14px] leading-none font-semibold tabular-nums" style={{ color }}>
          <CountUp value={n} play={play} />
        </span>
      </div>
    </div>
  )
  const lost = Math.max(0, t.prev - t.cur)
  const gained = Math.max(0, t.cur - t.prev)
  return (
    <div ref={root}>
      <div className="flex flex-col gap-3">
        {row(
          nar.prevName,
          t.prev,
          <>
            {seg(0, common, { background: ghost }, 0)}
            {seg(common, lost, { background: `repeating-linear-gradient(135deg, ${c.fg}66 0 2px, transparent 2px 5px)` }, 240)}
          </>,
          surf.muted,
        )}
        {row(
          nar.curName,
          t.cur,
          <>
            {seg(0, common, { background: curColor, opacity: t.state === 'rising' ? 0.42 : 1 }, 160)}
            {seg(common, gained, { background: curColor }, 460)}
          </>,
          tt,
        )}
      </div>
    </div>
  )
}

/* --------------------------------------------------------------------- n3 */
/** Peak and now: a soft landscape of the period with only the peak and the latest marked. */
function N3({ t, night, play, surf }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const tt = textTone(t.state, night)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const vals = t.story.cur
  const labels = t.story.labels
  const k = vals.length
  const last = k - 1
  const peak = Math.max(...vals)
  const pi = vals.indexOf(peak)
  const showPeak = peak >= 2 && pi !== last && peak > vals[last]!
  const endTxt = fmtN(vals[last]!)
  const gut = Math.ceil(Math.max(textW(endTxt, 15, 700), textW('latest', 10, 500))) + 14
  const h = 100, padL = 8, padB = 22
  const padT = showPeak ? 32 : 18
  const base = h - padB
  const plotW = Math.max(40, w - padL - gut)
  const xs = vals.map((_, i) => padL + (i * plotW) / Math.max(1, last))
  const max = Math.max(1, peak)
  const ys = vals.map((v) => padT + (1 - v / max) * (base - padT))
  const d = soft(xs, ys, padT, base)
  const xE = xs[last]!
  const yE = ys[last]!
  const peakTxt = showPeak ? `Peak: ${labels[pi]} \u00b7 ${peak}` : ''
  const peakW = showPeak ? Math.ceil(textW(peakTxt, 11, 600)) + 12 : 0
  const peakLeft = showPeak ? Math.min(Math.max(0, xs[pi]! - peakW / 2), Math.max(0, xE - peakW)) : 0
  const endTop = Math.min(base - 29, Math.max(2, yE - 14))
  return (
    <div ref={root}>
      <div ref={box} className="relative w-full" style={{ height: h }}>
        {w > 0 && (
          <>
            <div className="absolute top-0 left-0" style={{ width: w, height: h }}>
              <Wipe play={play} delayDot={560}>
                <svg width={w} height={h} fill="none" aria-hidden>
                  <defs>
                    <linearGradient id={`n3${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1={padT} x2="0" y2={base}>
                      <stop offset="0" stopColor={c.fg} stopOpacity={night ? 0.4 : 0.3} />
                      <stop offset="1" stopColor={c.fg} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <line x1={padL} x2={xE} y1={base} y2={base} stroke={surf.line} />
                  <path d={`${d}L${xE.toFixed(1)} ${base}L${padL} ${base}Z`} fill={`url(#n3${uid})`} />
                  <path d={d} data-nline stroke={c.fg} strokeWidth={2.4} strokeLinecap="round" />
                  {showPeak && <circle cx={xs[pi]} cy={ys[pi]} r={3.4} fill={c.fg} stroke={night ? '#1e2229' : '#fffdf9'} strokeWidth={1.2} data-nbox />}
                  <g data-end>
                    <circle cx={xE} cy={yE} r={7} fill={c.fg} opacity={0.16} />
                    <circle cx={xE} cy={yE} r={3.6} fill={c.fg} stroke={night ? '#1e2229' : '#fffdf9'} strokeWidth={1.2} data-nbox />
                  </g>
                </svg>
              </Wipe>
            </div>
            {showPeak && (
              <span
                data-nbox
                data-ntext
                data-in="rise"
                data-d={Math.round(140 + (640 * pi) / Math.max(1, last))}
                className="absolute text-[11px] leading-4 font-semibold whitespace-nowrap tabular-nums"
                style={{ left: peakLeft, top: ys[pi]! - 11 - 16, color: tt }}
              >
                {peakTxt}
              </span>
            )}
            <span data-nbox data-ntext data-in="fade" data-d={560} className="absolute flex flex-col leading-none whitespace-nowrap" style={{ left: xE + 9, top: endTop }}>
              <span className="text-[15px] leading-4 font-semibold tabular-nums" style={{ color: tt }}>
                <CountUp value={vals[last]!} play={play} />
              </span>
              <span className="mt-px text-[10px] leading-3" style={{ color: surf.muted }}>latest</span>
            </span>
            <span data-nbox data-ntext className="absolute bottom-0 text-[10px] leading-none tabular-nums whitespace-nowrap" style={{ left: 0, color: surf.muted }}>{labels[0]}</span>
            <span data-nbox data-ntext className="absolute bottom-0 text-[10px] leading-none tabular-nums whitespace-nowrap" style={{ left: xE, transform: 'translateX(-100%)', color: surf.muted }}>{labels[last]}</span>
          </>
        )}
      </div>
    </div>
  )
}

/* --------------------------------------------------------------------- n4 */
/** What drove it: the comparison line names the driver; a tiny strip shows the categories. */
function N4({ t, night, play, surf }: S) {
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, true, root)
  const cats = t.cats.filter((x) => x.cur > 0)
  const top = cats.reduce((a, x) => a + x.cur, 0)
  const other = Math.max(0, t.cur - top)
  const segs = [...cats.map((x) => ({ key: x.cat, color: x.color, n: x.cur })), ...(other > 0 ? [{ key: 'other', color: night ? 'rgba(240,235,227,0.3)' : 'rgba(28,25,21,0.22)', n: other }] : [])]
  return (
    <div ref={root}>
      <div className="flex h-4 gap-[2px] overflow-hidden rounded-full" style={{ background: night ? 'rgba(240,235,227,0.07)' : 'rgba(28,25,21,0.06)' }} data-strip>
        {segs.map((s, i) => (
          <span key={s.key} data-in="growx" data-d={i * 80} data-t={440} className="h-full" style={{ width: `${(s.n / Math.max(1, t.cur)) * 100}%`, background: s.color, transformOrigin: 'left center' }} />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1.5">
        {cats.length === 0 && <span data-nbox data-ntext className="text-[11px]" style={{ color: surf.muted }}>Nothing reported</span>}
        {cats.map((x, i) => (
          <span key={x.cat} data-nbox data-ntext data-in="rise" data-d={200 + i * 90} className="inline-flex items-center gap-1 text-[11.5px] leading-4">
            <CategoryIcon category={x.cat} className="size-3.5" />
            <span className="font-medium" style={{ color: surf.ink }}>{x.label}</span>
            <span className="font-medium tabular-nums" style={{ color: x.delta === 0 ? surf.muted : textTone(x.delta > 0 ? 'rising' : 'falling', night) }}>
              {x.delta === 0 ? 'level' : `${x.delta > 0 ? '+' : '\u2212'}${Math.abs(x.delta)}`}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

/* --------------------------------------------------------------------- n5 */
/** Dot calendar: one dot per day / week / month, sized by count, last period's rings behind. */
function N5({ t, night, play, surf }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const tt = textTone(t.state, night)
  const cur = t.story.cur
  const prev = t.story.prev
  const k = cur.length
  const max = Math.max(1, ...cur, ...prev)
  const D = Math.max(8, Math.min(26, Math.floor(w / k - 5)))
  const dia = (n: number) => (n <= 0 ? 0 : Math.max(6, Math.round(Math.sqrt(n / max) * D)))
  const peak = Math.max(...cur)
  const pi = cur.indexOf(peak)
  const showPeak = peak >= 2
  const every = k <= 7
  const labelAt = (i: number) => every || i === 0 || i === Math.floor((k - 1) / 2) || i === k - 1
  const ring = night ? 'rgba(240,235,227,0.75)' : 'rgba(28,25,21,0.6)'
  const dotColor = t.state === 'steady' ? (night ? '#cfc9bf' : '#6f685f') : c.fg
  return (
    <div ref={root}>
      <div ref={box} className="w-full">
        {w > 0 && (
          <div className="grid" style={{ gridTemplateColumns: `repeat(${k}, minmax(0, 1fr))` }}>
            {cur.map((n, i) => {
              const dc = dia(n)
              const dp = dia(prev[i]!)
              const size = Math.max(dc, dp, 4)
              return (
                <div key={i} className="flex flex-col items-center">
                  <div className="h-[16px] text-[11px] leading-4 font-bold tabular-nums" style={{ color: tt }}>
                    {showPeak && i === pi && (
                      <span data-nbox data-ntext data-in="fade" data-d={160 + k * 60} className="inline-block">{n}</span>
                    )}
                  </div>
                  <div data-nbox className="grid place-items-center" style={{ width: size, height: size, marginBlock: (D + 4 - size) / 2 }}>
                    {n > 0 ? (
                      <span data-in="pop" data-d={120 + i * 60} className="col-start-1 row-start-1 rounded-full" style={{ width: dc, height: dc, background: dotColor, opacity: i === pi || k <= 7 ? 1 : 0.9 }} />
                    ) : (
                      <span data-in="fade" data-d={120 + i * 60} className="col-start-1 row-start-1 rounded-full" style={{ width: 4, height: 4, background: surf.muted, opacity: 0.6 }} />
                    )}
                    {dp > 0 && <span data-in="fade" data-d={i * 40} className="col-start-1 row-start-1 rounded-full" style={{ width: dp, height: dp, border: `1.5px solid ${ring}` }} />}
                  </div>
                  <div className="mt-1 h-3 text-[10px] leading-3 tabular-nums" style={{ color: surf.muted }}>
                    {labelAt(i) && <span data-nbox data-ntext className="inline-block whitespace-nowrap">{t.story.labels[i]}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
      <p data-nbox data-ntext data-in="fade" data-d={420} className="mt-2 text-[10.5px] leading-snug" style={{ color: surf.muted }}>
        Each dot is {UNIT[t.story.grain]} {'\u00b7'} rings show {narrate(t).than}
      </p>
    </div>
  )
}

/* --------------------------------------------------------------------- n6 */
/** Big number: one large figure over a quiet cumulative area, no axes. */
function BigNumberHead({ t, night, play, surf, was }: S) {
  const nar = narrate(t)
  const tt = textTone(t.state, night)
  const label = fmtN(t.cur)
  const [numRef, ink] = useInkRight(label)
  // Text column follows the number's glyph edge (side bearing trimmed) at a fixed
  // 13px gap, with a locked 40px header so the graph below does not shift.
  return (
    <div className="flex h-10 items-start" data-nhead-big style={{ columnGap: BIG_COPY_GAP }} data-ngap={BIG_COPY_GAP}>
      <span
        ref={numRef}
        data-nbox
        data-ntext
        data-nbig
        data-in="rise"
        data-ink={ink}
        className="shrink-0 overflow-visible text-left font-serif text-[40px] leading-none font-semibold tabular-nums"
        style={{ color: surf.ink, width: ink ?? 'max-content' }}
      >
        <CountUp value={t.cur} play={play} />
      </span>
      <div className="min-w-0 flex-1 pt-[3px]" data-ncopy>
        <div data-nbox data-ntext data-nlabel data-in="fade" data-d={90} className="text-[13px] leading-4" style={{ color: surf.ink }}>
          {nar.noun} {nar.when}
        </div>
        <div data-nbox data-ntext data-ntrend data-in="fade" data-d={200} className="mt-1 truncate text-[12px] leading-4 font-medium" style={{ color: tt }}>
          <span aria-hidden>{nar.arrow}</span> {nar.sub}
          {was === 'w1' && !(t.pct === null && t.cur > 0) && t.prev > 0 && (
            <span className="font-normal tabular-nums" style={{ color: surf.muted }}>
              {' '}({fmtN(t.prev)})
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

function TickEnds({ labels, xE, x0 = 0, color }: { labels: string[]; xE: number; x0?: number; color: string }) {
  return (
    <>
      <span data-nbox data-ntext className="absolute bottom-0 text-[10px] leading-none tabular-nums whitespace-nowrap" style={{ left: x0, color }}>
        {labels[0]}
      </span>
      <span data-nbox data-ntext className="absolute bottom-0 text-[10px] leading-none tabular-nums whitespace-nowrap" style={{ left: xE, transform: 'translateX(-100%)', color }}>
        {labels[labels.length - 1]}
      </span>
    </>
  )
}

function PlotLegend({ t, night, curColor, show }: { t: TrendInfo; night: boolean; curColor: string; show: boolean }) {
  if (!show) return null
  const ghost = night ? 'rgba(240,235,227,0.7)' : 'rgba(28,25,21,0.45)'
  return (
    <div data-nbox data-ntext data-in="fade" data-d={420} className="mt-1.5 flex items-center gap-3 text-[10.5px] leading-none" style={{ color: night ? 'rgba(240,235,227,0.62)' : 'rgba(28,25,21,0.5)' }}>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-[2px] w-2.5 rounded-full" style={{ background: curColor }} />
        {THIS_L[t.windowId]}
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-[2px] w-2.5 rounded-full" style={{ background: ghost, outline: `1px dashed ${ghost}`, outlineOffset: 0 }} />
        {LAST_L[t.windowId]}
      </span>
    </div>
  )
}

type CumPlot = {
  cc: number[]
  pc: number[]
  k: number
  xs: number[]
  ysC: number[]
  ysP: number[]
  dC: string
  dP: string
  xE: number
  base: number
  padL: number
  padR: number
  padT: number
  h: number
  showWas: boolean
  showDotP: boolean
  showBracket: boolean
  wasTxt: string
  prevN: string
  deltaTxt: string
  lp: number
  isNew: boolean
}

/** Symmetric insets: the end-dot centre is as far from the right edge as the line start is from the left.
 *  `gutter` keeps the old right-hand “was N” column (specimen Before). `bracket` is n6e’s delta gutter. */
function cumPlot(t: TrendInfo, w: number, kind: 'gutter' | 'bracket' | 'plain', opts?: { topBand?: boolean }): CumPlot {
  const h = 82, padT = opts?.topBand ? 22 : 8, padB = 20
  const PAD = 8
  const cc = [0, ...cum(t.story.cur)]
  const pc = [0, ...cum(t.story.prev)]
  const k = Math.max(1, cc.length - 1)
  const base = h - padB
  const max = Math.max(1, cc[k]!, pc[k]!)
  const yOf = (v: number) => padT + (1 - v / max) * (base - padT)
  const ysC = cc.map(yOf)
  const ysP = pc.map(yOf)
  const isNew = t.pct === null && t.cur > 0
  const showWas = !isNew && t.prev > 0 && t.cur !== t.prev
  const showDotP = showWas && Math.abs(ysP[k]! - ysC[k]!) >= 10
  const showBracket = kind === 'bracket' && showWas && Math.abs(ysP[k]! - ysC[k]!) >= 12
  const wasTxt = `was ${fmtN(t.prev)}`
  const prevN = fmtN(t.prev)
  const dlt = t.cur - t.prev
  const deltaTxt = `${dlt > 0 ? '+' : '\u2212'}${fmtN(Math.abs(dlt))}`
  let padL = PAD, padR = PAD
  if (kind === 'gutter' && showWas) {
    padL = 2
    padR = Math.ceil(textW(wasTxt, 11, 500)) + 14
  } else if (kind === 'bracket' && showBracket) {
    padL = 2
    padR = Math.ceil(textW(deltaTxt, 12, 700)) + 26
  }
  const plotW = Math.max(40, w - padL - padR)
  const xs = cc.map((_, i) => padL + (i * plotW) / k)
  const lp = showWas ? Math.min(base - 8, Math.max(8, ysP[k]!)) : ysP[k]!
  return { cc, pc, k, xs, ysC, ysP, dC: monotone(xs, ysC), dP: monotone(xs, ysP), xE: xs[k]!, base, padL, padR, padT, h, showWas, showDotP, showBracket, wasTxt, prevN, deltaTxt, lp, isNew }
}

function N6({ t, night, play, surf }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const h = 54, padL = 2, padR = 10, padT = 8
  const base = h - 2
  const cc = [0, ...cum(t.story.cur)]
  const k = cc.length - 1
  const max = Math.max(1, cc[k]!)
  const xs = cc.map((_, i) => padL + (i * Math.max(40, w - padL - padR)) / k)
  const ys = cc.map((v) => padT + (1 - v / max) * (base - padT))
  const d = monotone(xs, ys)
  const xE = xs[k]!
  return (
    <div ref={root}>
      <BigNumberHead t={t} night={night} play={play} surf={surf} />
      <div ref={box} className="relative mt-2.5 w-full" style={{ height: h }}>
        {w > 0 && (
          <Wipe play={play} delayDot={520} delay={80}>
            <svg width={w} height={h} fill="none" aria-hidden>
              <defs>
                <linearGradient id={`n6${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1={padT} x2="0" y2={base}>
                  <stop offset="0" stopColor={c.fg} stopOpacity={night ? 0.4 : 0.3} />
                  <stop offset="1" stopColor={c.fg} stopOpacity={0} />
                </linearGradient>
              </defs>
              <path d={`${d}L${xE.toFixed(1)} ${base}L${padL} ${base}Z`} fill={`url(#n6${uid})`} />
              <path d={d} data-nline stroke={c.fg} strokeWidth={2.2} strokeLinecap="round" />
              <g data-end>
                <circle cx={xE} cy={ys[k]} r={6.5} fill={c.fg} opacity={0.16} />
                <circle cx={xE} cy={ys[k]} r={3.4} fill={c.fg} stroke={night ? '#1e2229' : '#fffdf9'} strokeWidth={1.2} data-nbox />
              </g>
            </svg>
          </Wipe>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------- n6a–n6e */
const GHOST_STROKE = (night: boolean) => (night ? 'rgba(240,235,227,0.55)' : 'rgba(28,25,21,0.42)')
const GHOST_FILL = (night: boolean) => (night ? 'rgba(240,235,227,0.14)' : 'rgba(28,25,21,0.10)')
const DOT_STROKE = (night: boolean) => (night ? '#1e2229' : '#fffdf9')

function WasLabel({ g, color, delay = 720 }: { g: CumPlot; color: string; delay?: number }) {
  if (!g.showWas) return null
  return (
    <span
      data-nbox
      data-ntext
      data-in="fade"
      data-d={delay}
      className="absolute text-[11px] leading-[14px] font-medium whitespace-nowrap tabular-nums"
      style={{ left: g.xE + 9, top: g.lp - 7, color }}
    >
      {g.wasTxt}
    </span>
  )
}

function hasPrevTotal(t: TrendInfo) {
  return !(t.pct === null && t.cur > 0) && t.prev > 0
}

function WasKey({ t, night, curColor, compact }: { t: TrendInfo; night: boolean; curColor: string; compact?: boolean }) {
  if (!hasPrevTotal(t)) return null
  const ghost = night ? 'rgba(240,235,227,0.7)' : 'rgba(28,25,21,0.45)'
  const muted = night ? 'rgba(240,235,227,0.62)' : 'rgba(28,25,21,0.55)'
  return (
    <div
      data-nbox
      data-ntext
      data-in="fade"
      data-d={compact ? 520 : 280}
      className={`flex items-center gap-3 text-[10.5px] leading-none tabular-nums ${compact ? 'justify-end' : ''}`}
      style={{ color: muted }}
    >
      {!compact && (
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-[2px] w-2.5 rounded-full" style={{ background: curColor }} />
          {THIS_L[t.windowId]} {fmtN(t.cur)}
        </span>
      )}
      <span className="inline-flex items-center gap-1">
        <span className="inline-block w-2.5 border-t border-dashed" style={{ borderColor: ghost }} />
        {LAST_L[t.windowId]} {fmtN(t.prev)}
      </span>
    </div>
  )
}

function WasPill({ g, surf, night, delay = 720 }: { g: CumPlot; surf: Surf; night: boolean; delay?: number }) {
  if (!g.showWas) return null
  const pw = Math.ceil(textW(g.wasTxt, 10.5, 600)) + 12
  const ph = 16
  const left = Math.max(2, g.xE - 8 - pw)
  const yHi = Math.min(g.ysP[g.k]!, g.ysC[g.k]!)
  const top = Math.max(1, yHi - ph - 5)
  return (
    <span
      data-nbox
      data-ntext
      data-in="fade"
      data-d={delay}
      className="absolute rounded-full px-1.5 text-[10.5px] leading-4 font-medium whitespace-nowrap tabular-nums"
      style={{
        left,
        top,
        color: surf.muted,
        background: night ? 'rgba(30,24,22,0.92)' : 'rgba(255,253,249,0.94)',
        boxShadow: night ? 'inset 0 0 0 1px rgba(240,235,227,0.16)' : 'inset 0 0 0 1px rgba(28,25,21,0.10)',
      }}
    >
      {g.wasTxt}
    </span>
  )
}

function WasTick({ g, color, delay = 720 }: { g: CumPlot; color: string; delay?: number }) {
  if (!g.showWas) return null
  const tw = Math.ceil(textW(g.prevN, 11, 600))
  const left = Math.max(2, g.xE - 8 - tw)
  const yHi = Math.min(g.ysP[g.k]!, g.ysC[g.k]!)
  const y = Math.max(7, yHi - 12)
  return (
    <span
      data-nbox
      data-ntext
      data-in="fade"
      data-d={delay}
      className="absolute text-[11px] leading-[14px] font-medium whitespace-nowrap tabular-nums"
      style={{ left, top: y - 7, color }}
    >
      {g.prevN}
    </span>
  )
}

function plotMarks(was: WasId, g: CumPlot, surf: Surf, night: boolean) {
  if (was === 'w0') return <WasLabel g={g} color={surf.muted} />
  if (was === 'w3') return <WasPill g={g} surf={surf} night={night} />
  if (was === 'w4') return <WasTick g={g} color={surf.muted} />
  return null
}

function N6a({ t, night, play, surf, was = DEFAULT_WAS }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const g = cumPlot(t, w, was === 'w0' ? 'gutter' : 'plain', { topBand: was === 'w3' || was === 'w4' })
  const ghost = GHOST_STROKE(night)
  return (
    <div ref={root}>
      <BigNumberHead t={t} night={night} play={play} surf={surf} was={was} />
      {was === 'w2' && <div className="mt-1.5"><WasKey t={t} night={night} curColor={c.fg} /></div>}
      <div ref={box} className={was === 'w2' ? 'relative mt-2 w-full' : 'relative mt-2.5 w-full'} style={{ height: g.h }}>
        {w > 0 && (
          <>
            <svg className="absolute top-0 left-0" width={w} height={g.h} fill="none" aria-hidden data-in="fade" data-t={380}>
              <path d={g.dP} data-nline stroke={ghost} strokeWidth={1.5} strokeLinecap="round" strokeDasharray="4 3" />
              {g.showDotP && <circle cx={g.xE} cy={g.ysP[g.k]} r={2.4} fill={ghost} data-nbox />}
            </svg>
            <div className="absolute top-0 left-0" style={{ width: w, height: g.h }}>
              <Wipe play={play} delayDot={640} delay={180}>
                <svg width={w} height={g.h} fill="none" aria-hidden>
                  <defs>
                    <linearGradient id={`n6a${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1={g.padT} x2="0" y2={g.base}>
                      <stop offset="0" stopColor={c.fg} stopOpacity={night ? 0.4 : 0.3} />
                      <stop offset="1" stopColor={c.fg} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <path d={`${g.dC}L${g.xE.toFixed(1)} ${g.base}L${g.padL} ${g.base}Z`} fill={`url(#n6a${uid})`} />
                  <path d={g.dC} data-nline stroke={c.fg} strokeWidth={2.2} strokeLinecap="round" />
                  <g data-end>
                    <circle cx={g.xE} cy={g.ysC[g.k]} r={6.5} fill={c.fg} opacity={0.16} />
                    <circle cx={g.xE} cy={g.ysC[g.k]} r={3.4} fill={c.fg} stroke={DOT_STROKE(night)} strokeWidth={1.2} data-nbox />
                  </g>
                </svg>
              </Wipe>
            </div>
            {plotMarks(was, g, surf, night)}
            <TickEnds labels={t.story.labels} x0={g.padL} xE={g.xE} color={surf.muted} />
          </>
        )}
      </div>
    </div>
  )
}

function N6b({ t, night, play, surf }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const g = cumPlot(t, w, 'gutter')
  const ghost = GHOST_STROKE(night)
  const gFill = GHOST_FILL(night)
  return (
    <div ref={root}>
      <BigNumberHead t={t} night={night} play={play} surf={surf} />
      <div ref={box} className="relative mt-2.5 w-full" style={{ height: g.h }}>
        {w > 0 && (
          <>
            <svg className="absolute top-0 left-0" width={w} height={g.h} fill="none" aria-hidden data-in="fade" data-t={380}>
              <path d={`${g.dP}L${g.xE.toFixed(1)} ${g.base}L${g.padL} ${g.base}Z`} fill={gFill} />
              <path d={g.dP} data-nline stroke={ghost} strokeWidth={1.4} strokeLinecap="round" />
              {g.showDotP && <circle cx={g.xE} cy={g.ysP[g.k]} r={2.4} fill={ghost} data-nbox />}
            </svg>
            <div className="absolute top-0 left-0" style={{ width: w, height: g.h }}>
              <Wipe play={play} delayDot={640} delay={180}>
                <svg width={w} height={g.h} fill="none" aria-hidden>
                  <path d={g.dC} data-nline stroke={c.fg} strokeWidth={2.2} strokeLinecap="round" />
                  <g data-end>
                    <circle cx={g.xE} cy={g.ysC[g.k]} r={6.5} fill={c.fg} opacity={0.16} />
                    <circle cx={g.xE} cy={g.ysC[g.k]} r={3.4} fill={c.fg} stroke={DOT_STROKE(night)} strokeWidth={1.2} data-nbox />
                  </g>
                </svg>
              </Wipe>
            </div>
            <WasLabel g={g} color={surf.muted} />
            <TickEnds labels={t.story.labels} x0={g.padL} xE={g.xE} color={surf.muted} />
          </>
        )}
      </div>
      <PlotLegend t={t} night={night} curColor={c.fg} show />
    </div>
  )
}

function N6c({ t, night, play, surf, was = DEFAULT_WAS }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const g = cumPlot(t, w, was === 'w0' ? 'gutter' : 'plain', { topBand: was === 'w3' || was === 'w4' })
  const ghost = GHOST_STROKE(night)
  const noGap = t.story.cur.every((n, i) => n === (t.story.prev[i] ?? 0))
  const gapFill = t.state === 'steady' ? (night ? 'rgba(240,235,227,0.18)' : 'rgba(28,25,21,0.12)') : c.fg
  const gapOp = t.state === 'steady' ? 1 : night ? 0.3 : 0.24
  return (
    <div ref={root}>
      <BigNumberHead t={t} night={night} play={play} surf={surf} was={was} />
      {was === 'w2' && <div className="mt-1.5"><WasKey t={t} night={night} curColor={c.fg} /></div>}
      <div ref={box} className={was === 'w2' ? 'relative mt-2 w-full' : 'relative mt-2.5 w-full'} style={{ height: g.h }}>
        {w > 0 && (
          <>
            <svg className="absolute top-0 left-0" width={w} height={g.h} fill="none" aria-hidden data-in="fade" data-t={380}>
              <path d={g.dP} data-nline stroke={ghost} strokeWidth={1.5} strokeLinecap="round" />
              {g.showDotP && <circle cx={g.xE} cy={g.ysP[g.k]} r={2.4} fill={ghost} data-nbox />}
            </svg>
            <div className="absolute top-0 left-0" style={{ width: w, height: g.h }}>
              <Wipe play={play} delayDot={640} delay={180}>
                <svg width={w} height={g.h} fill="none" aria-hidden>
                  {!noGap && (
                    <path
                      d={`${g.dC}L${g.xE.toFixed(1)} ${g.base}L${g.padL} ${g.base}Z${g.dP}L${g.xE.toFixed(1)} ${g.base}L${g.padL} ${g.base}Z`}
                      fill={gapFill}
                      fillRule="evenodd"
                      opacity={gapOp}
                    />
                  )}
                  <path d={g.dC} data-nline stroke={c.fg} strokeWidth={2.2} strokeLinecap="round" />
                  <g data-end>
                    <circle cx={g.xE} cy={g.ysC[g.k]} r={6.5} fill={c.fg} opacity={0.16} />
                    <circle cx={g.xE} cy={g.ysC[g.k]} r={3.4} fill={c.fg} stroke={DOT_STROKE(night)} strokeWidth={1.2} data-nbox />
                  </g>
                </svg>
              </Wipe>
            </div>
            {plotMarks(was, g, surf, night)}
            <TickEnds labels={t.story.labels} x0={g.padL} xE={g.xE} color={surf.muted} />
          </>
        )}
      </div>
    </div>
  )
}

function N6d({ t, night, play, surf }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const cur = t.story.cur
  const prev = t.story.prev
  const k = cur.length
  const max = Math.max(1, ...cur, ...prev)
  const plotH = 58
  const cell = w / Math.max(1, k)
  const barW = Math.max(4, Math.min(14, Math.floor(cell * 0.48)))
  const ghost = night ? 'rgba(240,235,227,0.32)' : 'rgba(28,25,21,0.22)'
  const ring = night ? 'rgba(240,235,227,0.7)' : 'rgba(28,25,21,0.5)'
  const curColor = t.state === 'steady' ? (night ? '#cfc9bf' : '#6f685f') : c.fg
  const every = k <= 7
  const labelAt = (i: number) => every || i === 0 || i === Math.floor((k - 1) / 2) || i === k - 1
  return (
    <div ref={root}>
      <BigNumberHead t={t} night={night} play={play} surf={surf} />
      <div ref={box} className="mt-2.5 w-full">
        {w > 0 && (
          <div className="grid items-end" style={{ gridTemplateColumns: `repeat(${k}, minmax(0, 1fr))`, height: plotH + 16 }}>
            {cur.map((n, i) => {
              const hC = n <= 0 ? 0 : Math.max(3, Math.round((n / max) * plotH))
              const hP = prev[i]! <= 0 ? 0 : Math.max(3, Math.round((prev[i]! / max) * plotH))
              const same = n === prev[i] && n > 0
              return (
                <div key={i} className="flex h-full flex-col items-center justify-end">
                  <div className="relative" style={{ width: barW + 4, height: plotH }}>
                    {hP > 0 && !same && (
                      <span
                        data-in="growy"
                        data-d={i * 24}
                        data-t={360}
                        className="absolute bottom-0 left-1/2 rounded-[2px]"
                        style={{ width: barW + 3, height: hP, marginLeft: -(barW + 3) / 2, background: ghost, transformOrigin: 'center bottom' }}
                      />
                    )}
                    {hC > 0 && (
                      <span
                        data-in="growy"
                        data-d={140 + i * 24}
                        data-t={400}
                        className="absolute bottom-0 left-1/2 rounded-[2px]"
                        style={{ width: barW, height: hC, marginLeft: -barW / 2, background: curColor, transformOrigin: 'center bottom' }}
                      />
                    )}
                    {same && (
                      <span
                        data-in="fade"
                        data-d={80 + i * 20}
                        className="absolute bottom-0 left-1/2 rounded-[2px]"
                        style={{ width: barW + 4, height: hP + 2, marginLeft: -(barW + 4) / 2, boxShadow: `inset 0 0 0 1.5px ${ring}` }}
                      />
                    )}
                  </div>
                  <div className="mt-1 h-3 text-[10px] leading-3 tabular-nums" style={{ color: surf.muted }}>
                    {labelAt(i) && (
                      <span data-nbox data-ntext className="inline-block whitespace-nowrap">
                        {t.story.labels[i]}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
      <PlotLegend t={t} night={night} curColor={curColor} show />
    </div>
  )
}

function N6e({ t, night, play, surf }: S) {
  const [box, w] = useWidth()
  const root = useRef<HTMLDivElement>(null)
  useReveal(play, w > 0, root)
  const c = tone(t.state, night)
  const tt = textTone(t.state, night)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const g = cumPlot(t, w, 'bracket')
  const ghost = GHOST_STROKE(night)
  const yC = g.ysC[g.k]!
  const yP = g.ysP[g.k]!
  const yTop = Math.min(yC, yP)
  const yBot = Math.max(yC, yP)
  const xB = g.xE + 10
  const mid = (yTop + yBot) / 2
  return (
    <div ref={root}>
      <BigNumberHead t={t} night={night} play={play} surf={surf} />
      <div ref={box} className="relative mt-2.5 w-full" style={{ height: g.h }}>
        {w > 0 && (
          <>
            <svg className="absolute top-0 left-0" width={w} height={g.h} fill="none" aria-hidden data-in="fade" data-t={380}>
              <path d={`${g.dP}L${g.xE.toFixed(1)} ${g.base}L${g.padL} ${g.base}Z`} fill={GHOST_FILL(night)} />
              <path d={g.dP} data-nline stroke={ghost} strokeWidth={1.5} strokeLinecap="round" />
              {g.showDotP && <circle cx={g.xE} cy={yP} r={3} fill={ghost} stroke={DOT_STROKE(night)} strokeWidth={1} data-nbox />}
            </svg>
            <div className="absolute top-0 left-0" style={{ width: w, height: g.h }}>
              <Wipe play={play} delayDot={640} delay={180}>
                <svg width={w} height={g.h} fill="none" aria-hidden>
                  <defs>
                    <linearGradient id={`n6e${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1={g.padT} x2="0" y2={g.base}>
                      <stop offset="0" stopColor={c.fg} stopOpacity={night ? 0.28 : 0.2} />
                      <stop offset="1" stopColor={c.fg} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <path d={`${g.dC}L${g.xE.toFixed(1)} ${g.base}L${g.padL} ${g.base}Z`} fill={`url(#n6e${uid})`} />
                  <path d={g.dC} data-nline stroke={c.fg} strokeWidth={2.2} strokeLinecap="round" />
                  <g data-end>
                    <circle cx={g.xE} cy={yC} r={6.5} fill={c.fg} opacity={0.16} />
                    <circle cx={g.xE} cy={yC} r={3.4} fill={c.fg} stroke={DOT_STROKE(night)} strokeWidth={1.2} data-nbox />
                  </g>
                </svg>
              </Wipe>
            </div>
            {g.showBracket && (
              <>
                <svg className="absolute top-0 left-0" width={w} height={g.h} fill="none" aria-hidden data-in="fade" data-d={700} data-t={280}>
                  <path d={`M${xB - 3.5} ${yTop}H${xB}V${yBot}H${xB - 3.5}`} stroke={tt} strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span
                  data-nbox
                  data-ntext
                  data-in="fade"
                  data-d={760}
                  className="absolute text-[12px] leading-[14px] font-semibold whitespace-nowrap tabular-nums"
                  style={{ left: xB + 5, top: mid - 7, color: tt }}
                >
                  {g.deltaTxt}
                </span>
              </>
            )}
            <TickEnds labels={t.story.labels} x0={g.padL} xE={g.xE} color={surf.muted} />
          </>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ panel */

const SHAPES: Record<NarrativeId, (p: S) => ReactNode> = { n1: N1, n2: N2, n3: N3, n4: N4, n5: N5, n6: N6, n6a: N6a, n6b: N6b, n6c: N6c, n6d: N6d, n6e: N6e }
const WITH_DRIVER = new Set<NarrativeId>(['n2', 'n6', 'n6a', 'n6b', 'n6c', 'n6d', 'n6e'])
const BIG_NUMBER = new Set<NarrativeId>(['n6', 'n6a', 'n6b', 'n6c', 'n6d', 'n6e'])

function FooterBar({ t, night, play, was, curColor }: { t: TrendInfo; night: boolean; play: boolean; was?: WasId; curColor: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const showKey = was === 'w5' && hasPrevTotal(t)
  useReveal(play, true, ref)
  if (!t.mover && !showKey) return null
  if (!showKey) return <DriverLine t={t} night={night} play={play} />
  const up = t.mover ? t.mover.delta >= 0 : false
  return (
    <div ref={ref} className="mt-2 flex items-center justify-between gap-3">
      {t.mover ? (
        <div data-nbox data-in="fade" data-d={520} className="flex min-w-0 items-center gap-1.5 text-[11.5px]">
          <span className="size-2 shrink-0 rounded-full" style={{ background: t.mover.color }} />
          <span className="text-ink/75">{up ? 'Led by' : 'Biggest fall'}</span>
          <span className="font-medium">{t.mover.label}</span>
          <span className="font-medium tabular-nums" style={{ color: textTone(up ? 'rising' : 'falling', night) }}>
            {up ? '+' : '−'}
            {Math.abs(t.mover.delta)}
          </span>
        </div>
      ) : (
        <span />
      )}
      <WasKey t={t} night={night} curColor={curColor} compact />
    </div>
  )
}

/** The whole e4 panel body for a narrative concept: sentence, one shape, at most one extra fact. */
export function NarrativePanel({ design, surface, t, night, still, was = DEFAULT_WAS }: { design: NarrativeId; surface: SurfaceId; t: TrendInfo; night: boolean; still?: boolean; was?: WasId }) {
  const play = !still && !reduced()
  const surf = surfaceLook(surface, night)
  const Shape = SHAPES[design]
  const driverInSentence = design === 'n4'
  const big = BIG_NUMBER.has(design)
  const usesWas = design === 'n6a' || design === 'n6c'
  const wasId = usesWas ? was : undefined
  return (
    <div data-narrative={design} data-was={wasId}>
      {!big && <HeadlineWith t={t} night={night} play={play} driver={driverInSentence} />}
      <div
        data-ncard
        data-graph={design}
        data-surface={surface}
        className={big ? 'rounded-[10px] px-3 py-2.5' : 'mt-2.5 rounded-[10px] px-3 py-2.5'}
        style={{ background: surf.bg, boxShadow: surf.shadow, color: surf.ink }}
      >
        <Shape t={t} night={night} play={play} surf={surf} was={wasId} />
      </div>
      {WITH_DRIVER.has(design) && <FooterBar t={t} night={night} play={play} was={wasId} curColor={tone(t.state, night).fg} />}
    </div>
  )
}

/** Headline, optionally with the driver clause appended to the comparison line (n4). */
function HeadlineWith({ t, night, play, driver }: { t: TrendInfo; night: boolean; play: boolean; driver: boolean }) {
  const nar = narrate(t)
  const ref = useRef<HTMLDivElement>(null)
  useReveal(play, true, ref)
  return (
    <div ref={ref} data-nhead>
      <p data-nbox data-in="rise" className="font-serif text-[17px] leading-[1.2] text-ink">
        {nar.zero ? (
          <>No issues {nar.when}</>
        ) : (
          <>
            <span className="font-semibold tabular-nums">{fmtN(t.cur)}</span> {nar.noun} {nar.when}
          </>
        )}
      </p>
      <p data-nbox data-in="rise" data-d={140} className="mt-1 text-[12.5px] leading-snug font-medium" style={{ color: textTone(t.state, night) }}>
        <span aria-hidden>{nar.arrow}</span> {nar.sub}
        {driver && nar.driver ? `, ${nar.driver}` : ''}
      </p>
    </div>
  )
}
