import { useRef, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { T5_SEGMENT, reduced, useOnChange } from '@/components/wards/TabDesigns'
import { Roll, SWEEP_AT } from '@/components/wards/WardBadges'

/**
 * Wards lab: the B3 pin badge and its alternative shapes (`&badge=b3, b3a..b3f`).
 * One shared core gives every shape the same colours and motion:
 *
 *  Flicker fix. Activation used to cross-fade two stacked surfaces (rest 1→0 while active
 *  0→1), so mid-way both sat at ~50% and the badge was only ~75% opaque: it visibly dimmed
 *  and showed the tab through it. Its delayed drop-in also began from a displaced keyframe
 *  (−3px, scale .92), so at the moment it started the badge snapped up a few pixels. Now:
 *   - the rest surface and dark numerals stay fully opaque underneath; only the active surface
 *     and white numerals fade over them (coverage never drops below 100%), and the dark
 *     numerals are hidden only after the fade completes;
 *   - the drop-in starts and ends at rest (lift → land), so its first frame equals the last;
 *   - a re-activation while that motion is still running doesn’t restart it.
 */

export type PinShape = 'b3' | 'b3a' | 'b3b' | 'b3c' | 'b3d' | 'b3e' | 'b3f' | 'b3g'
export const PIN_SHAPES: { id: PinShape; name: string; short: string }[] = [
  { id: 'b3a', name: 'Teardrop', short: 'A true mini ward pin: round head, fused point and a soft shadow' },
  { id: 'b3b', name: 'Callout', short: 'Capsule with a small point at the bottom centre, like a map-marker callout' },
  { id: 'b3c', name: 'Circle', short: 'Perfect circle; steps up a size for 3 digits' },
  { id: 'b3d', name: 'Hexagon', short: 'Flat-ended hexagon tag with a hairline rim' },
  { id: 'b3e', name: 'Speech bubble', short: 'Capsule whose tail points back at the label' },
  { id: 'b3f', name: 'Pin glyph', short: 'Capsule with a tiny pin glyph before the number' },
  { id: 'b3g', name: 'Pill', short: 'A miniature of the T5 tab segment: same corner ratio and raised edge' },
]

const REST = { grad: 'linear-gradient(180deg,#ffd2a1,#f7a25f)', rim: '#b9521f', tail: '#f7a25f' }
const ACT = { grad: 'linear-gradient(180deg,#ffbb6b,#ff8a3a 55%,#dc4f16)', rim: '#a13a0e', tail: '#dc4f16' }
type Tone = typeof REST

/** B3g: badge height and the T5 segment’s corner ratio scaled to it (18 × 8/30 = 4.8px). */
const PILL_H = 18
// read lazily: TabDesigns and this module import each other
const pillRadius = () => (PILL_H * T5_SEGMENT.radius) / T5_SEGMENT.height
const PILL_EDGE = 'inset 0 1px 0 rgb(255 255 255 / 0.45), 0 0.5px 1.5px rgb(0 0 0 / 0.22)'

/** Shapes with no activation motion (no lift, drop-in or scale): their box is identical every frame. */
const STILL = new Set<PinShape>(['b3g'])

const HEX = 'polygon(5px 0, calc(100% - 5px) 0, 100% 50%, calc(100% - 5px) 100%, 5px 100%, 0 50%)'
const HEX_IN = 'polygon(4.6px 0, calc(100% - 4.6px) 0, 100% 50%, calc(100% - 4.6px) 100%, 4.6px 100%, 0 50%)'

/** Small SVG appendages (tails/points). They overlap the head by ~1px so no rim shows at the seam. */
function Tail({ shape, t }: { shape: PinShape; t: Tone }) {
  if (shape === 'b3a')
    return (
      <svg aria-hidden viewBox="0 0 12 8" className="absolute -bottom-[6.2px] left-1/2 h-2 w-3 -translate-x-1/2 overflow-visible">
        <path d="M0 0.2C3.2 0.2 4.6 3 6 7.6C7.4 3 8.8 0.2 12 0.2V0H0Z" fill={t.tail} />
        <path d="M0.4 0.3C3.2 0.6 4.6 3 6 7.6C7.4 3 8.8 0.6 11.6 0.3" fill="none" stroke={t.rim} strokeWidth="0.55" strokeLinejoin="round" />
      </svg>
    )
  if (shape === 'b3b')
    return (
      <svg aria-hidden viewBox="0 0 8 5" className="absolute -bottom-[3.6px] left-1/2 h-[5px] w-2 -translate-x-1/2 overflow-visible">
        <path d="M0 0.2Q2.9 0.2 4 4.4Q5.1 0.2 8 0.2V0H0Z" fill={t.tail} />
        <path d="M0.5 0.4Q2.9 0.6 4 4.4Q5.1 0.6 7.5 0.4" fill="none" stroke={t.rim} strokeWidth="0.5" strokeLinejoin="round" />
      </svg>
    )
  if (shape === 'b3e')
    return (
      <svg aria-hidden viewBox="0 0 6 8" className="absolute top-1/2 -left-[4.4px] h-2 w-1.5 -translate-y-1/2 overflow-visible">
        <path d="M5.8 0.6Q4.2 3.3 0 4.6Q3.6 5.4 5.8 7.4H6V0.6Z" fill={t.tail} />
        <path d="M5.6 0.9Q4.2 3.3 0 4.6Q3.6 5.4 5.6 7.1" fill="none" stroke={t.rim} strokeWidth="0.5" strokeLinejoin="round" />
      </svg>
    )
  return null
}

/** One complete surface (head + any tail) in one tone; stacked rest (always on) + active (fades). */
function Surface({ shape, t, active, style, className }: { shape: PinShape; t: Tone; active?: boolean; style?: CSSProperties; className?: string }) {
  const lift = active ? ', 0 1px 2px rgba(161,58,14,0.35)' : ''
  const radius = shape === 'b3' ? 'rounded-[9px_9px_9px_2px]' : shape === 'b3d' ? '' : 'rounded-full'
  const grad = shape === 'b3' ? t.grad.replace('180deg', '160deg') : t.grad
  return (
    <span className={cn('pointer-events-none absolute inset-0', className)} style={style} data-surface={active ? 'active' : 'rest'}>
      {shape === 'b3d' ? (
        <>
          <span className="absolute inset-0" style={{ background: t.rim, clipPath: HEX }} />
          <span className="absolute inset-[0.6px]" style={{ background: grad, clipPath: HEX_IN }} />
        </>
      ) : shape === 'b3g' ? (
        // same raised edge as the segment (top highlight + soft drop), plus B3’s hairline rim
        <span className="absolute inset-0" style={{ background: grad, borderRadius: pillRadius(), boxShadow: `inset 0 0 0 0.5px ${t.rim}, ${PILL_EDGE}` }} />
      ) : (
        <span className={cn('absolute inset-0', radius)} style={{ background: grad, boxShadow: `inset 0 0 0 0.5px ${t.rim}${lift}` }} />
      )}
      <Tail shape={shape} t={t} />
    </span>
  )
}

const Glyph = ({ className }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 8 10" className={cn('h-[9px] w-[7px] shrink-0', className)}>
    <path d="M4 0.3C1.9 0.3 0.4 1.8 0.4 3.8C0.4 6.3 4 9.7 4 9.7S7.6 6.3 7.6 3.8C7.6 1.8 6.1 0.3 4 0.3Z" fill="currentColor" />
    <circle cx="4" cy="3.8" r="1.3" fill="var(--glyph-hole)" />
  </svg>
)

const HEAD: Record<PinShape, string> = {
  b3: 'ml-1.5 h-[18px] px-1.5',
  b3a: 'ml-1.5 h-[19px] min-w-[19px] px-[5px] -top-[2.5px]',
  b3b: 'ml-1.5 h-[17px] px-1.5 -top-[1.5px]',
  b3c: 'ml-1.5 size-5',
  b3d: 'ml-1.5 h-[19px] px-[7px]',
  b3e: 'ml-[9px] h-[18px] px-1.5',
  b3f: 'ml-1.5 h-[18px] gap-[3px] pr-1.5 pl-[5px]',
  // min width fits two digits, so 1↔2-digit counts never change its size
  b3g: 'ml-1.5 h-[18px] min-w-[30px] justify-center px-2',
}

export function PinBadge({ shape, n, active }: { shape: PinShape; n: number; active: boolean }) {
  const lift = useRef<HTMLSpanElement>(null)
  const anim = useRef<Animation | null>(null)
  useOnChange(active, () => {
    const el = lift.current
    if (!active || !el || reduced()) return
    // B3g Pill never moves: activation is only the layered colour cross-fade
    if (STILL.has(shape)) return
    if (anim.current && anim.current.playState === 'running') return // don’t restart mid-motion
    anim.current = el.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(-2.5px) scale(1.05)', offset: 0.4 },
        { transform: 'translateY(0.5px) scale(0.985)', offset: 0.75 },
        { transform: 'none' },
      ],
      { duration: 320, delay: SWEEP_AT, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' },
    )
  })
  const big = String(n).length >= 3
  const head = cn(HEAD[shape], shape === 'b3c' && big && 'size-6 text-[9.5px]', shape === 'b3c' && 'justify-center')
  const numerals = (cls: string) => (
    <span className={cn('col-start-1 row-start-1 inline-flex items-center', shape === 'b3f' && 'gap-[3px]', cls)}>
      {shape === 'b3f' && <Glyph />}
      <Roll n={n} />
    </span>
  )
  const swap = 'transition-opacity motion-reduce:transition-none'
  return (
    <span
      ref={lift}
      className={cn('relative inline-flex items-center text-[11px] leading-none font-semibold', shape === 'b3a' ? 'origin-[50%_130%]' : 'origin-bottom', head)}
      data-pin-badge={shape}
    >
      {shape === 'b3a' && <span aria-hidden className="absolute -bottom-[7.5px] left-1/2 h-[2px] w-[7px] -translate-x-1/2 rounded-full bg-[rgb(0_0_0/0.18)]" />}
      <Surface shape={shape} t={REST} />
      <Surface shape={shape} t={ACT} active className={cn(swap, 'duration-[260ms]', active ? 'opacity-100' : 'opacity-0')} />
      <span className="relative grid">
        {/* dark numerals stay solid underneath and vanish only once the white ones are fully in */}
        {numerals(cn('text-[#7a2f0c] [--glyph-hole:#fbbf86]', swap, active ? 'opacity-0 delay-[260ms] duration-0' : 'opacity-100 duration-0'))}
        {numerals(cn('text-white [--glyph-hole:#ef7a33]', swap, 'duration-[260ms]', active ? 'opacity-100' : 'opacity-0'))}
      </span>
    </span>
  )
}

export function isPinShape(id: string): id is PinShape {
  return id === 'b3' || PIN_SHAPES.some((s) => s.id === id)
}
