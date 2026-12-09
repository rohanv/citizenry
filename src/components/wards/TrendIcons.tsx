import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { T5_SEGMENT, reduced } from '@/components/wards/TabDesigns'
import { CREATIVE_DESIGNS, CreativeMark, delayAnimations, isCarded, type CreativeId, type Intro } from '@/components/wards/TrendCreative'
import { CountBadge, type CountId } from '@/components/wards/TrendCount'
import type { ChipSelId, ChipSurfaceId } from '@/components/wards/ChipSel'
import { fmtPct, trendAriaLabel, trendLead, trendWord, type TrendInfo, type TrendState } from '@/lib/wards/trend'

/**
 * Wards lab: the per-ward trend column (`&trend=t1..t5`). The list chip has an aria-label;
 * the old hover tooltip is no longer shown (the expandable inline graph replaced it).
 * Period changes animate with transform/opacity only: the glyph rotates between
 * rising (↗), steady (→) and falling (↘) while its three colour layers cross-fade;
 * sparklines and numbers cross-fade. All of it is off under reduced motion.
 */

export type TrendDesignId = 't1' | 't2' | 't3' | 't4' | 't5' | CreativeId
export const TREND_DESIGNS: { id: TrendDesignId; name: string; short: string }[] = [
  { id: 't1', name: 'Line', short: 'Minimal stroked trend line' },
  { id: 't2', name: 'Pill', short: 'Trend line in a soft tinted pill (B3g corner ratio)' },
  { id: 't3', name: 'Sparkline', short: 'Mini sparkline of the real series, end point coloured' },
  { id: 't4', name: 'Line + %', short: 'Trend line with the % change' },
  { id: 't5', name: 'Arrow chip', short: 'Arrow in a tinted chip' },
  ...CREATIVE_DESIGNS,
]
export const TREND_IDS = TREND_DESIGNS.map((d) => d.id) as string[]

const STATES: TrendState[] = ['rising', 'steady', 'falling']
export function tone(state: TrendState, night: boolean) {
  if (state === 'rising') return night ? { fg: '#ff9a62', tint: 'rgba(255,138,76,0.16)', rim: 'rgba(255,138,76,0.38)' } : { fg: '#c2410c', tint: 'rgba(234,88,12,0.11)', rim: 'rgba(194,65,12,0.28)' }
  if (state === 'falling') return night ? { fg: '#4fc1b6', tint: 'rgba(79,193,182,0.15)', rim: 'rgba(79,193,182,0.36)' } : { fg: '#0f766e', tint: 'rgba(15,118,110,0.10)', rim: 'rgba(15,118,110,0.26)' }
  return night ? { fg: '#a39d93', tint: 'rgba(240,235,227,0.08)', rim: 'rgba(240,235,227,0.2)' } : { fg: '#6f685f', tint: 'rgba(28,25,21,0.06)', rim: 'rgba(28,25,21,0.16)' }
}
const ANGLE: Record<TrendState, number> = { rising: -34, steady: 0, falling: 34 }
const move = 'transition-[transform,opacity] duration-[260ms] ease-[cubic-bezier(0.3,0.7,0.3,1)] motion-reduce:transition-none'

/** The trend line: one shape that rotates between states, in three colour layers that cross-fade. */
function Glyph({ state, night, size = 16, arrow = false }: { state: TrendState; night: boolean; size?: number; arrow?: boolean }) {
  return (
    <span className={cn('relative inline-grid shrink-0 place-items-center', move)} style={{ width: size, height: size, transform: `rotate(${ANGLE[state]}deg)` }} data-glyph={ANGLE[state]} aria-hidden>
      {STATES.map((s) => (
        <svg key={s} viewBox="0 0 16 16" className={cn('col-start-1 row-start-1 size-full', move)} style={{ opacity: s === state ? 1 : 0 }} fill="none" stroke={tone(s, night).fg} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          {arrow ? (
            <>
              <path d="M2.5 8H13" />
              <path d="M9.5 4.6L13 8L9.5 11.4" />
            </>
          ) : (
            <>
              <path d="M1.8 9.2L5.2 7.1L8.4 9.3L13.6 8" />
              <path d="M11.4 5.9L13.8 8L11.6 10.3" />
            </>
          )}
        </svg>
      ))}
    </span>
  )
}

/** Keeps the previous child for one fade so a change cross-fades instead of popping. */
function Fade({ k, children, className }: { k: string; children: ReactNode; className?: string }) {
  const [old, setOld] = useState<{ k: string; node: ReactNode } | null>(null)
  const prev = useRef({ k, node: children })
  const inRef = useRef<HTMLSpanElement>(null)
  const outRef = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (prev.current.k !== k && !reduced()) setOld(prev.current)
    prev.current = { k, node: children }
  })
  useLayoutEffect(() => {
    if (!old) return
    const o = { duration: 240, easing: 'ease-out' }
    inRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], o)
    const a = outRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { ...o, fill: 'forwards' })
    if (a) a.onfinish = () => setOld(null)
    else setOld(null)
  }, [old])
  return (
    <span className={cn('relative inline-grid', className)}>
      {old && (
        <span key={`o-${old.k}`} ref={outRef} className="col-start-1 row-start-1 flex items-center justify-end" aria-hidden>
          {old.node}
        </span>
      )}
      <span key={`n-${k}`} ref={inRef} className="col-start-1 row-start-1 flex items-center justify-end">
        {children}
      </span>
    </span>
  )
}

export function Spark({ t, night, w, h, dot = true, split = false }: { t: TrendInfo; night: boolean; w: number; h: number; dot?: boolean; split?: boolean }) {
  const pts = [...t.prevBuckets, ...t.curBuckets]
  const max = Math.max(1, ...pts)
  const min = Math.min(...pts)
  const pad = 2.2
  const x = (i: number) => pad + (i * (w - pad * 2)) / (pts.length - 1)
  const y = (v: number) => h - pad - ((v - min) / Math.max(1, max - min)) * (h - pad * 2)
  const line = (from: number, to: number) => pts.slice(from, to).map((v, j) => `${j ? 'L' : 'M'}${x(from + j).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const mid = t.prevBuckets.length - 1
  const c = tone(t.state, night)
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" aria-hidden className="overflow-visible">
      {split && <line x1={x(mid + 0.5)} x2={x(mid + 0.5)} y1={1} y2={h - 1} stroke={night ? 'rgba(240,235,227,0.18)' : 'rgba(28,25,21,0.14)'} strokeDasharray="2 2" />}
      <path d={line(0, mid + 1)} stroke={night ? 'rgba(240,235,227,0.32)' : 'rgba(28,25,21,0.28)'} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
      <path d={line(mid, pts.length)} stroke={c.fg} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      {dot && <circle cx={x(pts.length - 1)} cy={y(pts[pts.length - 1]!)} r={2.1} fill={c.fg} stroke={night ? '#14171d' : '#fff'} strokeWidth={1} />}
    </svg>
  )
}

const pillR = () => (18 * T5_SEGMENT.radius) / T5_SEGMENT.height

export function TrendCell({ design, t, night, intro, count, selected, chipsel, surface }: { design: TrendDesignId; t: TrendInfo; night: boolean; intro?: Intro; count?: CountId; selected?: boolean; chipsel?: ChipSelId; surface?: ChipSurfaceId }) {
  // Load intro for the t-sets (c-sets handle it inside CreativeMark): the glyph swings from
  // level into its direction while the cell fades in; sparklines slide in. Transform/opacity only.
  const cell = useRef<HTMLSpanElement>(null)
  const lastToken = useRef(intro?.token ?? 0)
  useLayoutEffect(() => {
    const token = intro?.token ?? 0
    if (token === lastToken.current) return
    lastToken.current = token
    if (design.startsWith('c') || !intro?.inView || reduced() || !cell.current) return
    const el = cell.current
    const o = { duration: 420, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' }
    el.querySelectorAll<HTMLElement>('[data-glyph]').forEach((g) =>
      g.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${g.dataset.glyph}deg)` }], { ...o, duration: 520, easing: 'cubic-bezier(0.34, 1.4, 0.5, 1)' }),
    )
    el.querySelector<HTMLElement>('[data-trend-body]')?.animate([{ opacity: 0, transform: 'translateX(-4px)' }, { opacity: 1, transform: 'none' }], o)
    delayAnimations(el, intro.delay)
  })
  const c = tone(t.state, night)
  const carded = isCarded(design)
  const chip = count === 'n2' && carded
  let body: ReactNode
  switch (design) {
    case 'c1':
    case 'c2':
    case 'c3':
    case 'c4':
    case 'c5':
    case 'c6':
    case 'c7':
    case 'c8':
      body = <CreativeMark design={design} t={t} night={night} intro={intro} card lead={chip ? <CountBadge design="n2" t={t} night={night} intro={intro} /> : undefined} selected={chip && selected} chipsel={chip ? chipsel : undefined} surface={surface} isNew={t.pct === null && t.cur > 0} />
      break
    case 't1':
      body = <Glyph state={t.state} night={night} size={17} />
      break
    case 't3':
      body = (
        <Fade k={`${t.prevBuckets.join(',')}|${t.curBuckets.join(',')}|${t.state}`}>
          <Spark t={t} night={night} w={44} h={16} />
        </Fade>
      )
      break
    case 't4':
      body = (
        <span className="flex items-center gap-1">
          <Fade k={`${t.state}${fmtPct(t.pct)}`} className="min-w-[34px] justify-items-end">
            <span className="text-[11.5px] font-medium tabular-nums" style={{ color: c.fg }}>{fmtPct(t.pct)}</span>
          </Fade>
          <Glyph state={t.state} night={night} size={15} />
        </span>
      )
      break
    case 't5':
      body = (
        <span className="relative grid h-[18px] w-[26px] place-items-center">
          {STATES.map((s) => (
            <span key={s} className={cn('absolute inset-0 rounded-full', move)} style={{ background: tone(s, night).tint, boxShadow: `inset 0 0 0 0.5px ${tone(s, night).rim}`, opacity: s === t.state ? 1 : 0 }} />
          ))}
          <Glyph state={t.state} night={night} size={13} arrow />
        </span>
      )
      break
    default:
      body = (
        <span className="relative grid h-[18px] w-[30px] place-items-center">
          {STATES.map((s) => (
            <span
              key={s}
              className={cn('absolute inset-0', move)}
              style={{ borderRadius: pillR(), background: tone(s, night).tint, boxShadow: `inset 0 0 0 0.5px ${tone(s, night).rim}`, opacity: s === t.state ? 1 : 0 }}
            />
          ))}
          <Glyph state={t.state} night={night} size={14} />
        </span>
      )
  }
  return (
    <span ref={cell} role="img" aria-label={trendAriaLabel(t)} className="flex shrink-0 items-center justify-end gap-2 overflow-visible" data-trend={t.state} data-trend-design={design} data-trend-count={count}>
      {count && !chip && <CountBadge design={count === 'n2' ? 'n1' : count} t={t} night={night} intro={intro} />}
      <span className={cn('flex items-center justify-end', chip ? '' : carded ? 'w-[40px]' : 'w-[52px]')} data-trend-body>
        {body}
      </span>
    </span>
  )
}

/** Premium tooltip, portalled and clamped inside the panel and the viewport. */
export function TrendTip({ id, anchor, name, t, night }: { id: string; anchor: HTMLElement; name: string; t: TrendInfo; night: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const a = anchor.getBoundingClientRect()
    const panel = (anchor.closest('[data-panel-shell]') as HTMLElement | null)?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
    const vw = window.innerWidth, vh = window.innerHeight
    const W = el.offsetWidth, H = el.offsetHeight, gap = 8, m = 8
    const minX = Math.max(panel.left, 0) + m, maxX = Math.min(panel.right, vw) - m
    const left = Math.min(Math.max(a.right + 6 - W, minX), maxX - W)
    const topLimit = Math.max(panel.top, 0) + m, bottomLimit = Math.min(panel.bottom, vh) - m
    const above = a.top - gap - H
    const below = a.bottom + gap
    const useBelow = above < topLimit && below + H <= bottomLimit
    const top = useBelow ? below : Math.max(topLimit, Math.min(above, bottomLimit - H))
    setPos({ left, top, below: useBelow })
  }, [anchor, t])
  useLayoutEffect(() => {
    if (pos && ref.current && !reduced()) ref.current.animate([{ opacity: 0, transform: `translateY(${pos.below ? -4 : 4}px)` }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' })
  }, [pos === null]) // eslint-disable-line react-hooks/exhaustive-deps
  const c = tone(t.state, night)
  const lead = trendLead(t)
  return createPortal(
    <div
      ref={ref}
      id={id}
      role="tooltip"
      className="pointer-events-none fixed z-[60] w-[268px] rounded-[10px] border border-ink/10 bg-elevated p-3 text-[12px] leading-snug text-ink shadow-[0_10px_28px_-6px_rgb(0_0_0/0.28),0_2px_6px_rgb(0_0_0/0.08)]"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
      data-trend-tip
    >
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-medium">
          {name} <span className="text-mist">· {t.period}</span>
        </span>
        <span className="shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-semibold tracking-wide uppercase" style={{ color: c.fg, background: c.tint, boxShadow: `inset 0 0 0 0.5px ${c.rim}` }}>
          {trendWord(t)}
        </span>
      </div>
      <div className="mt-1.5 text-[13px]">
        {lead.verb ? (
          <>
            <span className="font-semibold tabular-nums">{t.cur}</span> {lead.noun}, {lead.verb} <span className="tabular-nums">{t.prev}</span>{' '}
            <span className="font-medium tabular-nums" style={{ color: c.fg }}>({lead.pct})</span>
          </>
        ) : (
          <>
            <span className="font-semibold tabular-nums">{t.cur}</span> {lead.noun},{' '}
            <span className="font-medium" style={{ color: c.fg }}>new this period</span>
          </>
        )}
      </div>
      <div className="mt-0.5 text-[11.5px] text-mist">
        vs {t.vs}
        {t.range.prev !== 'Yesterday' && <span className="tabular-nums"> · {t.range.prev}</span>}
      </div>
      <div className="mt-2.5 rounded-[7px] bg-ink/[0.04] px-2 py-1.5">
        <Spark t={t} night={night} w={228} h={34} split />
        <div className="mt-0.5 flex justify-between text-[10px] text-mist">
          <span>{t.state === 'steady' ? 'before' : 'previous'}</span>
          <span>{t.period === 'today' ? 'today' : 'current'}</span>
        </div>
      </div>
      {t.mover && (
        <div className="mt-2 flex items-center gap-1.5 text-[11.5px]">
          <span className="size-2 rounded-full" style={{ background: t.mover.color }} />
          <span className="text-mist">{t.mover.delta >= 0 ? 'Top rising' : 'Biggest fall'}</span>
          <span className="font-medium">{t.mover.label}</span>
          <span className="tabular-nums" style={{ color: tone(t.mover.delta >= 0 ? 'rising' : 'falling', night).fg }}>
            {t.mover.delta >= 0 ? '+' : '−'}
            {Math.abs(t.mover.delta)}
          </span>
        </div>
      )}
      {t.note && <div className="mt-2 border-t border-ink/8 pt-1.5 text-[11px] text-mist">{t.note}</div>}
    </div>,
    document.body,
  )
}
