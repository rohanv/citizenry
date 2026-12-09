#!/usr/bin/env node
/**
 * Place the simulated issues on real London streets.
 *
 * Reads the OSM candidate pool (scripts/osm/london-streets.json.gz, built by
 * scripts/extract-osm-streets.py) and writes src/data/streetSeed.ts: one slot
 * per simulated issue with its borough, neighbourhood, street, a point on that
 * street and a plausible category. The runtime generator adds status, dates
 * and copy. Deterministic for a given SEED.
 *
 *   node scripts/seed-streets.mjs            # Node 22.6+ (imports boroughs.ts)
 *
 * Street geometry and place names (c) OpenStreetMap contributors, ODbL 1.0.
 * The issues themselves are simulated.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOROUGHS } from '../src/data/boroughs.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SEED = 20261110
const INNER = new Set([
  'Camden', 'Greenwich', 'Hackney', 'Hammersmith and Fulham', 'Islington', 'Kensington and Chelsea',
  'Lambeth', 'Lewisham', 'Southwark', 'Tower Hamlets', 'Wandsworth', 'Westminster',
])
/** Reports per borough, and how many of its streets are busy. */
function plan(name) {
  if (name === 'City of London') return { total: 11, busy: 1, busySize: [6, 7] }
  if (INNER.has(name)) return { total: 22, busy: 2, busySize: [6, 8] }
  return { total: 17, busy: 2, busySize: [6, 7] }
}
const JITTER_M = 4
const STRETCH_M = 450

const pool = JSON.parse(gunzipSync(readFileSync(resolve(root, 'scripts/osm/london-streets.json.gz'))).toString())
const geo = JSON.parse(readFileSync(resolve(root, 'public/geo/london-boroughs.geojson'), 'utf8'))

function mulberry32(seed) {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
const weighted = (rand, entries) => {
  const total = entries.reduce((s, [, w]) => s + w, 0)
  let roll = rand() * total
  for (const [value, w] of entries) if ((roll -= w) <= 0) return value
  return entries[entries.length - 1][0]
}
const metres = (a, b) => {
  const lat = ((a[1] + b[1]) / 2) * (Math.PI / 180)
  return Math.hypot((b[0] - a[0]) * 111_320 * Math.cos(lat), (b[1] - a[1]) * 110_574)
}

function inRing(x, y, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
function inGeometry(x, y, geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return polys.some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((hole) => inRing(x, y, hole)))
}
const SHAPES = new Map(geo.features.map((f) => [f.properties.name, f.geometry]))
export function boroughAt(x, y) {
  for (const [name, g] of SHAPES) if (inGeometry(x, y, g)) return name
  return null
}

/* Plausible categories by road type. Main roads carry traffic; side streets collect dumping. */
const MAIN_W = {
  potholes: 24, broken_street_lights: 14, damaged_pavements: 12, graffiti: 9, broken_street_furniture: 9,
  flooding_drainage: 8, noise_antisocial: 8, fly_tipping: 6, overgrown_vegetation: 4, abandoned_vehicles: 3,
}
const LOCAL_W = {
  fly_tipping: 22, overgrown_vegetation: 13, abandoned_vehicles: 11, damaged_pavements: 11, broken_street_lights: 10,
  potholes: 9, graffiti: 7, flooding_drainage: 7, noise_antisocial: 6, broken_street_furniture: 4,
}

function sampleOnStreet(rand, street, near) {
  const segs = []
  for (const line of street.lines) for (let i = 0; i < line.length - 1; i++) {
    const len = metres(line[i], line[i + 1])
    if (len > 0.5) segs.push([line[i], line[i + 1], len])
  }
  for (let attempt = 0; attempt < 80; attempt++) {
    const [a, b, len] = weighted(rand, segs.map((s) => [s, s[2]]))
    const t = rand()
    const x = a[0] + (b[0] - a[0]) * t
    const y = a[1] + (b[1] - a[1]) * t
    if (near && metres([x, y], near) > STRETCH_M && attempt < 70) continue
    // Small jitter across the carriageway, a few metres at most.
    const lat = y * (Math.PI / 180)
    const nx = -(b[1] - a[1]) * 110_574 / len
    const ny = ((b[0] - a[0]) * 111_320 * Math.cos(lat)) / len
    const off = (rand() * 2 - 1) * JITTER_M
    const px = x + (nx * off) / (111_320 * Math.cos(lat))
    const py = y + (ny * off) / 110_574
    return [Math.round(px * 1e6) / 1e6, Math.round(py * 1e6) / 1e6]
  }
  return null
}

function neighbourhoodFor(borough, point) {
  let best = null
  let score = Infinity
  for (const p of pool.places) {
    if (p.borough !== borough) continue
    const w = p.place === 'neighbourhood' ? 1.25 : p.place === 'quarter' ? 1.1 : 1
    const d = metres(point, [p.lon, p.lat]) * w
    if (d < score) {
      score = d
      best = p.name
    }
  }
  return best ?? borough
}

const HIGH = /high street|high road|broadway|parade|market/i
const slots = []
const report = []
for (const b of BOROUGHS) {
  const streets = pool.boroughs[b.name]
  if (!streets?.length) throw new Error('No OSM streets for ' + b.name)
  const rand = mulberry32(SEED ^ hash(b.name))
  const cfg = plan(b.name)
  const mains = streets.filter((s) => s.main)
  const locals = streets.filter((s) => !s.main)
  // Busy streets: high streets and main roads, kept well apart.
  const busy = []
  for (const s of [...mains.filter((s) => HIGH.test(s.name)), ...mains, ...locals]) {
    if (busy.length >= cfg.busy) break
    if (busy.includes(s)) continue
    if (busy.every((o) => metres(o.centroid, s.centroid) > 1500) || s === streets[streets.length - 1]) busy.push(s)
  }
  const chosen = []
  let left = cfg.total
  for (const s of busy) {
    const n = Math.min(left, cfg.busySize[0] + Math.floor(rand() * (cfg.busySize[1] - cfg.busySize[0] + 1)))
    chosen.push({ street: s, n, busy: true })
    left -= n
  }
  // Long tail: spread across the borough, alternating side streets and main roads.
  const rest = streets.filter((s) => !busy.includes(s))
  let turn = 0
  while (left > 0 && rest.length) {
    const wantMain = turn++ % 3 === 2
    const options = rest.filter((s) => s.main === wantMain)
    const from = options.length ? options : rest
    const far = from
      .map((s) => ({ s, d: Math.min(...chosen.map((c) => metres(c.street.centroid, s.centroid))) }))
      .sort((x, y) => y.d - x.d)
    const pickFrom = far.slice(0, Math.max(1, Math.ceil(far.length / 3)))
    const s = pickFrom[Math.floor(rand() * pickFrom.length)].s
    rest.splice(rest.indexOf(s), 1)
    const n = Math.min(left, weighted(rand, [[1, 62], [2, 28], [3, 10]]))
    chosen.push({ street: s, n, busy: false })
    left -= n
  }
  for (const { street, n, busy: isBusy } of chosen) {
    const base = street.main ? MAIN_W : LOCAL_W
    const weights = Object.entries(base).map(([c, w]) => [c, w * (b.bias?.[c] ?? 1)])
    // A busy street has a recognisable lead issue.
    const lead = isBusy ? weighted(rand, weights) : null
    const anchor = isBusy ? sampleOnStreet(rand, street, null) : null
    let made = 0
    for (let guard = 0; made < n && guard < n * 20; guard++) {
      const point = sampleOnStreet(rand, street, anchor)
      if (!point || boroughAt(point[0], point[1]) !== b.name) continue
      const category = lead && rand() < 0.4 ? lead : weighted(rand, weights)
      slots.push([b.name, neighbourhoodFor(b.name, point), street.name, point[1], point[0], category, street.main ? 'main' : 'local'])
      made++
    }
    if (made < n) throw new Error(`Could not place ${n} on ${street.name}, ${b.name}`)
  }
  report.push(`${b.name}: ${chosen.length} streets, busy ${chosen.filter((c) => c.busy).map((c) => `${c.street.name} (${c.n})`).join(', ')}`)
}

const header = `/**
 * GENERATED by scripts/seed-streets.mjs. Do not edit by hand.
 *
 * Where each simulated issue sits: borough, neighbourhood, a real street and a
 * point on that street, plus a plausible category for the road type.
 * Street geometry and place names (c) OpenStreetMap contributors, ODbL 1.0
 * (${pool.source}). The issues themselves are simulated.
 */
import type { IssueCategory } from '@/types/issue'

export type StreetSlot = readonly [
  borough: string,
  neighbourhood: string,
  street: string,
  latitude: number,
  longitude: number,
  category: IssueCategory,
  road: 'main' | 'local',
]

export const OSM_ATTRIBUTION = 'Street geometry © OpenStreetMap contributors (ODbL)'

export const STREET_SLOTS: readonly StreetSlot[] = [
`
const body = slots.map((s) => `  ${JSON.stringify(s)},`).join('\n')
writeFileSync(resolve(root, 'src/data/streetSeed.ts'), `${header}${body}\n]\n`)
console.log(report.join('\n'))
console.log(`wrote ${slots.length} slots`)
