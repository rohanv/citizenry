import { BOROUGHS, type BoroughSeed } from '@/data/boroughs'
import { BROAD_GREEN_SLOTS } from '@/data/broadGreenSeed'
import { STREET_SLOTS, type StreetSlot } from '@/data/streetSeed'
import { ASSESSMENTS, STORIES } from '@/data/stories'
import { startOfMonth } from '@/lib/time'
import type { Issue, IssueCategory, IssueSeverity, IssueStatus } from '@/types/issue'

const DAY = 86_400_000
const HOUR = 3_600_000

const PHOTO_POOLS: Partial<Record<IssueCategory, readonly string[]>> = {
  potholes: ['/photos/pothole-1.jpg', '/photos/pothole-2.jpg'],
  fly_tipping: ['/photos/fly-tipping-1.jpg', '/photos/fly-tipping-2.jpg'],
  graffiti: ['/photos/graffiti-cabinet-1.jpg', '/photos/graffiti-cabinet-2.jpg'],
  broken_street_furniture: ['/photos/furniture-1.jpg'],
}

/** Attach evidence photos for a subset of photo-capable categories. */
function photosFor(rand: () => number, category: IssueCategory): readonly string[] | undefined {
  const pool = PHOTO_POOLS[category]
  if (!pool) return undefined
  // ~72% of photo-capable reports include evidence
  if (rand() > 0.72) return undefined
  if (pool.length === 1) return pool
  const count = rand() < 0.35 ? 1 : rand() < 0.75 ? 2 : Math.min(3, pool.length)
  return pool.slice(0, count)
}

function mulberry32(seed: number): () => number {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)]!
}

function weighted<T>(rand: () => number, items: readonly { value: T; weight: number }[]): T {
  let total = 0
  for (const item of items) total += item.weight
  let roll = rand() * total
  for (const item of items) {
    roll -= item.weight
    if (roll <= 0) return item.value
  }
  return items[items.length - 1]!.value
}

function fill(template: string, street: string): string {
  return template.replaceAll('{street}', street)
}

function insideLondon(lat: number, lng: number): boolean {
  return lat > 51.28 && lat < 51.7 && lng > -0.52 && lng < 0.34
}

function severityFor(
  unit: number,
  category: IssueCategory,
  confirmations: number,
): IssueSeverity {
  if (category === 'potholes' && unit > 0.55) return 'high'
  if (category === 'flooding_drainage' && unit > 0.62) return 'high'
  if (category === 'graffiti' && unit > 0.35) return 'low'
  if (confirmations >= 22) return 'high'
  if (confirmations <= 3 && unit < 0.55) return 'low'
  if (unit > 0.8) return 'high'
  if (unit < 0.18) return 'low'
  return 'medium'
}

function confirmationsFor(unit: number, category: IssueCategory): number {
  const skewed = Math.floor(unit ** 1.65 * 34) + 1
  const boost =
    category === 'fly_tipping' || category === 'potholes' || category === 'noise_antisocial'
      ? 3
      : 0
  return Math.min(42, skewed + boost)
}

function authorityFor(unit: number, borough: BoroughSeed, category: IssueCategory): string {
  if (category === 'flooding_drainage' && unit < 0.42) return 'Thames Water'
  if ((category === 'potholes' || category === 'broken_street_lights') && unit < 0.16) {
    return 'Transport for London'
  }
  return borough.authority
}

function reportedAt(status: IssueStatus, ageUnit: number, hourUnit: number, now: number): string {
  if (status === 'resolved') {
    const monthStart = startOfMonth(now)
    const stamp = Math.min(
      monthStart + ageUnit * Math.max(HOUR, now - monthStart),
      now - 30 * 60_000,
    )
    return new Date(Math.max(stamp, monthStart)).toISOString()
  }

  const windows: Record<Exclude<IssueStatus, 'resolved'>, { min: number; span: number }> = {
    reported: { min: 0, span: 5 },
    acknowledged: { min: 2, span: 16 },
    in_progress: { min: 6, span: 40 },
    scheduled: { min: 4, span: 22 },
  }
  const window = windows[status]
  const ageDays = window.min + ageUnit * window.span
  const hours = Math.floor(hourUnit * 18)
  return new Date(now - ageDays * DAY - hours * HOUR).toISOString()
}

function makeIssue(rand: () => number, slot: StreetSlot, borough: BoroughSeed, sequence: number, now: number): Issue {
  const [, neighbourhood, street, latitude, longitude, category] = slot
  const story = pick(rand, STORIES[category])
  const status = weighted<IssueStatus>(rand, [
    { value: 'reported', weight: 26 },
    { value: 'acknowledged', weight: 22 },
    { value: 'in_progress', weight: 24 },
    { value: 'scheduled', weight: 14 },
    { value: 'resolved', weight: 14 },
  ])
  const ageUnit = rand()
  const hourUnit = rand()
  const residentsConfirming = confirmationsFor(rand(), category)
  const severity = severityFor(rand(), category, residentsConfirming)
  const aiAssessment = pick(rand, ASSESSMENTS[category])
  const authority = authorityFor(rand(), borough, category)

  const photos = photosFor(rand, category)

  return {
    id: `cg-${String(sequence).padStart(4, '0')}`,
    category,
    latitude,
    longitude,
    title: fill(story.title, street),
    description: story.description,
    severity,
    dateReported: reportedAt(status, ageUnit, hourUnit, now),
    residentsConfirming,
    status,
    authority,
    neighbourhood,
    borough: borough.name,
    street,
    aiAssessment,
    ...(photos ? { photos } : {}),
  }
}

function assertCatalog(issues: readonly Issue[]): void {
  if (issues.length !== CATALOG_SLOTS.length) {
    throw new Error(`Expected ${CATALOG_SLOTS.length} civic reports, received ${issues.length}.`)
  }
  const ids = new Set<string>()
  const categories = new Set<IssueCategory>()
  for (const issue of issues) {
    if (ids.has(issue.id)) throw new Error(`Duplicate id ${issue.id}`)
    ids.add(issue.id)
    categories.add(issue.category)
    if (!Number.isFinite(issue.latitude) || !Number.isFinite(issue.longitude)) {
      throw new Error(`Bad coordinate on ${issue.id}`)
    }
    if (!insideLondon(issue.latitude, issue.longitude)) {
      throw new Error(`${issue.id} fell outside Greater London`)
    }
  }
  if (categories.size !== 10) {
    throw new Error('Every category should appear at least once.')
  }
}

/**
 * Deterministic Greater London catalogue on real streets.
 * Locations and categories come from CATALOG_SLOTS (OSM streets in STREET_SLOTS,
 * plus a small Broad Green appendix). Status, dates and copy depend only on `seed`.
 * Ages are measured from `now`, so "reported 2 days ago" stays honest
 * without reshuffling the map.
 */
/** Generated London streets plus the Broad Green appendix. Existing STREET_SLOTS keep their ids. */
export const CATALOG_SLOTS: readonly StreetSlot[] = [...STREET_SLOTS, ...BROAD_GREEN_SLOTS]

export function createIssues(seed = 20261105, now = Date.now()): Issue[] {
  const byName = new Map(BOROUGHS.map((borough) => [borough.name, borough]))
  const rand = mulberry32(seed)
  const issues: Issue[] = []
  CATALOG_SLOTS.forEach((slot, index) => {
    const borough = byName.get(slot[0])
    if (!borough) throw new Error(`Unknown borough ${slot[0]}`)
    issues.push(makeIssue(rand, slot, borough, index + 1, now))
  })
  assertCatalog(issues)
  return issues
}
