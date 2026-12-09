import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { Map as MapIcon } from 'lucide-react'
import { WardPin } from '@/components/WardPin'
import { cn } from '@/lib/utils'
import { WardBadge, type BadgeId } from '@/components/wards/WardBadges'

/**
 * Wards lab: Overview | Wards tab designs for A7 (`&tabs=t0..t6`). Every motion is
 * transform/opacity only (Web Animations or CSS transitions; no blur or filter),
 * 180–350ms, one-shot, and skipped under prefers-reduced-motion. Tabs follow the
 * ARIA tabs pattern: roving tabindex, ←/→/Home/End, aria-selected/controls.
 */

export type TabId = 'overview' | 'wards'
export type TabDesignId = 't0' | 't1' | 't2' | 't3' | 't4' | 't5' | 't6'

export const TAB_DESIGNS: { id: TabDesignId; name: string; short: string }[] = [
  { id: 't0', name: 'Current', short: 'Today’s segmented pill, no motion' },
  { id: 't1', name: 'Spring pill', short: 'Cream pill springs across with a slight squash-stretch' },
  { id: 't2', name: 'Glide underline', short: 'Orange underline stretches to span both, then settles on the target' },
  { id: 't3', name: 'Ink pill', short: 'Dark ink pill slides; the label colour is revealed through it' },
  { id: 't4', name: 'Minimal dot', short: 'Text tabs, a sliding dot, weight cross-fade and a count that ticks up' },
  { id: 't5', name: 'Inset sweep', short: 'Embossed track, raised segment and a soft light sweep' },
  { id: 't6', name: 'Icon tabs', short: 'Map and pin icons with a micro-bounce, peach indicator' },
]
export const TAB_IDS = TAB_DESIGNS.map((d) => d.id) as string[]

const ORDER: TabId[] = ['overview', 'wards']

/** T5’s raised segment: 36px track − 2×3px padding = 30px tall, 8px corners. The B3g pill
 *  badge reads these so its corners are the same radius/height ratio (8/30 ≈ 0.267). */
export const T5_SEGMENT = { height: 30, radius: 8, shadow: 'inset 0 1px 0 rgb(255 255 255 / 0.55), 0 1px 2px rgb(0 0 0 / 0.2)' }
export const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
export function play(el: Element | null | undefined, frames: Keyframe[], opts: KeyframeAnimationOptions) {
  if (!el || reduced() || typeof el.animate !== 'function') return
  el.animate(frames, opts)
}

/** Runs `fn(previous)` after a change of `value` (not on mount). */
export function useOnChange<T>(value: T, fn: (prev: T) => void) {
  const prev = useRef(value)
  const cb = useRef(fn)
  cb.current = fn
  useLayoutEffect(() => {
    if (prev.current === value) return
    const was = prev.current
    prev.current = value
    cb.current(was)
  }, [value])
}

/** Measured label boxes (x, width) relative to the tablist, kept fresh on resize and font load. */
function useRects(box: RefObject<HTMLElement | null>, items: RefObject<(HTMLElement | null)[]>) {
  const [rects, setRects] = useState<{ x: number; w: number }[]>([])
  useLayoutEffect(() => {
    const measure = () => {
      const host = box.current
      if (!host) return
      const hb = host.getBoundingClientRect()
      const next = (items.current ?? []).map((el) => {
        const r = el?.getBoundingClientRect()
        return r ? { x: r.left - hb.left, w: r.width } : { x: 0, w: 0 }
      })
      setRects((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    }
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    if (box.current) ro?.observe(box.current)
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro?.disconnect()
  }, [box, items])
  return rects
}

interface TabsProps {
  design: TabDesignId
  value: TabId
  onChange: (id: TabId) => void
  /** Second tab's label and count, e.g. Wards 20 (or Councils 33 at London level). */
  label: string
  count: number
  idBase: string
  night: boolean
  /** Count badge design (T5 only). */
  badge?: BadgeId
}

export const tabId = (base: string, id: TabId) => `${base}-tab-${id}`
export const panelId = (base: string) => `${base}-panel`

function useTabKeys(value: TabId, onChange: (id: TabId) => void, refs: RefObject<(HTMLButtonElement | null)[]>) {
  return (e: KeyboardEvent) => {
    const i = ORDER.indexOf(value)
    let n = i
    if (e.key === 'ArrowRight') n = (i + 1) % ORDER.length
    else if (e.key === 'ArrowLeft') n = (i - 1 + ORDER.length) % ORDER.length
    else if (e.key === 'Home') n = 0
    else if (e.key === 'End') n = ORDER.length - 1
    else return
    e.preventDefault()
    onChange(ORDER[n]!)
    refs.current?.[n]?.focus()
  }
}

function tabAttrs(p: TabsProps, id: TabId, refs: RefObject<(HTMLButtonElement | null)[]>, i: number) {
  const on = p.value === id
  return {
    ref: (el: HTMLButtonElement | null) => {
      if (refs.current) refs.current[i] = el
    },
    type: 'button' as const,
    role: 'tab',
    id: tabId(p.idBase, id),
    'aria-selected': on,
    'aria-controls': panelId(p.idBase),
    tabIndex: on ? 0 : -1,
    onClick: () => p.onChange(id),
    'data-tab': id,
    'aria-label': id === 'wards' ? `${p.label}, ${p.count}` : undefined,
  }
}

const focusRing = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgba(255,122,48,0.7)]'
const Badge = ({ n, className }: { n: ReactNode; className?: string }) => (
  <span className={cn('ml-1 rounded-full bg-ink/8 px-1.5 text-[11px] tabular-nums', className)}>{n}</span>
)

export function WardTabs(p: TabsProps) {
  switch (p.design) {
    case 't1':
      return <SpringPill {...p} />
    case 't2':
      return <GlideUnderline {...p} />
    case 't3':
      return <InkPill {...p} />
    case 't4':
      return <MinimalDot {...p} />
    case 't5':
      return <InsetSweep {...p} />
    case 't6':
      return <IconTabs {...p} />
    default:
      return <Current {...p} />
  }
}

/* T0 — today’s pill, unchanged. */
function Current(p: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  return (
    <div className="flex rounded-[9px] bg-ink/6 p-0.5" role="tablist" aria-label="Report sections" onKeyDown={useTabKeys(p.value, p.onChange, refs)} data-tabs="t0">
      {ORDER.map((id, i) => (
        <button
          key={id}
          {...tabAttrs(p, id, refs, i)}
          className={cn(
            'h-8 flex-1 rounded-[7px] text-[13px] transition-colors',
            focusRing,
            p.value === id ? 'bg-paper font-semibold text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)]' : 'text-ink/70 hover:text-ink',
          )}
        >
          {id === 'overview' ? 'Overview' : <>{p.label} <Badge n={p.count} /></>}
        </button>
      ))}
    </div>
  )
}

/* T1 — the cream pill springs across: stretches as it leaves, squashes past the target, settles. */
function SpringPill(p: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const pill = useRef<HTMLSpanElement>(null)
  const at = (id: TabId) => (id === 'wards' ? 100 : 0)
  useOnChange(p.value, (was) => {
    const a = at(was)
    const b = at(p.value)
    const dir = Math.sign(b - a)
    play(
      pill.current,
      [
        { transform: `translateX(${a}%) scale(1, 1)` },
        { transform: `translateX(${a + (b - a) * 0.45}%) scale(1.1, 0.9)`, offset: 0.4 },
        { transform: `translateX(${b + dir * 3}%) scale(0.97, 1.03)`, offset: 0.78 },
        { transform: `translateX(${b}%) scale(1, 1)` },
      ],
      { duration: 340, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' },
    )
  })
  return (
    <div className="relative flex h-9 rounded-[10px] bg-ink/6 p-0.5" role="tablist" aria-label="Report sections" onKeyDown={useTabKeys(p.value, p.onChange, refs)} data-tabs="t1">
      <span
        ref={pill}
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-[8px] bg-paper shadow-[0_1px_3px_rgb(0_0_0/0.14),0_0_0_0.5px_rgb(0_0_0/0.04)]"
        style={{ transform: `translateX(${at(p.value)}%)` }}
        data-indicator
      />
      {ORDER.map((id, i) => (
        <button
          key={id}
          {...tabAttrs(p, id, refs, i)}
          className={cn('relative z-10 flex-1 rounded-[8px] text-[13px] text-ink transition-opacity duration-200 motion-reduce:transition-none', focusRing, p.value === id ? 'font-semibold opacity-100' : 'opacity-65 hover:opacity-90')}
        >
          {id === 'overview' ? 'Overview' : <>{p.label} <Badge n={p.count} /></>}
        </button>
      ))}
    </div>
  )
}

/* T2 — hairline tabs; the orange underline stretches to cover both labels, then contracts onto the target. */
function GlideUnderline(p: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const box = useRef<HTMLDivElement>(null)
  const labels = useRef<(HTMLElement | null)[]>([])
  const bar = useRef<HTMLSpanElement>(null)
  const rects = useRects(box, labels)
  const idx = ORDER.indexOf(p.value)
  const tf = (r?: { x: number; w: number }) => (r ? `translateX(${r.x}px) scaleX(${r.w / 100})` : 'scaleX(0)')
  useOnChange(p.value, (was) => {
    const a = rects[ORDER.indexOf(was)]
    const b = rects[idx]
    if (!a || !b) return
    const lo = Math.min(a.x, b.x)
    const hi = Math.max(a.x + a.w, b.x + b.w)
    play(bar.current, [{ transform: tf(a) }, { transform: tf({ x: lo, w: hi - lo }), offset: 0.5 }, { transform: tf(b) }], {
      duration: 300,
      easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
    })
  })
  return (
    <div ref={box} className="relative flex gap-6 border-b border-ink/10 px-1" role="tablist" aria-label="Report sections" onKeyDown={useTabKeys(p.value, p.onChange, refs)} data-tabs="t2">
      {ORDER.map((id, i) => (
        <button key={id} {...tabAttrs(p, id, refs, i)} className={cn('rounded-[4px] pt-1 pb-2.5 text-[13.5px] text-ink transition-opacity duration-200 motion-reduce:transition-none', focusRing, p.value === id ? 'opacity-100' : 'opacity-55 hover:opacity-85')}>
          <span
            ref={(el) => {
              labels.current[i] = el
            }}
            className="inline-flex items-baseline font-medium"
          >
            {id === 'overview' ? 'Overview' : <>{p.label}<span className="ml-1 text-[11px] text-mist tabular-nums">{p.count}</span></>}
          </span>
        </button>
      ))}
      <span ref={bar} aria-hidden className="absolute -bottom-px left-0 h-[2px] w-[100px] origin-left rounded-full bg-[#ff7a30]" style={{ transform: tf(rects[idx]) }} data-indicator />
    </div>
  )
}

/* T3 — dark ink pill (like the Busiest chip). The light label lives inside the pill and is
   counter-translated, so the colour change is revealed by the moving pill itself. */
function InkPill(p: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const pill = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  const x = (id: TabId) => (id === 'wards' ? 100 : 0)
  useOnChange(p.value, (was) => {
    const opts = { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }
    play(pill.current, [{ transform: `translateX(${x(was)}%)` }, { transform: `translateX(${x(p.value)}%)` }], opts)
    play(inner.current, [{ transform: `translateX(${-x(was) / 2}%)` }, { transform: `translateX(${-x(p.value) / 2}%)` }], opts)
  })
  const label = (id: TabId, onInk: boolean) =>
    id === 'overview' ? 'Overview' : <>{p.label} <Badge n={p.count} className={onInk ? 'bg-paper/20' : undefined} /></>
  return (
    <div className="relative flex h-9 rounded-full border border-ink/12 p-[3px]" role="tablist" aria-label="Report sections" onKeyDown={useTabKeys(p.value, p.onChange, refs)} data-tabs="t3">
      {ORDER.map((id, i) => (
        <button key={id} {...tabAttrs(p, id, refs, i)} className={cn('flex-1 rounded-full text-[13px] font-medium text-ink/70 hover:text-ink', focusRing)}>
          {label(id, false)}
        </button>
      ))}
      <span
        ref={pill}
        aria-hidden
        className="pointer-events-none absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] overflow-hidden rounded-full bg-ink"
        style={{ transform: `translateX(${x(p.value)}%)` }}
        data-indicator
      >
        <span ref={inner} className="absolute inset-y-0 left-0 flex w-[200%]" style={{ transform: `translateX(${-x(p.value) / 2}%)` }}>
          {ORDER.map((id) => (
            <span key={id} className="flex flex-1 items-center justify-center text-[13px] font-medium text-paper">
              {label(id, true)}
            </span>
          ))}
        </span>
      </span>
    </div>
  )
}

/* T4 — minimal text tabs: a small dot glides (and stretches) under the active label, the label
   weight cross-fades, and the count ticks up when Wards opens. */
function MinimalDot(p: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const box = useRef<HTMLDivElement>(null)
  const labels = useRef<(HTMLElement | null)[]>([])
  const dot = useRef<HTMLSpanElement>(null)
  const rects = useRects(box, labels)
  const [shown, setShown] = useState(p.count)
  const idx = ORDER.indexOf(p.value)
  const cx = (r?: { x: number; w: number }) => (r ? r.x + r.w / 2 - 3 : 0)
  useOnChange(p.value, (was) => {
    const a = cx(rects[ORDER.indexOf(was)])
    const b = cx(rects[idx])
    play(
      dot.current,
      [
        { transform: `translateX(${a}px) scaleX(1)` },
        { transform: `translateX(${(a + b) / 2}px) scaleX(2.6)`, offset: 0.5 },
        { transform: `translateX(${b}px) scaleX(1)` },
      ],
      { duration: 280, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' },
    )
    if (p.value === 'wards' && !reduced()) {
      const t0 = performance.now()
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 320)
        setShown(Math.round(p.count * (1 - (1 - k) ** 3)))
        if (k < 1) requestAnimationFrame(step)
      }
      setShown(0)
      requestAnimationFrame(step)
    }
  })
  useEffect(() => setShown(p.count), [p.count])
  const word = (text: ReactNode, on: boolean) => (
    <span className="inline-grid">
      <span className={cn('col-start-1 row-start-1 transition-opacity duration-200 motion-reduce:transition-none', on ? 'opacity-0' : 'opacity-100')}>{text}</span>
      <span className={cn('col-start-1 row-start-1 font-semibold transition-opacity duration-200 motion-reduce:transition-none', on ? 'opacity-100' : 'opacity-0')} aria-hidden>
        {text}
      </span>
    </span>
  )
  return (
    <div ref={box} className="relative flex h-9 items-center gap-5 px-1" role="tablist" aria-label="Report sections" onKeyDown={useTabKeys(p.value, p.onChange, refs)} data-tabs="t4">
      {ORDER.map((id, i) => {
        const on = p.value === id
        return (
          <button key={id} {...tabAttrs(p, id, refs, i)} className={cn('rounded-[4px] pb-1.5 text-[14px] text-ink transition-opacity duration-200 motion-reduce:transition-none', focusRing, on ? 'opacity-100' : 'opacity-55 hover:opacity-85')}>
            <span
              ref={(el) => {
                labels.current[i] = el
              }}
              className="inline-flex items-baseline gap-1"
            >
              {word(id === 'overview' ? 'Overview' : p.label, on)}
              {id === 'wards' && <span className="text-[11.5px] text-mist tabular-nums" data-count>{on ? shown : p.count}</span>}
            </span>
          </button>
        )
      })}
      <span ref={dot} aria-hidden className="absolute bottom-0.5 left-0 size-1.5 rounded-full bg-[#ff7a30]" style={{ transform: `translateX(${cx(rects[idx])}px)` }} data-indicator />
    </div>
  )
}

/* T5 — an embossed, inset track; the raised segment slides and a soft light sweeps across it. */
function InsetSweep(p: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const sweep = useRef<HTMLSpanElement>(null)
  useOnChange(p.value, () => {
    play(
      sweep.current,
      [
        { transform: 'translateX(-120%)', opacity: 0 },
        { opacity: p.night ? 0.35 : 0.75, offset: 0.45 },
        { transform: 'translateX(220%)', opacity: 0 },
      ],
      { duration: 350, delay: 60, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
    )
  })
  return (
    <div
      className="relative flex h-9 rounded-[10px] bg-ink/[0.07] p-[3px] shadow-[inset_0_1px_2px_rgb(0_0_0/0.16),inset_0_-1px_0_rgb(255_255_255/0.4)]"
      role="tablist"
      aria-label="Report sections"
      onKeyDown={useTabKeys(p.value, p.onChange, refs)}
      data-tabs="t5"
    >
      <span
        aria-hidden
        className="absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] overflow-hidden bg-paper transition-transform duration-[260ms] ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none"
        style={{ transform: `translateX(${p.value === 'wards' ? 100 : 0}%)`, borderRadius: T5_SEGMENT.radius, boxShadow: T5_SEGMENT.shadow }}
        data-indicator
        data-segment
      >
        <span ref={sweep} className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[rgb(255_240_222)] to-transparent opacity-0" />
      </span>
      {ORDER.map((id, i) => (
        <button
          key={id}
          {...tabAttrs(p, id, refs, i)}
          className={cn('relative z-10 flex-1 rounded-[8px] text-[13px] font-medium text-ink transition-opacity duration-200 motion-reduce:transition-none', focusRing, p.value === id ? 'opacity-100' : 'opacity-60 hover:opacity-85')}
        >
          {id === 'overview' ? 'Overview' : <span className="inline-flex items-center">{p.label}<WardBadge design={p.badge ?? 'b0'} n={p.count} active={p.value === 'wards'} /></span>}
        </button>
      ))}
    </div>
  )
}

/* T6 — icon + label tabs (map for Overview, the ward pin for Wards); the incoming icon does a
   small bounce while a peach indicator (the selected-row colours) slides beneath. */
function IconTabs(p: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const icons = useRef<(HTMLSpanElement | null)[]>([])
  useOnChange(p.value, () => {
    play(
      icons.current[ORDER.indexOf(p.value)],
      [
        { transform: 'translateY(0) scale(1)' },
        { transform: 'translateY(-2px) scale(1.2)', offset: 0.4 },
        { transform: 'translateY(0) scale(0.94)', offset: 0.72 },
        { transform: 'translateY(0) scale(1)' },
      ],
      { duration: 320, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' },
    )
  })
  return (
    <div className="relative flex h-10 rounded-[10px] bg-ink/6 p-0.5" role="tablist" aria-label="Report sections" onKeyDown={useTabKeys(p.value, p.onChange, refs)} data-tabs="t6">
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-[8px] border border-[rgba(255,122,48,0.55)] bg-[rgba(255,159,26,0.16)] transition-transform duration-[280ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
        style={{ transform: `translateX(${p.value === 'wards' ? 100 : 0}%)` }}
        data-indicator
      />
      {ORDER.map((id, i) => {
        const on = p.value === id
        return (
          <button key={id} {...tabAttrs(p, id, refs, i)} className={cn('relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-[8px] text-[13px] text-ink', focusRing)}>
            <span
              ref={(el) => {
                icons.current[i] = el
              }}
              className={cn('grid size-5 place-items-center transition-opacity duration-200 motion-reduce:transition-none', on ? 'opacity-100' : 'opacity-55')}
            >
              {id === 'overview' ? <MapIcon className="size-4 text-[#d9622b]" strokeWidth={1.9} /> : <WardPin animate selected={on} className="size-5" />}
            </span>
            <span className={cn('transition-opacity duration-200 motion-reduce:transition-none', on ? 'font-semibold opacity-100' : 'opacity-65')}>{id === 'overview' ? 'Overview' : p.label}</span>
            {id === 'wards' && <Badge n={p.count} className="ml-0" />}
          </button>
        )
      })}
    </div>
  )
}

/* Panel content swap, consistent with each design: direction-aware slide and/or fade. */
const SWAP: Record<TabDesignId, { x: number; y: number; ms: number; ease: string } | null> = {
  t0: null,
  t1: { x: 10, y: 0, ms: 260, ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
  t2: { x: 4, y: 0, ms: 220, ease: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  t3: { x: 12, y: 0, ms: 280, ease: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  t4: { x: 0, y: 0, ms: 200, ease: 'ease-out' },
  t5: { x: 0, y: 4, ms: 240, ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
  t6: { x: 8, y: 0, ms: 260, ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
}

export function TabSwap({ design, tab, children, className, panel }: { design: TabDesignId; tab: TabId; children: ReactNode; className?: string; panel?: { id: string; labelledBy: string } }) {
  const ref = useRef<HTMLDivElement>(null)
  useOnChange(tab, () => {
    const m = SWAP[design]
    if (!m) return
    const dir = tab === 'wards' ? 1 : -1
    play(ref.current, [{ opacity: 0, transform: `translate(${m.x * dir}px, ${m.y}px)` }, { opacity: 1, transform: 'none' }], { duration: m.ms, easing: m.ease })
  })
  return (
    <div ref={ref} className={className} {...(panel ? { role: 'tabpanel', id: panel.id, 'aria-labelledby': panel.labelledBy } : {})} data-tab-swap>
      {children}
    </div>
  )
}
