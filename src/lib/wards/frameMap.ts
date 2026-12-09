import type { MapRef } from 'react-map-gl/mapbox'
import { motionDuration } from '@/lib/motion'

/** Same insets the wards lab uses for a selected ward (left panel, and room around neighbours). */
export const WARD_FRAME_PADDING = { left: 520, right: 220, top: 190, bottom: 170 } as const
/** Lab council framing. Bottom is a little larger on the main map so the legend stays clear. */
export const COUNCIL_FRAME_PADDING = { left: 420, right: 80, top: 110, bottom: 200 } as const
/** MapView’s usual Citizen padding; restore this when leaving a ward/council frame. */
export const CITIZEN_MAP_PADDING = { top: 24, bottom: 24, left: 380, right: 20 } as const

export type FrameKind = 'ward' | 'council'

type MapLike = {
  loaded?: () => boolean
  isStyleLoaded?: () => boolean
  stop?: () => void
  fitBounds: (...args: never[]) => unknown
  setPadding?: (padding: { top: number; right: number; bottom: number; left: number }) => void
  getMap?: () => MapLike
}

/** The raw Mapbox map, whether we were handed a react-map-gl MapRef or the instance itself. */
export function rawMap(map: MapRef | MapLike | null | undefined): MapLike | null {
  if (!map) return null
  const maybe = map as MapLike
  if (typeof maybe.getMap === 'function') {
    try {
      const inner = maybe.getMap()
      if (inner && typeof inner.fitBounds === 'function') return inner
    } catch {
      /* fall through */
    }
  }
  return typeof maybe.fitBounds === 'function' ? maybe : null
}

/**
 * Frame a ward or council the way the wards lab does: fitBounds, 900ms (0 if reduced),
 * pitch 0, bearing 0, lab padding. Callers must set a synchronous place-frame lock
 * first so Citizen-tilt restore cannot cancel the flight.
 */
export function frameWardOrCouncil(
  map: MapRef | MapLike | null | undefined,
  box: [number, number, number, number],
  kind: FrameKind,
): boolean {
  const gl = rawMap(map)
  if (!gl) return false
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const padding = kind === 'ward' ? WARD_FRAME_PADDING : COUNCIL_FRAME_PADDING
  try {
    gl.stop?.()
  } catch {
    /* not moving */
  }
  try {
    gl.fitBounds(
      [
        [box[0], box[1]],
        [box[2], box[3]],
      ] as never,
      {
        padding,
        maxZoom: kind === 'ward' ? 13.6 : 13.2,
        duration: reduce ? 0 : motionDuration(900),
        pitch: 0,
        bearing: 0,
        essential: true,
      } as never,
    )
    return true
  } catch {
    return false
  }
}

export function restoreCitizenPadding(map: MapRef | MapLike | null | undefined) {
  const gl = rawMap(map)
  try {
    gl?.setPadding?.(CITIZEN_MAP_PADDING)
  } catch {
    /* map may already be gone */
  }
}
