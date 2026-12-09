import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { CATEGORY_LIST, CATEGORIES } from '@/data/categories'
import { CategoryIcon } from '@/components/CategoryIcon'
import { CINEMATIC_BEATS } from '@/components/legend/beats'
import { DelightVideoPlayer } from '@/components/legend/DelightVideoPlayer'
import { DELIGHT_CLIP_SRCS, delightClip } from '@/components/legend/delightClips'
import { LegendIconScene, SvgLegendIconScene } from '@/components/legend/LegendIconScene'
import {
  LAB_CONCEPTS,
  LAB_CONCEPT_SRCS,
  LAB_FEATURED_COPY,
  LAB_ICON_OPTIONS,
  type LabIconOption,
  LAB_STATUS,
  LAB_STATUS_LABEL,
  type LabConcept,
  type LabStatus,
} from '@/components/legend/labConcepts'
import { SCENE_MS } from '@/components/legend/scenes'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { IssueCategory } from '@/types/issue'

const LAB_TITLE = 'Citizenry V3 · Animation Lab · Pavements crumble on legend · London'

const STATUS_TONE: Record<LabStatus, string> = {
  done: 'bg-[#2f7d4f]/12 text-[#2f7d4f] ring-[#2f7d4f]/25',
  exploring: 'bg-[#b7791f]/12 text-[#9a6412] ring-[#b7791f]/30',
  not_started: 'bg-ink/5 text-mist ring-line',
}

function StatusPill({ status, className }: { status: LabStatus; className?: string }) {
  return (
    <span
      data-lab-status={status}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-1.5 py-px text-[10px] font-medium tracking-wide ring-1',
        STATUS_TONE[status],
        className,
      )}
    >
      {LAB_STATUS_LABEL[status]}
    </span>
  )
}

function readUrl(): { category: IssueCategory; concept: string | null } {
  const params = new URLSearchParams(window.location.search)
  const raw = params.get('cat')
  const cat = raw === 'pavements' ? 'damaged_pavements' : raw
  const known = CATEGORY_LIST.some((item) => item.id === cat)
  return {
    category: known ? (cat as IssueCategory) : 'potholes',
    concept: params.get('concept'),
  }
}

function writeUrl(category: IssueCategory, concept: string | null) {
  const params = new URLSearchParams(window.location.search)
  params.set('page', 'animation-lab')
  params.set('cat', category)
  if (concept) params.set('concept', concept)
  else params.delete('concept')
  window.history.replaceState(null, '', `${window.location.pathname}?${params}`)
}

/**
 * One concept clip on its own small stage. Rests on the legend icon; on play it
 * mounts the clip with a fresh URL so the animated WebP restarts from frame one,
 * and swaps back to the icon when the clip ends (its last frame is the icon).
 */
function ConceptStage({
  category,
  concept,
  run,
  highlighted,
  onPlay,
}: {
  category: IssueCategory
  concept: LabConcept
  run: number
  highlighted: boolean
  onPlay: () => void
}) {
  const [phase, setPhase] = useState<'rest' | 'loading' | 'playing' | 'held' | 'leaving'>('rest')
  const timer = useRef(0)
  const color = CATEGORIES[category].color
  const hold = concept.ending === 'hold'

  useEffect(() => {
    if (!run) return
    if (concept.scene) {
      setPhase('playing')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setPhase('rest'), concept.ms)
    } else setPhase('loading')
    return () => window.clearTimeout(timer.current)
  }, [run])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const intro = Boolean(concept.introFade)

  const started = () => {
    setPhase('playing')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPhase(hold ? 'held' : 'rest'), concept.ms)
  }

  /** Hold ending: deselect cross-fades back to rest, or just stays when rest is the last frame. */
  const deselect = () => {
    window.clearTimeout(timer.current)
    if (concept.restIsEnd) {
      setPhase('rest')
      return
    }
    setPhase('leaving')
    timer.current = window.setTimeout(() => setPhase('rest'), HOLD_FADE_MS)
  }

  const selected = hold && (phase === 'loading' || phase === 'playing' || phase === 'held')
  const showClip = phase !== 'rest'
  const showRest =
    phase === 'rest' || phase === 'loading' || phase === 'leaving' || (intro && phase === 'playing')
  const restStyle: CSSProperties | undefined = intro
    ? {
        // Same as the legend's hold player: the clip shows at full strength underneath and the
        // rest icon fades out on top, so the cross-fade never dips in opacity.
        zIndex: 1,
        opacity: phase === 'playing' ? 0 : 1,
        transition: phase === 'playing' ? `opacity ${INTRO_FADE_MS}ms ease-out` : 'none',
      }
    : undefined
  const clipTransition =
    phase === 'leaving'
      ? `opacity ${HOLD_FADE_MS}ms ease`
      : 'none'

  const sep = concept.src.includes('?') ? '&' : '?'
  return (
    <article
      data-concept={concept.id}
      data-phase={phase}
      className="flex min-w-0 flex-col rounded-[24px] border bg-elevated/80 p-4"
      style={{
        borderColor: highlighted ? color : 'var(--color-line)',
        boxShadow: highlighted ? `inset 0 0 0 1px ${color}` : undefined,
      }}
    >
      <div className="relative mx-auto aspect-square w-full max-w-[240px] overflow-hidden rounded-[20px] border border-line bg-paper">
        <div className="absolute bottom-0 inset-x-0 h-[3px] bg-ink/10">
          {phase === 'playing' ? (
            <div
              key={run}
              className="lab-progress h-full origin-left"
              style={{ backgroundColor: color, animationDuration: `${concept.ms}ms` }}
            />
          ) : null}
        </div>
        <div className="absolute inset-[6%]">
          {showRest ? (
            concept.restSrc ? (
              <img
                data-concept-rest
                src={concept.restSrc}
                alt=""
                draggable={false}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 size-full select-none object-contain"
                style={restStyle}
              />
            ) : (
              <CategoryIcon category={category} className="absolute inset-0 size-full" />
            )
          ) : null}
          {showClip && concept.scene ? (
            <div
              key={run}
              data-concept-clip
              className="pointer-events-none absolute inset-0"
              style={{ '--lg-size': '100%' } as CSSProperties}
            >
              <SvgLegendIconScene category={category} />
            </div>
          ) : showClip ? (
            <img
              key={run}
              data-concept-clip
              src={`${concept.src}${sep}play=${run}`}
              alt=""
              draggable={false}
              aria-hidden="true"
              onLoad={phase === 'loading' ? started : undefined}
              onError={() => setPhase('rest')}
              className="pointer-events-none absolute inset-0 size-full select-none object-contain"
              style={{
                opacity: phase === 'leaving' || phase === 'loading' ? 0 : 1,
                transition: clipTransition,
              }}
            />
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <p className="font-serif text-[1.25rem] leading-tight tracking-tight">
          {concept.current || concept.featured ? null : (
            <span className="mr-1.5 text-mist uppercase">{concept.id}</span>
          )}
          {concept.name}
        </p>
        <p className="shrink-0 text-xs text-mist tabular-nums">
          {concept.note ?? ''}
          {seconds(concept.ms)}
          {hold ? ' + hold' : ''}
        </p>
      </div>
      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-mist">{concept.summary}</p>
      <Button
        type="button"
        variant="ink"
        size="sm"
        className="mt-3 w-full"
        onClick={selected ? deselect : onPlay}
        aria-pressed={hold ? selected : undefined}
      >
        {hold
          ? selected
            ? concept.restIsEnd
              ? 'Deselect (stays)'
              : 'Deselect (fade back)'
            : 'Select (play + hold)'
          : phase === 'rest'
            ? 'Play'
            : 'Replay'}
      </Button>
    </article>
  )
}

const HOLD_FADE_MS = 320
const INTRO_FADE_MS = 200

/** Current icon next to proposed rest / held icons, for sign-off. Nothing here changes the legend. */
function IconCompare({ category, items }: { category: IssueCategory; items: readonly LabIconOption[] }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <figure className="rounded-[20px] border border-line bg-elevated/80 p-3">
        <div className="relative mx-auto aspect-square w-full max-w-[150px] rounded-[16px] border border-line bg-[#f5f0e8] p-[8%]">
          <CategoryIcon category={category} className="size-full" />
        </div>
        <figcaption className="mt-2 text-center text-xs text-mist">Current legend icon</figcaption>
      </figure>
      {items.map((item) => (
        <figure key={item.src} data-icon-option={item.id} className="rounded-[20px] border border-line bg-elevated/80 p-3">
          <div className="relative mx-auto aspect-square w-full max-w-[150px] rounded-[16px] border border-line bg-[#f5f0e8] p-[8%]">
            <img src={item.src} alt={item.label} className="size-full object-contain" draggable={false} />
          </div>
          <figcaption className="mt-2 text-center text-xs text-mist">{item.label}</figcaption>
        </figure>
      ))}
    </div>
  )
}

/** Same sprite set the legend warms before a click. Kept here so the lab's first play is instant. */
const SCENE_SPRITES = [
  'bench_frame',
  'bench_seat',
  'drainage_drop',
  'drainage_puddle',
  'fly_bag',
  'fly_trash',
  'graffiti_can',
  'graffiti_mist',
  'noise_horn',
  'noise_waves',
  'overgrowth_crown',
  'pavement_piece',
  'pothole_base',
  'pothole_cone',
]

const stageStyle = {
  width: 'min(320px, 100%)',
  height: 320,
  '--lg-size': '240px',
} as CSSProperties

function seconds(ms: number) {
  return `${(ms / 1000).toFixed(1)}s`
}

function clock(at: number, ms: number) {
  return `${(at * ms / 1000).toFixed(2)}s`
}

export function AnimationLab() {
  const [initial] = useState(readUrl)
  const [category, setCategory] = useState<IssueCategory>(initial.category)
  const [focusConcept, setFocusConcept] = useState<string | null>(initial.concept)
  const [conceptRuns, setConceptRuns] = useState<Record<string, number>>(() =>
    initial.concept ? { [initial.concept]: 1 } : {},
  )
  const [playKey, setPlayKey] = useState(1)
  const [playing, setPlaying] = useState(true)
  const [step, setStep] = useState(0)

  const meta = CATEGORIES[category]
  const beat = CINEMATIC_BEATS[category]
  const ms = delightClip(category)?.ms ?? SCENE_MS[category]
  const clip = delightClip(category)
  const active = playing ? step : -1
  const allConcepts = LAB_CONCEPTS[category] ?? []
  const featured = allConcepts.filter((item) => item.featured)
  const reference = allConcepts.filter((item) => !item.featured)
  const concepts = reference.filter((item) => !item.current)
  const iconOptions = LAB_ICON_OPTIONS[category] ?? []
  const featuredCopy = LAB_FEATURED_COPY[category]
  const currentClip = allConcepts.find((item) => item.current)
  const status = LAB_STATUS[category]
  const order = CATEGORY_LIST.findIndex((item) => item.id === category)
  const doneCount = CATEGORY_LIST.filter((item) => LAB_STATUS[item.id] === 'done').length

  useEffect(() => {
    const previous = document.title
    document.title = LAB_TITLE
    return () => {
      document.title = previous
    }
  }, [])

  useEffect(() => {
    const srcs = [
      ...SCENE_SPRITES.map((name) => `/icons/anim/${name}.png`),
      ...CATEGORY_LIST.map((item) => `/icons/${item.id}.png`),
    ]
    for (const src of srcs) {
      const img = new Image()
      img.src = src
    }
    for (const src of LAB_CONCEPT_SRCS) {
      const img = new Image()
      img.src = src
    }
    for (const src of DELIGHT_CLIP_SRCS) {
      const video = document.createElement('video')
      video.preload = 'auto'
      video.muted = true
      video.src = src
    }
  }, [])

  useEffect(() => {
    const steps = CINEMATIC_BEATS[category].steps
    const duration = delightClip(category)?.ms ?? SCENE_MS[category]
    const timers = steps.map((item, index) =>
      window.setTimeout(() => setStep(index), item.at * duration),
    )
    const end = window.setTimeout(() => setPlaying(false), duration + 40)
    return () => {
      timers.forEach((id) => window.clearTimeout(id))
      window.clearTimeout(end)
    }
  }, [category, playKey])

  const play = (next: IssueCategory) => {
    setPlaying(true)
    setStep(0)
    if (next !== category) {
      setFocusConcept(null)
      setConceptRuns({})
    }
    setCategory(next)
    setPlayKey((key) => key + 1)
    writeUrl(next, next === category ? focusConcept : null)
  }

  const stepBy = (delta: number) => {
    const n = CATEGORY_LIST.length
    play(CATEGORY_LIST[(order + delta + n) % n].id)
  }

  const playConcept = (id: string) => {
    setFocusConcept(id)
    setConceptRuns((runs) => ({ ...runs, [id]: (runs[id] ?? 0) + 1 }))
    writeUrl(category, id)
  }

  const playAllConcepts = () => {
    setFocusConcept(null)
    setConceptRuns((runs) =>
      ({ ...runs, ...Object.fromEntries(concepts.map((item) => [item.id, (runs[item.id] ?? 0) + 1])) }),
    )
    writeUrl(category, null)
  }

  return (
    <main className="lab-page relative min-h-dvh overflow-visible bg-paper text-ink">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse at 22% 0%, color-mix(in srgb, ${meta.color} 18%, transparent), transparent 42%)`,
        }}
      />
      <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-8 overflow-visible px-4 py-6 sm:px-8 sm:py-8">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <a
              href="/"
              className="inline-flex h-10 shrink-0 items-center rounded-full border border-line bg-elevated px-3.5 text-sm font-medium text-ink shadow-sm transition-colors hover:bg-paper-2 focus-visible:ring-[3px] focus-visible:ring-sea/40 focus-visible:outline-none"
            >
              ← Map
            </a>
            <div>
              <p className="text-[11px] font-medium tracking-[0.18em] text-mist uppercase">
                Citizenry
              </p>
              <h1 className="mt-1 font-serif text-[1.65rem] leading-none tracking-tight">
                Animation lab
              </h1>
            </div>
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-mist sm:text-right">
            One category at a time. This is the legend click, played large enough to judge.
          </p>
        </header>

        <p className="sr-only" aria-live="polite">
          {playing ? `Playing ${meta.label}` : `${meta.label} ready`}
        </p>

        <div className="grid items-start gap-8 overflow-visible lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-x-12 lg:gap-y-10">
          <section className="order-1 overflow-visible lg:col-start-1 lg:row-start-1" aria-label="Stage">
            <div className="lab-stage relative mx-auto overflow-visible" style={stageStyle}>
              <div className="lab-stage-plate pointer-events-none absolute inset-0 overflow-hidden rounded-[28px] border border-line bg-elevated shadow-[0_30px_70px_-36px_rgb(0_0_0/0.55),0_2px_8px_rgb(0_0_0/0.06)]">
                <div className="absolute bottom-[18%] left-1/2 h-5 w-[46%] -translate-x-1/2 rounded-full bg-ink/10 blur-md" />
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-ink/10">
                  <div
                    key={playKey}
                    className="lab-progress h-full origin-left"
                    style={{
                      backgroundColor: meta.color,
                      animationDuration: `${ms}ms`,
                    }}
                  />
                </div>
              </div>
              <div
                className="absolute overflow-visible"
                style={{
                  width: 'var(--lg-size)',
                  height: 'var(--lg-size)',
                  left: '50%',
                  top: '50%',
                  marginLeft: 'calc(var(--lg-size) / -2)',
                  marginTop: 'calc(var(--lg-size) / -2)',
                }}
              >
                {clip ? (
                  playing ? (
                    clip.hold ? (
                      <LegendIconScene key={`${category}-${playKey}`} category={category} />
                    ) : (
                      <DelightVideoPlayer key={playKey} src={clip.src} announceMissing />
                    )
                  ) : (
                    <CategoryIcon category={category} className="size-full" />
                  )
                ) : playing ? (
                  <LegendIconScene key={`${category}-${playKey}`} category={category} />
                ) : (
                  <CategoryIcon category={category} className="size-full" />
                )}
              </div>
            </div>

            <div className="mx-auto mt-5 w-full max-w-[320px]">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
                    {playing ? 'Playing' : 'Ready'}
                    <StatusPill status={status} className="tracking-wide normal-case" />
                  </p>
                  <p className="mt-1 truncate font-serif text-[1.7rem] leading-none tracking-tight">
                    {meta.label}
                  </p>
                </div>
                <p className="pb-0.5 shrink-0 text-sm text-mist tabular-nums">{seconds(ms)}</p>
              </div>
              <p className="mt-2 text-sm text-mist">{meta.blurb}</p>
              <Button
                type="button"
                variant="ink"
                size="lg"
                className="mt-4 w-full"
                onClick={() => play(category)}
              >
                {playing ? 'Replay' : 'Play'}
              </Button>
              <div className="mt-2 flex items-center justify-between gap-2">
                <Button type="button" variant="paper" size="sm" onClick={() => stepBy(-1)} aria-label="Previous category">
                  ← Prev
                </Button>
                <span className="text-xs text-mist tabular-nums">
                  {order + 1} / {CATEGORY_LIST.length}
                </span>
                <Button type="button" variant="paper" size="sm" onClick={() => stepBy(1)} aria-label="Next category">
                  Next →
                </Button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-mist">
                {clip
                  ? status === 'done'
                    ? 'Stage plays the approved clip wired to the map legend.'
                    : 'Stage plays the clip wired to the map legend today. New concepts below are not wired in.'
                  : 'Stage plays what the map legend does today (placeholder scene). Concepts below are not wired in.'}
              </p>
            </div>
          </section>

          <aside className="order-3 min-w-0 lg:col-start-2 lg:row-start-1 lg:order-2">
            <div className="rounded-[28px] border border-line bg-elevated/80 px-5 py-5 sm:px-6 sm:py-6">
              <div className="flex items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
                  {status === 'done' ? 'Locked beat' : 'Current legend beat'} · {meta.label}
                </p>
              </div>
              <h2 className="mt-3 font-serif text-[2rem] leading-none tracking-tight text-balance">
                {beat.title}
              </h2>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink/80">{beat.summary}</p>
              <ol className="mt-6 border-t border-line pt-4">
                {beat.steps.map((item, index) => {
                  const on = index === active
                  return (
                    <li
                      key={item.label}
                      aria-current={on ? 'step' : undefined}
                      className={cn(
                        'grid grid-cols-[3.25rem_1fr] gap-3 border-l-2 py-2.5 pr-2 pl-3',
                        on ? 'bg-paper/70' : 'border-transparent',
                      )}
                      style={on ? { borderColor: meta.color } : undefined}
                    >
                      <span className="pt-0.5 text-[11px] font-medium text-mist tabular-nums">
                        {clock(item.at, ms)}
                      </span>
                      <div className="min-w-0">
                        <p className={cn('text-sm font-medium', on ? 'text-ink' : 'text-ink/85')}>
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-sm leading-relaxed text-mist">{item.text}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
              <p className="mt-4 text-xs leading-relaxed text-mist">
                Same scene the map legend plays on click. {seconds(ms)} on one shared clock.
              </p>
            </div>
          </aside>

          <nav
            className="order-2 lg:col-span-2 lg:col-start-1 lg:row-start-2"
            aria-label="Categories"
          >
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
                Categories
              </h2>
              <p className="text-xs text-mist">
                {doneCount} of {CATEGORY_LIST.length} done · choosing one plays it
              </p>
            </div>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {CATEGORY_LIST.map((item) => {
                const selected = item.id === category
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-lab-category={item.id}
                      aria-pressed={selected}
                      title={item.blurb}
                      onClick={() => play(item.id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-sea/40 focus-visible:outline-none',
                        selected
                          ? 'border-transparent bg-elevated'
                          : 'border-line bg-paper hover:bg-elevated',
                      )}
                      style={
                        selected
                          ? {
                              boxShadow: `inset 0 0 0 1.5px ${item.color}`,
                              backgroundColor: `color-mix(in srgb, ${item.color} 12%, var(--color-elevated))`,
                            }
                          : undefined
                      }
                    >
                      <CategoryIcon category={item.id} className="size-9 shrink-0" />
                      <span className="flex min-w-0 flex-col items-start gap-0.5">
                        <span className="min-w-0 truncate text-[13px] font-medium">{item.label}</span>
                        <StatusPill status={LAB_STATUS[item.id]} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>

          {featured.length ? (
            <section
              data-lab-featured={category}
              className="order-4 lg:col-span-2 lg:col-start-1 lg:row-start-3"
              aria-label={`${meta.label} featured concept`}
            >
              <div className="mb-3">
                <h2 className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
                  Featured · {meta.label}
                  {featuredCopy ? ` · ${featuredCopy.title}` : ''}
                </h2>
                {featuredCopy ? (
                  <p className="mt-1 max-w-3xl text-sm text-mist">{featuredCopy.blurb}</p>
                ) : null}
              </div>
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
                {featured.map((item) => (
                  <ConceptStage
                    key={`${category}-${item.id}`}
                    category={category}
                    concept={item}
                    run={conceptRuns[item.id] ?? 0}
                    highlighted={focusConcept === item.id}
                    onPlay={() => playConcept(item.id)}
                  />
                ))}
                {iconOptions.length ? (
                  <div className="flex min-w-0 flex-col gap-2">
                    <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
                      Icon change · for approval
                    </p>
                    <IconCompare category={category} items={iconOptions} />
                    <p className="text-xs leading-relaxed text-mist">
                      On a cream chip like the legend.{' '}
                      {status === 'done' ? 'The approved icon is now on the map legend.' : 'The main legend still uses the current icon.'}
                    </p>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {concepts.length ? (
            <section
              data-lab-concepts={category}
              className="order-5 lg:col-span-2 lg:col-start-1 lg:row-start-4"
              aria-label={`${meta.label} concepts`}
            >
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
                    {featured.length ? 'Earlier concepts · for reference' : `Concepts · ${meta.label} · exploring`}
                  </h2>
                  <p className="mt-1 text-sm text-mist">
                    {concepts.length} new options side by side
                    {currentClip ? ', with the current legend clip first for comparison' : ''}. Each
                    starts and ends on the legend icon. New concepts are not wired into the map
                    legend.
                  </p>
                </div>
                <Button type="button" variant="ink" size="sm" onClick={playAllConcepts}>
                  Play all {concepts.length}
                </Button>
              </div>
              <div className={cn('grid gap-4', currentClip ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-3')}>
                {reference.map((item) => (
                  <ConceptStage
                    key={`${category}-${item.id}`}
                    category={category}
                    concept={item}
                    run={conceptRuns[item.id] ?? 0}
                    highlighted={focusConcept === item.id}
                    onPlay={() => playConcept(item.id)}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </main>
  )
}
