/**
 * Fly-tipping is a rendered frame sequence, not an SVG micro-scene.
 *
 * Files:
 *   public/icons/anim/flytip/01.png … 20.png
 *
 * Playback clock (~5.6s): continuous canvas crossfade between neighbours.
 *   frames 1–19   250ms each  → ~4.75s accumulate + sky shift
 *   frame 20      800ms       → hold on the locked final dump
 */
export const FLYTIP_FRAME_COUNT = 20

export const FLYTIP_FRAME_MS: readonly number[] = [
  ...Array.from({ length: 19 }, () => 250),
  800,
]

export const FLYTIP_SEQUENCE_MS = FLYTIP_FRAME_MS.reduce((sum, ms) => sum + ms, 0)

const cumulative = (() => {
  const ends: number[] = []
  let acc = 0
  for (const ms of FLYTIP_FRAME_MS) {
    acc += ms
    ends.push(acc)
  }
  return ends
})()

/** End time of each frame, in ms from the start of playback. Index 0 is frame 1. */
export const FLYTIP_FRAME_ENDS_MS: readonly number[] = cumulative

function bandAt(frameIndex: number) {
  const start = frameIndex === 0 ? 0 : cumulative[frameIndex - 1]
  return start / FLYTIP_SEQUENCE_MS
}

export const FLYTIP_BAND = {
  play: bandAt(0),
  hold: bandAt(18),
  dissolve: bandAt(18),
  idle: bandAt(19),
} as const

export function flytipFrameSrc(frame: number) {
  return `/icons/anim/flytip/${String(frame).padStart(2, '0')}.png`
}

export const FLYTIP_FRAME_SRCS: readonly string[] = Array.from(
  { length: FLYTIP_FRAME_COUNT },
  (_, index) => flytipFrameSrc(index + 1),
)

/** Frame index (0–19) visible at `elapsed` ms. Stays on frame 20 after the clock ends. */
export function flytipFrameIndexAt(elapsed: number) {
  if (elapsed <= 0) return 0
  const index = cumulative.findIndex((end) => elapsed < end)
  return index === -1 ? FLYTIP_FRAME_COUNT - 1 : index
}
