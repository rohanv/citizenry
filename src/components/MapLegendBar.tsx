import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/mapbox'
import { CategoryFilter } from '@/components/CategoryFilter'
import { MapControlsPanel } from '@/components/MapControlsPanel'
import type { BasemapLight } from '@/data/london'
import { cn } from '@/lib/utils'
import type { IssueCategory } from '@/types/issue'

/** Unified desktop bottom card: labelled map controls above category chips. */
export function MapLegendBar({
  mapRef,
  lightPreset,
  onLightPreset,
  heatOn,
  onHeatOn,
  onToast,
  focus,
  counts,
  onToggle,
  onShowAll,
  className,
}: {
  mapRef: RefObject<MapRef | null>
  lightPreset: BasemapLight
  onLightPreset: (next: BasemapLight) => void
  heatOn: boolean
  onHeatOn: (next: boolean) => void
  onToast: (message: string) => void
  focus: readonly IssueCategory[] | 'all'
  counts: Record<IssueCategory, number>
  onToggle: (category: IssueCategory) => void
  onShowAll: () => void
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-[6px] border border-glass bg-paper/92 p-2 shadow-panel backdrop-blur-xl',
        className,
      )}
    >
      <div className="px-0.5 pb-2">
        <MapControlsPanel
          layout="bar"
          mapRef={mapRef}
          lightPreset={lightPreset}
          onLightPreset={onLightPreset}
          heatOn={heatOn}
          onHeatOn={onHeatOn}
          onToast={onToast}
        />
      </div>
      <div className="mb-2 border-t border-ink/8" />
      <CategoryFilter
        embedded
        focus={focus}
        counts={counts}
        onToggle={onToggle}
        onShowAll={onShowAll}
      />
    </div>
  )
}
