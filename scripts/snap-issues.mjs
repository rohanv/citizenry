#!/usr/bin/env node
/**
 * SUPERSEDED (Nov 2026): issues are now placed on real OSM streets by
 * scripts/seed-streets.mjs, so re-snapping to the nearest Mapbox road would
 * break the street names. public/data/snapped.json is intentionally {}.
 * Run with --force only if you really mean to override that.
 *
 * One-off / refresh: snap generated issue coordinates to the nearest road
 * via Mapbox Map Matching (+ Tilequery fallback). Writes public/data/snapped.json.
 *
 * Usage: node scripts/snap-issues.mjs
 * Reads VITE_MAPBOX_ACCESS_TOKEN from .env
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'

if (!process.argv.includes('--force')) {
  console.error('snap-issues is superseded by scripts/seed-streets.mjs (see header).')
  process.exit(1)
}
const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const env = readFileSync(resolve(root, '.env'), 'utf8')
const token = (env.match(/VITE_MAPBOX_ACCESS_TOKEN=(.+)/) || [])[1]?.trim()
if (!token) {
  console.error('Missing VITE_MAPBOX_ACCESS_TOKEN in .env')
  process.exit(1)
}

// Bundle generateIssues with esbuild so we can import from node
const tmp = '/tmp/cg-gen-issues.mjs'
const build = spawnSync(
  'npx',
  ['--yes', 'esbuild', 'src/data/generateIssues.ts', '--bundle', '--platform=node', '--format=esm', `--outfile=${tmp}`, `--alias:@=${root}/src`],
  { cwd: root, encoding: 'utf8' },
)
if (build.status !== 0) {
  console.error(build.stderr || build.stdout)
  process.exit(build.status ?? 1)
}

const { createIssues } = await import(tmp)
const issues = createIssues(20261105)
console.log(`Snapping ${issues.length} issues…`)

async function matchOne(lon, lat) {
  const eps = 0.00005
  const path = `${lon},${lat};${lon + eps},${lat}`
  const url = `https://api.mapbox.com/matching/v5/mapbox/driving/${path}?geometries=geojson&overview=full&radiuses=80;80&access_token=${token}`
  const res = await fetch(url)
  const data = await res.json()
  if (data.code === 'Ok') {
    for (const tp of data.tracepoints || []) {
      if (tp?.location) {
        return { longitude: +tp.location[0].toFixed(6), latitude: +tp.location[1].toFixed(6) }
      }
    }
  }
  const turl = `https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/tilequery/${lon},${lat}.json?layers=road&radius=120&limit=1&geometry=point&access_token=${token}`
  const tres = await fetch(turl)
  const tdata = await tres.json()
  const feat = tdata.features?.[0]
  if (feat?.geometry?.type === 'Point') {
    return {
      longitude: +feat.geometry.coordinates[0].toFixed(6),
      latitude: +feat.geometry.coordinates[1].toFixed(6),
    }
  }
  return null
}

const out = {}
let ok = 0
for (let i = 0; i < issues.length; i += 1) {
  const issue = issues[i]
  try {
    const snapped = await matchOne(issue.longitude, issue.latitude)
    if (snapped) {
      out[issue.id] = snapped
      ok += 1
    }
  } catch (err) {
    console.warn(issue.id, err.message || err)
  }
  if ((i + 1) % 25 === 0) console.log(`${i + 1}/${issues.length} snapped=${ok}`)
  await new Promise((r) => setTimeout(r, 80))
}

const dest = resolve(root, 'public/data/snapped.json')
mkdirSync(dirname(dest), { recursive: true })
writeFileSync(dest, JSON.stringify(out))
console.log(`Wrote ${ok}/${issues.length} → ${dest}`)
