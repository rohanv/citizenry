import type { MapRef } from 'react-map-gl/mapbox'
import type { LngLatBoundsLike } from 'mapbox-gl'
import { LONDON } from '@/data/london'
import { motionDuration } from '@/lib/motion'
import type { Issue } from '@/types/issue'

export type FitPadding = {
  top: number
  bottom: number
  left: number
  right: number
}

export function chromePadding(opts: {
  desktop: boolean
  issueOpen?: boolean
}): FitPadding {
  const height = typeof window !== 'undefined' ? window.innerHeight : 800
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280
  if (!opts.desktop) {
    return {
      top: Math.min(140, Math.round(height * 0.18)),
      bottom: Math.min(240, Math.round(height * 0.32)),
      left: 16,
      right: 16,
    }
  }
  const left = Math.min(380, Math.max(24, Math.round(width * 0.22)))
  const right = opts.issueOpen ? Math.min(400, Math.max(24, Math.round(width * 0.24))) : 48
  return { top: 56, bottom: 120, left, right }
}

/** Fit the camera to a set of issues. Falls back to London default when empty. */
export function fitIssues(
  map: MapRef | null | undefined,
  issues: readonly Issue[],
  options: {
    padding?: FitPadding
    maxZoom?: number
    minZoom?: number
    duration?: number
    pitch?: number
  } = {},
): boolean {
  if (!map) return false
  const duration = options.duration ?? motionDuration(900)
  const maxZoom = options.maxZoom ?? 15
  const padding = options.padding ?? chromePadding({ desktop: true })

  if (issues.length === 0) {
    map.flyTo({
      center: [LONDON.longitude, LONDON.latitude],
      zoom: LONDON.zoom,
      bearing: LONDON.bearing,
      pitch: options.pitch ?? Math.max(map.getPitch(), LONDON.pitch),
      duration,
      essential: true,
      curve: 1.3,
    })
    return false
  }

  if (issues.length === 1) {
    const only = issues[0]!
    map.easeTo({
      center: [only.longitude, only.latitude],
      zoom: Math.min(maxZoom, Math.max(map.getZoom(), 14.5)),
      pitch: options.pitch ?? Math.max(map.getPitch(), 52),
      duration,
      essential: true,
      padding,
    })
    return true
  }

  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const issue of issues) {
    west = Math.min(west, issue.longitude)
    east = Math.max(east, issue.longitude)
    south = Math.min(south, issue.latitude)
    north = Math.max(north, issue.latitude)
  }

  // Pad tiny clusters so fitBounds doesn't over-zoom
  const lngPad = Math.max(0.002, (east - west) * 0.08)
  const latPad = Math.max(0.0015, (north - south) * 0.08)
  const bounds: LngLatBoundsLike = [
    [west - lngPad, south - latPad],
    [east + lngPad, north + latPad],
  ]

  map.fitBounds(bounds, {
    padding,
    maxZoom,
    duration,
    essential: true,
    pitch: options.pitch ?? Math.max(map.getPitch(), 48),
  })
  return true
}

/** Issues within `meters` of a lon/lat. */
export function issuesNear(
  issues: readonly Issue[],
  longitude: number,
  latitude: number,
  meters = 1200,
): Issue[] {
  const EARTH = 6_371_000
  const result: Issue[] = []
  const p1 = (latitude * Math.PI) / 180
  for (const issue of issues) {
    const p2 = (issue.latitude * Math.PI) / 180
    const dLat = ((issue.latitude - latitude) * Math.PI) / 180
    const dLng = ((issue.longitude - longitude) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(p1) * Math.cos(p2) * Math.sin(dLng / 2) ** 2
    const dist = 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(a)))
    if (dist <= meters) result.push(issue)
  }
  return result
}

/* ------------------------------------------------------------------ */
/* Usable map area                                                     */
/* ------------------------------------------------------------------ */

/** Bird's-eye framing for a single report. */
export const ISSUE_CAMERA = {
  zoom: 17.75,
  pitch: 60,
  durationMs: 1600,
  curve: 1.42,
} as const

function chromeRect(name: string): DOMRect | null {
  if (typeof document === 'undefined') return null
  const el = document.querySelector(`[data-chrome="${name}"]`)
  if (!el) return null
  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 ? rect : null
}

function rootRem(): number {
  if (typeof document === 'undefined') return 16
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
}

/**
 * Padding that leaves only the clear map: right of the left panel, left of the
 * issue card, below the search bar and above the legend. Mapbox centres the
 * camera in what is left, so a point at `center` lands in the visual middle of
 * the open map rather than the middle of the raw viewport.
 *
 * `issueOpen` true reserves the issue card even before it has mounted.
 * Undefined reads whether the card is on screen.
 */
export function usablePadding(map: MapRef | null | undefined, opts: { issueOpen?: boolean } = {}): FitPadding {
  const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  if (!desktop || !map) return chromePadding({ desktop, issueOpen: opts.issueOpen })
  const box = map.getMap().getContainer().getBoundingClientRect()
  const rem = rootRem()
  const gap = 12
  const left = chromeRect('left')
  const issue = chromeRect('issue')
  const search = chromeRect('search')
  const legend = chromeRect('legend')
  const issueOpen = opts.issueOpen ?? Boolean(issue)
  const pad: FitPadding = {
    left: left ? Math.max(0, left.right - box.left) + gap : gap,
    right: issueOpen ? (issue ? Math.max(0, box.right - issue.left) : 24.5 * rem) + gap : gap,
    top: search ? Math.max(0, search.bottom - box.top) + gap : 4.5 * rem,
    bottom: legend ? Math.max(0, box.bottom - legend.top) + gap : 7.5 * rem,
  }
  // Never squeeze the clear area below a usable minimum.
  const minW = 160
  const minH = 140
  const spareW = box.width - pad.left - pad.right - minW
  if (spareW < 0) {
    const cut = -spareW / 2
    pad.left = Math.max(0, pad.left - cut)
    pad.right = Math.max(0, pad.right - cut)
  }
  const spareH = box.height - pad.top - pad.bottom - minH
  if (spareH < 0) {
    const cut = -spareH / 2
    pad.top = Math.max(0, pad.top - cut)
    pad.bottom = Math.max(0, pad.bottom - cut)
  }
  return {
    top: Math.round(pad.top),
    bottom: Math.round(pad.bottom),
    left: Math.round(pad.left),
    right: Math.round(pad.right),
  }
}

/**
 * Fly to one report in a pitched bird's-eye view, centred in the clear map
 * between the panels. Short hops ease; longer ones arc. Reduced motion jumps.
 */
export function focusIssueCamera(map: MapRef | null | undefined, issue: Pick<Issue, 'longitude' | 'latitude'>): void {
  if (!map) return
  const padding = usablePadding(map, { issueOpen: true })
  const duration = motionDuration(ISSUE_CAMERA.durationMs)
  const camera = {
    center: [issue.longitude, issue.latitude] as [number, number],
    zoom: ISSUE_CAMERA.zoom,
    pitch: ISSUE_CAMERA.pitch,
    bearing: map.getBearing(),
    padding,
    essential: true,
  }
  if (duration === 0) {
    map.jumpTo(camera)
    return
  }
  const gl = map.getMap()
  const box = gl.getContainer().getBoundingClientRect()
  const from = gl.project([issue.longitude, issue.latitude])
  const onScreen = from.x >= 0 && from.y >= 0 && from.x <= box.width && from.y <= box.height
  if (onScreen && map.getZoom() >= ISSUE_CAMERA.zoom - 3) {
    map.easeTo({
      ...camera,
      duration,
      easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
    })
    return
  }
  map.flyTo({ ...camera, duration, curve: ISSUE_CAMERA.curve })
}
