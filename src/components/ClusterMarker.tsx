import { Marker } from 'react-map-gl/mapbox'
import { CATEGORIES } from '@/data/categories'
import type { IssueCategory } from '@/types/issue'

function toneFor(counts: Record<string, number> | undefined, total: number): {
  ring: string
  detail: string
} {
  if (!counts || total <= 0) {
    return { ring: 'rgb(255 255 255 / 0.72)', detail: 'mixed reports' }
  }
  let topId = ''
  let topCount = 0
  for (const [id, count] of Object.entries(counts)) {
    if (count > topCount) {
      topId = id
      topCount = count
    }
  }
  if (topId && topCount / total >= 0.55 && topId in CATEGORIES) {
    const meta = CATEGORIES[topId as IssueCategory]
    return { ring: meta.ring, detail: `mostly ${meta.label.toLowerCase()}` }
  }
  return { ring: 'rgb(255 255 255 / 0.72)', detail: 'mixed reports' }
}

export function ClusterMarker({
  longitude,
  latitude,
  count,
  counts,
  emphasis,
  onZoom,
}: {
  longitude: number
  latitude: number
  count: number
  counts?: Record<string, number>
  /** A spoken or neighbouring observation is inside this cluster. */
  emphasis?: 'spoken' | 'related'
  onZoom: () => void
}) {
  const tone = toneFor(counts, count)
  const size = Math.round(Math.min(44, 30 + Math.log2(Math.max(count, 2)) * 5))
  const boxShadow =
    emphasis === 'spoken'
      ? '0 0 0 2.5px var(--color-sea), 0 0 0 8px color-mix(in srgb, var(--color-sea) 38%, transparent), 0 8px 16px rgb(0 0 0 / 0.45)'
      : emphasis === 'related'
        ? '0 0 0 2px color-mix(in srgb, var(--color-sea) 70%, white), 0 8px 16px rgb(0 0 0 / 0.45)'
        : `0 0 0 1.5px ${tone.ring}, 0 8px 16px rgb(0 0 0 / 0.45)`

  return (
    <Marker longitude={longitude} latitude={latitude} anchor="center" style={{ zIndex: emphasis ? 4 : 2 }}>
      <button
        type="button"
        data-marker="cluster"
        data-emphasis={emphasis ?? 'none'}
        className="cluster-hit"
        style={{
          width: size,
          height: size,
          boxShadow,
          fontSize: count >= 100 ? 12 : 14,
        }}
        aria-label={`${count} reports, ${tone.detail}. Zoom in.`}
        onClick={(event) => {
          event.stopPropagation()
          onZoom()
        }}
      >
        {count}
      </button>
    </Marker>
  )
}
