import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react'
import { PathCard } from '@/components/PathCard'
import { useIssueCatalog } from '@/hooks/useIssueCatalog'
import { historicalObservations } from '@/lib/place/history'
import {
  askQuestion,
  nextQuestions,
  rootQuestions,
  type QuestionLists,
  type QuestionOffer,
  type QuestionStep,
} from '@/lib/place/questions'
import { anchorFromBorough, anchorFromIssue, buildPlaceUnderstanding } from '@/lib/place/understanding'
import { TIME_WINDOWS, windowById } from '@/lib/place/window'
import { cn } from '@/lib/utils'
import type { PlaceUnderstanding, TimeWindowId } from '@/types/place'

/**
 * Question lab: ten ways to show where you are in the place expert's
 * question tree, each a working mock of the lower left panel at its true
 * width. Every variant walks the real graph in lib/place/questions.ts over a
 * seeded place. Design lab only: simulated data, no live avatar.
 */

/* ------------------------------------------------------------------ */
/* Motion                                                              */
/* ------------------------------------------------------------------ */

/* Motion classes (.ql-*) live in index.css, shared with the live PathCard. */

const EASE = 'ease-[cubic-bezier(0.32,0.72,0,1)]'
const stagger = (i: number): CSSProperties => ({ animationDelay: `${i * 32}ms` })

/* ------------------------------------------------------------------ */
/* Shared tree state                                                   */
/* ------------------------------------------------------------------ */

type Dir = 'forward' | 'back' | 'jump' | 'none'

interface Command {
  id: number
  path: readonly QuestionStep[]
}

interface Tree {
  u: PlaceUnderstanding
  path: readonly QuestionStep[]
  current: QuestionStep | null
  parent: QuestionStep | null
  lists: QuestionLists
  roots: readonly QuestionOffer[]
  asked: ReadonlySet<string>
  dir: Dir
  sig: string
  deeper: (offer: QuestionOffer) => void
  sideways: (offer: QuestionOffer) => void
  topic: (offer: QuestionOffer) => void
  /** Keep the first n steps. 0 returns to the start. */
  to: (n: number) => void
  back: () => void
}

function useTree(u: PlaceUnderstanding, command: Command | null): Tree {
  const [path, setPath] = useState<readonly QuestionStep[]>([])
  const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set())
  const [dir, setDir] = useState<Dir>('none')

  const go = (next: readonly QuestionStep[], d: Dir) => {
    setDir(d)
    setPath(next)
    if (next.length) {
      setAsked((prev) => {
        const out = new Set(prev)
        for (const step of next) out.add(step.key)
        return out
      })
    }
  }

  useEffect(() => {
    if (!command) return
    if (command.path.length === 0) {
      setAsked(new Set())
      setDir('back')
      setPath([])
      return
    }
    go(command.path, 'forward')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command])

  const lists = useMemo(() => nextQuestions(u, path), [u, path])
  const roots = useMemo(() => rootQuestions(u), [u])
  const ask = (offer: QuestionOffer, base: readonly QuestionStep[], d: Dir) => go([...base, askQuestion(u, offer)], d)

  return {
    u,
    path,
    current: path[path.length - 1] ?? null,
    parent: path[path.length - 2] ?? null,
    lists,
    roots,
    asked,
    dir,
    sig: path.map((step) => step.key).join('>') || 'start',
    deeper: (offer) => ask(offer, path, 'forward'),
    sideways: (offer) => ask(offer, path.slice(0, -1), 'jump'),
    topic: (offer) => ask(offer, [], 'jump'),
    to: (n) => go(path.slice(0, n), 'back'),
    back: () => go(path.slice(0, -1), 'back'),
  }
}

const slide = (dir: Dir) => (dir === 'forward' ? 'ql-fwd' : dir === 'back' ? 'ql-back' : 'ql-fade')

/** How many more levels the first deeper thread offers from here. */
function levelsAhead(u: PlaceUnderstanding, path: readonly QuestionStep[]): number {
  let walk = [...path]
  let n = 0
  while (n < 8) {
    const next = nextQuestions(u, walk).deeper[0]
    if (!next) break
    walk = [...walk, askQuestion(u, next)]
    n += 1
  }
  return n
}

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[10px] font-medium tracking-[0.16em] text-mist uppercase', className)}>{children}</p>
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-[820px] w-[22rem] max-w-full flex-col gap-2.5 overflow-hidden rounded-[10px] border border-line bg-paper p-3 shadow-[0_1px_2px_rgba(0,0,0,0.06),0_12px_32px_rgba(0,0,0,0.08)]">
      {children}
    </div>
  )
}

/** Stand-in for the live expert video: same 4:3 frame and portrait as the real panel. */
function AvatarStub({ t }: { t: Tree }) {
  return (
    <div className="relative grid aspect-[4/3] w-full shrink-0 place-items-center overflow-hidden rounded-[8px] bg-[radial-gradient(circle_at_50%_40%,#3a342c,transparent_65%),#14171d]">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="relative grid size-14 place-items-center rounded-full border border-[#f0ebe3]/20 bg-[#f0ebe3]/10 text-[#f0ebe3] shadow-[0_0_30px_6px_rgba(255,244,228,0.08)] backdrop-blur-md">
          <span className="absolute inset-0 rounded-full border border-[#f0ebe3]/25 motion-safe:animate-ping [animation-duration:2.4s]" />
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="8.5" r="3.75" />
            <path d="M4.75 20c.9-3.6 3.75-5.75 7.25-5.75s6.35 2.15 7.25 5.75" />
          </svg>
        </span>
        <span className="text-[11px] font-medium tracking-[0.16em] text-[#f0ebe3]/60 uppercase">Expert for {t.u.place.name}</span>
        <span className="-mt-1.5 text-[11px] text-[#f0ebe3]/45">Video placeholder</span>
      </div>
    </div>
  )
}

/** The expert's answer. Clamped with Read more, or in a scroll area. */
function Answer({
  t,
  mode = 'clamp',
  lines = 4,
  bare = false,
  showQuestion = true,
}: {
  t: Tree
  mode?: 'clamp' | 'scroll'
  lines?: number
  bare?: boolean
  showQuestion?: boolean
}) {
  const text = t.current?.answer ?? t.u.greeting
  const [open, setOpen] = useState(false)
  const [over, setOver] = useState(false)
  const ref = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => setOpen(false), [text])
  useLayoutEffect(() => {
    const el = ref.current
    if (el && !open && mode === 'clamp') setOver(el.scrollHeight > el.clientHeight + 1)
  }, [text, open, mode])
  const clamp: CSSProperties | undefined =
    mode === 'clamp' && !open
      ? { display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical', overflow: 'hidden' }
      : undefined
  return (
    <div className={cn('shrink-0', !bare && 'rounded-[8px] border border-line bg-elevated/60 px-3 py-2.5')}>
      {!bare && <Eyebrow>Place expert</Eyebrow>}
      <div
        key={text}
        className={cn(
          'ql-fade',
          !bare && 'mt-1',
          mode === 'scroll' && 'panel-scroll max-h-[7.25rem] overflow-y-auto pr-1 [mask-image:linear-gradient(to_bottom,black_80%,transparent)]',
          mode === 'scroll' && 'pb-3',
        )}
      >
        {showQuestion && t.current && <p className="text-[11.5px] leading-snug text-mist">{t.current.label}</p>}
        <p ref={ref} style={clamp} className={cn('text-[13.5px] leading-relaxed text-ink', showQuestion && t.current && 'mt-0.5')}>
          {text}
        </p>
        {mode === 'clamp' && (over || open) && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="mt-1 rounded-[6px] text-[11.5px] font-medium text-sea hover:underline"
          >
            {open ? 'Show less' : 'Read more'}
          </button>
        )}
      </div>
    </div>
  )
}

function Opt({
  offer,
  t,
  onPick,
  glyph,
  index = 0,
  className,
}: {
  offer: QuestionOffer
  t: Tree
  onPick: (offer: QuestionOffer) => void
  glyph?: ReactNode
  index?: number
  className?: string
}) {
  const seen = t.asked.has(offer.key)
  return (
    <li className="ql-rise" style={stagger(index)}>
      <button
        type="button"
        onClick={() => onPick(offer)}
        className={cn(
          'group flex w-full items-start gap-2 rounded-[6px] px-2 py-1.5 text-left text-[13px] leading-snug transition-colors duration-200 hover:bg-elevated/80',
          seen ? 'text-ink/55' : 'text-ink/90',
          className,
        )}
      >
        <span className="min-w-0 flex-1">{offer.label}</span>
        {seen ? (
          <span aria-label="Asked before" className="mt-px shrink-0 text-[11px] text-sea">✓</span>
        ) : (
          glyph && (
            <span aria-hidden className={cn('mt-px shrink-0 text-mist/70 transition-transform duration-200 group-hover:translate-x-0.5', EASE)}>
              {glyph}
            </span>
          )
        )}
      </button>
    </li>
  )
}

function Crumbs({ t, className, start = 'Start' }: { t: Tree; className?: string; start?: string }) {
  return (
    <nav aria-label="Question path" className={cn('flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] leading-snug', className)}>
      <button type="button" onClick={() => t.to(0)} className="rounded-[6px] px-1 py-0.5 text-mist hover:bg-elevated/80 hover:text-ink">
        {start}
      </button>
      {t.path.map((step, i) => (
        <span key={step.key} className="flex items-center gap-x-1">
          <span aria-hidden className="text-mist/60">›</span>
          {i === t.path.length - 1 ? (
            <span aria-current="step" className="px-1 py-0.5 font-medium text-ink">{step.crumb}</span>
          ) : (
            <button type="button" onClick={() => t.to(i + 1)} className="rounded-[6px] px-1 py-0.5 text-mist hover:bg-elevated/80 hover:text-ink">
              {step.crumb}
            </button>
          )}
        </span>
      ))}
    </nav>
  )
}

function Scroll({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('panel-scroll min-h-0 flex-1 overflow-y-auto', className)}>{children}</div>
}

const Back = ({ size = 'size-4' }: { size?: string }) => (
  <svg viewBox="0 0 16 16" className={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M10 3.5 5.5 8l4.5 4.5" />
  </svg>
)

/* ------------------------------------------------------------------ */
/* 1 — Conversation thread                                             */
/* ------------------------------------------------------------------ */

function V1({ t }: { t: Tree }) {
  let n = 0
  return (
    <Panel>
      <AvatarStub t={t} />
      <Scroll className="flex flex-col gap-2">
        {t.path.length > 0 && (
          <ol className="flex flex-col gap-1">
            {t.path.slice(0, -1).map((step, i) => (
              <li key={step.key} className="ql-rise" style={stagger(i)}>
                <button
                  type="button"
                  onClick={() => t.to(i + 1)}
                  title="Return to this question"
                  className="flex w-full items-center gap-2 rounded-[6px] border border-line bg-elevated/45 px-2 py-1 text-left text-[11.5px] text-mist transition-colors hover:border-ink/15 hover:text-ink"
                >
                  <span className="grid size-4 shrink-0 place-items-center rounded-[4px] bg-paper-2 text-[9.5px] font-semibold text-ink/70">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{step.label}</span>
                  <span aria-hidden className="text-[10px]">↺</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        <Answer t={t} />
        <div key={t.sig} className="flex flex-col gap-2.5 pb-1">
          {t.path.length === 0 ? (
            <div>
              <Eyebrow className="px-2 pb-1">Ask the expert</Eyebrow>
              <ul>{t.lists.explore.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} index={n++} />)}</ul>
            </div>
          ) : (
            <>
              {t.lists.deeper.length > 0 && (
                <div>
                  <Eyebrow className="px-2 pb-1">Ask next</Eyebrow>
                  <ul>{t.lists.deeper.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.deeper} glyph="›" index={n++} />)}</ul>
                </div>
              )}
              {t.lists.related.length > 0 && (
                <div>
                  <Eyebrow className="px-2 pb-1">Or instead</Eyebrow>
                  <ul>{t.lists.related.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.sideways} index={n++} />)}</ul>
                </div>
              )}
              <button type="button" onClick={() => t.to(0)} className="mx-2 self-start rounded-[6px] text-[11.5px] font-medium text-sea hover:underline">
                Start a new thread
              </button>
            </>
          )}
        </div>
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 2 — Drill-in stack                                                  */
/* ------------------------------------------------------------------ */

function V2({ t }: { t: Tree }) {
  const depth = t.path.length
  const backLabel = t.parent?.crumb ?? 'Start'
  let n = 0
  return (
    <Panel>
      <AvatarStub t={t} />
      <div className="grid h-9 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-line">
        <div>
          {depth > 0 && (
            <button
              key={`b-${t.sig}`}
              type="button"
              onClick={t.back}
              className="ql-fade -ml-1 flex max-w-[7rem] items-center gap-0.5 rounded-[6px] px-1 py-1 text-[12.5px] font-medium text-sea hover:bg-sea-soft"
            >
              <Back />
              <span className="truncate">{backLabel}</span>
            </button>
          )}
        </div>
        <p key={`t-${t.sig}`} className={cn('max-w-[9rem] truncate text-center font-serif text-[15px] tracking-tight', slide(t.dir))}>
          {t.current?.crumb ?? t.u.place.name}
        </p>
        <div className="flex items-center justify-end gap-1" aria-label={`Level ${depth}`}>
          {Array.from({ length: Math.max(depth, 1) + (t.lists.deeper.length ? 1 : 0) }, (_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 rounded-[2px] transition-all duration-300',
                EASE,
                i < depth - 1 ? 'w-1.5 bg-ink/35' : i === depth - 1 ? 'w-3.5 bg-sea' : 'w-1.5 bg-ink/12',
              )}
            />
          ))}
        </div>
      </div>
      <Answer t={t} showQuestion />
      <Scroll>
        <div key={t.sig} className={cn('flex flex-col gap-3 pb-1', slide(t.dir))}>
          {depth === 0 ? (
            <ul className="divide-y divide-line overflow-hidden rounded-[8px] border border-line bg-elevated/55">
              {t.roots.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} glyph="›" index={n++} className="rounded-none py-2" />)}
            </ul>
          ) : (
            <>
              {t.lists.deeper.length > 0 ? (
                <ul className="divide-y divide-line overflow-hidden rounded-[8px] border border-line bg-elevated/55">
                  {t.lists.deeper.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.deeper} glyph="›" index={n++} className="rounded-none py-2" />)}
                </ul>
              ) : (
                <p className="px-2 text-[12px] text-mist">End of this thread. Step back or pick a sibling.</p>
              )}
              {t.lists.related.length > 0 && (
                <div>
                  <Eyebrow className="px-2 pb-1">Also under {t.parent?.crumb ?? 'Start'}</Eyebrow>
                  <ul>{t.lists.related.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.sideways} index={n++} />)}</ul>
                </div>
              )}
              <button type="button" onClick={() => t.to(0)} className="mx-2 self-start text-[11.5px] font-medium text-sea hover:underline">
                All topics
              </button>
            </>
          )}
        </div>
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 3 — Outline map                                                     */
/* ------------------------------------------------------------------ */

function V3({ t }: { t: Tree }) {
  const [open, setOpen] = useState(true)
  const depth = t.path.length
  const indent = (level: number): CSSProperties => ({ paddingLeft: `${level * 14 + 6}px` })
  let n = 0
  return (
    <Panel>
      <AvatarStub t={t} />
      <Answer t={t} lines={3} />
      <Scroll className="flex flex-col gap-2.5">
        <div className="rounded-[8px] border border-line bg-elevated/45">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
          >
            <Eyebrow className="flex-1">Your path{depth ? ` · ${depth} ${depth === 1 ? 'level' : 'levels'}` : ''}</Eyebrow>
            <span aria-hidden className={cn('text-[11px] text-mist transition-transform duration-300', EASE, open ? 'rotate-180' : '')}>▾</span>
          </button>
          {!open ? (
            <Crumbs t={t} className="ql-fade px-1.5 pb-2" />
          ) : (
            <div key={t.sig} className="ql-drop relative pb-2">
              <span aria-hidden className="absolute top-0 bottom-3 left-[12px] w-px bg-line" />
              <button type="button" onClick={() => t.to(0)} style={indent(0)} className={cn('relative flex w-full items-center gap-2 py-1 text-left text-[12px]', depth === 0 ? 'font-semibold text-ink' : 'text-mist hover:text-ink')}>
                <span className={cn('relative size-2 shrink-0 rounded-[2px]', depth === 0 ? 'ql-here bg-sea' : 'bg-ink/30')} />
                {t.u.place.name}
              </button>
              {t.path.map((step, i) => {
                const here = i === depth - 1
                return (
                  <button
                    key={step.key}
                    type="button"
                    onClick={() => t.to(i + 1)}
                    style={indent(i + 1)}
                    className={cn('relative flex w-full items-center gap-2 py-1 pr-2 text-left text-[12px]', here ? 'font-semibold text-ink' : 'text-mist hover:text-ink')}
                  >
                    <span aria-hidden className="absolute h-px w-2.5 bg-line" style={{ left: `${i * 14 + 12}px` }} />
                    <span className={cn('relative size-2 shrink-0 rounded-[2px]', here ? 'ql-here bg-sea' : 'bg-ink/30')} />
                    <span className={cn('truncate', here && 'rounded-[4px] bg-sea-soft px-1.5 py-0.5 text-sea')}>{step.crumb}</span>
                  </button>
                )
              })}
              <ul className="mt-0.5">
                {(depth === 0 ? t.roots : t.lists.deeper).map((o) => (
                  <li key={o.key} className="ql-rise" style={{ ...stagger(n++), ...indent(depth + 1) }}>
                    <button type="button" onClick={() => (depth === 0 ? t.topic(o) : t.deeper(o))} className={cn('flex w-full items-start gap-2 rounded-[6px] py-1 pr-2 text-left text-[12.5px] leading-snug hover:bg-elevated', t.asked.has(o.key) ? 'text-ink/55' : 'text-ink/90')}>
                      <span aria-hidden className="mt-[5px] size-2 shrink-0 rounded-[2px] border border-ink/35" />
                      <span className="flex-1">{o.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {t.lists.related.length > 0 && (
                <ul className="mt-1">
                  {t.lists.related.map((o) => (
                    <li key={o.key} className="ql-rise" style={{ ...stagger(n++), ...indent(depth) }}>
                      <button type="button" onClick={() => t.sideways(o)} className="flex w-full items-start gap-2 rounded-[6px] py-0.5 pr-2 text-left text-[11.5px] leading-snug text-mist hover:bg-elevated hover:text-ink">
                        <span aria-hidden className="mt-[5px] size-1.5 shrink-0 rounded-[2px] bg-ink/20" />
                        <span className="flex-1">{o.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        {depth > 0 && t.lists.explore.length > 0 && (
          <div>
            <Eyebrow className="px-2 pb-1">Other branches</Eyebrow>
            <ul>{t.lists.explore.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} index={n++} />)}</ul>
          </div>
        )}
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 4 — Topic rail                                                      */
/* ------------------------------------------------------------------ */

function V4({ t }: { t: Tree }) {
  const rootId = t.path[0]?.id ?? null
  const rail = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = rail.current?.querySelector<HTMLElement>('[data-active="true"]')
    el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [rootId])
  const within = t.path.slice(1)
  let n = 0
  return (
    <Panel>
      <AvatarStub t={t} />
      <div className="relative shrink-0">
        <div ref={rail} className="ql-rail flex gap-1 overflow-x-auto rounded-[8px] border border-line bg-elevated/45 p-1">
          {t.roots.map((o) => {
            const active = o.id === rootId
            return (
              <button
                key={o.key}
                type="button"
                data-active={active}
                onClick={() => (active ? t.to(1) : t.topic(o))}
                className={cn(
                  'shrink-0 rounded-[6px] px-2 py-1 text-[11.5px] whitespace-nowrap transition-all duration-300',
                  EASE,
                  active ? 'bg-elevated font-semibold text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12),0_4px_10px_rgba(0,0,0,0.05)]' : 'text-mist hover:text-ink',
                )}
              >
                {o.crumb}
              </button>
            )
          })}
        </div>
        <span aria-hidden className="pointer-events-none absolute inset-y-px right-px w-6 rounded-r-[8px] bg-gradient-to-l from-paper to-transparent" />
      </div>
      <Answer t={t} />
      <Scroll>
        <div key={t.sig} className="flex flex-col gap-2.5 pb-1">
          {rootId === null ? (
            <p className="ql-fade px-2 text-[12px] leading-snug text-mist">Pick a topic above to begin. Each one opens its own thread.</p>
          ) : (
            <>
              {within.length > 0 && (
                <nav className="flex flex-wrap items-center gap-x-1 px-1 text-[11px]">
                  <button type="button" onClick={() => t.to(1)} className="rounded-[6px] px-1 py-0.5 text-mist hover:bg-elevated/80 hover:text-ink">{t.path[0]?.crumb}</button>
                  {within.map((step, i) => (
                    <span key={step.key} className="flex items-center gap-x-1">
                      <span aria-hidden className="text-mist/60">›</span>
                      {i === within.length - 1 ? (
                        <span className="px-1 py-0.5 font-medium text-ink">{step.crumb}</span>
                      ) : (
                        <button type="button" onClick={() => t.to(i + 2)} className="rounded-[6px] px-1 py-0.5 text-mist hover:bg-elevated/80 hover:text-ink">{step.crumb}</button>
                      )}
                    </span>
                  ))}
                </nav>
              )}
              {t.lists.deeper.length > 0 && (
                <div>
                  <Eyebrow className="px-2 pb-1">Go deeper</Eyebrow>
                  <ul>{t.lists.deeper.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.deeper} glyph="›" index={n++} />)}</ul>
                </div>
              )}
              {t.lists.related.length > 0 && (
                <div>
                  <Eyebrow className="px-2 pb-1">Also in {t.parent?.crumb ?? t.path[0]?.crumb}</Eyebrow>
                  <ul>{t.lists.related.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.sideways} index={n++} />)}</ul>
                </div>
              )}
            </>
          )}
        </div>
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 5 — Depth meter                                                     */
/* ------------------------------------------------------------------ */

function V5({ t }: { t: Tree }) {
  const depth = t.path.length
  const ahead = useMemo(() => levelsAhead(t.u, t.path), [t.u, t.path])
  const total = Math.max(1, depth + ahead)
  let n = 0
  return (
    <Panel>
      <AvatarStub t={t} />
      <Answer t={t} />
      <div className="shrink-0 rounded-[8px] border border-line bg-elevated/45 px-2.5 pt-2 pb-1.5">
        <div className="flex items-baseline justify-between">
          <Eyebrow>{depth === 0 ? 'Start' : `Level ${depth} of ${total}`}</Eyebrow>
          <span className="text-[10.5px] text-mist">{ahead > 0 ? `${ahead} more ${ahead === 1 ? 'level' : 'levels'} below` : depth ? 'Deepest point' : ''}</span>
        </div>
        <div className="mt-1.5 flex gap-1">
          {Array.from({ length: total }, (_, i) => (
            <button
              key={i}
              type="button"
              disabled={i >= depth}
              onClick={() => t.to(i + 1)}
              aria-label={i < depth ? `Back to level ${i + 1}` : `Level ${i + 1}`}
              className={cn(
                'h-1.5 flex-1 rounded-[2px] transition-all duration-500',
                EASE,
                i < depth - 1 ? 'bg-ink/40 hover:bg-ink/70' : i === depth - 1 ? 'bg-sea' : 'bg-ink/10',
              )}
            />
          ))}
        </div>
        <Crumbs t={t} className="mt-1 -ml-1" />
      </div>
      <Scroll>
        <div key={t.sig} className="flex flex-col gap-2.5 pb-1">
          {depth === 0 ? (
            <div>
              <Eyebrow className="px-2 pb-1">Choose a starting point</Eyebrow>
              <ul>{t.roots.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} glyph="›" index={n++} />)}</ul>
            </div>
          ) : (
            <>
              {t.lists.deeper.length > 0 && (
                <div>
                  <Eyebrow className="px-2 pb-1">Down to level {depth + 1}</Eyebrow>
                  <ul>{t.lists.deeper.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.deeper} glyph="↓" index={n++} />)}</ul>
                </div>
              )}
              {t.lists.related.length > 0 && (
                <div>
                  <Eyebrow className="px-2 pb-1">Stay on level {depth}</Eyebrow>
                  <ul>{t.lists.related.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.sideways} glyph="→" index={n++} />)}</ul>
                </div>
              )}
              <div>
                <Eyebrow className="px-2 pb-1">Back to level 1</Eyebrow>
                <ul>{t.lists.explore.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} glyph="↑" index={n++} />)}</ul>
              </div>
            </>
          )}
        </div>
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 6 — Nested accordion                                                */
/* ------------------------------------------------------------------ */

function V6({ t }: { t: Tree }) {
  const depth = t.path.length
  const pad = (level: number): CSSProperties => ({ marginLeft: `${level * 12}px` })
  let n = 0
  return (
    <Panel>
      <AvatarStub t={t} />
      <p className="shrink-0 px-1 text-[11px] text-mist">Answers open inside the question you asked.</p>
      <Scroll>
        <div className="flex flex-col pb-1">
          {depth === 0 ? (
            <>
              <div className="mx-1 mb-2 rounded-[8px] border border-line bg-elevated/55 px-3 py-2.5 text-[13px] leading-relaxed">{t.u.greeting}</div>
              <ul>{t.roots.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} glyph="+" index={n++} />)}</ul>
            </>
          ) : (
            <>
              {t.path.map((step, i) => {
                const here = i === depth - 1
                return (
                  <div key={step.key} style={pad(i)} className={cn('border-l pl-2', here ? 'border-sea' : 'border-line')}>
                    <button
                      type="button"
                      onClick={() => (here ? t.back() : t.to(i + 1))}
                      aria-expanded={here}
                      className={cn('flex w-full items-start gap-2 rounded-[6px] px-1.5 py-1.5 text-left leading-snug hover:bg-elevated/80', here ? 'text-[13.5px] font-semibold text-ink' : 'text-[12px] text-mist')}
                    >
                      <span aria-hidden className={cn('mt-px w-3 shrink-0 text-center transition-transform duration-300', EASE, here && 'rotate-90 text-sea')}>›</span>
                      <span className="flex-1">{step.label}</span>
                    </button>
                    {here && (
                      <div key={t.sig} className="ql-drop pb-1.5 pl-6">
                        <Answer t={t} bare showQuestion={false} lines={5} />
                        {t.lists.deeper.length > 0 && (
                          <ul className="mt-1.5 border-l border-dashed border-sea/40 pl-1">
                            {t.lists.deeper.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.deeper} glyph="+" index={n++} className="text-[12.5px]" />)}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
              {t.lists.related.length > 0 && (
                <div style={pad(depth - 1)} className="mt-1 border-l border-line pl-2">
                  <ul>{t.lists.related.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.sideways} glyph="+" index={n++} className="text-[12px] text-mist" />)}</ul>
                </div>
              )}
              <div className="mt-3 border-t border-line pt-2">
                <Eyebrow className="px-2 pb-1">Other topics</Eyebrow>
                <ul>{t.lists.explore.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} index={n++} />)}</ul>
              </div>
            </>
          )}
        </div>
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 7 — Path card timeline                                              */
/* ------------------------------------------------------------------ */

function V7({ t }: { t: Tree }) {
  return (
    <Panel>
      <AvatarStub t={t} />
      <PathCard t={t} />
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 8 — You are here + Next                                             */
/* ------------------------------------------------------------------ */

function Divider({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-2 pt-1.5 pb-1">
      <span className="text-[10px] font-medium tracking-[0.16em] whitespace-nowrap text-mist uppercase">{children}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  )
}

function V8({ t }: { t: Tree }) {
  const depth = t.path.length
  const trail = t.path.slice(0, -1).map((step) => step.crumb)
  let n = 0
  return (
    <Panel>
      <AvatarStub t={t} />
      <Answer t={t} mode="scroll" />
      <div className="shrink-0 rounded-[8px] border border-line bg-elevated/70 px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Eyebrow>You are here</Eyebrow>
            <p key={t.sig} className={cn('truncate font-serif text-[17px] leading-tight tracking-tight', slide(t.dir))}>
              {t.current?.crumb ?? t.u.place.name}
            </p>
          </div>
          {depth > 0 && (
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={t.back} aria-label="Back one step" className="grid size-7 place-items-center rounded-[6px] border border-line bg-paper text-ink/80 transition-colors hover:text-ink">
                <Back size="size-3.5" />
              </button>
              <button type="button" onClick={() => t.to(0)} className="h-7 rounded-[6px] border border-line bg-paper px-2 text-[11px] font-medium text-ink/80 transition-colors hover:text-ink">
                Start
              </button>
            </div>
          )}
        </div>
        <p className="mt-0.5 truncate text-[11px] text-mist">
          {depth === 0 ? 'Start of every thread' : `Step ${depth}${trail.length ? ` · via ${trail.join(' › ')}` : ''}`}
        </p>
      </div>
      <Scroll>
        <div key={t.sig} className="pb-1">
          {depth === 0 ? (
            <>
              <Divider>Next</Divider>
              <ul>{t.roots.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} glyph="›" index={n++} />)}</ul>
            </>
          ) : (
            <>
              {t.lists.deeper.length > 0 && (
                <>
                  <Divider>Next · deeper</Divider>
                  <ul>{t.lists.deeper.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.deeper} glyph="↓" index={n++} />)}</ul>
                </>
              )}
              {t.lists.related.length > 0 && (
                <>
                  <Divider>Next · alongside</Divider>
                  <ul>{t.lists.related.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.sideways} glyph="→" index={n++} />)}</ul>
                </>
              )}
              <Divider>Next · new topic</Divider>
              <ul>{t.lists.explore.map((o) => <Opt key={o.key} offer={o} t={t} onPick={t.topic} glyph="↗" index={n++} />)}</ul>
            </>
          )}
        </div>
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 9 — Lens switcher                                                   */
/* ------------------------------------------------------------------ */

type Lens = 'deeper' | 'related' | 'explore'

function V9({ t }: { t: Tree }) {
  const depth = t.path.length
  const auto: Lens = depth === 0 ? 'explore' : t.lists.deeper.length ? 'deeper' : t.lists.related.length ? 'related' : 'explore'
  const [lens, setLens] = useState<Lens>(auto)
  useEffect(() => setLens(auto), [t.sig, auto])
  const lenses: { id: Lens; label: string; items: readonly QuestionOffer[]; pick: (o: QuestionOffer) => void }[] = [
    { id: 'deeper', label: 'Deeper', items: depth ? t.lists.deeper : [], pick: t.deeper },
    { id: 'related', label: 'Alongside', items: depth ? t.lists.related : [], pick: t.sideways },
    { id: 'explore', label: 'New topic', items: depth ? t.lists.explore : t.roots, pick: t.topic },
  ]
  const index = lenses.findIndex((l) => l.id === lens)
  const active = lenses[index] ?? lenses[2]!
  return (
    <Panel>
      <AvatarStub t={t} />
      <Answer t={t} />
      <div className="flex shrink-0 items-center gap-1">
        {depth > 0 && (
          <button type="button" onClick={t.back} aria-label="Back one step" className="grid size-6 shrink-0 place-items-center rounded-[6px] text-mist hover:bg-elevated hover:text-ink">
            <Back size="size-3.5" />
          </button>
        )}
        <Crumbs t={t} className="min-w-0 flex-1" />
      </div>
      <div className="relative grid shrink-0 grid-cols-3 rounded-[8px] border border-line bg-paper-2/80 p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)]">
        <span
          aria-hidden
          className={cn('absolute top-1 bottom-1 rounded-[6px] border border-ink/8 bg-elevated shadow-[0_1px_3px_rgba(0,0,0,0.14),0_4px_12px_rgba(0,0,0,0.06)] transition-[left] duration-300', EASE)}
          style={{ left: `calc(0.25rem + ${index} * ((100% - 0.5rem) / 3))`, width: 'calc((100% - 0.5rem) / 3)' }}
        />
        {lenses.map((l) => (
          <button
            key={l.id}
            type="button"
            disabled={l.items.length === 0}
            onClick={() => setLens(l.id)}
            className={cn('relative z-10 py-1.5 text-[11.5px] transition-colors disabled:opacity-35', l.id === lens ? 'font-semibold text-ink' : 'text-mist hover:text-ink')}
          >
            {l.label}
            <span className="ml-1 text-[10px] text-mist tabular-nums">{l.items.length}</span>
          </button>
        ))}
      </div>
      <Scroll>
        <ul key={`${t.sig}-${lens}`} className="pb-1">
          {active.items.map((o, i) => <Opt key={o.key} offer={o} t={t} onPick={active.pick} glyph={lens === 'deeper' ? '›' : undefined} index={i} />)}
        </ul>
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* 10 — Focus                                                          */
/* ------------------------------------------------------------------ */

function V10({ t }: { t: Tree }) {
  const depth = t.path.length
  const [more, setMore] = useState(false)
  useEffect(() => setMore(false), [t.sig])
  const all: { offer: QuestionOffer; pick: (o: QuestionOffer) => void }[] =
    depth === 0
      ? t.roots.map((offer) => ({ offer, pick: t.topic }))
      : [
          ...t.lists.deeper.map((offer) => ({ offer, pick: t.deeper })),
          ...t.lists.related.map((offer) => ({ offer, pick: t.sideways })),
          ...t.lists.explore.map((offer) => ({ offer, pick: t.topic })),
        ]
  const shown = more ? all : all.slice(0, 3)
  return (
    <Panel>
      <AvatarStub t={t} />
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={t.back}
          disabled={depth === 0}
          aria-label="Back"
          className="grid size-7 shrink-0 place-items-center rounded-[6px] border border-line bg-elevated/60 text-ink transition-opacity disabled:opacity-0"
        >
          <Back size="size-3.5" />
        </button>
        <p key={t.sig} className={cn('min-w-0 flex-1 truncate font-serif text-[18px] tracking-tight', slide(t.dir))}>
          {t.current?.crumb ?? t.u.place.name}
        </p>
        {depth > 1 && (
          <button type="button" onClick={() => t.to(0)} className="shrink-0 text-[11px] text-mist hover:text-ink">Start over</button>
        )}
      </div>
      <Answer t={t} lines={5} />
      <Scroll>
        <ol key={t.sig} className="flex flex-col gap-1 pb-1">
          {shown.map(({ offer, pick }, i) => (
            <li key={offer.key} className="ql-rise" style={stagger(i)}>
              <button
                type="button"
                onClick={() => pick(offer)}
                className="group flex w-full items-start gap-3 rounded-[8px] px-2 py-2.5 text-left transition-colors hover:bg-elevated/80"
              >
                <span className="mt-px font-serif text-[15px] leading-none text-mist tabular-nums group-hover:text-sea">{i + 1}</span>
                <span className={cn('flex-1 text-[14px] leading-snug', t.asked.has(offer.key) ? 'text-ink/55' : 'text-ink')}>{offer.label}</span>
              </button>
            </li>
          ))}
          {all.length > 3 && (
            <li>
              <button type="button" onClick={() => setMore((v) => !v)} className="mx-2 mt-1 text-[11.5px] font-medium text-sea hover:underline">
                {more ? 'Fewer questions' : `${all.length - 3} more questions`}
              </button>
            </li>
          )}
        </ol>
      </Scroll>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */
/* Lab                                                                 */
/* ------------------------------------------------------------------ */

const VARIANTS: { name: string; note: string; pick?: boolean; View: (props: { t: Tree }) => ReactElement }[] = [
  { name: 'Conversation thread', note: 'Earlier questions fold into numbered chips above the answer, so the path reads like a chat you can rewind.', View: V1 },
  { name: 'Drill-in stack', note: 'iOS navigation: a titled screen per level, a back button naming the parent, depth bars, and a slide each way.', View: V2 },
  { name: 'Outline map', note: 'A collapsible mini-tree draws the whole path with the current node lit and its children hanging beneath.', View: V3 },
  { name: 'Topic rail', note: 'Root topics live in a legend-style rail, so the top level is always one tap away; depth sits beneath.', View: V4 },
  { name: 'Depth meter', note: 'A segmented meter says “level 2 of 4” using the real depth ahead; tap a filled segment to climb back.', View: V5 },
  { name: 'Nested accordion', note: 'Each answer opens inside its question and children nest on a guide line, so place is shown by indentation.', View: V6 },
  { name: 'Path card', note: 'One card holds the journey as a vertical timeline ending in the live answer; next steps are tiles below.', View: V7 },
  { name: 'You are here + Next', note: 'A pinned location block with back and start, then one Next list split by direction: deeper, alongside, new.', pick: true, View: V8 },
  { name: 'Lens switcher', note: 'A three-way segmented lens shows one direction at a time, so the list never overflows the small space.', View: V9 },
  { name: 'Focus', note: 'Only a back arrow, a title and three numbered suggestions. Everything else is one “more” tap away.', View: V10 },
]

const PLACES = [
  { ward: 'Marylebone', borough: 'Westminster' },
  { ward: 'Camden Town', borough: 'Camden' },
  { ward: 'West Hackney', borough: 'Hackney' },
  { ward: 'Angel', borough: 'Islington' },
] as const

const DEMO = ['challenges', 'challenges.worst', 'cat.council', 'cat.time'] as const

function demoSteps(u: PlaceUnderstanding): QuestionStep[] {
  const out: QuestionStep[] = []
  for (const id of DEMO) {
    const l = nextQuestions(u, out)
    const offer = [...l.deeper, ...l.related, ...l.explore].find((item) => item.id === id)
    if (!offer) break
    out.push(askQuestion(u, offer))
  }
  return out
}

function Variant({ index, u, command }: { index: number; u: PlaceUnderstanding; command: Command | null }) {
  const v = VARIANTS[index]!
  const t = useTree(u, command)
  return (
    <section className="flex flex-col rounded-[10px] border border-line bg-paper/70 p-4 shadow-[0_10px_30px_rgba(0,0,0,0.06)]">
      <div className="flex items-baseline gap-2">
        <span className="font-serif text-lg text-mist tabular-nums">{index + 1}</span>
        <h2 className="text-[15px] font-semibold">{v.name}</h2>
        {v.pick && <span className="ml-auto rounded-[6px] bg-sea-soft px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-sea uppercase">Our pick</span>}
      </div>
      <p className="mt-1 mb-3 min-h-[2.6rem] w-[22rem] max-w-full text-[12px] leading-snug text-mist">{v.note}</p>
      <v.View t={t} />
    </section>
  )
}

export function QuestionLab() {
  const { issues } = useIssueCatalog()
  const record = useMemo(() => [...issues, ...historicalObservations(issues)], [issues])
  const [placeIndex, setPlaceIndex] = useState(0)
  const [windowId, setWindowId] = useState<TimeWindowId>('6m')
  const [night, setNight] = useState(false)
  const [command, setCommand] = useState<Command | null>(null)
  const [demoAt, setDemoAt] = useState<number | null>(null)
  const timers = useRef<number[]>([])
  const seq = useRef(0)

  useLayoutEffect(() => {
    document.documentElement.dataset.uiTheme = night ? 'night' : 'day'
  }, [night])

  const u = useMemo(() => {
    const place = PLACES[placeIndex] ?? PLACES[0]
    const seed = issues.find((issue) => issue.neighbourhood === place.ward && issue.borough === place.borough)
    const anchor = seed ? anchorFromIssue(seed) : anchorFromBorough(place.borough)
    return buildPlaceUnderstanding(record, anchor, null, Date.now(), windowById(windowId))
  }, [issues, placeIndex, record, windowId])

  const stop = () => {
    for (const id of timers.current) window.clearTimeout(id)
    timers.current = []
    setDemoAt(null)
  }
  useEffect(() => stop, [])

  const send = (path: readonly QuestionStep[]) => setCommand({ id: ++seq.current, path })
  const reset = () => {
    stop()
    send([])
  }
  const steps = useMemo(() => (u ? demoSteps(u) : []), [u])
  const play = () => {
    reset()
    steps.forEach((_, i) => {
      timers.current.push(
        window.setTimeout(() => {
          send(steps.slice(0, i + 1))
          setDemoAt(i + 1)
          if (i === steps.length - 1) timers.current.push(window.setTimeout(() => setDemoAt(null), 1400))
        }, 700 + i * 1300),
      )
    })
    setDemoAt(0)
  }
  const switchContext = (fn: () => void) => {
    stop()
    setCommand(null)
    fn()
  }

  const control = 'h-8 rounded-[6px] border border-line bg-elevated/70 px-2.5 text-[12px] text-ink shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-colors hover:bg-elevated'

  return (
    <main className="ql-lab min-h-dvh bg-paper-2 px-6 py-10 text-ink">
      <div className="mx-auto max-w-[96rem]">
        <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Citizenry · Question lab · Design lab, simulated data</p>
        <h1 className="mt-1 font-serif text-4xl tracking-tight">Knowing where you are in a question tree</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mist">
          Ten working mocks of the lower left panel at its true 22rem width. Each walks the real question graph over a seeded place: go deeper,
          step back, return to the start or jump topic. The dark 4:3 block stands in for the live expert video, at its real size. All figures are simulated; council lines are illustrative.
        </p>

        <div className="sticky top-0 z-20 -mx-6 mt-6 flex flex-wrap items-center gap-2 border-b border-line bg-paper-2/90 px-6 py-3 backdrop-blur">
          <label className="flex items-center gap-1.5 text-[12px] text-mist">
            Place
            <select className={control} value={placeIndex} onChange={(e) => switchContext(() => setPlaceIndex(Number(e.target.value)))}>
              {PLACES.map((p, i) => <option key={p.ward} value={i}>{p.ward}, {p.borough}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-[12px] text-mist">
            Window
            <select className={control} value={windowId} onChange={(e) => switchContext(() => setWindowId(e.target.value as TimeWindowId))}>
              {TIME_WINDOWS.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </select>
          </label>
          <span className="mx-1 h-5 w-px bg-line" />
          <button type="button" className={control} onClick={reset}>Reset all</button>
          <button
            type="button"
            className={cn(control, 'border-sea/30 bg-sea text-white hover:bg-sea/90')}
            onClick={demoAt === null ? play : reset}
            disabled={steps.length === 0}
          >
            {demoAt === null ? 'Play demo path' : 'Stop demo'}
          </button>
          <span className="text-[11.5px] text-mist">
            {['Start', ...steps.map((s) => s.crumb)].map((c, i) => (
              <span key={`${c}-${i}`} className={cn(demoAt !== null && i === demoAt && 'font-semibold text-sea')}>
                {i > 0 && ' › '}
                {c}
              </span>
            ))}
          </span>
          <button type="button" className={cn(control, 'ml-auto')} onClick={() => setNight((v) => !v)}>
            {night ? 'Day panels' : 'Night panels'}
          </button>
        </div>

        {!u ? (
          <p className="mt-10 text-sm text-mist">No seeded observations for this place.</p>
        ) : (
          <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(24.5rem,1fr))] gap-5">
            {VARIANTS.map((v, i) => (
              <Variant key={`${v.name}-${u.place.id}-${windowId}`} index={i} u={u} command={command} />
            ))}
          </div>
        )}
        <p className="mt-10 text-[11px] text-mist">Design lab only. Nothing here changes the live left panel. Simulated London observations; no council, police or sensor feed is connected.</p>
      </div>
    </main>
  )
}
