import type { Issue } from '@/types/issue'

type SnapEntry = { latitude: number; longitude: number }
type SnapMap = Record<string, SnapEntry>

let cache: SnapMap | null = null
let loading: Promise<SnapMap> | null = null

async function loadSnapped(): Promise<SnapMap> {
  if (cache) return cache
  if (loading) return loading
  loading = fetch('/data/snapped.json')
    .then(async (response) => {
      if (!response.ok) return {}
      return (await response.json()) as SnapMap
    })
    .catch(() => ({} as SnapMap))
    .then((data) => {
      cache = data
      return data
    })
  return loading
}

/** Apply road-snapped coordinates when a cache entry exists. Non-blocking fallback keeps originals. */
export function applySnappedCoords(issues: readonly Issue[], snapped: SnapMap): Issue[] {
  if (!snapped || Object.keys(snapped).length === 0) return [...issues]
  return issues.map((issue) => {
    const hit = snapped[issue.id]
    if (!hit) return issue
    if (!Number.isFinite(hit.latitude) || !Number.isFinite(hit.longitude)) return issue
    return { ...issue, latitude: hit.latitude, longitude: hit.longitude }
  })
}

export function loadSnappedCoords(): Promise<SnapMap> {
  return loadSnapped()
}
