import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson'
import type { IssueCategory } from '@/types/issue'
import { BOROUGHS } from '@/data/boroughs'

/**
 * Wards lab data. Boundaries: ONS Open Geography Portal, "Wards (December 2025)
 * Boundaries UK BGC" (generalised 20 m), filtered to the 33 London authorities
 * (LAD25CD E09*), 704 wards, saved as public/geo/london-wards.geojson.
 * Source: Office for National Statistics licensed under the Open Government
 * Licence v3.0. Contains OS data © Crown copyright and database right 2025.
 *
 * Ward names and shapes are real. Every number below is simulated, seeded from
 * the ward code so it is stable between reloads.
 */

export type WardGeometry = Polygon | MultiPolygon

export interface WardProps {
  code: string
  name: string
  borough: string
  boroughCode: string
}

export type WardFeature = Feature<WardGeometry, WardProps>

export interface WardStats {
  /** Reports in the last 6 months (simulated). */
  reports6m: number
  /** 0–100, higher is healthier (simulated). */
  health: number
  /** Change in reports vs the previous period, percent (simulated). */
  trend: number
  top: IssueCategory
  /** Open reports share, 0–1 (simulated). */
  open: number
  areaKm2: number
}

export interface Ward {
  feature: WardFeature
  code: string
  name: string
  borough: string
  bbox: [number, number, number, number]
  center: [number, number]
  stats: WardStats
}

let loading: Promise<FeatureCollection<WardGeometry, WardProps>> | null = null

export function loadWards(): Promise<FeatureCollection<WardGeometry, WardProps>> {
  if (!loading) {
    loading = fetch('/geo/london-wards.geojson').then((res) => {
      if (!res.ok) throw new Error(`wards ${res.status}`)
      return res.json() as Promise<FeatureCollection<WardGeometry, WardProps>>
    })
    loading.catch(() => {
      loading = null
    })
  }
  return loading
}

function rings(geometry: WardGeometry): Position[][] {
  return geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat()
}

function outerRings(geometry: WardGeometry): Position[][] {
  return geometry.type === 'Polygon' ? [geometry.coordinates[0]!] : geometry.coordinates.map((p) => p[0]!)
}

export function bboxOf(geometry: WardGeometry): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const ring of rings(geometry)) {
    for (const [x, y] of ring) {
      if (x! < x0) x0 = x!
      if (y! < y0) y0 = y!
      if (x! > x1) x1 = x!
      if (y! > y1) y1 = y!
    }
  }
  return [x0, y0, x1, y1]
}

function inRing(x: number, y: number, ring: Position[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!
    const [xj, yj] = ring[j]!
    if (yi! > y !== yj! > y && x < ((xj! - xi!) * (y - yi!)) / (yj! - yi!) + xi!) inside = !inside
  }
  return inside
}

export function pointInWardGeometry(geometry: WardGeometry, longitude: number, latitude: number): boolean {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  for (const poly of polys) {
    const [outer, ...holes] = poly
    if (outer && inRing(longitude, latitude, outer) && !holes.some((h) => inRing(longitude, latitude, h))) return true
  }
  return false
}

/** ONS ward polygon containing this point, or null if it is outside every London ward. */
export function wardAt(
  all: FeatureCollection<WardGeometry, WardProps>,
  longitude: number,
  latitude: number,
): WardFeature | null {
  for (const feature of all.features) {
    const [west, south, east, north] = bboxOf(feature.geometry)
    if (longitude < west || longitude > east || latitude < south || latitude > north) continue
    if (pointInWardGeometry(feature.geometry, longitude, latitude)) return feature
  }
  return null
}

/** Shoelace area in km² on a local equirectangular projection (fine at ward scale). */
function areaKm2(geometry: WardGeometry): number {
  const lat = (bboxOf(geometry)[1] + bboxOf(geometry)[3]) / 2
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180)
  const ky = 110.57
  let total = 0
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  for (const poly of polys) {
    poly.forEach((ring, i) => {
      let a = 0
      for (let j = 0; j < ring.length - 1; j++) {
        const [xa, ya] = ring[j]!
        const [xb, yb] = ring[j + 1]!
        a += xa! * kx * (yb! * ky) - xb! * kx * (ya! * ky)
      }
      total += (i === 0 ? 1 : -1) * Math.abs(a / 2)
    })
  }
  return total
}

/** Area-weighted centroid of the largest outer ring (good enough for labels). */
function centerOf(geometry: WardGeometry): [number, number] {
  let best: Position[] = []
  let bestA = -1
  for (const ring of outerRings(geometry)) {
    let a = 0
    for (let j = 0; j < ring.length - 1; j++) a += ring[j]![0]! * ring[j + 1]![1]! - ring[j + 1]![0]! * ring[j]![1]!
    if (Math.abs(a) > bestA) {
      bestA = Math.abs(a)
      best = ring
    }
  }
  let cx = 0, cy = 0, A = 0
  for (let j = 0; j < best.length - 1; j++) {
    const [x0, y0] = best[j]!
    const [x1, y1] = best[j + 1]!
    const f = x0! * y1! - x1! * y0!
    cx += (x0! + x1!) * f
    cy += (y0! + y1!) * f
    A += f
  }
  return A ? [cx / (3 * A), cy / (3 * A)] : [best[0]![0]!, best[0]![1]!]
}

/** Small deterministic PRNG seeded from a string (mulberry32 over an FNV hash). */
function seeded(key: string) {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  let s = h >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const BASE_MIX: [IssueCategory, number][] = [
  ['fly_tipping', 1.5],
  ['potholes', 1.0],
  ['damaged_pavements', 1.1],
  ['graffiti', 0.9],
  ['broken_street_lights', 0.7],
  ['overgrown_vegetation', 0.5],
  ['abandoned_vehicles', 0.4],
  ['flooding_drainage', 0.4],
  ['broken_street_furniture', 0.4],
  ['noise_antisocial', 0.6],
]

function simulate(code: string, borough: string, area: number): WardStats {
  const r = seeded(code)
  const bias = BOROUGHS.find((b) => b.name === borough)?.bias ?? {}
  // Denser inner wards get more reports per km²; big outer wards fewer.
  const perKm2 = 34 / Math.max(0.6, Math.sqrt(area))
  const reports6m = Math.round(Math.max(14, Math.min(240, (perKm2 * area + 18) * (0.7 + r() * 0.75))))
  const health = Math.round(Math.max(38, Math.min(91, 86 - reports6m * 0.18 + (r() - 0.5) * 22)))
  const trend = Math.round((r() - 0.45) * 40)
  let total = 0
  const weights = BASE_MIX.map(([id, w]) => {
    const v = w * (bias[id] ?? 1) * (0.55 + r() * 0.9)
    total += v
    return [id, v] as const
  })
  void total
  const top = [...weights].sort((a, b) => b[1] - a[1])[0]![0]
  return { reports6m, health, trend, top, open: 0.32 + r() * 0.3, areaKm2: area }
}

/** Seeded observations whose point falls inside this ONS ward polygon. */
export function issuesInWard<T extends { longitude: number; latitude: number }>(
  issues: readonly T[],
  ward: Ward,
): T[] {
  const [west, south, east, north] = ward.bbox
  return issues.filter((issue) => {
    if (issue.longitude < west || issue.longitude > east || issue.latitude < south || issue.latitude > north) return false
    return pointInWardGeometry(ward.feature.geometry, issue.longitude, issue.latitude)
  })
}

export function wardsForBorough(all: FeatureCollection<WardGeometry, WardProps>, borough: string): Ward[] {
  return all.features
    .filter((f) => f.properties.borough === borough)
    .map((feature) => {
      const area = areaKm2(feature.geometry)
      return {
        feature,
        code: feature.properties.code,
        name: feature.properties.name,
        borough,
        bbox: bboxOf(feature.geometry),
        center: centerOf(feature.geometry),
        stats: simulate(feature.properties.code, borough, area),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Reports for a time window, scaled from the 6-month figure (simulated). */
export function reportsFor(stats: WardStats, days: number): number {
  if (days <= 1) return Math.max(0, Math.round(stats.reports6m / 183 * (0.6 + (stats.health % 7) / 7)))
  const f = days <= 183 ? days / 183 : 1 + Math.log(days / 183) * 0.9
  return Math.round(stats.reports6m * f)
}

/** Wards that share a boundary (shared vertices in the generalised data). */
export function neighbours(wards: Ward[]): Map<string, string[]> {
  const index = new Map<string, Set<string>>()
  for (const w of wards) {
    for (const ring of rings(w.feature.geometry)) {
      for (const p of ring) {
        const key = `${p[0]!.toFixed(4)},${p[1]!.toFixed(4)}`
        let set = index.get(key)
        if (!set) index.set(key, (set = new Set()))
        set.add(w.code)
      }
    }
  }
  const counts = new Map<string, Map<string, number>>()
  for (const set of index.values()) {
    if (set.size < 2) continue
    for (const a of set) for (const b of set) {
      if (a === b) continue
      const m = counts.get(a) ?? new Map<string, number>()
      m.set(b, (m.get(b) ?? 0) + 1)
      counts.set(a, m)
    }
  }
  const out = new Map<string, string[]>()
  for (const w of wards) {
    const m = counts.get(w.code)
    out.set(w.code, m ? [...m.entries()].filter(([, n]) => n >= 2).map(([c]) => c) : [])
  }
  return out
}

/** SVG paths for a set of wards fitted into a w×h box (local equirectangular). */
export function svgPaths(wards: Ward[], w: number, h: number, pad = 4) {
  if (!wards.length) return { paths: new Map<string, string>(), project: (_p: [number, number]) => [0, 0] as [number, number] }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const ward of wards) {
    x0 = Math.min(x0, ward.bbox[0]); y0 = Math.min(y0, ward.bbox[1]); x1 = Math.max(x1, ward.bbox[2]); y1 = Math.max(y1, ward.bbox[3])
  }
  const kx = Math.cos((((y0 + y1) / 2) * Math.PI) / 180)
  const sx = (x1 - x0) * kx, sy = y1 - y0
  const s = Math.min((w - pad * 2) / sx, (h - pad * 2) / sy)
  const ox = (w - sx * s) / 2, oy = (h - sy * s) / 2
  const project = ([x, y]: [number, number]): [number, number] => [ox + (x - x0) * kx * s, oy + (y1 - y) * s]
  const paths = new Map<string, string>()
  for (const ward of wards) {
    let d = ''
    for (const ring of rings(ward.feature.geometry)) {
      ring.forEach((p, i) => {
        const [px, py] = project([p[0]!, p[1]!])
        d += `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`
      })
      d += 'Z'
    }
    paths.set(ward.code, d)
  }
  return { paths, project }
}

/** Health → fill for the tiny choropleth (warm = needs attention). */
export function healthFill(health: number, night: boolean): string {
  const t = Math.max(0, Math.min(1, (health - 58) / 30))
  // From council orange (poor) to sea green (good), muted for the panel.
  const a = night ? [255, 140, 70] : [240, 120, 50]
  const b = night ? [77, 184, 176] : [31, 111, 106]
  const mix = a.map((v, i) => Math.round(v + (b[i]! - v) * t))
  return `rgb(${mix.join(' ')} / ${night ? 0.7 : 0.62})`
}

/** Eight-step report series for a sparkline (simulated), ending on the ward's trend. */
export function spark(code: string, stats: WardStats, n = 8): number[] {
  const r = seeded(`${code}:spark`)
  const end = stats.reports6m / 6
  const start = end / (1 + stats.trend / 100)
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1)
    return Math.max(1, start + (end - start) * t + (r() - 0.5) * end * 0.28)
  })
}

/** Locale-aware ward-name sort for the lab list (en-GB). A leading “The” is ignored;
 *  punctuation such as “&” is skipped so “Borough & Bankside” sits with B, not symbols. */
const WARD_COLLATOR = new Intl.Collator('en-GB', { sensitivity: 'base', numeric: true, ignorePunctuation: true })

export function wardSortName(name: string): string {
  return name.replace(/^\s*the\s+/i, '').trim()
}

export function compareWardNames(a: string, b: string): number {
  return WARD_COLLATOR.compare(wardSortName(a), wardSortName(b)) || a.localeCompare(b, 'en-GB')
}

export function sortWardsAlpha<T extends { name: string; code?: string }>(wards: readonly T[]): T[] {
  return [...wards].sort((a, b) => compareWardNames(a.name, b.name) || (a.code && b.code ? a.code.localeCompare(b.code) : 0))
}

