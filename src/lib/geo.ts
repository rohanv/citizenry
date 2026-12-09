import type { BBox } from 'geojson'
import type { Issue } from '@/types/issue'

const EARTH_RADIUS_M = 6_371_000
const NEARBY_METERS = 350

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)))
}

export function issuesInBounds(issues: readonly Issue[], bounds: BBox | null): Issue[] {
  if (!bounds) return []
  const [west, south, east, north] = bounds
  return issues.filter(
    (issue) =>
      issue.longitude >= west &&
      issue.longitude <= east &&
      issue.latitude >= south &&
      issue.latitude <= north,
  )
}

export function similarNearby(
  issue: Issue,
  issues: readonly Issue[],
  meters = NEARBY_METERS,
): { count: number; nearest: Issue | null } {
  let count = 0
  let nearest: Issue | null = null
  let best = Number.POSITIVE_INFINITY

  for (const other of issues) {
    if (other.id === issue.id || other.category !== issue.category) continue
    const distance = haversineMeters(
      issue.latitude,
      issue.longitude,
      other.latitude,
      other.longitude,
    )
    if (distance > meters) continue
    count += 1
    if (distance < best) {
      best = distance
      nearest = other
    }
  }

  return { count, nearest }
}
