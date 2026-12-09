import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import MapCanvas, { Marker } from 'react-map-gl/mapbox'
import 'mapbox-gl/dist/mapbox-gl.css'
import { ChevronDown, Database, Users } from 'lucide-react'
import { ClampedAnswer } from '@/components/PathCard'
import { IssueMarkerButton } from '@/components/IssueMarker'
import { TimeWindowControl } from '@/components/TimeWindowControl'
import { LONDON_MAP_STYLE, basemapConfig } from '@/data/london'
import { useIssueCatalog } from '@/hooks/useIssueCatalog'
import { readMapboxToken } from '@/lib/mapbox'
import { DEFAULT_WINDOW, windowById } from '@/lib/place/window'
import {
  GREETINGS,
  ROOTS,
  ROSTER,
  STREET,
  TEAM,
  audienceName,
  fill,
  nodeById,
  titleFor,
  whatIKnow,
  type Audience,
  type ExpertId,
  type Part,
  type Specialist,
  type TeamNode,
} from '@/lib/team/egerton'
import { cn } from '@/lib/utils'
import type { TimeWindowId } from '@/types/place'

/**
 * Expert team lab (?page=expert-team-lab or /expert-team-lab).
 *
 * The left panel with a street expert who leads a team of specialists. Three
 * switchable variants share one simulated question graph for Egerton Gardens:
 *   A  Roster + handoff: a portrait row; handoffs play out inside the path.
 *   B  Domain tabs: one tab per expert; handoffs collapse to "consulted" notes.
 *   C  Round table: the whole team in the avatar area; one question, every view.
 * Everything is simulated. There is no Anam session and no live data.
 */

type Variant = 'a' | 'b' | 'c'

const VARIANTS: { id: Variant; name: string; blurb: string }[] = [
  { id: 'a', name: 'A · Roster + handoff', blurb: 'Seven experts, each tied to their own open data. Ask Arthur and watch him bring in a specialist inside your path.' },
  { id: 'b', name: 'B · Domain tabs', blurb: 'One tab per expert. Handoffs happen quietly and show as notes you can open.' },
  { id: 'c', name: 'C · Round table', blurb: 'The whole team sits in the avatar area. One question, every specialist’s view, then a summary.' },
]

/* ------------------------------------------------------------------ */
/* Playback: who is speaking, step by step                              */
/* ------------------------------------------------------------------ */

type Stage = { kind: 'ask'; i: number } | { kind: 'part'; i: number } | { kind: 'compose' } | { kind: 'done' }

function stagesFor(node: TeamNode): Stage[] {
  const parts = node.parts ?? []
  if (!parts.length) return [{ kind: 'done' }]
  const out: Stage[] = []
  if (node.to === 'team') out.push({ kind: 'ask', i: -1 })
  parts.forEach((_, i) => {
    if (node.to !== 'team') out.push({ kind: 'ask', i })
    out.push({ kind: 'part', i })
  })
  out.push({ kind: 'compose' }, { kind: 'done' })
  return out
}

function stageMs(stage: Stage, node: TeamNode): number {
  if (stage.kind === 'ask') return 1150
  if (stage.kind === 'compose') return 950
  if (stage.kind === 'part') {
    const words = (node.parts?.[stage.i]?.text ?? '').split(/\s+/).length
    return Math.min(2600, 900 + words * 45)
  }
  return 0
}

function speakingMs(text: string): number {
  return Math.min(9000, Math.round((text.split(/\s+/).length / 2.6) * 1000))
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

const stagger = (i: number): CSSProperties => ({ animationDelay: `${i * 32}ms` })

function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[11px] font-medium tracking-[0.16em] text-mist uppercase', className)}>{children}</p>
}

function Face({ id, size, ring = false, className }: { id: ExpertId; size: number; ring?: boolean; className?: string }) {
  const e = TEAM[id]
  return (
    <span
      className={cn('relative block shrink-0 overflow-hidden rounded-full bg-paper-2', className)}
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2px ${e.color}` : undefined }}
    >
      <img src={e.portrait} alt="" draggable={false} className="block size-full rounded-full object-cover" style={{ objectPosition: e.focus }} />
    </span>
  )
}

function TeamGlyph({ size }: { size: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-ink text-paper" style={{ width: size, height: size }}>
      <Users style={{ width: size * 0.58, height: size * 0.58 }} strokeWidth={2.2} />
    </span>
  )
}

function Who({ a, size }: { a: Audience; size: number }) {
  return a === 'team' ? <TeamGlyph size={size} /> : <Face id={a} size={size} />
}

function Chip({ id, onClick }: { id: Specialist; onClick?: () => void }) {
  const e = TEAM[id]
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Ask ${e.firstName} directly`}
      className="inline-flex items-center gap-1.5 rounded-[6px] border py-0.5 pr-2 pl-0.5 text-xs font-medium transition-transform hover:-translate-y-px"
      style={{ borderColor: `${e.color}33`, background: e.tint, color: e.color }}
    >
      <Face id={id} size={16} />
      {e.firstName} · {e.domain}
    </button>
  )
}

/** Tapping an expert's primary action. Simulated: the page shows a toast. */
const ActContext = createContext<(id: ExpertId) => void>(() => undefined)

function SourceLine({ source, className }: { source: string; className?: string }) {
  return (
    <p className={cn('flex items-center gap-1 text-[11px] leading-snug text-mist', className)}>
      <Database aria-hidden className="size-3 shrink-0 opacity-70" />
      <span>
        {source} · <span className="italic">simulated</span>
      </span>
    </p>
  )
}

function ActionButton({ id, small = false }: { id: ExpertId; small?: boolean }) {
  const act = useContext(ActContext)
  const e = TEAM[id]
  if (small) {
    return (
      <button type="button" onClick={() => act(id)} className="text-[11px] font-semibold hover:underline" style={{ color: e.color === '#1c1915' ? undefined : e.color }}>
        {e.action.label} ›
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={() => act(id)}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-xs font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.12)] transition-transform hover:-translate-y-px active:scale-[0.98]',
        id === 'lead' ? 'bg-ink text-paper' : 'text-white',
      )}
      style={id === 'lead' ? undefined : { background: e.color }}
    >
      {id !== 'lead' && <Face id={id} size={16} />}
      {e.action.label}
    </button>
  )
}

function TypingDots() {
  return (
    <span aria-hidden className="inline-flex items-center gap-[3px] align-middle">
      <span className="xt-dot size-1 rounded-full bg-current" />
      <span className="xt-dot size-1 rounded-full bg-current [animation-delay:150ms]" />
      <span className="xt-dot size-1 rounded-full bg-current [animation-delay:300ms]" />
    </span>
  )
}

function Wave({ color = '#f0ebe3' }: { color?: string }) {
  return (
    <span aria-hidden className="inline-flex h-3 items-end gap-[2px]">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="xt-bar w-[2px] rounded-full" style={{ background: color, animationDelay: `${i * 110}ms` }} />
      ))}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Avatar area                                                         */
/* ------------------------------------------------------------------ */

type Mode = 'idle' | 'speaking' | 'handoff' | 'thinking'

function AvatarStage({
  variant,
  speaker,
  mode,
  handoffTo,
  focus,
  onPick,
}: {
  variant: Variant
  speaker: Audience
  mode: Mode
  handoffTo: Specialist | null
  focus: Audience
  onPick: (a: Audience) => void
}) {
  const status =
    mode === 'speaking'
      ? `${audienceName(speaker)} is speaking`
      : mode === 'handoff' && handoffTo
        ? `Asking ${TEAM[handoffTo].firstName}`
        : mode === 'thinking'
          ? speaker === 'team' ? 'The team is conferring' : `${audienceName(speaker)} is putting it together`
          : 'Listening'

  return (
    <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-[8px] bg-[#14171d]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#3a342c,transparent_65%)]" />
      <span className={cn('absolute top-2 right-2 rounded-[6px]', variant === 'c' && 'hidden', ' bg-[#f0ebe3]/10 px-1.5 py-0.5 text-[10px] font-medium tracking-[0.14em] text-[#f0ebe3]/60 uppercase')}>
        Simulated
      </span>

      {variant === 'c' ? (
        <RoundTable speaker={speaker} mode={mode} focus={focus} onPick={onPick} />
      ) : mode === 'handoff' && handoffTo ? (
        <div key={`h-${handoffTo}`} className="ql-fade absolute inset-x-0 top-0 bottom-8 grid place-items-center px-3">
          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center gap-3">
              <Face id="lead" size={52} className="opacity-80" />
              <span className="relative h-px w-14 overflow-hidden bg-[#f0ebe3]/15">
                <span className="xt-run absolute inset-y-0 left-0 w-5" style={{ background: TEAM[handoffTo].color === '#1c1915' ? '#f0ebe3' : `linear-gradient(90deg, transparent, ${TEAM[handoffTo].color}, #f0ebe3)` }} />
              </span>
              <span className="relative">
                <span className="absolute -inset-1 rounded-full motion-safe:animate-ping [animation-duration:1.8s]" style={{ boxShadow: `0 0 0 1px ${TEAM[handoffTo].color}` }} />
                <Face id={handoffTo} size={64} ring />
              </span>
            </div>
            <div className="flex flex-col items-center gap-0.5 text-center">
              <span className="text-[13px] font-medium text-[#f0ebe3]/85">
                Arthur is asking {TEAM[handoffTo].firstName} <TypingDots />
              </span>
              <span className="text-[11px] font-medium tracking-[0.16em] text-[#f0ebe3]/55 uppercase">{titleFor(handoffTo)}</span>
            </div>
          </div>
        </div>
      ) : (
        <div key={`s-${speaker}`} className="ql-fade absolute inset-x-0 top-0 bottom-8 grid place-items-center px-3">
          <div className="flex flex-col items-center gap-2.5 text-center">
            <span className="relative grid place-items-center">
              {mode === 'speaking' && (
                <>
                  <span className="xt-halo absolute -inset-2 rounded-full border border-[#f0ebe3]/30" />
                  <span className="xt-halo absolute -inset-2 rounded-full border border-[#f0ebe3]/20 [animation-delay:700ms]" />
                </>
              )}
              <span className={cn('rounded-full border border-[#f0ebe3]/20 p-[3px]', mode === 'speaking' && 'xt-talk')}>
                <Who a={speaker} size={64} />
              </span>
            </span>
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-[13px] font-medium text-[#f0ebe3]/85">
                {speaker === 'team' ? 'Arthur and the team' : speaker === 'lead' ? 'Arthur' : `${TEAM[speaker].firstName} ${TEAM[speaker].surname}`}
              </span>
              <span className="text-[11px] font-medium tracking-[0.16em] text-[#f0ebe3]/60 uppercase">{titleFor(speaker)}</span>
              {speaker !== 'team' && (
                <span
                  className="mt-1 max-w-[17rem] text-[11px] leading-snug text-[#f0ebe3]/45"
                  style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                >
                  What I know: {whatIKnow(speaker)}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-[#14171d]/55 py-1 pr-2.5 pl-2 backdrop-blur-md">
        {mode === 'speaking' ? <Wave /> : <span className={cn('size-1.5 rounded-full', mode === 'idle' ? 'bg-[#f0ebe3]/40' : 'xt-dot bg-[#f0ebe3]/80')} />}
        <span className="text-[11px] font-medium text-[#f0ebe3]/80">{status} · simulated</span>
      </div>
    </div>
  )
}

/** Variant C: the six faces round an oval table; the speaker steps forward. */
function RoundTable({ speaker, mode, focus, onPick }: { speaker: Audience; mode: Mode; focus: Audience; onPick: (a: Audience) => void }) {
  // Seats on an ellipse, lead at the head (top centre).
  const seats: { id: ExpertId; x: number; y: number }[] = ROSTER.map((id, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / ROSTER.length
    return { id, x: 50 + Math.cos(angle) * 34, y: 47 + Math.sin(angle) * 30 }
  })
  const live = (id: ExpertId) => speaker === id && mode !== 'idle'
  const centre: Audience = speaker
  return (
    <div className="absolute inset-0">
      <span className="absolute top-[47%] left-1/2 h-[36%] w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-[#f0ebe3]/10 bg-[#f0ebe3]/[0.03]" />
      <div className="absolute top-[47%] left-1/2 w-[40%] -translate-x-1/2 -translate-y-1/2 text-center">
        <p key={centre} className="ql-fade text-[12px] leading-tight font-medium text-[#f0ebe3]/85">
          {centre === 'team' ? 'The whole team' : TEAM[centre].firstName}
        </p>
        <p className="mt-0.5 text-[9.5px] leading-tight font-medium tracking-[0.14em] text-[#f0ebe3]/50 uppercase">
          {centre === 'team' ? 'Round table' : TEAM[centre].tag}
        </p>
      </div>
      {seats.map((seat) => {
        const on = live(seat.id)
        const chosen = focus === seat.id
        const e = TEAM[seat.id]
        return (
          <button
            key={seat.id}
            type="button"
            onClick={() => onPick(seat.id)}
            aria-label={`Ask ${e.firstName}, ${e.role}`}
            className="absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-105"
            style={{ left: `${seat.x}%`, top: `${seat.y}%`, transform: `translate(-50%, -50%) scale(${on ? 1.18 : 1})` }}
          >
            {on && <span className="xt-halo absolute -inset-1.5 rounded-full" style={{ boxShadow: `0 0 0 1.5px ${e.color === '#1c1915' ? '#f0ebe3' : e.color}` }} />}
            <span
              className={cn('block rounded-full p-[2px] transition-opacity', on || chosen || mode === 'idle' ? 'opacity-100' : 'opacity-55')}
              style={{ boxShadow: chosen ? `0 0 0 2px ${e.color === '#1c1915' ? '#f0ebe3' : e.color}` : '0 0 0 1px rgb(240 235 227 / 0.2)' }}
            >
              <Face id={seat.id} size={seat.id === 'lead' ? 40 : 34} />
            </span>
          </button>
        )
      })}
      <button
        type="button"
        onClick={() => onPick('team')}
        className={cn(
          'absolute right-2 bottom-2 rounded-[6px] px-2 py-1 text-[11px] font-medium transition-colors',
          focus === 'team' ? 'bg-[#f0ebe3] text-[#14171d]' : 'bg-[#f0ebe3]/10 text-[#f0ebe3]/75 hover:bg-[#f0ebe3]/20',
        )}
      >
        Ask the team
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Roster (A) and tabs (B)                                             */
/* ------------------------------------------------------------------ */

export type RosterStyle = 1 | 2 | 3 | 4 | 5

export const ROSTER_STYLES: { id: RosterStyle; name: string; blurb: string }[] = [
  { id: 1, name: 'Spaced', blurb: 'Generous gaps, no containers. Separation by space alone.' },
  { id: 2, name: 'Cards', blurb: 'Each expert in a light card; the selected card gets a domain-colour top bar.' },
  { id: 3, name: 'Rings', blurb: 'Every portrait ringed in its domain colour with a soft tinted halo.' },
  { id: 4, name: 'Lead pinned', blurb: 'Arthur pinned at the left behind a strong divider; specialists scroll, split by hairlines.' },
  { id: 5, name: 'Pills', blurb: 'Tinted domain-colour pill per expert; the selected one fills with colour.' },
]

const ITEM_W = 78

/** Horizontal strip of experts: scroll-snap, edge fades, legend-style scroll line, arrow keys. */
function Roster({
  focus,
  consulted,
  onPick,
  look,
}: {
  focus: Audience
  consulted: ReadonlySet<Specialist>
  onPick: (a: Audience) => void
  look: RosterStyle
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  const [thumb, setThumb] = useState({ size: 1, offset: 0 })
  const pinned = look === 4
  const settledRef = useRef(false)
  useEffect(() => {
    const t = window.setTimeout(() => {
      settledRef.current = true
    }, 600)
    return () => window.clearTimeout(t)
  }, [])
  const strip: readonly ExpertId[] = pinned ? ROSTER.filter((id) => id !== 'lead') : ROSTER

  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const update = () => {
      const max = rail.scrollWidth - rail.clientWidth
      setEdges({ left: rail.scrollLeft > 4, right: rail.scrollLeft < max - 4 })
      const size = rail.scrollWidth > 0 ? rail.clientWidth / rail.scrollWidth : 1
      setThumb({ size, offset: max > 0 ? (rail.scrollLeft / max) * (1 - size) : 0 })
    }
    update()
    rail.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(rail)
    return () => {
      rail.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [look])

  // Keep the selected expert in view, without scrolling the panel vertically.
  useEffect(() => {
    const rail = railRef.current
    if (!rail || focus === 'team') return
    const el = rail.querySelector<HTMLElement>(`[data-expert="${focus}"]`)
    if (!el) return
    const pad = 20
    const box = rail.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const left = r.left - box.left + rail.scrollLeft
    const right = left + r.width
    // Jump on first paint (deep links), glide afterwards.
    const behavior: ScrollBehavior = settledRef.current ? 'smooth' : 'auto'
    const target =
      left < rail.scrollLeft + pad ? Math.max(0, left - pad) : right > rail.scrollLeft + rail.clientWidth - pad ? right - rail.clientWidth + pad : null
    if (target === null) return
    if (behavior === 'auto') {
      rail.style.scrollBehavior = 'auto'
      rail.scrollLeft = target
      rail.style.scrollBehavior = ''
    } else rail.scrollTo({ left: target, behavior })
  }, [focus, look])

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const order = ROSTER
    const at = Math.max(0, order.indexOf(focus as ExpertId))
    let next = -1
    if (event.key === 'ArrowRight') next = Math.min(order.length - 1, at + 1)
    else if (event.key === 'ArrowLeft') next = Math.max(0, at - 1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = order.length - 1
    if (next < 0) return
    event.preventDefault()
    const id = order[next]!
    onPick(id)
    event.currentTarget.querySelector<HTMLElement>(`[data-expert="${id}"]`)?.focus({ preventScroll: true })
  }

  const fade = 18
  const mask = `linear-gradient(to right, ${edges.left ? 'transparent' : '#000'} 0, #000 ${fade}px, #000 calc(100% - ${fade}px), ${edges.right ? 'transparent' : '#000'} 100%)`

  return (
    <div className="-mx-4 shrink-0">
      <div className="flex items-stretch" role="tablist" aria-label="Expert team" aria-orientation="horizontal" onKeyDown={onKeyDown}>
        {pinned && (
          <>
            <div className="flex shrink-0 flex-col pl-4">
              <p className="mb-1 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Lead</p>
              <RosterItem id="lead" on={focus === 'lead'} consulted={false} look={look} onPick={onPick} />
            </div>
            <span aria-hidden className="mx-1.5 mt-5 mb-1 w-[1.5px] shrink-0 rounded-full bg-ink/25" />
          </>
        )}
        <div className="min-w-0 flex-1">
          {pinned && <p className="mb-1 pl-1 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Specialists</p>}
          <div
            ref={railRef}
            className={cn(
              'no-scrollbar flex snap-x snap-proximity overflow-x-auto overscroll-x-contain scroll-smooth py-1 [-webkit-overflow-scrolling:touch]',
              pinned ? 'scroll-pl-1 pr-4 pl-1' : 'scroll-px-4 px-4',
              look === 1 ? 'gap-1' : look === 4 ? 'gap-0' : 'gap-1.5',
            )}
            style={{ maskImage: mask, WebkitMaskImage: mask }}
          >
            {strip.map((id, i) => (
              <div key={id} className="flex shrink-0 snap-start items-stretch">
                {look === 4 && i > 0 && <span aria-hidden className="my-2 w-px shrink-0 bg-line" />}
                <RosterItem id={id} on={focus === id} consulted={!!(id !== 'lead' && consulted.has(id as Specialist))} look={look} onPick={onPick} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <ScrollLine railRef={railRef} size={thumb.size} offset={thumb.offset} />
    </div>
  )
}

function RosterItem({
  id,
  on,
  consulted,
  look,
  onPick,
}: {
  id: ExpertId
  on: boolean
  consulted: boolean
  look: RosterStyle
  onPick: (a: Audience) => void
}) {
  const e = TEAM[id]
  const lead = id === 'lead'
  const ink = e.color === '#1c1915'
  const accent = ink ? 'var(--color-ink)' : e.color
  const filled = look === 5 && on

  const ring =
    look === 3
      ? `0 0 0 ${on ? 2.5 : 1.5}px ${accent}, 0 0 0 ${on ? 7 : 5}px ${ink ? 'rgb(28 25 21 / 0.08)' : `${e.color}26`}`
      : on
        ? `0 0 0 2px ${accent}`
        : look === 5
          ? `0 0 0 1.5px ${filled ? '#fff' : 'rgb(255 255 255 / 0.9)'}`
          : lead
            ? '0 0 0 1.5px rgb(28 25 21 / 0.35)'
            : '0 0 0 1px rgb(28 25 21 / 0.12)'

  const shell = cn(
    'group relative flex flex-col items-center gap-1 overflow-hidden outline-none transition-[transform,background-color,border-color,box-shadow] duration-200',
    'focus-visible:ring-2 focus-visible:ring-ink/25',
    look === 1 && 'rounded-[6px] px-1 pt-1 pb-1.5 hover:bg-ink/[0.03]',
    look === 2 && cn('rounded-[6px] border bg-elevated px-1 pt-2 pb-2 shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:-translate-y-px hover:shadow-[0_3px_10px_rgba(0,0,0,0.08)]', on ? '' : 'border-line'),
    look === 3 && 'rounded-[6px] px-1 pt-2 pb-1.5 hover:bg-ink/[0.03]',
    look === 4 && 'rounded-[6px] px-1 pt-1 pb-1.5 hover:bg-ink/[0.03]',
    look === 5 && 'rounded-[6px] px-1 pt-2 pb-2 hover:-translate-y-px',
  )
  const shellStyle: CSSProperties = { width: ITEM_W }
  if (look === 2 && on) shellStyle.borderColor = ink ? 'rgb(28 25 21 / 0.35)' : `${e.color}66`
  if (look === 5) shellStyle.background = filled ? accent : ink ? 'rgb(28 25 21 / 0.06)' : e.tint

  return (
    <button
      type="button"
      role="tab"
      data-expert={id}
      aria-selected={on}
      tabIndex={on ? 0 : -1}
      aria-label={`${e.firstName}, ${e.domain}`}
      title={`${e.firstName} · ${e.domain}\nWhat I know: ${whatIKnow(id)}`}
      onClick={() => onPick(id)}
      className={shell}
      style={shellStyle}
    >
      {look === 2 && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] transition-opacity" style={{ background: accent, opacity: on ? 1 : 0 }} />}
      <span className="relative">
        <span className={cn('block rounded-full p-[2px] transition-transform duration-300 group-hover:scale-105', on && look !== 5 && 'scale-105')} style={{ boxShadow: ring }}>
          <Face id={id} size={lead && look !== 4 ? 40 : 38} />
        </span>
        {consulted && (
          <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-paper" style={{ background: e.color }} title={`${e.firstName} helped with this answer`} />
        )}
      </span>
      <span className={cn('max-w-full truncate text-[11px] leading-tight whitespace-nowrap', filled ? 'font-semibold text-white' : on || lead ? 'font-semibold text-ink' : 'font-medium text-ink/85')}>
        {e.firstName}
      </span>
      <span className="max-w-full truncate text-[10px] leading-none font-semibold whitespace-nowrap" style={{ color: filled ? 'rgb(255 255 255 / 0.85)' : ink ? 'var(--color-mist)' : e.color }}>
        {e.tag}
      </span>
    </button>
  )
}

/** The map legend's scroll line: hairline track and thumb, click to page, drag to scrub. */
function ScrollLine({ railRef, size, offset }: { railRef: RefObject<HTMLDivElement | null>; size: number; offset: number }) {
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
      rail.scrollBy({ left: (ratio < offset ? -1 : 1) * Math.round(rail.clientWidth * 0.7), behavior: 'smooth' })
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
    rail.scrollLeft = drag.current.left + (event.clientX - drag.current.x) * (rail.scrollWidth / track.getBoundingClientRect().width)
  }
  const endDrag = () => {
    drag.current = null
    if (railRef.current) railRef.current.style.scrollBehavior = ''
  }
  return (
    <div
      ref={trackRef}
      role="presentation"
      className="group/line relative mx-auto mt-1 flex h-3 w-[min(10rem,45%)] cursor-pointer touch-none items-center"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <span className="absolute inset-x-0 h-[2px] rounded-[2px] bg-ink/8 transition-[height] duration-200 group-hover/line:h-[4px]" />
      <span
        className="absolute h-[2px] rounded-[2px] bg-ink/35 transition-[height,background-color] duration-200 group-hover/line:h-[4px] group-hover/line:bg-ink/55"
        style={{ width: `${size * 100}%`, left: `${offset * 100}%` }}
      />
    </div>
  )
}

function DomainTabs({ focus, onPick }: { focus: Audience; onPick: (a: Audience) => void }) {
  return (
    <div className="-mx-2 grid shrink-0 grid-cols-[1fr_1fr_1fr_1.15fr_1.3fr_1fr_1fr] items-start border-b border-line" role="tablist" aria-label="Expert team">
      {ROSTER.map((id) => {
        const e = TEAM[id]
        const on = focus === id
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={on}
            title={`What I know: ${whatIKnow(id)}`}
            onClick={() => onPick(id)}
            className={cn('relative flex min-w-0 flex-col items-center gap-1 px-0.5 pt-1 pb-2 text-center text-[9.5px] leading-[1.15] transition-colors', on ? 'font-semibold text-ink' : 'text-mist hover:text-ink')}
          >
            <Face id={id} size={20} />
            <span className="text-balance">{id === 'lead' ? 'Street' : e.tag}</span>
            <span className="absolute inset-x-1 -bottom-px h-[2px] rounded-full transition-opacity" style={{ background: e.color, opacity: on ? 1 : 0 }} />
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* The path card, with handoffs                                        */
/* ------------------------------------------------------------------ */

const TILE =
  'flex w-full items-center gap-2 rounded-[6px] border border-line bg-elevated/45 px-2.5 py-2 text-left text-sm leading-snug transition-all duration-200 hover:-translate-y-px hover:border-ink/15 hover:bg-elevated hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)]'

function Handoffs({
  node,
  variant,
  stage,
  parts,
  text,
  onPick,
}: {
  node: TeamNode
  variant: Variant
  stage: Stage
  parts: readonly Part[]
  text: (s: string) => string
  onPick: (a: Audience) => void
}) {
  const [open, setOpen] = useState(false)
  useLayoutEffect(() => setOpen(false), [node.id])
  const team = node.to === 'team'
  const revealed = stage.kind === 'done' || stage.kind === 'compose' ? parts.length : stage.kind === 'part' ? stage.i + 1 : stage.i
  const asking = stage.kind === 'ask' ? stage.i : null

  // B: quiet "consulted" note with the specialists' notes on demand.
  if (variant === 'b' && !team) {
    return (
      <div className="mt-1.5">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 text-xs text-mist hover:text-ink">
          <span className="flex -space-x-1">
            {parts.map((p) => (
              <Face key={p.expert} id={p.expert} size={16} className="ring-2 ring-elevated" />
            ))}
          </span>
          Arthur consulted {parts.map((p) => TEAM[p.expert].firstName).join(' and ')}
          <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <div className="ql-drop mt-1.5 flex flex-col gap-1.5">
            {parts.map((p) => (
              <Note key={p.expert} part={p} text={text(p.text)} onPick={onPick} settled />
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="relative mt-2 flex flex-col gap-1.5" role="group" aria-label={team ? 'Around the table' : 'Handoffs'}>
      {!team && stage.kind === 'done' && <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">How Arthur got there</p>}
      {team && (
        <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
          Around the table{asking === -1 && <> · asking everyone <TypingDots /></>}
        </p>
      )}
      {parts.map((p, i) => {
        const e = TEAM[p.expert]
        if (i < revealed)
          return (
            <Note key={p.expert} part={p} text={text(p.text)} onPick={onPick} live={stage.kind === 'part' && stage.i === i} compact={team} settled={stage.kind === 'done'} />
          )
        if (asking === i)
          return (
            <div key={p.expert} className="ql-rise flex items-center gap-2 text-xs" style={{ color: e.color }}>
              <Face id="lead" size={16} />
              <span aria-hidden>→</span>
              <Face id={p.expert} size={16} />
              <span className="font-medium">
                Arthur is asking {e.firstName} ({e.domain}) <TypingDots />
              </span>
            </div>
          )
        return null
      })}
    </div>
  )
}

function Note({
  part,
  text,
  onPick,
  live = false,
  compact = false,
  settled = false,
}: {
  part: Part
  text: string
  onPick: (a: Audience) => void
  live?: boolean
  compact?: boolean
  /** Answer is in: the note shrinks to two lines and opens on tap. */
  settled?: boolean
}) {
  const e = TEAM[part.expert]
  const [open, setOpen] = useState(false)
  const clamp: CSSProperties | undefined =
    settled && !open ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined
  return (
    <div className="ql-rise rounded-[6px] border-l-2 bg-paper-2/50 py-1.5 pr-2 pl-2" style={{ borderColor: e.color }}>
      <button type="button" onClick={() => onPick(part.expert)} className="flex items-center gap-1.5 text-xs font-medium hover:underline" style={{ color: e.color }} title={`Ask ${e.firstName} directly`}>
        <Face id={part.expert} size={16} />
        {`${e.firstName} · ${compact ? e.tag : e.domain}`}
        {live && <Wave color={e.color} />}
      </button>
      <p
        style={clamp}
        onClick={settled ? () => setOpen((v) => !v) : undefined}
        className={cn('mt-0.5 leading-snug text-ink/85', settled ? 'cursor-pointer text-xs' : 'text-sm')}
      >
        {text}
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <SourceLine source={part.source} />
        {settled && <ActionButton id={part.expert} small />}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

/** Default roster look for variant A. */
const DEFAULT_ROSTER: RosterStyle = 4

function readRoster(): RosterStyle {
  const r = Number(new URLSearchParams(window.location.search).get('r'))
  return r >= 1 && r <= 5 ? (r as RosterStyle) : DEFAULT_ROSTER
}

function readVariant(): Variant {
  const v = new URLSearchParams(window.location.search).get('v')
  return v === 'b' || v === 'c' ? v : 'a'
}

export function ExpertTeamLab() {
  const [variant, setVariantState] = useState<Variant>(readVariant)
  const [rosterLook, setRosterLookState] = useState<RosterStyle>(readRoster)
  const setRosterLook = (r: RosterStyle) => {
    setRosterLookState(r)
    const url = new URL(window.location.href)
    url.searchParams.set('r', String(r))
    window.history.replaceState(null, '', url)
  }
  // The lab reads in the light paper theme unless ?theme=night. Only this page; nothing is saved.
  useLayoutEffect(() => {
    const night = new URLSearchParams(window.location.search).get('theme') === 'night'
    const root = document.documentElement
    const before = root.dataset.uiTheme
    root.dataset.uiTheme = night ? 'night' : 'day'
    return () => {
      if (before) root.dataset.uiTheme = before
    }
  }, [])
  const [windowId, setWindowId] = useState<TimeWindowId>(DEFAULT_WINDOW.id)
  const [path, setPath] = useState<readonly TeamNode[]>([])
  const [focus, setFocus] = useState<Audience>(() => (readVariant() === 'c' ? 'team' : 'lead'))
  const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set())
  const [stageIndex, setStageIndex] = useState(0)
  const [talking, setTalking] = useState<Audience | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(t)
  }, [toast])
  const act = (id: ExpertId) => {
    const e = TEAM[id]
    setToast({ id: Date.now(), text: `Simulated · ${e.action.label} would ${e.action.hint}.` })
  }
  /** False when revisiting a step already heard, so its handoff does not replay. */
  const playRef = useRef(true)

  const win = windowById(windowId)
  const text = (s: string) => fill(s, win.phrase, win.opening)
  const current = path[path.length - 1] ?? null
  const depth = path.length
  const sig = `${variant}:${windowId}:${path.map((p) => p.id).join('>')}`
  const stages = useMemo(() => (current ? stagesFor(current) : [{ kind: 'done' } as Stage]), [current])
  // B shows handoffs as notes, so it skips straight to the answer.
  const animate = variant !== 'b' || current?.to === 'team'
  const stage: Stage = animate ? (stages[Math.min(stageIndex, stages.length - 1)] ?? { kind: 'done' }) : { kind: 'done' }

  useEffect(() => {
    document.title = 'Citizenry V3 · Roster styles · London'
    // ?ask=<question id> opens the lab mid-conversation, for sharing a state.
    const id = new URLSearchParams(window.location.search).get('ask')
    if (id) {
      try {
        present([nodeById(id)])
      } catch {
        // Unknown id: start at the beginning.
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Step through the handoff, then let the answerer "speak" for a while.
  useEffect(() => {
    if (!current) return
    const fast = prefersReducedMotion() ? 0.35 : 1
    const timers: number[] = []
    let t = 0
    const list = animate && playRef.current ? stages : [{ kind: 'done' } as Stage]
    if (list.length === 1) setStageIndex(stages.length - 1)
    list.forEach((s, i) => {
      if (i === 0) return
      t += stageMs(list[i - 1]!, current) * fast
      timers.push(window.setTimeout(() => setStageIndex(i), t))
      void s
    })
    timers.push(window.setTimeout(() => setTalking(current.to), t))
    timers.push(window.setTimeout(() => setTalking(null), t + speakingMs(text(current.answer)) * fast))
    return () => timers.forEach((id) => window.clearTimeout(id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [sig])

  const setVariant = (v: Variant) => {
    setVariantState(v)
    const url = new URL(window.location.href)
    url.searchParams.set('v', v)
    window.history.replaceState(null, '', url)
    setPath([])
    setTalking(null)
    setFocus(v === 'c' ? 'team' : 'lead')
  }

  const present = (next: readonly TeamNode[], play = true) => {
    const node = next[next.length - 1]
    playRef.current = play
    setStageIndex(play ? 0 : 99)
    setPath(next)
    setTalking(null)
    if (node) {
      setFocus(node.to)
      setAsked((prev) => new Set(prev).add(node.id))
    }
  }
  const ask = (id: string) => present([...path, nodeById(id)])
  const to = (n: number) => {
    if (n <= 0) {
      setPath([])
      setTalking(null)
      return
    }
    present(path.slice(0, n), false)
  }
  const pick = (a: Audience) => {
    setFocus(a)
    setTalking(null)
  }
  const chooseWindow = (id: TimeWindowId) => {
    setWindowId(id)
    setPath([])
    setTalking(null)
  }

  // What the avatar shows.
  let speaker: Audience = focus
  let mode: Mode = 'idle'
  let handoffTo: Specialist | null = null
  if (current && current.to === focus) {
    speaker = current.to
    if (stage.kind === 'ask') {
      if (stage.i >= 0 && current.parts?.[stage.i]) {
        mode = 'handoff'
        handoffTo = current.parts[stage.i]!.expert
      } else mode = 'thinking'
    } else if (stage.kind === 'part') {
      speaker = current.parts![stage.i]!.expert
      mode = 'speaking'
    } else if (stage.kind === 'compose') {
      speaker = current.to
      mode = 'thinking'
    } else if (talking === current.to) mode = 'speaking'
  }

  const consulted = new Set<Specialist>((current?.parts ?? []).map((p) => p.expert))
  const continuing = current !== null && (focus === current.to)
  const suggestions = continuing ? current.next : ROOTS[focus]
  const parent = path[path.length - 2] ?? null
  const siblings = current ? (parent ? parent.next : ROOTS[current.to]).filter((id) => id !== current.id && !current.next.includes(id)) : []
  const eyebrow = !current
    ? focus === 'team' ? 'Ask the whole team' : focus === 'lead' ? 'Begin with' : `Ask ${TEAM[focus].firstName} about ${STREET.name}`
    : continuing
      ? 'Continue this path'
      : focus === 'team' ? 'Ask the whole team' : `Ask ${audienceName(focus)} next`

  const token = readMapboxToken()
  const answerReady = stage.kind === 'done'
  let n = 0

  return (
    <ActContext.Provider value={act}>
    <div className="relative h-dvh w-full overflow-hidden bg-paper-2 text-ink">
      <style>{LAB_CSS}</style>
      {toast && (
        <p
          key={toast.id}
          role="status"
          className="ql-rise absolute bottom-6 left-[calc(50%+11rem)] z-40 max-w-md -translate-x-1/2 rounded-[8px] border border-glass bg-ink/92 px-3.5 py-2 text-center text-xs leading-snug text-paper shadow-panel"
        >
          {toast.text}
        </p>
      )}
      <Backdrop token={token} />

      {/* Lab switcher: outside the panel, so the panel stays true to the app. */}
      <div className="absolute top-4 right-4 z-30 w-[27rem] rounded-[10px] border border-glass bg-paper/92 p-3 shadow-panel backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <Eyebrow>Expert team lab · Simulated</Eyebrow>
          <a href="/" className="text-xs text-mist hover:text-ink">Back to the map</a>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-[8px] border border-ink/10 bg-paper-2 p-1">
          {VARIANTS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVariant(v.id)}
              className={cn('rounded-[6px] px-1.5 py-1.5 text-xs leading-none whitespace-nowrap transition-colors', variant === v.id ? 'border border-ink/10 bg-elevated font-semibold text-ink' : 'text-mist hover:text-ink')}
            >
              {v.name.split(' · ')[1]}
            </button>
          ))}
        </div>
        {variant === 'a' && (
          <>
            <p className="mt-2.5 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Roster style</p>
            <div className="mt-1 grid grid-cols-5 gap-1 rounded-[8px] border border-ink/10 bg-paper-2 p-1">
              {ROSTER_STYLES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  title={r.blurb}
                  onClick={() => setRosterLook(r.id)}
                  className={cn('rounded-[6px] px-1 py-1.5 text-[11px] leading-none whitespace-nowrap transition-colors', rosterLook === r.id ? 'border border-ink/10 bg-elevated font-semibold text-ink' : 'text-mist hover:text-ink')}
                >
                  {r.id} · {r.name}
                </button>
              ))}
            </div>
            <p key={`r${rosterLook}`} className="ql-fade mt-1.5 text-xs leading-relaxed text-mist">
              {ROSTER_STYLES.find((r) => r.id === rosterLook)!.blurb}
              {rosterLook === DEFAULT_ROSTER && ' (Recommended.)'}
            </p>
          </>
        )}
        <p key={variant} className="ql-fade mt-2 text-xs leading-relaxed text-mist">
          <span className="font-semibold text-ink">{VARIANTS.find((v) => v.id === variant)!.name}.</span> {VARIANTS.find((v) => v.id === variant)!.blurb}
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-mist">
          Every expert, answer and map issue here is simulated. No avatar session is started.
        </p>
      </div>

      {/* The left panel, at the live app's width and position. */}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-20 flex w-[22.75rem] flex-col p-4">
        <section
          aria-label="Street report"
          className="pointer-events-auto flex min-h-0 flex-1 flex-col overflow-hidden rounded-[10px] border border-glass bg-paper/92 text-ink shadow-panel backdrop-blur-xl"
        >
          <header className="flex items-start gap-3 px-4 pt-4">
            <div className="min-w-0 flex-1">
              <Eyebrow>Street report</Eyebrow>
              <h2 className="mt-1 font-serif text-[1.45rem] leading-[1.12] tracking-tight text-balance">{STREET.name}</h2>
              <p className="mt-1 text-sm leading-snug text-mist">{STREET.hierarchy}</p>
            </div>
          </header>
          <TimeWindowControl className="mt-3 px-4" value={windowId} onChange={chooseWindow} />

          <div className="flex min-h-0 flex-1 flex-col gap-2.5 px-4 pt-3 pb-4">
            <AvatarStage variant={variant} speaker={speaker} mode={mode} handoffTo={handoffTo} focus={focus} onPick={pick} />
            {variant === 'a' && <Roster focus={focus} consulted={consulted} onPick={pick} look={rosterLook} />}
            {variant === 'b' && <DomainTabs focus={focus} onPick={pick} />}

            <div ref={scrollRef} className="ql-scope panel-scroll flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto">
              <div className="shrink-0 rounded-[10px] border border-line bg-elevated/60 px-3 py-2.5">
                <Eyebrow>Your path</Eyebrow>
                <ol className="relative mt-2" aria-label="Question path">
                  <span aria-hidden className="absolute top-1.5 bottom-1.5 left-[7.5px] w-px bg-line" />
                  <li className="relative flex items-center gap-2.5 pb-1.5">
                    <span className="grid w-4 shrink-0 place-items-center">
                      <span className={cn('relative size-2.5 rounded-[3px]', depth === 0 ? 'ql-here bg-sea' : 'bg-ink/30')} />
                    </span>
                    <button type="button" aria-current={depth === 0 ? 'step' : undefined} onClick={() => to(0)} className={cn('text-sm', depth === 0 ? 'font-semibold text-ink' : 'text-mist hover:text-ink')}>
                      {STREET.name}
                    </button>
                  </li>
                  {path.map((step, i) => {
                    const here = i === depth - 1
                    const color = step.to === 'team' ? '#1c1915' : TEAM[step.to].color
                    return (
                      <li key={`${step.id}-${i}`} className="ql-rise relative flex items-start gap-2.5 pb-1.5">
                        <span className={cn('relative mt-0.5 shrink-0 rounded-full', here && 'xt-here')} style={{ boxShadow: here ? `0 0 0 1.5px ${color}` : undefined, '--xt': color } as CSSProperties}>
                          <Who a={step.to} size={16} />
                        </span>
                        <div className="min-w-0 flex-1">
                          {here ? (
                            <>
                              <p aria-current="step" className="text-sm leading-snug font-semibold text-ink">{step.label}</p>
                              <p className="mt-0.5 text-xs text-mist">
                                {step.to === 'team'
                                  ? 'Asked of the whole team'
                                  : step.to === 'lead'
                                    ? step.parts?.length ? 'Asked of Arthur, who brought in specialists' : 'Asked of Arthur'
                                    : `Asked of ${TEAM[step.to].firstName} · ${TEAM[step.to].domain}`}
                              </p>
                              {answerReady ? (
                                <div className="mt-2">
                                  {step.parts?.length ? (
                                    <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink/70">
                                      <Face id="lead" size={16} />
                                      {step.to === 'team' ? 'Arthur sums up' : 'Arthur’s answer'}
                                    </p>
                                  ) : null}
                                  <ClampedAnswer text={text(step.answer)} lines={step.parts?.length ? 6 : 5} />
                                  {step.parts?.length && step.to !== 'team' ? (
                                    <div className="ql-fade mt-1.5 flex flex-wrap items-center gap-1">
                                      <span className="mr-0.5 text-xs text-mist">With</span>
                                      {step.parts.map((p) => (
                                        <Chip key={p.expert} id={p.expert} onClick={() => pick(p.expert)} />
                                      ))}
                                    </div>
                                  ) : null}
                                  <SourceLine source={step.source} className="mt-1.5" />
                                  <div className="ql-fade mt-2.5">
                                    <ActionButton id={step.to === 'team' ? 'lead' : step.to} />
                                  </div>
                                </div>
                              ) : null}
                              {step.parts?.length ? (
                                <Handoffs node={step} variant={variant} stage={stage} parts={step.parts} text={text} onPick={pick} />
                              ) : null}
                              {!answerReady && stage.kind === 'compose' ? (
                                <p className="ql-fade mt-2 flex items-center gap-1.5 text-xs text-mist">
                                  <Face id="lead" size={16} /> Arthur is putting the answer together <TypingDots />
                                </p>
                              ) : null}
                              {!answerReady && (
                                <button type="button" onClick={() => setStageIndex(stages.length - 1)} className="mt-1.5 text-xs text-mist hover:text-ink">
                                  Skip to the answer
                                </button>
                              )}
                            </>
                          ) : (
                            <button type="button" title={step.label} onClick={() => to(i + 1)} className="flex max-w-full items-baseline gap-1.5 text-left text-sm text-mist hover:text-ink">
                              <span className="truncate">{step.label}</span>
                              {step.parts?.length ? <span className="shrink-0 text-xs text-mist/80">+{step.parts.length}</span> : null}
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
                {depth === 0 && (
                  <div key={focus} className="ql-fade">
                    <p className="text-[15px] leading-relaxed text-ink">{GREETINGS[focus]}</p>
                    {focus !== 'team' && (
                      <div className="mt-2 rounded-[6px] bg-paper-2/50 px-2 py-1.5">
                        <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">What I know</p>
                        <p className="mt-0.5 text-xs leading-snug text-ink/80">{whatIKnow(focus)}. All readings here are simulated.</p>
                      </div>
                    )}
                  </div>
                )}
                <div className="mt-2 border-t border-line pt-1.5">
                  <p className="text-xs leading-relaxed text-mist">
                    A simulated team. Answers are written for this prototype and speaking is simulated; no live avatar.
                  </p>
                </div>
              </div>

              <div key={`${sig}:${focus}`} className="flex flex-col gap-1.5 pb-1">
                <Eyebrow className="px-1">{eyebrow}</Eyebrow>
                {suggestions.map((id) => {
                  const q = nodeById(id)
                  const routed = q.to !== 'lead' && q.to !== focus
                  const tag = q.to === 'team' ? 'Team' : q.to === 'lead' ? (q.parts?.length ? `+${q.parts.length}` : '') : TEAM[q.to].firstName
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => ask(id)}
                      className={cn(TILE, 'ql-rise', asked.has(id) ? 'text-ink/55' : 'text-ink')}
                      style={stagger(n++)}
                    >
                      {q.to !== 'lead' && routed ? <Who a={q.to} size={20} /> : null}
                      <span className="flex-1">{q.label}</span>
                      {routed && q.to !== 'team' ? (
                        <span className="shrink-0 text-[11px] font-medium" style={{ color: TEAM[q.to].color }}>{tag}</span>
                      ) : q.to === 'lead' && q.parts?.length ? (
                        <span className="flex shrink-0 -space-x-1" title={`Arthur brings in ${q.parts.map((p) => TEAM[p.expert].firstName).join(' and ')}`}>
                          {q.parts.map((p) => (
                            <Face key={p.expert} id={p.expert} size={14} className="ring-1 ring-elevated" />
                          ))}
                        </span>
                      ) : null}
                      <span aria-hidden className="text-sea">{asked.has(id) ? '✓' : '›'}</span>
                    </button>
                  )
                })}
                {depth > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 px-1 text-xs">
                    {siblings.length > 0 && <span className="text-mist">Branch off:</span>}
                    {siblings.slice(0, 3).map((id) => {
                      const q = nodeById(id)
                      return (
                        <button key={id} type="button" title={q.label} onClick={() => present([...path.slice(0, -1), q])} className="ql-rise text-left text-sea hover:underline" style={stagger(n++)}>
                          {q.crumb}
                        </button>
                      )
                    })}
                    <button type="button" onClick={() => to(0)} className="ql-rise text-left text-mist hover:text-ink" style={stagger(n++)}>
                      New path
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
    </ActContext.Provider>
  )
}

/* ------------------------------------------------------------------ */
/* Map backdrop                                                        */
/* ------------------------------------------------------------------ */

function Backdrop({ token }: { token: string }) {
  const { issues } = useIssueCatalog()
  const near = useMemo(
    () => issues.filter((i) => Math.abs(i.latitude - STREET.latitude) < 0.004 && Math.abs(i.longitude - STREET.longitude) < 0.006).slice(0, 12),
    [issues],
  )
  if (!token) {
    return (
      <div className="absolute inset-0 grid place-items-end bg-[radial-gradient(circle_at_70%_40%,#efe9dd,#d9d1c2)] p-6">
        <p className="text-xs text-mist">Map backdrop needs the Mapbox token in .env.</p>
      </div>
    )
  }
  return (
    <div className="absolute inset-0">
      <MapCanvas
        mapboxAccessToken={token}
        mapStyle={LONDON_MAP_STYLE}
        config={basemapConfig('day')}
        initialViewState={{
          longitude: STREET.longitude,
          latitude: STREET.latitude,
          zoom: 16.9,
          pitch: 58,
          bearing: -18,
          padding: { left: 364, right: 0, top: 0, bottom: 0 },
        }}
        maxPitch={68}
        attributionControl={false}
        logoPosition="bottom-right"
        style={{ width: '100%', height: '100%' }}
      >
        {near.map((issue) => (
          <Marker key={issue.id} longitude={issue.longitude} latitude={issue.latitude} anchor="center">
            <IssueMarkerButton issue={issue} selected={false} onActivate={() => undefined} />
          </Marker>
        ))}
      </MapCanvas>
      <p className="pointer-events-none absolute right-4 bottom-4 rounded-full border border-glass bg-paper/92 px-3 py-1 text-xs text-mist shadow-panel">
        © Mapbox © OpenStreetMap · simulated issues
      </p>
    </div>
  )
}

const LAB_CSS = `
.xt-dot { animation: xt-dot 1s ease-in-out infinite; }
@keyframes xt-dot { 0%, 100% { opacity: 0.25; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-1.5px); } }
.xt-bar { height: 30%; animation: xt-bar 0.9s ease-in-out infinite; }
@keyframes xt-bar { 0%, 100% { height: 25%; } 35% { height: 100%; } 70% { height: 50%; } }
.xt-halo { animation: xt-halo 1.6s cubic-bezier(0.16, 1, 0.3, 1) infinite; }
@keyframes xt-halo { from { opacity: 0.9; transform: scale(0.92); } to { opacity: 0; transform: scale(1.3); } }
.xt-talk { animation: xt-talk 1.8s ease-in-out infinite; }
@keyframes xt-talk { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.03); } }
.xt-run { animation: xt-run 1s cubic-bezier(0.32, 0.72, 0, 1) infinite; }
@keyframes xt-run { from { transform: translateX(-24px); } to { transform: translateX(64px); } }
.xt-here::after { content: ''; position: absolute; inset: -3px; border-radius: 9999px; box-shadow: 0 0 0 1px var(--xt); animation: ql-ping 2.2s cubic-bezier(0.16, 1, 0.3, 1) infinite; }
@media (prefers-reduced-motion: reduce) {
  .xt-dot, .xt-bar, .xt-halo, .xt-talk, .xt-run, .xt-here::after { animation: none !important; }
}
`
