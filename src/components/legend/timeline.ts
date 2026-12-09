/**
 * Tiny Web Animations timeline for the legend micro-scenes.
 *
 * A scene is a list of tracks. Each track targets elements inside the scene
 * root by selector and gives keyframes on a 0..1 timeline shared by the whole
 * scene, so every layer (PNG sprites, SVG paths, particles) stays in sync.
 */
import { useLayoutEffect, type RefObject } from 'react'

type Prop = 'transform' | 'opacity' | 'filter' | 'strokeDashoffset'

export type Frame = { at: number; ease?: string } & Partial<Record<Prop, string | number>>

export interface Track {
  sel: string
  /** CSS transform-origin. For SVG children use user units, e.g. `250px 380px`. */
  origin?: string
  /** Default easing for every segment that doesn't set its own. */
  ease?: string
  frames: Frame[]
}

const DEFAULT_EASE = 'cubic-bezier(0.45, 0, 0.25, 1)'
const PROPS: Prop[] = ['transform', 'opacity', 'filter', 'strokeDashoffset']

/** Fill gaps so every keyframe carries every animated property (Safari-safe). */
function normalise(track: Track): Keyframe[] {
  const frames = [...track.frames].sort((a, b) => a.at - b.at)
  if (frames[0].at > 0) frames.unshift({ ...frames[0], at: 0 })
  if (frames[frames.length - 1].at < 1) frames.push({ ...frames[frames.length - 1], at: 1 })
  const used = PROPS.filter((p) => frames.some((f) => f[p] !== undefined))
  const first: Partial<Record<Prop, string | number>> = {}
  for (const p of used) first[p] = frames.find((f) => f[p] !== undefined)![p]
  const carry = { ...first }
  return frames.map((f) => {
    const k: Keyframe = { offset: Math.min(1, Math.max(0, f.at)), easing: f.ease ?? track.ease ?? DEFAULT_EASE }
    for (const p of used) {
      if (f[p] !== undefined) carry[p] = f[p]
      k[p] = carry[p] as string | number
    }
    return k
  })
}

export function useSceneTimeline(
  root: RefObject<HTMLElement | null>,
  tracks: Track[],
  duration: number,
) {
  useLayoutEffect(() => {
    const el = root.current
    if (!el || typeof el.animate !== 'function') return
    const running: Animation[] = []
    for (const track of tracks) {
      const keyframes = normalise(track)
      el.querySelectorAll<HTMLElement | SVGElement>(track.sel).forEach((node) => {
        if (track.origin) node.style.transformOrigin = track.origin
        running.push(node.animate(keyframes, { duration, fill: 'both', easing: 'linear' }))
      })
    }
    return () => running.forEach((a) => a.cancel())
  }, [root, tracks, duration])
}

/* ── transform helpers ─────────────────────────────────────────────────── */

/** SVG point sprite: geometry drawn around (0,0), moved in 512-unit space. */
export const pt = (x: number, y: number, r = 0, s = 1) =>
  `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`

/** HTML layer: translate in % of the 36px icon box. */
export const pc = (x = 0, y = 0, r = 0, sx = 1, sy = sx) =>
  `translate(${x}%, ${y}%) rotate(${r}deg) scale(${sx}, ${sy})`

export const sc = (sx: number, sy = sx) => `scale(${sx}, ${sy})`
export const ro = (deg: number) => `rotate(${deg}deg)`

/** Row = [at, x, y, rotate, scale, opacity] for a point sprite. */
export type Row = [number, number, number, number, number, number]

export function flight(sel: string, rows: Row[], ease?: string): Track {
  const frames: Frame[] = rows.map(([at, x, y, r, s, o]) => ({ at, transform: pt(x, y, r, s), opacity: o }))
  if (rows[0][0] > 0) {
    const [, x, y, r, s] = rows[0]
    frames.unshift({ at: 0, transform: pt(x, y, r, s), opacity: 0 })
  }
  return { sel, ease, frames }
}

export const GRAVITY = 'cubic-bezier(0.55, 0, 0.9, 0.45)'
export const LAUNCH = 'cubic-bezier(0.15, 0.6, 0.4, 1)'
export const BACK_OUT = 'cubic-bezier(0.3, 1.6, 0.45, 1)'
export const SNAP = 'cubic-bezier(0.7, 0, 0.84, 0)'
