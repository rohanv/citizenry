import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { cn } from '@/lib/utils'
import { play, reduced, useOnChange } from '@/components/wards/TabDesigns'
import { PIN_SHAPES, PinBadge, isPinShape, type PinShape } from '@/components/wards/PinBadges'

/**
 * Wards lab: designs for the ward-count badge inside the T5 Wards tab (`&badge=b0..b6`).
 * Motion is transform/opacity only, 180–350ms, skipped under reduced motion:
 *  - the number rolls (up when it grows, down when it shrinks) when the council changes;
 *  - when the tab becomes active the badge reacts at SWEEP_AT, as T5’s light sweep reaches it.
 * Numerals are tabular, so any 2-digit count is the same width (likewise 3-digit).
 */

export type BadgeId = 'b0' | 'b1' | 'b2' | 'b4' | 'b5' | 'b6' | PinShape
export const BADGES: { id: BadgeId; name: string; short: string }[] = [
  { id: 'b0', name: 'Grey pill', short: 'Today’s grey pill, no motion' },
  { id: 'b1', name: 'Warm capsule', short: 'Soft grey capsule that warms to peach when active' },
  { id: 'b2', name: 'Superscript', short: 'Small orange superscript numerals' },
  { id: 'b3', name: 'Pin badge', short: 'Pin-shaped badge in the ward-pin gradient' },
  { id: 'b4', name: 'Ring', short: 'Hairline ring that turns orange and sends out one echo' },
  { id: 'b5', name: 'Ink chip', short: 'Dark ink chip, like Busiest' },
  { id: 'b6', name: 'Inset well', short: 'Pressed-in mini well matching the inset track, with its own glint' },
  ...PIN_SHAPES,
]
export const BADGE_IDS = BADGES.map((b) => b.id) as string[]

/** When T5’s sweep (60ms delay, 350ms) passes the Wards label: the badge reacts here. */
export const SWEEP_AT = 190
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

/** A number that rolls to its new value. Old and new share one grid cell, so the slot is
 *  as wide as the wider of the two (tabular numerals: width only depends on digit count). */
export function Roll({ n, className }: { n: number; className?: string }) {
  const [st, setSt] = useState<{ cur: number; old: number | null; k: number }>({ cur: n, old: null, k: 0 })
  const cur = useRef<HTMLSpanElement>(null)
  const old = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    setSt((s) => (s.cur === n ? s : { cur: n, old: reduced() ? null : s.cur, k: s.k + 1 }))
  }, [n])
  useLayoutEffect(() => {
    if (st.old === null) return
    const k = st.k
    const up = st.cur > st.old ? 1 : -1
    const o = { duration: 300, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }
    cur.current?.animate([{ transform: `translateY(${up * 100}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], o)
    const a = old.current?.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-up * 100}%)`, opacity: 0 }], { ...o, fill: 'forwards' })
    if (a) a.onfinish = () => setSt((s) => (s.k === k ? { ...s, old: null } : s))
  }, [st.k]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className={cn('relative inline-grid justify-items-center overflow-hidden tabular-nums', className)} aria-hidden data-roll>
      <span key={`n${st.k}`} ref={cur} className="col-start-1 row-start-1">
        {st.cur}
      </span>
      {st.old !== null && (
        <span key={`o${st.k}`} ref={old} className="col-start-1 row-start-1">
          {st.old}
        </span>
      )}
    </span>
  )
}

/** Plays `frames` on `el` each time `active` turns on (synced to the sweep). */
function useActivate(active: boolean, el: RefObject<Element | null>, frames: Keyframe[], opts: KeyframeAnimationOptions = {}) {
  useOnChange(active, () => {
    if (active) play(el.current, frames, { duration: 300, delay: SWEEP_AT, easing: EASE, ...opts })
  })
}

const fade = (on: boolean) => cn('transition-opacity duration-[260ms] motion-reduce:transition-none', on ? 'opacity-100' : 'opacity-0')
const layer = 'pointer-events-none absolute inset-0'

export function WardBadge({ design, n, active }: { design: BadgeId; n: number; active: boolean }) {
  if (isPinShape(design))
    return (
      <span className="inline-flex items-center" data-badge={design}>
        <PinBadge shape={design} n={n} active={active} />
      </span>
    )
  return <PlainBadge design={design} n={n} active={active} />
}

function PlainBadge({ design, n, active }: { design: Exclude<BadgeId, PinShape>; n: number; active: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const fx = useRef<HTMLSpanElement>(null)
  const pop: Keyframe[] = [{ transform: 'scale(1)' }, { transform: 'scale(1.12)', offset: 0.4 }, { transform: 'scale(0.97)', offset: 0.75 }, { transform: 'scale(1)' }]
  const frames: Record<Exclude<BadgeId, PinShape>, Keyframe[]> = {
    b0: [],
    b1: pop,
    b2: [{ transform: 'translateY(3px)', opacity: 0.4 }, { transform: 'translateY(-1px)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }],
    b4: [{ transform: 'scale(1)' }, { transform: 'scale(1.06)', offset: 0.4 }, { transform: 'scale(1)' }],
    b5: pop,
    b6: [],
  }
  useActivate(active, ref, frames[design])
  // secondary effects: the ring’s echo, the inset well’s glint
  useOnChange(active, () => {
    if (!active) return
    if (design === 'b4') play(fx.current, [{ transform: 'scale(1)', opacity: 0.7 }, { transform: 'scale(1.55)', opacity: 0 }], { duration: 340, delay: SWEEP_AT, easing: 'ease-out' })
    if (design === 'b6') play(fx.current, [{ transform: 'translateX(-130%)', opacity: 0 }, { opacity: 0.9, offset: 0.5 }, { transform: 'translateX(230%)', opacity: 0 }], { duration: 300, delay: SWEEP_AT + 40, easing: 'ease-in-out' })
  })
  const num = <Roll n={n} />
  let body: ReactNode
  switch (design) {
    case 'b1':
      body = (
        <span ref={ref} className="relative ml-1.5 inline-flex h-[18px] items-center rounded-full px-1.5 text-[11px] font-semibold">
          <span className={cn(layer, 'rounded-full bg-ink/8', fade(!active))} />
          <span className={cn(layer, 'rounded-full bg-[rgba(255,159,26,0.2)] shadow-[inset_0_0_0_1px_rgba(255,122,48,0.4)]', fade(active))} />
          <span className={cn('relative transition-opacity duration-[260ms] motion-reduce:transition-none', active ? 'opacity-100' : 'opacity-60')}>{num}</span>
        </span>
      )
      break
    case 'b2':
      body = (
        <span ref={ref} className={cn('relative ml-0.5 inline-block -translate-y-[5px] text-[10px] font-semibold text-[#d9622b] transition-opacity duration-[260ms] motion-reduce:transition-none', active ? 'opacity-100' : 'opacity-60')}>
          {num}
        </span>
      )
      break
    case 'b4':
      body = (
        <span ref={ref} className="relative ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-[5px] text-[10.5px] font-semibold">
          <span className={cn(layer, 'rounded-full border border-ink/25', fade(!active))} />
          <span className={cn(layer, 'rounded-full border border-[#ff7a30]', fade(active))} />
          <span ref={fx} className={cn(layer, 'rounded-full border border-[#ff7a30] opacity-0')} />
          <span className="relative grid">
            <span className={cn('col-start-1 row-start-1 text-ink/65', fade(!active))}>{num}</span>
            <span className={cn('col-start-1 row-start-1 text-[#d9622b]', fade(active))}>
              <Roll n={n} />
            </span>
          </span>
        </span>
      )
      break
    case 'b5':
      body = (
        <span ref={ref} className="relative ml-1.5 inline-flex h-[18px] items-center rounded-full px-1.5 text-[11px] font-semibold">
          <span className={cn(layer, 'rounded-full border border-ink/20', fade(!active))} />
          <span className={cn(layer, 'rounded-full bg-ink', fade(active))} />
          <span className="relative grid">
            <span className={cn('col-start-1 row-start-1 text-ink/65', fade(!active))}>{num}</span>
            <span className={cn('col-start-1 row-start-1 text-paper', fade(active))}>
              <Roll n={n} />
            </span>
          </span>
        </span>
      )
      break
    case 'b6':
      body = (
        <span ref={ref} className="relative ml-1.5 inline-flex h-[18px] items-center overflow-hidden rounded-[6px] bg-ink/[0.07] px-1.5 text-[11px] font-semibold shadow-[inset_0_1px_1.5px_rgb(0_0_0/0.18),inset_0_-1px_0_rgb(255_255_255/0.35)]">
          <span ref={fx} className="pointer-events-none absolute inset-y-0 left-0 w-2/3 bg-gradient-to-r from-transparent via-[rgb(255_240_222/0.9)] to-transparent opacity-0" />
          <span className={cn('relative transition-opacity duration-[260ms] motion-reduce:transition-none', active ? 'opacity-100' : 'opacity-55')}>{num}</span>
        </span>
      )
      break
    default:
      body = (
        <span ref={ref} className="ml-2 rounded-full bg-ink/8 px-1.5 text-[11px] tabular-nums" aria-hidden>
          {n}
        </span>
      )
  }
  return (
    <span className="inline-flex items-center" data-badge={design}>
      {body}
    </span>
  )
}
