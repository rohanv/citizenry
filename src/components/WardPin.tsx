import { useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * Ward location pin, drawn as SVG so it stays crisp at 24–28px and on retina.
 * Warm orange to match the panel's selection accent, with soft 3D shading
 * (body gradient, top-left sheen, recessed cream centre, ground shadow).
 * `selected` gives a fuller, deeper orange.
 *
 * `animate` (A7): rest ⇄ active is a short, one-shot transition using transform
 * and opacity only (Safari-safe; gradient stops don't transition reliably there):
 * the active pin is a second layer cross-faded on top, the pin scales to 1.08
 * about its own centre with a small overshoot (no lift, so it never moves off
 * the row's centre), and the ground shadow widens and softens. Rest → active 300ms, active → rest 220ms; instant under reduced motion.
 * Static copies: public/icons/ward-pin.svg and ward-pin-selected.svg.
 */
const TONES = {
  rest: { hi: '#ffd2a1', mid: '#f7a25f', lo: '#e2723a', rim: '#b9521f' },
  selected: { hi: '#ffbb6b', mid: '#ff8a3a', lo: '#dc4f16', rim: '#a13a0e' },
} as const

const BODY = 'M16 31.6c-2.5-3-10.2-11.1-10.2-18.6a10.2 10.2 0 0 1 20.4 0c0 7.5-7.7 15.6-10.2 18.6Z'

/** Timings shared by the lab notes. */
export const WARD_PIN_MOTION = { inMs: 300, outMs: 220, fadeInMs: 260, fadeOutMs: 200 } as const

function Shadow({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}-shadow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#1c1915" stopOpacity="0.34" />
          <stop offset="1" stopColor="#1c1915" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="16" cy="32.4" rx="6.2" ry="2.1" fill={`url(#${id}-shadow)`} />
    </>
  )
}

function Body({ id, tone }: { id: string; tone: keyof typeof TONES }) {
  const t = TONES[tone]
  return (
    <>
      <defs>
        <linearGradient id={`${id}-body`} x1="0.18" y1="0.05" x2="0.82" y2="0.95">
          <stop offset="0" stopColor={t.hi} />
          <stop offset="0.45" stopColor={t.mid} />
          <stop offset="1" stopColor={t.lo} />
        </linearGradient>
        <radialGradient id={`${id}-sheen`} cx="0.3" cy="0.2" r="0.55">
          <stop offset="0" stopColor="#fff" stopOpacity="0.62" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-hole`} x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0" stopColor="#f3dcc4" />
          <stop offset="0.5" stopColor="#fff4e6" />
          <stop offset="1" stopColor="#fffaf3" />
        </linearGradient>
      </defs>
      <path d={BODY} fill={`url(#${id}-body)`} />
      <path d={BODY} fill={`url(#${id}-sheen)`} />
      <path d={BODY} fill="none" stroke={t.rim} strokeOpacity="0.55" strokeWidth="0.9" strokeLinejoin="round" />
      <circle cx="16" cy="13" r="4.3" fill={`url(#${id}-hole)`} />
      <circle cx="16" cy="13" r="4.3" fill="none" stroke={t.rim} strokeOpacity="0.45" strokeWidth="0.8" />
      <ellipse cx="11.6" cy="8.4" rx="2.2" ry="1.3" fill="#fff" fillOpacity="0.55" transform="rotate(-35 11.6 8.4)" />
    </>
  )
}

const layer = 'absolute inset-0 size-full'
/** Animated layers shift the viewBox so the pin body's centre (y 17.2) is the box centre:
 *  the pin sits centred in its row and scaling about the centre never moves it. */
const CENTRED = '0 -0.8 32 36'
// Overshoot on the way in, plain ease-out on the way back.
const EASE_IN = 'ease-[cubic-bezier(0.34,1.56,0.64,1)]'
const EASE_OUT = 'ease-[cubic-bezier(0.4,0,0.2,1)]'

export function WardPin({
  selected = false,
  animate = false,
  className,
  title,
}: {
  selected?: boolean
  animate?: boolean
  className?: string
  title?: string
}) {
  const id = useId().replace(/:/g, '')
  if (!animate) {
    return (
      <svg
        viewBox="0 0 32 36"
        className={cn('shrink-0', className)}
        role={title ? 'img' : undefined}
        aria-hidden={title ? undefined : true}
        data-ward-pin={selected ? 'selected' : 'rest'}
      >
        {title && <title>{title}</title>}
        <Shadow id={id} />
        <Body id={id} tone={selected ? 'selected' : 'rest'} />
      </svg>
    )
  }
  return (
    <span
      className={cn('relative inline-block shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-ward-pin={selected ? 'selected' : 'rest'}
    >
      {/* Ground shadow: widens and softens as the pin lifts. */}
      <span
        className={cn(
          layer,
          'origin-[50%_92%] transition-[scale,opacity] motion-reduce:transition-none',
          selected ? `scale-x-[1.18] scale-y-[1.1] opacity-75 duration-300 ${EASE_OUT}` : `opacity-100 duration-200 ${EASE_OUT}`,
        )}
        data-pin-part="shadow"
      >
        <svg viewBox={CENTRED} className="size-full">
          <Shadow id={`${id}s`} />
        </svg>
      </span>
      {/* Pin: scales about its own centre (no lift), with a small overshoot that settles. */}
      <span
        className={cn(
          layer,
          'origin-center transition-[scale] motion-reduce:transition-none',
          selected ? `scale-[1.08] duration-300 ${EASE_IN}` : `duration-[220ms] ${EASE_OUT}`,
        )}
        data-pin-part="lift"
      >
        <svg viewBox={CENTRED} className={layer}>
          <Body id={`${id}r`} tone="rest" />
        </svg>
        <svg
          viewBox={CENTRED}
          className={cn(
            layer,
            'transition-opacity ease-out motion-reduce:transition-none',
            selected ? 'opacity-100 duration-[260ms]' : 'opacity-0 duration-200',
          )}
          data-pin-part="active"
        >
          <Body id={`${id}a`} tone="selected" />
        </svg>
      </span>
    </span>
  )
}
