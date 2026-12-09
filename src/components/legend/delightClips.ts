import type { IssueCategory } from '@/types/issue'

/** Airbnb-style continuous video micro-delight (not a still-frame sequence). */
export interface DelightClip {
  src: string
  /** Match the encoded clip length; legend chip timer uses this. */
  ms: number
  /**
   * Plays once and lands on its last frame, which is the category's static icon
   * (so the chip stays on that frame while selected and after). The start
   * cross-fades from the static icon into the clip's first frame.
   */
  hold?: boolean
}

/**
 * Categories that play a continuous H.264 delight instead of an SVG micro-scene.
 * Add one entry per approved clip; keep `ms` in sync with the file duration.
 */
export const DELIGHT_CLIPS: Partial<Record<IssueCategory, DelightClip>> = {
  // Rip · Hold: tied bag strains, tears and spills; last frame = /icons/fly_tipping-spilled.png.
  fly_tipping: { src: '/icons/anim/flytip/rip/rip-hold.webp?v=1', ms: 2600, hold: true },
  // Cone · Hold: clean tile cracks into a pothole, cone drops in; last frame = /icons/potholes-coned.png.
  potholes: { src: '/icons/anim/pothole/cone/cone-hold.webp?v=1', ms: 2814, hold: true },
  // Metal can · Spray + drips · Hold: big pink spray cloud fades out, drips run down; last frame = /icons/graffiti-metal-dripped.png.
  graffiti: { src: '/icons/anim/graffiti/metal/metal-hold.webp?v=3', ms: 2856, hold: true },
  // Slab · Crack + sink + crumble · Hold: intact slab cracks, pieces sink/rise, front edge crumbles; last frame = /icons/pavements-crumbled-v5.png.
  damaged_pavements: { src: '/icons/anim/pavement/crumble-hold-v5.webp?v=crumble5', ms: 4032, hold: true },
}

export function delightClip(category: IssueCategory): DelightClip | undefined {
  return DELIGHT_CLIPS[category]
}

export function hasDelightClip(category: IssueCategory): boolean {
  return category in DELIGHT_CLIPS
}

/** All delight mp4 paths — warm these on legend / lab mount. */
/**
 * Hold clips play from a fresh blob: URL per click so the animated WebP always
 * restarts at frame one (same-URL images can share one animation timeline), with
 * no network round trip after the first fetch.
 */
const clipBlobs = new Map<string, Promise<Blob>>()

export function clipBlob(src: string): Promise<Blob> {
  let pending = clipBlobs.get(src)
  if (!pending) {
    pending = fetch(src).then((res) => {
      if (!res.ok) throw new Error(`${res.status} ${src}`)
      return res.blob()
    })
    pending.catch(() => clipBlobs.delete(src))
    clipBlobs.set(src, pending)
  }
  return pending
}

export const DELIGHT_CLIP_SRCS: readonly string[] = Object.values(DELIGHT_CLIPS).map(
  (clip) => clip.src,
)
