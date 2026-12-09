import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { CategoryIcon } from '@/components/CategoryIcon'
import { reduced } from '@/components/wards/TabDesigns'
import { tone } from '@/components/wards/TrendIcons'
import { cn } from '@/lib/utils'
import { DEFAULT_GRAPH, DEFAULT_SURFACE, TrendGraph, type SurfaceId } from '@/components/wards/TrendGraphs'
import { NarrativePanel, isNarrative, DEFAULT_LAB_GRAPH, DEFAULT_WAS, type AnyGraphId, type WasId } from '@/components/wards/TrendNarrative'
import { trendLead, trendWord, type TrendInfo } from '@/lib/wards/trend'

/**
 * Wards lab: the selected ward's trend, revealed under the row (`&expand=e1..e4`).
 * Height opens with grid-template-rows 0fr → 1fr (Safari-safe; no direct height animation).
 * The content fades and rises a little, and the chart draws in with a transform wipe.
 * All of it is off under reduced motion.
 */

export type ExpandId = 'e1' | 'e2' | 'e3' | 'e4'
export const EXPAND_DESIGNS: { id: ExpandId; name: string; short: string }[] = [
  { id: 'e1', name: 'Inset chart', short: 'Clean inset panel with a larger Aurora chart' },
  { id: 'e2', name: 'Compare', short: 'Previous vs current bars, % change, category chips' },
  { id: 'e3', name: 'Strip', short: 'Compact stats row, sparkline, and a map / report link' },
  { id: 'e4', name: 'Joined', short: 'Peach selection wraps the row and the panel as one' },
]
export const EXPAND_IDS = EXPAND_DESIGNS.map((d) => d.id) as string[]
/** Default: the joined peach wrap, so the graph clearly belongs to the selected row. */
export const DEFAULT_EXPAND: ExpandId = 'e4'

const EASE = 'cubic-bezier(0.3, 0.7, 0.2, 1)'

/**
 * Height reveal. 0fr → 1fr snaps in WebKit (no interpolation), so we measure the
 * content and transition height in pixels — that interpolates smoothly in Safari.
 * Content stays mounted until the close finishes; it fades and rises as it opens.
 */
export function Reveal({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const [shown, setShown] = useState(open)
  const still = reduced()
  const inner = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(0)
  useEffect(() => {
    if (open) setShown(true)
    else if (still) setShown(false)
  }, [open, still])
  useLayoutEffect(() => {
    if (!shown || !inner.current) return
    const el = inner.current
    const read = () => setH(el.scrollHeight)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [shown])
  useLayoutEffect(() => {
    if (!open || !shown || still) return
    inner.current?.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: EASE })
  }, [open, shown, still])
  return (
    <div
      id={id}
      role="region"
      aria-hidden={!open}
      data-expand-reveal={open ? 'open' : 'closed'}
      className="overflow-hidden transition-[height] duration-[420ms] motion-reduce:transition-none"
      style={{ height: open && shown ? h : 0, transitionTimingFunction: EASE }}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && !open && e.propertyName === 'height') setShown(false)
      }}
    >
      {shown && (
        <div ref={inner}>
          {children}
        </div>
      )}
    </div>
  )
}

/** Left-to-right draw using only transforms (outer −100% → 0, inner +100% → 0). */
function Wipe({ play, children }: { play: boolean; children: ReactNode }) {
  const outer = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (!play || reduced()) return
    const o = { duration: 560, easing: EASE }
    outer.current?.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }], o)
    inner.current?.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], o)
    outer.current?.querySelectorAll('[data-end]').forEach((d) =>
      (d as SVGElement).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 420, fill: 'backwards' }),
    )
  }, [play])
  return (
    <span ref={outer} className="block overflow-hidden">
      <span ref={inner} className="block">
        {children}
      </span>
    </span>
  )
}

/** A larger Aurora-style area chart of the real previous + current buckets. */
export function AuroraChart({ t, night, w, h, play = true, fill }: { t: TrendInfo; night: boolean; w?: number; h: number; play?: boolean; fill?: boolean }) {
  const box = useRef<HTMLSpanElement>(null)
  const [bw, setBw] = useState(w ?? 0)
  useLayoutEffect(() => {
    if (w && !fill) return
    const el = box.current
    if (!el) return
    const read = () => setBw((prev) => { const n = Math.max(80, Math.round(el.getBoundingClientRect().width)); return Math.abs(prev - n) < 2 ? prev : n })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [w, fill])
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const pts = [...t.prevBuckets, ...t.curBuckets]
  const vw = fill || !w ? bw : w
  const max = Math.max(1, ...pts)
  const min = Math.min(...pts)
  const padX = 3, padTop = 6, padBot = 4
  const x = (i: number) => padX + (i * (vw - padX * 2)) / Math.max(1, pts.length - 1)
  const y = (v: number) => padTop + (1 - (v - min) / Math.max(1, max - min)) * (h - padTop - padBot)
  const seg = (from: number, to: number) => pts.slice(from, to).map((v, j) => `${j ? 'L' : 'M'}${x(from + j).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const mid = t.prevBuckets.length - 1
  const c = tone(t.state, night)
  const lastX = x(pts.length - 1), lastY = y(pts[pts.length - 1]!)
  const midX = x(mid)
  const area = `${seg(0, pts.length)}L${lastX.toFixed(1)} ${h}L${x(0).toFixed(1)} ${h}Z`
  const splitStroke = night ? 'rgba(240,235,227,0.18)' : 'rgba(28,25,21,0.14)'
  return (
    <span ref={box} className="block w-full" style={{ height: h }}>
      {vw > 0 && (
    <Wipe play={play}>
      <svg width={vw} height={h} viewBox={`0 0 ${vw} ${h}`} fill="none" aria-hidden className="overflow-visible">
        <defs>
          <linearGradient id={`ag${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1={padTop} x2="0" y2={h}>
            <stop offset="0" stopColor={c.fg} stopOpacity={night ? 0.32 : 0.22} />
            <stop offset="1" stopColor={c.fg} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#ag${uid})`} />
        <line x1={midX} x2={midX} y1={2} y2={h - 1} stroke={splitStroke} strokeDasharray="2 2.5" />
        <path d={seg(0, mid + 1)} stroke={night ? 'rgba(240,235,227,0.34)' : 'rgba(28,25,21,0.28)'} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        <path d={seg(mid, pts.length)} stroke={c.fg} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        <g data-end>
          <circle cx={lastX} cy={lastY} r={5.2} fill={c.fg} opacity={0.18} />
          <circle cx={lastX} cy={lastY} r={2.6} fill={c.fg} stroke={night ? '#1e2229' : '#fffdf9'} strokeWidth={1.2} />
        </g>
      </svg>
    </Wipe>
      )}
    </span>
  )
}

function Chip({ t, night }: { t: TrendInfo; night: boolean }) {
  const c = tone(t.state, night)
  return (
    <span className="shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-semibold tracking-wide uppercase" style={{ color: c.fg, background: c.tint, boxShadow: `inset 0 0 0 0.5px ${c.rim}` }}>
      {trendWord(t)}
    </span>
  )
}

function Lead({ t, night, compact }: { t: TrendInfo; night: boolean; compact?: boolean }) {
  const c = tone(t.state, night)
  const lead = trendLead(t)
  return (
    <div className={compact ? 'text-[12.5px]' : 'text-[13px]'}>
      {lead.verb ? (
        <>
          <span className="font-semibold tabular-nums">{t.cur}</span> {lead.noun}, {lead.verb} <span className="tabular-nums">{t.prev}</span>{' '}
          <span className="font-medium tabular-nums" style={{ color: c.fg }}>({lead.pct})</span>
        </>
      ) : (
        <>
          <span className="font-semibold tabular-nums">{t.cur}</span> {lead.noun},{' '}
          <span className="font-medium" style={{ color: c.fg }}>{compact ? 'new' : 'new this period'}</span>
        </>
      )}
    </div>
  )
}

function Axis({ t }: { t: TrendInfo }) {
  return (
    <div className="mt-0.5 flex justify-between text-[10px] text-mist">
      <span>previous</span>
      <span>{t.period === 'today' ? 'today' : 'current'}</span>
    </div>
  )
}

function Mover({ t, night }: { t: TrendInfo; night: boolean }) {
  if (!t.mover) return null
  const up = t.mover.delta >= 0
  return (
    <div className="mt-2 flex items-center gap-1.5 text-[11.5px]">
      <span className="size-2 rounded-full" style={{ background: t.mover.color }} />
      <span className="text-mist">{up ? 'Top rising' : 'Biggest fall'}</span>
      <span className="font-medium">{t.mover.label}</span>
      <span className="tabular-nums" style={{ color: tone(up ? 'rising' : 'falling', night).fg }}>
        {up ? '+' : '−'}
        {Math.abs(t.mover.delta)}
      </span>
    </div>
  )
}

function CatChips({ t, night }: { t: TrendInfo; night: boolean }) {
  if (!t.cats.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {t.cats.map((c) => (
        <span key={c.cat} className="inline-flex items-center gap-1 rounded-full border border-ink/10 bg-paper/80 py-0.5 pr-1.5 pl-0.5 text-[11px]" data-cat-chip={c.cat}>
          <CategoryIcon category={c.cat} className="size-4" />
          <span className="font-medium">{c.label}</span>
          <span className="tabular-nums" style={{ color: c.delta === 0 ? undefined : tone(c.delta > 0 ? 'rising' : 'falling', night).fg }}>
            {c.delta > 0 ? '+' : c.delta < 0 ? '−' : ''}
            {c.delta === 0 ? c.cur : Math.abs(c.delta)}
          </span>
        </span>
      ))}
    </div>
  )
}

function CompareBars({ t, night }: { t: TrendInfo; night: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (reduced()) return
    root.current?.querySelectorAll('[data-bar]').forEach((b, i) =>
      (b as HTMLElement).animate([{ transform: 'scaleX(0.08)' }, { transform: 'scaleX(1)' }], { duration: 420, delay: 80 + i * 70, easing: EASE, fill: 'backwards' }),
    )
  }, [])
  const c = tone(t.state, night)
  const max = Math.max(1, t.cur, t.prev)
  const lead = trendLead(t)
  const rows = [
    { label: 'Previous', n: t.prev, color: night ? 'rgba(240,235,227,0.28)' : 'rgba(28,25,21,0.18)' },
    { label: 'Current', n: t.cur, color: c.fg },
  ]
  return (
    <div ref={root} className="mt-1.5">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <Lead t={t} night={night} />
        {lead.pct !== 'new' && <span className="text-[16px] font-semibold tabular-nums" style={{ color: c.fg }}>{lead.pct}</span>}
      </div>
      <div className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-2 text-[11.5px]">
            <span className="w-[58px] shrink-0 text-mist">{r.label}</span>
            <span className="relative h-2 min-w-0 flex-1 rounded-full" style={{ background: night ? 'rgba(240,235,227,0.08)' : 'rgba(28,25,21,0.06)' }}>
              <span
                className="absolute inset-y-0 left-0 rounded-full"
                style={{ width: `${Math.max(r.n > 0 ? 6 : 0, (r.n / max) * 100)}%`, background: r.color, transformOrigin: 'left center' }}
                data-bar
              />
            </span>
            <span className="w-8 shrink-0 text-right tabular-nums">{r.n}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Links({ onMap, onReport }: { onMap: () => void; onReport: () => void }) {
  return (
    <div className="mt-2 flex items-center gap-3 text-[12px] font-medium">
      <button type="button" onClick={onMap} className="text-ink/80 underline-offset-2 hover:underline" data-expand-map>
        View on map
      </button>
      <button type="button" onClick={onReport} className="text-ink/80 underline-offset-2 hover:underline" data-expand-report>
        Ward report
      </button>
    </div>
  )
}

const CARD = 'rounded-[10px] border border-ink/8 bg-elevated px-2.5 py-2 shadow-[0_1px_2px_rgb(28_25_21/0.05)]'

export function ExpandPanel({
  design,
  name,
  t,
  night,
  onMap,
  onReport,
  graph = DEFAULT_LAB_GRAPH,
  surface = DEFAULT_SURFACE,
  was = DEFAULT_WAS,
}: {
  design: ExpandId
  name: string
  t: TrendInfo
  night: boolean
  onMap: () => void
  onReport: () => void
  graph?: AnyGraphId
  surface?: SurfaceId
  was?: WasId
}) {
  const joined = design === 'e4'
  if (joined && isNarrative(graph)) {
    // Narrative concepts own the whole body: one sentence, one shape, at most one extra fact.
    return (
      <div className="border-t border-[rgba(255,122,48,0.28)] px-2.5 pt-2.5 pb-2.5" data-expand="e4" data-expand-panel>
        <NarrativePanel key={`${t.windowId}-${t.cur}-${t.prev}-${was}`} design={graph} surface={surface} t={t} night={night} was={was} />
      </div>
    )
  }
  const inner =
    design === 'e2' ? (
      <>
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[12px] font-medium">
            {name} <span className="text-mist">· {t.period}</span>
          </span>
          <Chip t={t} night={night} />
        </div>
        <CompareBars t={t} night={night} />
        <CatChips t={t} night={night} />
        {t.note && <div className="mt-2 border-t border-ink/8 pt-1.5 text-[11px] text-mist">{t.note}</div>}
      </>
    ) : design === 'e3' ? (
      <>
        <div className="flex items-center gap-2">
          <span className="w-[108px] shrink-0"><AuroraChart t={t} night={night} w={108} h={28} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <Lead t={t} night={night} compact />
              <Chip t={t} night={night} />
            </div>
            <div className="mt-0.5 text-[11px] text-mist">vs {t.vs}{t.range.prev !== 'Yesterday' && <span className="tabular-nums"> · {t.range.prev}</span>}</div>
          </div>
        </div>
        <Links onMap={onMap} onReport={onReport} />
      </>
    ) : (
      <>
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[12px] font-medium">
            {name} <span className="text-mist">· {t.period}</span>
          </span>
          <Chip t={t} night={night} />
        </div>
        <div className="mt-1">
          <Lead t={t} night={night} />
          <div className="mt-0.5 text-[11.5px] text-mist">
            vs {t.vs}
            {t.range.prev !== 'Yesterday' && <span className="tabular-nums"> · {t.range.prev}</span>}
          </div>
        </div>
        {joined ? (
          <div className="mt-2">
            <TrendGraph key={`${t.windowId}-${t.cur}-${t.prev}`} design={isNarrative(graph) ? DEFAULT_GRAPH : graph} surface={surface} t={t} night={night} />
          </div>
        ) : (
          <div className="mt-2 rounded-[7px] bg-ink/[0.04] px-2 py-1.5">
            <AuroraChart t={t} night={night} h={56} fill />
            <Axis t={t} />
          </div>
        )}
        <Mover t={t} night={night} />
        {t.note && <div className="mt-2 border-t border-ink/8 pt-1.5 text-[11px] text-mist">{t.note}</div>}
      </>
    )

  if (joined) {
    return (
      <div className="border-t border-[rgba(255,122,48,0.28)] px-2.5 pt-2 pb-2.5" data-expand="e4" data-expand-panel>
        {inner}
      </div>
    )
  }
  return (
    <div className={cn('mx-1 mt-0.5 mb-1.5', CARD, design === 'e3' && 'py-1.5')} data-expand={design} data-expand-panel>
      {inner}
    </div>
  )
}

/** Subtle chevron on the selected row; 16px slot is reserved on every row so counts stay aligned. */
export function ExpandToggle({ open, controls, onClick }: { open: boolean; controls: string; onClick: () => void }) {
  return (
    <button
      type="button"
      data-expand-toggle
      aria-expanded={open}
      aria-controls={controls}
      aria-label={open ? 'Collapse trend' : 'Expand trend'}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClick()
      }}
      className="grid size-4 shrink-0 place-items-center rounded-sm text-mist hover:text-ink"
    >
      <ChevronDown className={cn('size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.3,0.7,0.2,1)] motion-reduce:transition-none', open && 'rotate-180')} />
    </button>
  )
}

export const EXPAND_SLOT = 'flex h-4 w-4 shrink-0 items-center justify-center'
