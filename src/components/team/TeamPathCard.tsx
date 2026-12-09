import { useLayoutEffect, useRef, type CSSProperties, type ReactNode, type Ref } from 'react'
import { ClampedAnswer } from '@/components/PathCard'
import type { QuestionStep } from '@/lib/place/questions'
import type { TeamNode } from '@/lib/team/bank'
import type { SpecialistId, Team, TeamMemberId } from '@/lib/team/experts'
import { memberTitle } from '@/lib/team/experts'
import { cn } from '@/lib/utils'
import { PanelConversation, type PanelConversationModel } from './PanelConversation'
import { ActionButton, Chip, Face, Handoffs, SourceLine, TypingDots, type Stage } from './TeamUI'

/**
 * The live panel's Path card with the expert team: the same timeline, tiles,
 * Branch off and New path as PathCard.tsx, plus a face on every step, handoff
 * notes, attribution chips, source lines and one simulated action per expert.
 */

export type TeamStep =
  | { kind: 'lead'; key: string; step: QuestionStep }
  | { kind: 'team'; key: string; node: TeamNode }

export const ownerOf = (s: TeamStep): TeamMemberId => (s.kind === 'lead' ? 'lead' : s.node.to)

export interface Tile {
  key: string
  label: string
  asked: boolean
  /** Who answers: one face, or the lead plus the specialists they will ask. */
  faces: readonly TeamMemberId[]
  run: () => void
}

export interface TileGroup {
  title: string
  tiles: readonly Tile[]
}

export interface BranchLink {
  key: string
  crumb: string
  label: string
  run: () => void
}

export interface TeamPathModel {
  team: Team
  placeName: string
  /** The path's first step: the searched address, or the place name. */
  rootLabel: string
  path: readonly TeamStep[]
  focus: TeamMemberId
  /** Playback of the current step, when it is a handoff. */
  stage: Stage
  groups: readonly TileGroup[]
  branch: readonly BranchLink[]
  greeting: string
  /** A specialist's own greeting, when one is focused away from their thread. */
  intro: { id: SpecialistId; text: string } | null
  sig: string
  to: (n: number) => void
  pick: (id: TeamMemberId) => void
}

const stagger = (i: number): CSSProperties => ({ animationDelay: `${i * 32}ms` })

function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[11px] font-medium tracking-[0.16em] text-mist uppercase', className)}>{children}</p>
}

const TILE =
  'flex w-full items-start gap-2 rounded-[6px] border border-line bg-elevated/45 px-2.5 py-2 text-left text-sm leading-snug transition-all duration-200 hover:-translate-y-px hover:border-ink/15 hover:bg-elevated hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)]'

function Faces({ ids }: { ids: readonly TeamMemberId[] }) {
  return (
    <span className="mt-px flex shrink-0 -space-x-1.5">
      {ids.slice(0, 4).map((id) => (
        <Face key={id} id={id} size={18} className="ring-2 ring-paper" />
      ))}
    </span>
  )
}

export function TeamPathCard({
  t,
  footer,
  className,
  rootRef,
  overviewScroll = false,
  conversation,
}: {
  t: TeamPathModel
  footer?: ReactNode
  className?: string
  rootRef?: Ref<HTMLDivElement>
  /** Marks this as the Overview path scroller (reset-to-top + docked separator). */
  overviewScroll?: boolean
  conversation?: PanelConversationModel | null
}) {
  const depth = t.path.length
  const scrollRef = useRef<HTMLDivElement>(null)
  const setRef = (el: HTMLDivElement | null) => {
    scrollRef.current = el
    if (!rootRef) return
    if (typeof rootRef === 'function') rootRef(el)
    else rootRef.current = el
  }
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [t.sig])
  let n = 0
  return (
    <div ref={setRef} data-overview-scroll={overviewScroll ? '' : undefined} className={cn('ql-scope panel-scroll flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto', className)}>
      <div className="shrink-0 rounded-[10px] border border-line bg-elevated/60 px-3 py-2.5">
        <Eyebrow>Your path</Eyebrow>
        <ol className="relative mt-2" aria-label="Question path">
          <span aria-hidden className="absolute top-1.5 bottom-1.5 left-[8.5px] w-px bg-line" />
          <li className="relative flex items-center gap-2.5 pb-1.5">
            <span className="grid w-[18px] shrink-0 place-items-center">
              <span className={cn('relative size-2.5 rounded-[3px]', depth === 0 ? 'ql-here bg-sea' : 'bg-ink/30')} />
            </span>
            <button
              type="button"
              data-path-root
              aria-current={depth === 0 ? 'step' : undefined}
              onClick={() => t.to(0)}
              className={cn('text-sm', depth === 0 ? 'font-semibold text-ink' : 'text-mist hover:text-ink')}
            >
              {t.rootLabel}
            </button>
          </li>
          {t.path.map((s, i) => {
            const here = i === depth - 1
            const owner = ownerOf(s)
            const label = s.kind === 'lead' ? s.step.label : s.node.label
            return (
              <li key={`${s.key}-${i}`} className="ql-rise relative flex items-start gap-2.5 pb-1.5" style={stagger(0)}>
                <span
                  className={cn('relative mt-px shrink-0 rounded-full transition-opacity', !here && 'opacity-70')}
                  style={here ? { boxShadow: `0 0 0 2px var(--color-paper), 0 0 0 3.5px ${t.team[owner].color}` } : undefined}
                  title={`${t.team[owner].firstName} · ${t.team[owner].domain}`}
                >
                  <Face id={owner} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  {here ? (
                    <>
                      <p aria-current="step" className="text-sm leading-snug font-semibold text-ink">
                        {label}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium tracking-[0.16em] uppercase" style={{ color: owner === 'lead' ? 'var(--color-mist)' : t.team[owner].color }}>
                        {t.team[owner].firstName} · {memberTitle(t.team[owner], t.placeName)}
                      </p>
                      <div className="mt-1">
                        {conversation ? <PanelConversation play={conversation} /> : <Current s={s} t={t} />}
                      </div>
                    </>
                  ) : (
                    <button type="button" title={label} onClick={() => t.to(i + 1)} className="block max-w-full truncate text-left text-sm text-mist hover:text-ink">
                      {label}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
        {depth === 0 && !t.intro && <p className="text-[15px] leading-relaxed text-ink" data-expert-greeting>{t.greeting}</p>}
        {t.intro && (
          <div key={t.intro.id} className="ql-fade mt-1 flex items-start gap-2 rounded-[6px] border-l-2 py-1 pl-2" style={{ borderColor: t.team[t.intro.id].color }}>
            <div className="min-w-0">
              <p className="text-[11px] font-medium tracking-[0.16em] uppercase" style={{ color: t.team[t.intro.id].color }}>
                {t.team[t.intro.id].firstName} · {memberTitle(t.team[t.intro.id], t.placeName)}
              </p>
              <p className="mt-0.5 text-[15px] leading-relaxed text-ink">{t.intro.text}</p>
            </div>
          </div>
        )}
        {footer && <div className="mt-2 border-t border-line pt-1.5">{footer}</div>}
      </div>
      <div key={t.sig} className="flex flex-col gap-1.5 pb-1">
        {t.groups.map((g) => (
          <div key={g.title} className="flex flex-col gap-1.5">
            <Eyebrow className="px-1 pt-0.5">{g.title}</Eyebrow>
            {g.tiles.map((o) => (
              <button
                key={o.key}
                type="button"
                data-question={o.key}
                onClick={o.run}
                className={cn(TILE, 'ql-rise', o.asked ? 'text-ink/55' : 'text-ink')}
                style={stagger(n++)}
              >
                <Faces ids={o.faces} />
                <span className="flex-1">{o.label}</span>
                <span aria-hidden className="text-sea">{o.asked ? '✓' : '›'}</span>
              </button>
            ))}
          </div>
        ))}
        {depth > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 px-1 text-xs">
            {t.branch.length > 0 && <span className="text-mist">Branch off:</span>}
            {t.branch.map((o) => (
              <button key={o.key} type="button" title={o.label} onClick={o.run} className="ql-rise text-left text-sea hover:underline" style={stagger(n++)}>
                {o.crumb}
              </button>
            ))}
            <button type="button" onClick={() => t.to(0)} className="ql-rise text-left text-mist hover:text-ink" style={stagger(n++)}>
              New path
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Current({ s, t }: { s: TeamStep; t: TeamPathModel }) {
  if (s.kind === 'lead') {
    return (
      <>
        <ClampedAnswer text={s.step.answer} lines={4} />
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <SourceLine source={`Seeded observations · ${monthNow()}`} />
          <ActionButton id="lead" />
        </div>
      </>
    )
  }
  const node = s.node
  const parts = node.parts ?? []
  if (!parts.length) {
    return (
      <>
        <ClampedAnswer text={node.answer} lines={5} />
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <SourceLine source={node.source} />
          <ActionButton id={node.to} />
        </div>
      </>
    )
  }
  const done = t.stage.kind === 'done'
  const lead = t.team.lead.firstName
  return (
    <>
      {done ? (
        <>
          <ClampedAnswer text={node.answer} lines={5} />
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-mist">With</span>
            {parts.map((p) => (
              <Chip key={p.expert} id={p.expert} onClick={() => t.pick(p.expert)} />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
            <SourceLine source={node.source} />
            <ActionButton id={node.to} />
          </div>
        </>
      ) : (
        <p className="ql-fade text-sm text-mist">
          {t.stage.kind === 'compose' ? `${lead} is putting the answer together` : `${lead} is asking the team`} <TypingDots />
        </p>
      )}
      <Handoffs node={node} stage={t.stage} onPick={t.pick} />
    </>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function monthNow(): string {
  const d = new Date()
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
