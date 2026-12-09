import { useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { PlaceExpert } from '@/components/PlaceExpert'
import { TimeWindowControl } from '@/components/TimeWindowControl'
import { Button } from '@/components/ui/button'
import { WardsPlaceSection, type WardsPlaceState } from '@/components/wards/WardsPlacePanel'
import { cn } from '@/lib/utils'
import type { PlaceCue, PlaceUnderstanding, TimeWindowId } from '@/types/place'

export function PlaceReportCard({
  understanding,
  pending,
  sheet = false,
  className,
  onCollapse,
  onCue,
  windowId,
  onWindowChange,
  onToast,
  wards,
}: {
  understanding: PlaceUnderstanding | null
  pending: boolean
  sheet?: boolean
  className?: string
  onCollapse: () => void
  onCue?: (cue: PlaceCue) => void
  windowId: TimeWindowId
  onWindowChange: (id: TimeWindowId) => void
  /** Short messages, for the experts' simulated actions. */
  onToast?: (message: string) => void
  /** Locked A7 Wards tab. When omitted, the card is Overview-only (should not happen in the main explorer). */
  wards?: WardsPlaceState
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const overview = pending || !understanding ? (
    <p className="font-serif text-[15px] leading-snug text-ink/85 italic">
      The place report appears as the map settles.
    </p>
  ) : (
    <PlaceExpert understanding={understanding} onCue={onCue} onToast={onToast} night={Boolean(wards?.night)} active={!wards || wards.tab === 'overview'} />
  )
  const time = <TimeWindowControl className="mt-3 px-4" value={windowId} onChange={onWindowChange} />

  // Street report (an open issue) always wins. A selected ward is the place on
  // both Overview and Wards, so the expert can be asked about that ward.
  const streetOpen = understanding?.place.kind === 'street'
  const selectedWard = !streetOpen ? wards?.ward ?? null : null
  const councilName =
    !streetOpen && !selectedWard && wards?.council && (wards.tab === 'wards' || understanding?.place.origin === 'borough')
      ? wards.council
      : null
  const eyebrow = streetOpen ? 'Street report' : selectedWard ? 'Ward report' : 'Place report'
  const title = streetOpen
    ? (understanding?.place.address ?? understanding?.place.name ?? 'London')
    : selectedWard
      ? selectedWard.name
      : councilName
        ? councilName
        : (understanding?.place.address ?? understanding?.place.name ?? 'London')
  const hierarchy = streetOpen
    ? (understanding?.hierarchy ?? 'London · United Kingdom')
    : selectedWard
      ? `Ward · ${selectedWard.borough} · London · United Kingdom`
      : councilName
        ? `${councilName} · London · United Kingdom`
        : (understanding?.hierarchy ?? 'London · United Kingdom')

  return (
    <section
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-[10px] border border-glass bg-paper/92 text-ink shadow-panel backdrop-blur-xl',
        sheet && 'max-h-[72dvh]',
        className,
      )}
      aria-label={eyebrow}
      data-wards-panel
    >
      {sheet && <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-ink/15" />}
      <header className="flex items-start gap-3 px-4 pt-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase" data-place-eyebrow>
            {eyebrow}
          </p>
          <h2 className="mt-1 font-serif text-[1.45rem] leading-[1.12] tracking-tight text-balance" data-place-title>
            {title}
          </h2>
          <p className="mt-1 text-sm leading-snug text-mist" data-place-hierarchy>
            {hierarchy}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onCollapse} aria-label="Collapse place report">
          <ChevronDown className={cn('size-4', !sheet && 'md:-rotate-90')} />
        </Button>
      </header>
      {wards ? (
        <WardsPlaceSection
          state={wards}
          scrollerRef={scrollerRef}
          overview={overview}
          time={time}
          overviewResetKey={`${wards.ward?.code ?? ''}|${understanding?.place.id ?? ''}|${understanding?.place.kind ?? ''}`}
        />
      ) : (
        <>
          {time}
          <div ref={scrollerRef} className="panel-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-4">
            {overview}
          </div>
        </>
      )}
    </section>
  )
}
