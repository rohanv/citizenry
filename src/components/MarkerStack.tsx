import { useEffect, useRef, type CSSProperties } from 'react'
import { Marker } from 'react-map-gl/mapbox'
import { CATEGORIES } from '@/data/categories'
import { IssueMarkerButton, type IssueMarkerLook } from '@/components/IssueMarker'
import type { FanLayout } from '@/lib/map/overlap'
import type { Issue } from '@/types/issue'

type LookFor = (issue: Issue) => Omit<IssueMarkerLook, 'issue'>

/**
 * Several reports whose discs would cover each other on screen. Draws the top
 * report with a count badge and up to two offset rims behind it. Activating it
 * fans the group out.
 */
export function StackMarker({
  stackKey,
  top,
  members,
  zIndex,
  lookFor,
  onOpen,
}: {
  stackKey: string
  top: Issue
  members: readonly Issue[]
  zIndex: number
  lookFor: LookFor
  onOpen: () => void
}) {
  // Deepest rim first so the nearer rim paints over it.
  const others = members.filter((m) => m.id !== top.id).slice(0, 2).reverse()
  const count = members.length
  const label = CATEGORIES[top.category].label
  const look = lookFor(top)
  const names = members.map((m) => CATEGORIES[m.category].label).join(', ')

  return (
    <Marker longitude={top.longitude} latitude={top.latitude} anchor="center" style={{ zIndex }}>
      <IssueMarkerButton
        issue={top}
        {...look}
        className="is-stacked"
        dataAttrs={{ 'data-stack-key': stackKey }}
        ariaLabel={`${count} reports here: ${names}.${look.selected ? ` ${label} selected.` : ''} Show all ${count}.`}
        tip={`${count} reports here · tap to see all`}
        onActivate={onOpen}
      >
        {others.map((m, i) => (
          <span
            key={`rim-${m.id}`}
            aria-hidden="true"
            className="stack-rim"
            style={{ '--rim': CATEGORIES[m.category].ring, '--depth': others.length - i } as CSSProperties}
          />
        ))}
        <span className="stack-badge" aria-hidden="true">
          {count}
        </span>
      </IssueMarkerButton>
    </Marker>
  )
}

export interface FanMember {
  issue: Issue
  /** True position relative to the fan centre, in px. */
  tx: number
  ty: number
}

/** The opened stack: members on an arc or ring with leader lines to their true positions. */
export function FanOverlay({
  longitude,
  latitude,
  members,
  layout,
  lookFor,
  onPick,
  onClose,
}: {
  longitude: number
  latitude: number
  members: readonly FanMember[]
  layout: FanLayout
  lookFor: LookFor
  onPick: (id: string) => void
  onClose: (restoreFocus: boolean) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const firstRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    firstRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    // Native listener so arrow keys cycle fanned items instead of panning the map.
    const onKey = (event: KeyboardEvent) => {
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
      if (!keys.includes(event.key)) return
      const buttons = [...root.querySelectorAll<HTMLButtonElement>('button[data-fan-item]')]
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
      if (at < 0 || buttons.length === 0) return
      event.preventDefault()
      event.stopPropagation()
      const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1
      buttons[(at + step + buttons.length) % buttons.length]?.focus({ preventScroll: true })
    }
    root.addEventListener('keydown', onKey)
    return () => root.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onCloseRef.current(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const extent = layout.radius + 48

  return (
    <Marker longitude={longitude} latitude={latitude} anchor="center" style={{ zIndex: 9000 }}>
      <div
        ref={rootRef}
        data-marker-fan
        className="marker-fan"
        role="group"
        aria-label={`${members.length} reports at this spot`}
      >
        <span
          aria-hidden="true"
          className="marker-fan__scrim"
          style={{ width: extent * 2, height: extent * 2, left: -extent, top: -extent }}
        />
        <svg
          aria-hidden="true"
          className="marker-fan__leaders"
          width={1}
          height={1}
          viewBox="0 0 1 1"
        >
          {members.map((m, i) => {
            const to = layout.offsets[i] ?? { x: 0, y: 0 }
            return (
              <line
                key={`leader-${m.issue.id}`}
                x1={m.tx}
                y1={m.ty}
                x2={to.x}
                y2={to.y}
                style={{ stroke: CATEGORIES[m.issue.category].ring }}
              />
            )
          })}
        </svg>
        {members.map((m) => (
          <span
            key={`dot-${m.issue.id}`}
            aria-hidden="true"
            className="marker-fan__dot"
            style={
              {
                '--tx': `${m.tx}px`,
                '--ty': `${m.ty}px`,
                '--dot': CATEGORIES[m.issue.category].ring,
              } as CSSProperties
            }
          />
        ))}
        {members.map((m, i) => {
          const to = layout.offsets[i] ?? { x: 0, y: 0 }
          return (
            <div
              key={`fan-${m.issue.id}`}
              className="marker-fan__item"
              style={
                {
                  '--tx': `${m.tx}px`,
                  '--ty': `${m.ty}px`,
                  '--fx': `${to.x}px`,
                  '--fy': `${to.y}px`,
                  '--i': i,
                } as CSSProperties
              }
            >
              <IssueMarkerButton
                issue={m.issue}
                {...lookFor(m.issue)}
                buttonRef={i === 0 ? firstRef : undefined}
                dataAttrs={{ 'data-fan-item': m.issue.id }}
                onActivate={() => onPick(m.issue.id)}
              />
            </div>
          )
        })}
      </div>
    </Marker>
  )
}
