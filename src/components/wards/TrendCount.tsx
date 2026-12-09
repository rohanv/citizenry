import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { reduced } from '@/components/wards/TabDesigns'
import { ink, type Intro } from '@/components/wards/TrendCreative'
import type { TrendInfo } from '@/lib/wards/trend'

/**
 * Wards lab: the period's issue count shown before the trend mark (`&count=n1..n6`).
 * The figure is `t.cur`, the same number the tooltip leads with. Counts roll on change
 * (up when the number grows, down when it shrinks) and rise in with the list's load
 * stagger. Transform/opacity only; off under reduced motion.
 */

export type CountId = 'n1' | 'n2' | 'n3' | 'n4' | 'n5' | 'n6'
export const COUNT_DESIGNS: { id: CountId; name: string; short: string }[] = [
  { id: 'n1', name: 'Plain', short: 'Tabular figure, right-aligned, medium weight' },
  { id: 'n2', name: 'Chip', short: 'Count and graph share one white card' },
  { id: 'n3', name: 'Delta', short: 'Count with a small state-coloured change beneath' },
  { id: 'n4', name: 'Tinted', short: 'Count in the state colour' },
  { id: 'n5', name: 'Pill', short: 'Count in a soft B3g-radius pill' },
  { id: 'n6', name: 'Stack', short: 'Count over a tiny “issues” label' },
]
export const COUNT_IDS = COUNT_DESIGNS.map((d) => d.id) as string[]

const EASE = 'cubic-bezier(0.3, 0.7, 0.2, 1)'
const fmtN = (n: number) => n.toLocaleString('en-GB')
const fmtD = (n: number) => (n > 0 ? `+${fmtN(n)}` : n < 0 ? `−${fmtN(-n)}` : '±0')

/** A number that rolls to its new value and rises in on the list's intro. */
export function Ticker({ value, intro, format = fmtN, className, style }: { value: number; intro?: Intro; format?: (n: number) => string; className?: string; style?: CSSProperties }) {
  const [old, setOld] = useState<number | null>(null)
  const prev = useRef(value)
  const tok = useRef(intro?.token ?? 0)
  const dir = useRef(1)
  const cur = useRef<HTMLSpanElement>(null)
  const out = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const token = intro?.token ?? 0
    const introNow = token !== tok.current
    tok.current = token
    if (prev.current !== value) {
      dir.current = value > prev.current ? 1 : -1
      const was = prev.current
      prev.current = value
      if (!reduced()) setOld(was)
      return
    }
    if (introNow && intro?.inView && !reduced())
      cur.current?.animate([{ transform: 'translateY(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: intro.delay + 60, easing: EASE, fill: 'backwards' })
  })
  useLayoutEffect(() => {
    if (old === null) return
    const o = { duration: 320, easing: EASE }
    cur.current?.animate([{ transform: `translateY(${dir.current * 70}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], o)
    const a = out.current?.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-dir.current * 70}%)`, opacity: 0 }], { ...o, fill: 'forwards' })
    if (a) a.onfinish = () => setOld(null)
    else setOld(null)
  }, [old])
  return (
    <span className={cn('relative inline-grid justify-items-end overflow-hidden', className)} style={style}>
      {old !== null && (
        <span ref={out} className="col-start-1 row-start-1" aria-hidden>
          {format(old)}
        </span>
      )}
      <span ref={cur} className="col-start-1 row-start-1">
        {format(value)}
      </span>
    </span>
  )
}

/** Fixed-width count column (aligns 1–4 digit counts across rows). */
export function CountBadge({ design, t, night, intro }: { design: CountId; t: TrendInfo; night: boolean; intro?: Intro }): ReactNode {
  const c = ink(t.state, night)
  const n = <Ticker value={t.cur} intro={intro} />
  switch (design) {
    case 'n3':
      return (
        <span className="flex w-[38px] shrink-0 flex-col items-end leading-none" data-count={design}>
          <span className="text-[13px] font-medium tabular-nums">{n}</span>
          <Ticker value={t.cur - t.prev} intro={intro} format={fmtD} className="mt-[3px] text-[10px] font-semibold tabular-nums" style={{ color: c.line }} />
        </span>
      )
    case 'n4':
      return (
        <span className="w-[38px] shrink-0 text-right text-[13px] font-semibold tabular-nums transition-colors duration-300 motion-reduce:transition-none" style={{ color: c.line }} data-count={design}>
          {n}
        </span>
      )
    case 'n5':
      return (
        <span className="flex w-[42px] shrink-0 justify-end" data-count={design}>
          <span
            className="grid h-5 min-w-[30px] place-items-end px-1.5 text-[12px] leading-5 font-semibold tabular-nums"
            style={{ borderRadius: (20 * 8) / 30, background: night ? 'rgba(240,235,227,0.08)' : 'rgba(28,25,21,0.055)', boxShadow: `inset 0 0 0 0.5px ${night ? 'rgba(240,235,227,0.12)' : 'rgba(28,25,21,0.08)'}` }}
          >
            {n}
          </span>
        </span>
      )
    case 'n6':
      return (
        <span className="flex w-[38px] shrink-0 flex-col items-end leading-none" data-count={design}>
          <span className="text-[13px] font-semibold tabular-nums">{n}</span>
          <span className="mt-[3px] text-[9.5px] text-mist">{t.cur === 1 ? 'issue' : 'issues'}</span>
        </span>
      )
    case 'n2': // inside the card (see TrendCell); this is the lead, centred in its segment
      return (
        <span
          className="flex h-full w-9 shrink-0 items-center justify-center text-center text-[12.5px] font-semibold leading-none tabular-nums transition-colors duration-300 ease-out -translate-y-px motion-reduce:transition-none"
          data-count={design}
        >
          <Ticker value={t.cur} intro={intro} className="justify-items-center" />
        </span>
      )
    default:
      return (
        <span className="w-[38px] shrink-0 text-right text-[13px] font-medium text-ink/85 tabular-nums" data-count={design}>
          {n}
        </span>
      )
  }
}
