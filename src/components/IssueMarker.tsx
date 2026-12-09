import type { CSSProperties, ReactNode, Ref } from 'react'
import { Marker } from 'react-map-gl/mapbox'
import { CATEGORIES } from '@/data/categories'
import { CategoryIcon } from '@/components/CategoryIcon'
import { type LivingCue } from '@/lib/livingMap'
import { delayFromId } from '@/lib/motion'
import { cn } from '@/lib/utils'
import type { Issue } from '@/types/issue'

export interface IssueMarkerLook {
  issue: Issue
  selected: boolean
  cue?: LivingCue
  spoken?: boolean
  related?: boolean
  /** Quieter pin for the older half of the selected time window. */
  older?: boolean
}

/** The marker disc itself, without the map anchor. Used for single, stacked and fanned markers. */
export function IssueMarkerButton({
  issue,
  selected,
  cue = 'settled',
  spoken = false,
  related = false,
  older = false,
  onActivate,
  className,
  ariaLabel,
  tip,
  buttonRef,
  dataAttrs,
  children,
}: IssueMarkerLook & {
  onActivate: () => void
  className?: string
  ariaLabel?: string
  tip?: string
  buttonRef?: Ref<HTMLButtonElement>
  dataAttrs?: Record<`data-${string}`, string>
  children?: ReactNode
}) {
  const meta = CATEGORIES[issue.category]
  const style = {
    '--accent': meta.ring,
    '--glyph': meta.glyph,
    '--delay': delayFromId(issue.id),
  } as CSSProperties

  return (
    <button
      ref={buttonRef}
      type="button"
      data-marker="issue"
      {...dataAttrs}
      className={cn(
        'marker-hit',
        `sev-${issue.severity}`,
        selected && 'is-selected',
        cue === 'arriving' && 'is-arriving',
        cue === 'recent' && 'is-recent',
        cue === 'resolving' && !selected && 'is-resolving',
        spoken && 'is-spoken',
        related && 'is-related',
        older && !selected && 'is-older',
        className,
      )}
      style={style}
      aria-label={
        ariaLabel ?? `${issue.title}. ${meta.label} in ${issue.borough}. ${selected ? 'Selected.' : ''}`
      }
      aria-pressed={selected}
      onClick={(event) => {
        event.stopPropagation()
        onActivate()
      }}
    >
      <span className="pulse" />
      <span className="pulse b" />
      {children}
      <span className="core">
        <CategoryIcon category={issue.category} className="size-10" />
      </span>
      <span className="tip">{tip ?? issue.title}</span>
    </button>
  )
}

export function IssueMarker({
  onSelect,
  zIndex,
  ...look
}: IssueMarkerLook & {
  onSelect: (id: string) => void
  /** Screen-depth ordering; nearer (lower on screen) markers sit on top. */
  zIndex?: number
}) {
  return (
    <Marker
      longitude={look.issue.longitude}
      latitude={look.issue.latitude}
      anchor="center"
      style={{ zIndex: zIndex ?? (look.selected ? 5 : 1) }}
    >
      <IssueMarkerButton {...look} onActivate={() => onSelect(look.issue.id)} />
    </Marker>
  )
}
