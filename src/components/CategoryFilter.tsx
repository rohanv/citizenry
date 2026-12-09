import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { CATEGORY_LIST } from '@/data/categories'
import { CategoryIcon, legendIconFitStyle } from '@/components/CategoryIcon'
import { LegendIconScene } from '@/components/legend/LegendIconScene'
import { DELIGHT_CLIPS, DELIGHT_CLIP_SRCS, clipBlob, delightClip } from '@/components/legend/delightClips'
import { SCENE_MS } from '@/components/legend/scenes'
import { cn } from '@/lib/utils'
import type { IssueCategory } from '@/types/issue'

const CHIP =
  'flex w-[84px] shrink-0 flex-col items-center gap-1.5 rounded-2xl px-1.5 py-2.5 text-[11px] font-medium transition-[background-color,opacity,color] duration-150'
const DISC = 'grid size-16 place-items-center overflow-visible transition-[background-color] duration-150'

/** Layered sprites the click scenes use; warmed up so the first click is instant. */
const SCENE_SPRITES = [
  'bench_frame', 'bench_seat', 'drainage_drop', 'drainage_puddle', 'fly_bag', 'fly_trash',
  'graffiti_can', 'graffiti_mist', 'noise_horn', 'noise_waves', 'overgrowth_crown',
  'pavement_piece', 'pothole_base', 'pothole_cone',
].map((name) => `/icons/anim/${name}.png`)

const PULSE_MS = 360

export function CategoryFilter({
  focus,
  counts,
  onToggle,
  onShowAll,
  header,
  embedded = false,
  className,
}: {
  focus: readonly IssueCategory[] | 'all'
  counts: Record<IssueCategory, number>
  onToggle: (category: IssueCategory) => void
  onShowAll: () => void
  /** Optional toolbar rendered above the chips inside the same card. */
  header?: ReactNode
  /** Skip outer glass chrome when a parent card already provides it. */
  embedded?: boolean
  className?: string
}) {
  void counts
  const focused = focus === 'all' ? null : focus
  const allActive = focus === 'all'
  const [delight, setDelight] = useState<{ id: IssueCategory; key: number; reduced: boolean } | null>(null)
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    for (const src of SCENE_SPRITES) {
      const img = new Image()
      img.src = src
    }
    for (const clip of Object.values(DELIGHT_CLIPS)) {
      if (clip?.hold) void clipBlob(clip.src).catch(() => {})
    }
    for (const src of DELIGHT_CLIP_SRCS) {
      if (/\.webp(\?|$)/i.test(src)) {
        const img = new Image()
        img.src = src
      } else {
        const v = document.createElement('video')
        v.preload = 'auto'
        v.muted = true
        v.src = src
      }
    }
    return () => {
      if (clearTimer.current) clearTimeout(clearTimer.current)
    }
  }, [])

  const playDelight = useCallback((id: IssueCategory) => {
    const reduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (clearTimer.current) clearTimeout(clearTimer.current)
    setDelight((prev) => ({ id, key: (prev?.key ?? 0) + 1, reduced }))
    // Hold clips end themselves (timed from load) via finishDelight; this is a fallback.
    const hold = !reduced && delightClip(id)?.hold
    clearTimer.current = setTimeout(() => {
      setDelight((prev) => (prev?.id === id ? null : prev))
      clearTimer.current = null
    }, (reduced ? PULSE_MS : (delightClip(id)?.ms ?? SCENE_MS[id])) + (hold ? 2500 : 40))
  }, [])

  const finishDelight = useCallback((id: IssueCategory, key: number) => {
    setDelight((prev) => (prev && prev.id === id && prev.key === key ? null : prev))
  }, [])

  const stopDelight = useCallback((id: IssueCategory) => {
    setDelight((prev) => (prev?.id === id ? null : prev))
  }, [])

  // Horizontal overflow cues: fade + arrow on whichever side has more to see.
  const railRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  const [thumb, setThumb] = useState({ size: 1, offset: 0 })
  const [explored, setExplored] = useState(false)
  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    let peeking = false
    const update = () => {
      const max = rail.scrollWidth - rail.clientWidth
      const left = rail.scrollLeft > 4
      const right = rail.scrollLeft < max - 4
      // Bail out when nothing changed, so a resize callback never re-renders for nothing.
      setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
      const size = rail.scrollWidth > 0 ? Math.round((rail.clientWidth / rail.scrollWidth) * 1000) / 1000 : 1
      const offset = max > 0 ? Math.round((rail.scrollLeft / max) * (1 - size) * 1000) / 1000 : 0
      setThumb((prev) => (prev.size === size && prev.offset === offset ? prev : { size, offset }))
      if (rail.scrollLeft > 4 && !peeking) setExplored(true)
    }
    update()
    rail.addEventListener('scroll', update, { passive: true })
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    })
    observer.observe(rail)
    // A one-time gentle peek so new users see the strip move.
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const peek = reduced
      ? null
      : setTimeout(() => {
          if (rail.scrollLeft > 4 || rail.scrollWidth <= rail.clientWidth + 4) return
          peeking = true
          rail.scrollTo({ left: 56, behavior: 'smooth' })
          setTimeout(() => rail.scrollTo({ left: 0, behavior: 'smooth' }), 650)
          setTimeout(() => {
            peeking = false
          }, 1500)
        }, 1400)
    return () => {
      rail.removeEventListener('scroll', update)
      observer.disconnect()
      cancelAnimationFrame(frame)
      if (peek) clearTimeout(peek)
    }
  }, [])
  const nudge = (dir: 1 | -1) => {
    const rail = railRef.current
    if (!rail) return
    rail.scrollBy({ left: dir * Math.round(rail.clientWidth * 0.7), behavior: 'smooth' })
  }

  const chips = (
    <div className="relative">
      <div
        ref={railRef}
        className="no-scrollbar flex gap-1 overflow-x-auto scroll-smooth"
        role="toolbar"
        aria-label="Filter reports by category"
      >
        <button
          type="button"
          aria-pressed={allActive}
          onClick={onShowAll}
          className={cn(
            CHIP,
            'rounded-[6px]',
            allActive ? 'bg-ink text-paper' : 'text-ink hover:bg-elevated',
          )}
        >
          <span
            className={cn(
              DISC,
              'text-[15px] font-semibold tracking-tight',
              allActive ? 'text-paper' : 'text-ink',
            )}
          >
            All
          </span>
          <span className={allActive ? 'text-paper/80' : 'text-mist'}>Map</span>
        </button>
        {CATEGORY_LIST.map((category) => {
          const active = focused?.includes(category.id) ?? false
          const dimmed = focused !== null && !active
          const isDelight = delight?.id === category.id
          const holdClip = delightClip(category.id)?.hold === true
          const chipStyle = active
            ? ({
                backgroundColor: `color-mix(in srgb, ${category.color} 16%, var(--color-chip-mix))`,
              } as CSSProperties)
            : undefined
          const discStyle: CSSProperties | undefined = undefined
          return (
            <button
              key={category.id}
              type="button"
              aria-pressed={allActive || active}
              onClick={() => {
                onToggle(category.id)
                // Hold clips rest on their last frame: deselecting just stays there.
                if (holdClip && active) stopDelight(category.id)
                else playDelight(category.id)
              }}
              style={chipStyle}
              className={cn(
                CHIP,
                'group/chip relative text-ink',
                isDelight && 'z-10',
                !active && 'hover:bg-elevated',
                dimmed && 'opacity-45 hover:opacity-80',
              )}
            >
              <span className={DISC} style={discStyle}>
                <span
                  key={isDelight ? `delight-${delight.key}` : 'idle'}
                  className={cn(
                    'legend-icon',
                    isDelight && !delight.reduced && (holdClip ? 'is-hold' : 'is-animating'),
                    isDelight && delight.reduced && 'legend-icon--pulse',
                  )}
                >
                  <span className="legend-icon-fit" style={legendIconFitStyle(category.id)}>
                    {isDelight && !delight.reduced ? (
                      <LegendIconScene
                        category={category.id}
                        onDone={() => finishDelight(category.id, delight.key)}
                      />
                    ) : (
                      <CategoryIcon category={category.id} className="size-[62px]" />
                    )}
                  </span>
                </span>
              </span>
              <span
                className={cn('max-w-full truncate px-0.5', active && 'font-semibold')}
                style={
                  active
                    ? { color: `color-mix(in srgb, ${category.color} 70%, var(--color-ink))` }
                    : undefined
                }
              >
                {category.label}
              </span>
            </button>
          )
        })}
      </div>
      <EdgeFade side="left" visible={edges.left} />
      <EdgeFade side="right" visible={edges.right} />
    </div>
  )
  const chipsWithBar = (
    <>
      {chips}
      <ScrollLine
        railRef={railRef}
        size={thumb.size}
        offset={thumb.offset}
        hint={!explored}
        onPage={nudge}
      />
    </>
  )

  if (embedded) {
    return <div className={className}>{chipsWithBar}</div>
  }

  return (
    <div
      className={cn(
        'rounded-[6px] border border-glass bg-paper/92 p-2 shadow-panel backdrop-blur-xl',
        className,
      )}
    >
      {header ? (
        <>
          <div className="px-0.5 pb-2">{header}</div>
          <div className="mb-2 border-t border-ink/8" />
          {chipsWithBar}
        </>
      ) : (
        chipsWithBar
      )}
    </div>
  )
}

/** Soft fade over cut-off icons on whichever side has more to see. */
function EdgeFade({ side, visible }: { side: 'left' | 'right'; visible: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-y-0 z-20 w-12 from-paper via-paper/70 to-transparent transition-opacity duration-300',
        side === 'right' ? 'right-0 bg-gradient-to-l' : 'left-0 bg-gradient-to-r',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    />
  )
}

/**
 * A hairline scroll indicator under the icons. The thumb shows how much of the
 * strip is visible and where; drag it to scroll, or click the line to page.
 */
function ScrollLine({
  railRef,
  size,
  offset,
  hint,
  onPage,
}: {
  railRef: RefObject<HTMLDivElement | null>
  size: number
  offset: number
  hint: boolean
  onPage: (dir: 1 | -1) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; left: number } | null>(null)
  if (size >= 0.995) return null

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current
    const rail = railRef.current
    if (!track || !rail) return
    const rect = track.getBoundingClientRect()
    const ratio = (event.clientX - rect.left) / rect.width
    if (ratio < offset || ratio > offset + size) {
      onPage(ratio < offset ? -1 : 1)
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, left: rail.scrollLeft }
    rail.style.scrollBehavior = 'auto'
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current
    const rail = railRef.current
    if (!drag.current || !track || !rail) return
    const perPx = rail.scrollWidth / track.getBoundingClientRect().width
    rail.scrollLeft = drag.current.left + (event.clientX - drag.current.x) * perPx
  }
  const endDrag = () => {
    drag.current = null
    if (railRef.current) railRef.current.style.scrollBehavior = ''
  }

  return (
    <div
      ref={trackRef}
      role="presentation"
      className="group/line relative mx-auto mt-1.5 flex h-3 w-[min(14rem,40%)] cursor-pointer touch-none items-center"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <span className="absolute inset-x-0 h-[2px] rounded-[2px] bg-ink/8 transition-[height] duration-200 group-hover/line:h-[4px]" />
      <span
        className={cn(
          'absolute h-[2px] rounded-[2px] bg-ink/35 transition-[height,background-color] duration-200 group-hover/line:h-[4px] group-hover/line:bg-ink/55',
          hint && 'legend-line-hint',
        )}
        style={{ width: `${size * 100}%`, left: `${offset * 100}%` }}
      />
    </div>
  )
}
