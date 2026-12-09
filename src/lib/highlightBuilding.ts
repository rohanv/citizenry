import type { Map as MapboxMap, PointLike, TargetFeature } from 'mapbox-gl'

export type BuildingFeature = TargetFeature

const BUILDING_TARGET = { featuresetId: 'buildings', importId: 'basemap' } as const

/** Place kinds that map to a specific footprint worth selecting. */
const FOOTPRINT_KINDS = new Set(['Address', 'Place', 'Station'])

/** Broader picks — ground pulse only, never a random building. */
const PULSE_ONLY_KINDS = new Set(['Postcode'])

export function placeAllowsBuildingSelect(kind: string): boolean {
  return FOOTPRINT_KINDS.has(kind)
}

export function placeAllowsSearchPulse(kind: string): boolean {
  return FOOTPRINT_KINDS.has(kind) || PULSE_ONLY_KINDS.has(kind)
}

/** Street-level zoom targets so the matched building fills the view. */
export function flyZoomForPlace(kind: string, placeZoom: number): number {
  // Street-block scale so extruded buildings + house numbers read clearly (Safari ref ~17.5).
  if (kind === 'Address') return Math.max(placeZoom, 17.5)
  if (kind === 'Place' || kind === 'Station') return Math.max(placeZoom, 17)
  return placeZoom
}

export function clearBuildingSelect(
  map: MapboxMap,
  feature: BuildingFeature | null | undefined,
): void {
  if (!feature) return
  try {
    map.setFeatureState(feature, { select: false, highlight: false })
  } catch {
    try {
      map.removeFeatureState(feature, 'select')
    } catch {
      // Feature may already be gone after style reload.
    }
    try {
      map.removeFeatureState(feature, 'highlight')
    } catch {
      // ignore
    }
  }
}

function featureCentroid(feature: BuildingFeature): [number, number] | null {
  const geometry = feature.geometry
  if (!geometry) return null
  if (geometry.type === 'Point') {
    const [lng, lat] = geometry.coordinates
    if (typeof lng === 'number' && typeof lat === 'number') return [lng, lat]
    return null
  }
  if (geometry.type === 'Polygon') {
    const ring = geometry.coordinates[0]
    if (!ring || ring.length === 0) return null
    let sx = 0
    let sy = 0
    let n = 0
    for (const coord of ring) {
      const lng = coord[0]
      const lat = coord[1]
      if (typeof lng !== 'number' || typeof lat !== 'number') continue
      sx += lng
      sy += lat
      n += 1
    }
    if (n === 0) return null
    return [sx / n, sy / n]
  }
  if (geometry.type === 'MultiPolygon') {
    const ring = geometry.coordinates[0]?.[0]
    if (!ring || ring.length === 0) return null
    let sx = 0
    let sy = 0
    let n = 0
    for (const coord of ring) {
      const lng = coord[0]
      const lat = coord[1]
      if (typeof lng !== 'number' || typeof lat !== 'number') continue
      sx += lng
      sy += lat
      n += 1
    }
    if (n === 0) return null
    return [sx / n, sy / n]
  }
  return null
}

function distance2(a: [number, number], b: [number, number]): number {
  const dx = a[0] - b[0]
  const dy = a[1] - b[1]
  return dx * dx + dy * dy
}

function uniqueBuildings(features: BuildingFeature[]): BuildingFeature[] {
  const seen = new Set<string>()
  const out: BuildingFeature[] = []
  for (const feature of features) {
    const key =
      feature.id !== undefined && feature.id !== null
        ? `${feature.namespace ?? ''}:${String(feature.id)}`
        : JSON.stringify(feature.geometry)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(feature)
  }
  return out
}

function pickClosest(features: BuildingFeature[], lng: number, lat: number): BuildingFeature | null {
  if (features.length === 0) return null
  const origin: [number, number] = [lng, lat]
  let best: BuildingFeature | null = null
  let bestDist = Infinity
  for (const feature of features) {
    const center = featureCentroid(feature) ?? origin
    const dist = distance2(center, origin)
    if (dist < bestDist) {
      bestDist = dist
      best = feature
    }
  }
  return best
}

function queryBuildingsAt(
  map: MapboxMap,
  geometry: PointLike | [PointLike, PointLike],
): BuildingFeature[] {
  try {
    return map.queryRenderedFeatures(geometry, { target: BUILDING_TARGET }) as BuildingFeature[]
  } catch {
    return []
  }
}

/**
 * Find the nearest Standard `buildings` featureset footprint under (or near) a lng/lat.
 * Addresses often geocode to the road centre, so we expand a screen bbox and try offsets.
 */
export function findBuildingAt(map: MapboxMap, lng: number, lat: number): BuildingFeature | null {
  const point = map.project([lng, lat])
  const hits = queryBuildingsAt(map, point)
  if (hits.length > 0) {
    return pickClosest(uniqueBuildings(hits), lng, lat)
  }

  for (const radius of [16, 32, 48, 64]) {
    const box: [PointLike, PointLike] = [
      [point.x - radius, point.y - radius],
      [point.x + radius, point.y + radius],
    ]
    const boxHits = queryBuildingsAt(map, box)
    if (boxHits.length > 0) {
      return pickClosest(uniqueBuildings(boxHits), lng, lat)
    }
  }

  // Road-centre geocodes: nudge toward nearby footprints.
  const offsets: Array<[number, number]> = [
    [0, -24],
    [0, 24],
    [-24, 0],
    [24, 0],
    [-20, -20],
    [20, -20],
    [-20, 20],
    [20, 20],
    [0, -40],
    [0, 40],
    [-40, 0],
    [40, 0],
  ]
  const offsetHits: BuildingFeature[] = []
  for (const [dx, dy] of offsets) {
    const near = queryBuildingsAt(map, [point.x + dx, point.y + dy])
    offsetHits.push(...near)
  }
  if (offsetHits.length === 0) return null
  return pickClosest(uniqueBuildings(offsetHits), lng, lat)
}

function waitForMapIdle(map: MapboxMap, settleMs = 160): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      window.setTimeout(resolve, settleMs)
    }

    const afterIdle = () => {
      map.off('idle', afterIdle)
      finish()
    }

    if (map.isMoving() || map.isZooming() || map.isRotating()) {
      map.once('moveend', () => {
        map.once('idle', afterIdle)
      })
      window.setTimeout(() => map.once('idle', afterIdle), 50)
      return
    }

    map.once('idle', afterIdle)
    requestAnimationFrame(() => {
      try {
        if (!map.isMoving()) finish()
      } catch {
        finish()
      }
    })
  })
}

function waitForTiles(map: MapboxMap, maxMs = 1500): Promise<void> {
  return new Promise((resolve) => {
    const started = performance.now()
    const tick = () => {
      try {
        if (map.areTilesLoaded()) {
          resolve()
          return
        }
      } catch {
        resolve()
        return
      }
      if (performance.now() - started >= maxMs) {
        resolve()
        return
      }
      window.setTimeout(tick, 80)
    }
    tick()
  })
}

function ensureStreetZoom(map: MapboxMap, lng: number, lat: number, minZoom: number): Promise<void> {
  if (map.getZoom() >= minZoom) return Promise.resolve()
  return new Promise((resolve) => {
    map.easeTo({
      center: [lng, lat],
      zoom: Math.max(minZoom, 16),
      duration: 420,
      essential: true,
    })
    map.once('moveend', () => resolve())
    window.setTimeout(resolve, 600)
  })
}

export type SelectBuildingOptions = {
  /** Auto-clear select state after this many ms. Default 5200. */
  durationMs?: number
  /** Ensure at least this zoom before querying; bump with easeTo if needed. Default 14. */
  minZoom?: number
  /** Called when a building was selected. */
  onSelected?: (feature: BuildingFeature) => void
  /** Called when no building could be found. */
  onMiss?: () => void
  /** Called once the camera has settled (before query) — good time to show pulse. */
  onSettled?: () => void
}

/**
 * After the camera settles and tiles load, select the nearest Standard building at lng/lat.
 * Returns a cleanup function that clears the select state and cancels timers.
 */
export function selectBuildingTemporarily(
  map: MapboxMap,
  lng: number,
  lat: number,
  opts: SelectBuildingOptions = {},
): () => void {
  const durationMs = opts.durationMs ?? 4300
  const minZoom = opts.minZoom ?? 14
  let cancelled = false
  let selected: BuildingFeature | null = null
  let clearTimer: number | undefined

  const cleanup = () => {
    cancelled = true
    if (clearTimer !== undefined) window.clearTimeout(clearTimer)
    clearBuildingSelect(map, selected)
    selected = null
  }

  void (async () => {
    await waitForMapIdle(map)
    if (cancelled) return

    opts.onSettled?.()

    await ensureStreetZoom(map, lng, lat, minZoom)
    if (cancelled) return

    await waitForTiles(map, 1500)
    if (cancelled) return

    let feature = findBuildingAt(map, lng, lat)
    if (!feature) {
      await new Promise<void>((r) => window.setTimeout(r, 280))
      if (cancelled) return
      await waitForTiles(map, 800)
      if (cancelled) return
      feature = findBuildingAt(map, lng, lat)
    }

    if (cancelled) return

    if (!feature) {
      console.debug('[cg] building select miss', { lng, lat, zoom: map.getZoom() })
      opts.onMiss?.()
      return
    }

    clearBuildingSelect(map, selected)
    selected = feature
    try {
      map.setFeatureState(feature, { select: true, highlight: true })
      console.debug('[cg] building select hit', {
        id: feature.id,
        zoom: map.getZoom(),
      })
      opts.onSelected?.(feature)
    } catch {
      selected = null
      opts.onMiss?.()
      return
    }

    // Stay tinted through fade-in + 3s hold + fade-out, then clear.
    clearTimer = window.setTimeout(() => {
      clearBuildingSelect(map, selected)
      selected = null
    }, durationMs)
  })()

  return cleanup
}
