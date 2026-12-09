import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { Database } from 'lucide-react'
import type { TeamNode, TeamPart } from '@/lib/team/bank'
import {
  TEAM_ORDER,
  alpha,
  whatTheyKnow,
  type SpecialistId,
  type Team,
  type TeamMemberId,
} from '@/lib/team/experts'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ */
/* Playback of a handoff                                               */
/* ------------------------------------------------------------------ */

export type Stage = { kind: 'ask'; i: number } | { kind: 'part'; i: number } | { kind: 'compose' } | { kind: 'done' }

export function stagesFor(node: TeamNode | null): Stage[] {
  const parts = node?.parts ?? []
  if (!parts.length) return [{ kind: 'done' }]
  const out: Stage[] = []
  parts.forEach((_, i) => out.push({ kind: 'ask', i }, { kind: 'part', i }))
  out.push({ kind: 'compose' }, { kind: 'done' })
  return out
}

export function stageMs(stage: Stage, node: TeamNode): number {
  if (stage.kind === 'ask') return 1100
  if (stage.kind === 'compose') return 900
  if (stage.kind === 'part') {
    const words = (node.parts?.[stage.i]?.text ?? '').split(/\s+/).length
    return Math.min(2600, 900 + words * 45)
  }
  return 0
}

export function speakingMs(text: string): number {
  return Math.min(9000, Math.round((text.split(/\s+/).length / 2.6) * 1000))
}

/* ------------------------------------------------------------------ */
/* Atoms                                                               */
/* ------------------------------------------------------------------ */

export const TeamContext = createContext<{ team: Team; act: (id: TeamMemberId) => void } | null>(null)

function useTeam() {
  const ctx = useContext(TeamContext)
  if (!ctx) throw new Error('TeamContext missing')
  return ctx
}

export function Face({ id, size, className }: { id: TeamMemberId; size: number; className?: string }) {
  const { team } = useTeam()
  const m = team[id]
  return (
    <span className={cn('relative block shrink-0 overflow-hidden rounded-full bg-paper-2', className)} style={{ width: size, height: size }}>
      <img src={m.portrait} alt="" draggable={false} className="block size-full rounded-full object-cover" style={{ objectPosition: m.focus }} />
    </span>
  )
}

export function TypingDots() {
  return (
    <span aria-hidden className="inline-flex items-center gap-[3px] align-middle">
      <span className="tm-dot size-1 rounded-full bg-current" />
      <span className="tm-dot size-1 rounded-full bg-current [animation-delay:150ms]" />
      <span className="tm-dot size-1 rounded-full bg-current [animation-delay:300ms]" />
    </span>
  )
}

export function Wave({ color = '#f0ebe3' }: { color?: string }) {
  return (
    <span aria-hidden className="inline-flex h-3 items-end gap-[2px]">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="tm-bar w-[2px] rounded-full" style={{ background: color, animationDelay: `${i * 110}ms` }} />
      ))}
    </span>
  )
}

export function SourceLine({ source, className }: { source: string; className?: string }) {
  return (
    <p className={cn('flex items-center gap-1 text-[11px] leading-snug text-mist', className)}>
      <Database aria-hidden className="size-3 shrink-0 opacity-70" />
      <span>
        {source} · <span className="italic">simulated</span>
      </span>
    </p>
  )
}

export function ActionButton({ id, small = false }: { id: TeamMemberId; small?: boolean }) {
  const { team, act } = useTeam()
  const m = team[id]
  if (small) {
    return (
      <button type="button" onClick={() => act(id)} className="text-[11px] font-semibold hover:underline" style={{ color: m.color }}>
        {m.action.label} ›
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={() => act(id)}
      className="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-xs font-semibold text-paper shadow-[0_1px_2px_rgba(0,0,0,0.12)] transition-transform hover:-translate-y-px active:scale-[0.98]"
      style={{ background: m.color }}
    >
      {id !== 'lead' && <Face id={id} size={16} />}
      {m.action.label}
    </button>
  )
}

export function Chip({ id, onClick }: { id: SpecialistId; onClick: () => void }) {
  const { team } = useTeam()
  const m = team[id]
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Ask ${m.firstName} directly`}
      className="inline-flex items-center gap-1.5 rounded-[6px] border py-0.5 pr-2 pl-0.5 text-xs font-medium transition-transform hover:-translate-y-px"
      style={{ borderColor: alpha(m.color, 25), background: alpha(m.color, 10), color: m.color }}
    >
      <Face id={id} size={16} />
      {m.firstName} · {m.domain}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Specialist notes inside the path                                    */
/* ------------------------------------------------------------------ */

export function Note({ part, live = false, settled = false, onPick }: { part: TeamPart; live?: boolean; settled?: boolean; onPick: (id: TeamMemberId) => void }) {
  const { team } = useTeam()
  const m = team[part.expert]
  const [open, setOpen] = useState(false)
  const clamp: CSSProperties | undefined =
    settled && !open ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined
  return (
    <div className="ql-rise rounded-[6px] border-l-2 bg-paper-2/50 py-1.5 pr-2 pl-2" style={{ borderColor: m.color }}>
      <button type="button" onClick={() => onPick(part.expert)} className="flex items-center gap-1.5 text-xs font-medium hover:underline" style={{ color: m.color }} title={`Ask ${m.firstName} directly`}>
        <Face id={part.expert} size={16} />
        {m.firstName} · {m.domain}
        {live && <Wave color={m.color} />}
      </button>
      <p style={clamp} onClick={settled ? () => setOpen((v) => !v) : undefined} className={cn('mt-0.5 leading-snug text-ink/85', settled ? 'cursor-pointer text-xs' : 'text-sm')}>
        {part.text}
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <SourceLine source={part.source} />
        {settled && <ActionButton id={part.expert} small />}
      </div>
    </div>
  )
}

export function Handoffs({ node, stage, onPick }: { node: TeamNode; stage: Stage; onPick: (id: TeamMemberId) => void }) {
  const { team } = useTeam()
  const parts = node.parts ?? []
  const revealed = stage.kind === 'done' || stage.kind === 'compose' ? parts.length : stage.kind === 'part' ? stage.i + 1 : stage.i
  const asking = stage.kind === 'ask' ? stage.i : null
  const lead = team.lead.firstName
  return (
    <div className="relative mt-2 flex flex-col gap-1.5" role="group" aria-label="Handoffs">
      {stage.kind === 'done' && <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">How {lead} got there</p>}
      {parts.map((p, i) => {
        const m = team[p.expert]
        if (i < revealed) return <Note key={p.expert} part={p} onPick={onPick} live={stage.kind === 'part' && stage.i === i} settled={stage.kind === 'done'} />
        if (asking === i)
          return (
            <div key={p.expert} className="ql-rise flex items-center gap-2 text-xs" style={{ color: m.color }}>
              <Face id="lead" size={16} />
              <span aria-hidden>→</span>
              <Face id={p.expert} size={16} />
              <span className="font-medium">
                {lead} is asking {m.firstName} ({m.domain}) <TypingDots />
              </span>
            </div>
          )
        return null
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* The dark avatar area, for specialists and handoffs                  */
/* ------------------------------------------------------------------ */

export type StageMode = 'idle' | 'speaking' | 'handoff' | 'thinking'

/** Fixed avatar stage height. Every expert and every state uses the same geometry. */
export const STAGE_H = 'h-[252px]'
const CREAM = '#f0ebe3'
export const STAGE_BG = 'radial-gradient(circle at 50% 34%, #3a342c, transparent 62%), #14171d'

/**
 * The one avatar stage layout, shared by the lead (idle, connecting, paused)
 * and every specialist. Fixed slots, top to bottom: badges (top corners),
 * a 70px portrait ring at top 26px, name, one-line role, one-line place,
 * three reserved lines for "What I know", and the status pill bottom-left.
 * Nothing here wraps into another slot, so the portrait never moves.
 */
export function StageFrame({
  portrait,
  name,
  role,
  place,
  knows,
  status,
  statusIcon,
  topLeft,
  simulated = false,
}: {
  portrait: ReactNode
  name: ReactNode
  role: string
  place: string
  knows: string
  status: string
  statusIcon?: ReactNode
  topLeft?: ReactNode
  simulated?: boolean
}) {
  return (
    <div className="absolute inset-0" style={{ background: STAGE_BG }}>
      {topLeft && <div className="absolute top-2 left-2">{topLeft}</div>}
      {simulated && (
        <span className="absolute top-2 right-2 rounded-[6px] bg-[#f0ebe3]/10 px-1.5 py-0.5 text-[10px] font-medium tracking-[0.14em] text-[#f0ebe3]/60 uppercase">Simulated</span>
      )}
      <div className="absolute top-[26px] left-1/2 grid size-[70px] -translate-x-1/2 place-items-center" data-stage-portrait>
        {portrait}
      </div>
      <div className="absolute inset-x-4 top-[106px] flex flex-col items-center text-center">
        <span className="block h-[18px] max-w-full truncate text-[13px] leading-[18px] font-medium text-[#f0ebe3]/85">{name}</span>
        <span className="block h-[15px] max-w-full truncate text-[11px] leading-[15px] font-medium tracking-[0.16em] text-[#f0ebe3]/60 uppercase" title={role}>
          {role}
        </span>
        <span className="block h-[17px] max-w-full truncate text-xs leading-[17px] text-[#f0ebe3]/60" title={place}>
          {place}
        </span>
        <span className="mt-1 block h-[45px] overflow-visible max-w-[19rem] text-[11px] leading-[15px] text-[#f0ebe3]/45">What I know: {knows}</span>
      </div>
      <div className="pointer-events-none absolute bottom-2 left-2 flex h-[22px] items-center gap-1.5 rounded-full bg-[#14171d]/55 pr-2.5 pl-2 backdrop-blur-md">
        {statusIcon}
        <span className="text-[11px] font-medium text-[#f0ebe3]/80">{status}</span>
      </div>
    </div>
  )
}

/** The face inside the portrait ring: 64px, with a 3px ring. */
export function StagePortrait({ children, speaking = false, color }: { children: ReactNode; speaking?: boolean; color?: string }) {
  return (
    <span className="relative grid size-[70px] place-items-center">
      {speaking && (
        <>
          <span className="tm-halo absolute -inset-1.5 rounded-full border border-[#f0ebe3]/30" />
          <span className="tm-halo absolute -inset-1.5 rounded-full border border-[#f0ebe3]/20 [animation-delay:700ms]" />
        </>
      )}
      <span
        className={cn('grid size-[70px] place-items-center rounded-full border border-[#f0ebe3]/20 p-[2px]', speaking && 'tm-talk')}
        style={color ? { boxShadow: `0 0 0 2px ${color}` } : undefined}
      >
        {children}
      </span>
    </span>
  )
}

/** Covers the lead's video while a specialist has the floor. The lead's session stays connected underneath. */
export function SpecialistStage({
  speaker,
  mode,
  handoffTo,
  placeName,
  leadHeld = false,
}: {
  speaker: TeamMemberId
  mode: StageMode
  handoffTo: SpecialistId | null
  placeName: string
  /** The lead's live session is connected underneath. */
  leadHeld?: boolean
}) {
  const { team } = useTeam()
  const lead = team.lead
  const handoff = mode === 'handoff' && handoffTo !== null
  // In a handoff the stage shows the specialist being asked, in the same slot.
  const who = handoff ? team[handoffTo] : team[speaker]
  const status =
    mode === 'speaking'
      ? `${who.firstName} is speaking · simulated`
      : handoff
        ? `Asking ${who.firstName} · simulated`
        : mode === 'thinking'
          ? `${who.firstName} is putting it together · simulated`
          : 'Listening · simulated'
  return (
    <StageFrame
      simulated
      topLeft={
        leadHeld ? (
          <span className="flex items-center gap-1.5 rounded-[6px] bg-[#f0ebe3]/10 py-0.5 pr-1.5 pl-1 text-[10px] font-medium text-[#f0ebe3]/70">
            <Face id="lead" size={14} />
            {lead.firstName} live · on hold
          </span>
        ) : undefined
      }
      portrait={
        <span key={`${mode}-${who.id}`} className="ql-fade relative grid place-items-center">
          {handoff && (
            <span className="absolute top-1/2 right-[calc(100%+10px)] flex -translate-y-1/2 items-center gap-2">
              <Face id="lead" size={34} className="opacity-80" />
              <span className="relative h-px w-8 overflow-hidden bg-[#f0ebe3]/15">
                <span className="tm-run absolute inset-y-0 left-0 w-4" style={{ background: `linear-gradient(90deg, transparent, ${who.color}, ${CREAM})` }} />
              </span>
            </span>
          )}
          <StagePortrait speaking={mode === 'speaking'} color={handoff ? who.color : undefined}>
            <Face id={who.id} size={64} />
          </StagePortrait>
        </span>
      }
      name={
        handoff ? (
          <>
            {lead.firstName} is asking {who.firstName} <TypingDots />
          </>
        ) : (
          `${who.firstName}${who.surname ? ` ${who.surname}` : ''}`
        )
      }
      role={who.stageRole}
      place={`for ${placeName}`}
      knows={who.knows}
      status={status}
      statusIcon={mode === 'speaking' ? <Wave /> : <span className={cn('size-1.5 rounded-full', mode === 'idle' ? 'bg-[#f0ebe3]/40' : 'tm-dot bg-[#f0ebe3]/80')} />}
    />
  )
}

/* ------------------------------------------------------------------ */
/* Roster: Rings, in a horizontal scroll strip                         */
/* ------------------------------------------------------------------ */

const ITEM_W = 78
/** Matches gap-1.5 and px-4 / scroll-px-4 on the strip. */
const GAP = 6
const PAD = 16

export function TeamRoster({
  focus,
  consulted,
  onPick,
  speaking = null,
  listening = false,
}: {
  focus: TeamMemberId
  consulted: ReadonlySet<SpecialistId>
  onPick: (id: TeamMemberId) => void
  /** The expert mid-turn, when the roster should lift a face. */
  speaking?: TeamMemberId | null
  /** Show a listening label on everyone who is not speaking. */
  listening?: boolean
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  const [thumb, setThumb] = useState({ size: 1, offset: 0 })
  const settled = useRef(false)

  useEffect(() => {
    const t = window.setTimeout(() => {
      settled.current = true
    }, 600)
    return () => window.clearTimeout(t)
  }, [])

  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const update = () => {
      const max = rail.scrollWidth - rail.clientWidth
      const left = rail.scrollLeft > 4
      const right = rail.scrollLeft < max - 4
      // Bail out when nothing changed, so a resize callback never re-renders for nothing.
      setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
      const size = rail.scrollWidth > 0 ? Math.round((rail.clientWidth / rail.scrollWidth) * 1000) / 1000 : 1
      const offset = max > 0 ? Math.round((rail.scrollLeft / max) * (1 - size) * 1000) / 1000 : 0
      setThumb((prev) => (prev.size === size && prev.offset === offset ? prev : { size, offset }))
    }
    update()
    rail.addEventListener('scroll', update, { passive: true })
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    })
    observer.observe(rail)
    return () => {
      rail.removeEventListener('scroll', update)
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  // Keep the selected expert in view, landing on a snap point so the strip's
  // proximity snapping doesn't pull it back.
  useLayoutEffect(() => {
    const rail = railRef.current
    const idx = TEAM_ORDER.indexOf(focus)
    if (!rail || idx < 0) return
    const step = ITEM_W + GAP
    const start = idx * step
    const need = PAD + start + ITEM_W + PAD - rail.clientWidth
    const target = rail.scrollLeft > start ? start : need > rail.scrollLeft ? Math.min(start, Math.ceil(need / step) * step) : null
    if (target === null) return
    if (!settled.current) {
      rail.style.scrollBehavior = 'auto'
      rail.scrollLeft = target
      rail.style.scrollBehavior = ''
    } else rail.scrollTo({ left: target, behavior: 'smooth' })
  }, [focus])

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const at = Math.max(0, TEAM_ORDER.indexOf(focus))
    let next = -1
    if (event.key === 'ArrowRight') next = Math.min(TEAM_ORDER.length - 1, at + 1)
    else if (event.key === 'ArrowLeft') next = Math.max(0, at - 1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = TEAM_ORDER.length - 1
    if (next < 0) return
    event.preventDefault()
    const id = TEAM_ORDER[next]!
    onPick(id)
    event.currentTarget.querySelector<HTMLElement>(`[data-expert="${id}"]`)?.focus({ preventScroll: true })
  }

  const fade = 18
  const mask = `linear-gradient(to right, ${edges.left ? 'transparent' : '#000'} 0, #000 ${fade}px, #000 calc(100% - ${fade}px), ${edges.right ? 'transparent' : '#000'} 100%)`

  return (
    <div className="-mx-4 shrink-0">
      <div
        ref={railRef}
        role="tablist"
        aria-label="Expert team"
        onKeyDown={onKeyDown}
        className="no-scrollbar flex snap-x snap-proximity scroll-px-4 gap-1.5 overflow-x-auto overscroll-x-contain scroll-smooth px-4 py-1.5"
        style={{ maskImage: mask, WebkitMaskImage: mask }}
      >
        {TEAM_ORDER.map((id) => (
          <RingItem
            key={id}
            id={id}
            on={focus === id}
            consulted={id !== 'lead' && consulted.has(id)}
            speaking={speaking === id}
            listening={listening && speaking !== id}
            onPick={onPick}
          />
        ))}
      </div>
      <ScrollLine railRef={railRef} size={thumb.size} offset={thumb.offset} />
    </div>
  )
}

function RingItem({
  id,
  on,
  consulted,
  speaking,
  listening,
  onPick,
}: {
  id: TeamMemberId
  on: boolean
  consulted: boolean
  speaking: boolean
  listening: boolean
  onPick: (id: TeamMemberId) => void
}) {
  const { team } = useTeam()
  const m = team[id]
  const lead = id === 'lead'
  const ring = `0 0 0 ${on || speaking ? 2.5 : 1.5}px ${m.color}, 0 0 0 ${on || speaking ? 7 : 5}px ${alpha(m.color, on || speaking ? 18 : 12)}`
  return (
    <button
      type="button"
      role="tab"
      data-expert={id}
      data-speaking={speaking ? 'true' : 'false'}
      data-listening={listening ? 'true' : 'false'}
      aria-selected={on}
      tabIndex={on ? 0 : -1}
      aria-label={`${m.firstName}, ${m.domain}${listening ? ', listening' : speaking ? ', speaking' : ''}`}
      title={`${m.firstName} · ${m.domain}\nWhat I know: ${whatTheyKnow(m)}`}
      onClick={() => onPick(id)}
      className="group relative flex shrink-0 snap-start flex-col items-center gap-1 rounded-[6px] px-1 pt-2 pb-1.5 outline-none transition-colors hover:bg-ink/[0.03] focus-visible:ring-2 focus-visible:ring-ink/25"
      style={{ width: ITEM_W }}
    >
      <span className="relative">
        <span
          className={cn(
            'block rounded-full p-[2px] transition-transform duration-300 group-hover:scale-105 group-hover:-translate-y-0.5',
            (on || speaking) && 'scale-105',
            speaking && '-translate-y-1',
          )}
          style={{ boxShadow: ring }}
        >
          <Face id={id} size={lead ? 40 : 38} />
        </span>
        {consulted && (
          <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-paper" style={{ background: m.color }} title={`${m.firstName} helped with this answer`} />
        )}
      </span>
      <span className={cn('mt-0.5 max-w-full truncate text-[11px] leading-tight whitespace-nowrap', on || lead || speaking ? 'font-semibold text-ink' : 'font-medium text-ink/85')}>{m.firstName}</span>
      <span className="max-w-full truncate text-[10px] leading-none font-semibold whitespace-nowrap" style={{ color: lead && !listening && !speaking ? 'var(--color-mist)' : m.color }}>
        {speaking ? 'Speaking' : listening ? 'Listening' : m.tag}
      </span>
    </button>
  )
}

/** The map legend's scroll line. */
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
      className="group/line relative mx-auto mt-0.5 flex h-3 w-[min(10rem,45%)] cursor-pointer touch-none items-center"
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

