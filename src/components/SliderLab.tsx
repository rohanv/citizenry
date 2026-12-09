import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** The seven reading windows, mirrored from the map's time control. */
const STOPS = [
  { short: 'Today', label: 'Today', days: 1 },
  { short: '7d', label: '7 days', days: 7 },
  { short: '1m', label: '1 month', days: 30 },
  { short: '3m', label: '3 months', days: 91 },
  { short: '6m', label: '6 months', days: 183 },
  { short: '1y', label: '1 year', days: 365 },
  { short: 'All', label: 'All time', days: 3650 },
] as const
const LAST = STOPS.length - 1
const pos = (i: number) => (i / LAST) * 100
const EASE = 'ease-[cubic-bezier(0.32,0.72,0,1)]'

function rangeText(i: number) {
  if (i === LAST) return 'Everything recorded'
  if (i === 0) return 'Since midnight'
  const from = new Date(Date.now() - STOPS[i]!.days * 86_400_000)
  return `Since ${from.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
}

/** Shared stepped-slider behaviour: click, drag, keys. Each variant only draws. */
function useStep(initial = 4) {
  const [index, setIndex] = useState(initial)
  const [dragging, setDragging] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const at = (x: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r || !r.width) return index
    return Math.round(Math.min(1, Math.max(0, (x - r.left) / r.width)) * LAST)
  }
  const set = (i: number) => setIndex(Math.min(LAST, Math.max(0, i)))
  const bind = {
    ref,
    role: 'slider' as const,
    tabIndex: 0,
    'aria-valuemin': 0,
    'aria-valuemax': LAST,
    'aria-valuenow': index,
    'aria-valuetext': STOPS[index]!.label,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      setDragging(true)
      set(at(e.clientX))
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (dragging) set(at(e.clientX))
    },
    onPointerUp: () => setDragging(false),
    onPointerCancel: () => setDragging(false),
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') (e.preventDefault(), set(index + 1))
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') (e.preventDefault(), set(index - 1))
    },
  }
  const glide = cn(!dragging && `transition-all duration-300 ${EASE} motion-reduce:transition-none`)
  return { index, set, dragging, bind, glide, stop: STOPS[index]! }
}

function Labels({ index, set, className }: { index: number; set: (i: number) => void; className?: string }) {
  return (
    <div className={cn('relative h-3.5', className)}>
      {STOPS.map((s, i) => (
        <button
          key={s.short}
          type="button"
          tabIndex={-1}
          onClick={() => set(i)}
          className={cn(
            'absolute top-0 -translate-x-1/2 text-[10px] leading-none whitespace-nowrap transition-colors',
            i === index ? 'font-semibold text-ink' : 'text-mist hover:text-ink',
          )}
          style={{ left: `${pos(i)}%` }}
        >
          {s.short}
        </button>
      ))}
    </div>
  )
}

/* 1 — Floating bubble (current) */
function V1() {
  const { index, set, dragging, bind, glide, stop } = useStep()
  const shift = index === 0 ? 22 : index === LAST ? 78 : 50
  return (
    <div className="pt-9">
      <div {...bind} className="group relative h-5 cursor-pointer touch-none outline-none">
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-ink/12" />
        <div className={cn('absolute top-1/2 -left-1 h-2 -translate-y-1/2 rounded-full bg-ink', glide)} style={{ width: `calc(${pos(index)}% + 0.25rem)` }} />
        <div className={cn('pointer-events-none absolute bottom-[calc(100%+8px)]', glide)} style={{ left: `${pos(index)}%`, transform: `translateX(-${shift}%)` }}>
          <span className="block rounded-lg border border-ink/8 bg-paper px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap shadow-[0_2px_8px_rgba(0,0,0,0.1)]">{stop.label}</span>
        </div>
        <span className={cn('absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-ink bg-paper shadow', glide, dragging && 'scale-115')} style={{ left: `${pos(index)}%` }} />
      </div>
      <Labels index={index} set={set} className="mt-1.5" />
    </div>
  )
}

/* 2 — Segmented glide (iOS) */
function V2() {
  const { index, set, bind, glide } = useStep()
  return (
    <div {...bind} className="relative grid cursor-pointer touch-none grid-cols-7 rounded-[8px] border border-line bg-elevated/45 p-1 outline-none">
      <span className={cn('absolute top-1 bottom-1 rounded-[6px] border border-ink/8 bg-paper shadow-[0_1px_3px_rgba(0,0,0,0.15),0_4px_12px_rgba(0,0,0,0.06)]', glide)} style={{ left: `calc(0.25rem + ${index} * ((100% - 0.5rem) / 7))`, width: 'calc((100% - 0.5rem) / 7)' }} />
      {STOPS.map((s, i) => (
        <button key={s.short} type="button" tabIndex={-1} onClick={() => set(i)} className={cn('relative z-10 py-1.5 text-[11px] transition-colors', i === index ? 'font-semibold text-ink' : 'text-mist')}>
          {s.short}
        </button>
      ))}
    </div>
  )
}

/* 3 — Hairline editorial */
function V3() {
  const { index, set, bind, glide, stop } = useStep()
  return (
    <div>
      <p key={stop.label} className="animate-rise font-serif text-[22px] leading-none tracking-tight">{stop.label}</p>
      <div {...bind} className="relative mt-4 h-4 cursor-pointer touch-none outline-none">
        <div className="absolute inset-x-0 top-1/2 h-px bg-ink/20" />
        <div className={cn('absolute top-1/2 left-0 h-px bg-ink', glide)} style={{ width: `${pos(index)}%` }} />
        {STOPS.map((s, i) => (
          <span key={s.short} className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-ink/30" style={{ left: `${pos(i)}%` }} />
        ))}
        <span className={cn('absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink', glide)} style={{ left: `${pos(index)}%` }} />
      </div>
      <Labels index={index} set={set} className="mt-1" />
    </div>
  )
}

/* 4 — Ruler with needle */
function V4() {
  const { index, set, bind, glide, stop } = useStep()
  const ticks = Array.from({ length: LAST * 6 + 1 }, (_, i) => i)
  return (
    <div>
      <div {...bind} className="relative h-10 cursor-pointer touch-none outline-none">
        {ticks.map((t) => {
          const major = t % 6 === 0
          return <span key={t} className={cn('absolute bottom-0 w-px -translate-x-1/2', major ? 'h-4 bg-ink/45' : 'h-2 bg-ink/20')} style={{ left: `${(t / (LAST * 6)) * 100}%` }} />
        })}
        <span className={cn('absolute bottom-0 h-8 w-[2px] -translate-x-1/2 rounded-full bg-[#c2410c]', glide)} style={{ left: `${pos(index)}%` }}>
          <span className="absolute -top-1.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-[#c2410c]" />
        </span>
      </div>
      <Labels index={index} set={set} className="mt-1.5" />
      <p className="mt-2 text-[11px] text-mist">{stop.label} · {rangeText(index)}</p>
    </div>
  )
}

/* 5 — Detent nodes */
function V5() {
  const { index, set, bind, glide } = useStep()
  return (
    <div>
      <div {...bind} className="relative h-6 cursor-pointer touch-none outline-none">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-ink/10" />
        <div className={cn('absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-[#1f6f6a]', glide)} style={{ width: `${pos(index)}%` }} />
        {STOPS.map((s, i) => (
          <span
            key={s.short}
            className={cn(
              'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-all duration-300',
              i === index ? 'size-5 border-[#1f6f6a] bg-paper shadow-[0_0_0_5px_rgba(31,111,106,0.15)]' : i < index ? 'size-2.5 border-[#1f6f6a] bg-[#1f6f6a]' : 'size-2.5 border-ink/20 bg-paper',
            )}
            style={{ left: `${pos(i)}%` }}
          />
        ))}
      </div>
      <Labels index={index} set={set} className="mt-1.5" />
    </div>
  )
}

/* 6 — Capsule fill with label inside */
function V6() {
  const { index, bind, glide, stop } = useStep()
  const min = 18
  return (
    <div {...bind} className="relative h-9 cursor-pointer touch-none overflow-hidden rounded-full bg-ink/8 outline-none">
      <div className={cn('absolute inset-y-0 left-0 flex items-center justify-end rounded-full bg-ink pr-3', glide)} style={{ width: `calc(${min}% + ${(index / LAST) * (100 - min)}%)` }}>
        <span className="text-[12px] font-semibold whitespace-nowrap text-paper">{stop.short}</span>
      </div>
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] text-mist">{index < LAST ? stop.label : ''}</span>
    </div>
  )
}

/* 7 — Bars growing with time */
function V7() {
  const { index, set, bind } = useStep()
  return (
    <div>
      <div {...bind} className="flex h-12 cursor-pointer touch-none items-end justify-between gap-1.5 outline-none">
        {STOPS.map((s, i) => (
          <button
            key={s.short}
            type="button"
            tabIndex={-1}
            onClick={() => set(i)}
            className={cn('flex-1 rounded-md transition-all duration-300', i <= index ? 'bg-ink' : 'bg-ink/12', i === index && 'shadow-[0_0_0_3px_rgba(28,25,21,0.12)]')}
            style={{ height: `${22 + (i / LAST) * 78}%` }}
            aria-label={s.label}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between gap-1.5">
        {STOPS.map((s, i) => (
          <span key={s.short} className={cn('flex-1 text-center text-[10px]', i === index ? 'font-semibold text-ink' : 'text-mist')}>{s.short}</span>
        ))}
      </div>
    </div>
  )
}

/* 8 — Date range scrubber */
function V8() {
  const { index, set, bind, glide } = useStep()
  return (
    <div>
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="font-medium text-ink">{rangeText(index)}</span>
        <span className="text-mist">Now</span>
      </div>
      <div {...bind} className="relative mt-2 h-7 cursor-pointer touch-none outline-none">
        <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-ink/10" />
        <div className={cn('absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-ink', glide)} style={{ left: `${100 - pos(index)}%`, right: 0 }} />
        <span className={cn('absolute top-1/2 h-6 w-3 -translate-x-1/2 -translate-y-1/2 rounded-[5px] border border-ink/15 bg-paper shadow-[0_1px_4px_rgba(0,0,0,0.2)]', glide)} style={{ left: `${100 - pos(index)}%` }}>
          <span className="absolute inset-y-1.5 left-1/2 w-px -translate-x-1/2 bg-ink/30" />
        </span>
        <span className="absolute top-1/2 right-0 size-2 translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" />
      </div>
      <div className="relative mt-1 h-3.5">
        {STOPS.map((s, i) => (
          <button key={s.short} type="button" tabIndex={-1} onClick={() => set(i)} className={cn('absolute -translate-x-1/2 text-[10px] leading-none', i === index ? 'font-semibold text-ink' : 'text-mist')} style={{ left: `${100 - pos(i)}%` }}>
            {s.short}
          </button>
        ))}
      </div>
    </div>
  )
}

/* 9 — Glass knob carrying its label */
function V9() {
  const { index, bind, glide, stop, dragging } = useStep()
  return (
    <div {...bind} className="relative h-10 cursor-pointer touch-none rounded-2xl bg-gradient-to-r from-ink/5 to-ink/15 outline-none">
      <div className="absolute inset-x-6 top-1/2 flex -translate-y-1/2 justify-between">
        {STOPS.map((s) => <span key={s.short} className="size-1 rounded-full bg-ink/25" />)}
      </div>
      <div className="absolute inset-y-1 right-8 left-8">
        <span
          className={cn('absolute inset-y-0 grid w-16 -translate-x-1/2 place-items-center rounded-xl border border-white/70 bg-white/80 text-[12px] font-semibold shadow-[0_2px_10px_rgba(0,0,0,0.12)] backdrop-blur', glide, dragging && 'scale-105')}
          style={{ left: `${pos(index)}%` }}
        >
          {stop.short}
        </span>
      </div>
    </div>
  )
}

/* 10 — Gradient heat with glow */
function V10() {
  const { index, set, bind, glide, stop, dragging } = useStep()
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-semibold">{stop.label}</span>
        <span className="text-[11px] text-mist">{rangeText(index)}</span>
      </div>
      <div {...bind} className="relative mt-3 h-6 cursor-pointer touch-none outline-none">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ink/8" />
        <div className={cn('absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#7fb8b2] via-[#1f6f6a] to-[#1c1915]', glide)} style={{ width: `${pos(index)}%`, backgroundSize: `${index ? (LAST / index) * 100 : 100}% 100%` }} />
        <span className={cn('absolute top-1/2 size-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-paper shadow-[0_0_0_6px_rgba(31,111,106,0.14),0_2px_6px_rgba(0,0,0,0.25)]', glide, dragging && 'shadow-[0_0_0_10px_rgba(31,111,106,0.18),0_2px_6px_rgba(0,0,0,0.25)]')} style={{ left: `${pos(index)}%` }}>
          <span className="absolute inset-[6px] rounded-full bg-[#1f6f6a]" />
        </span>
      </div>
      <Labels index={index} set={set} className="mt-1" />
    </div>
  )
}

const VARIANTS: { name: string; note: string; node: ReactNode }[] = [
  { name: 'Floating bubble', note: 'Your reference: thick track, ringed thumb, value card riding above.', node: <V1 /> },
  { name: 'Segmented glide', note: 'iOS-style pill that slides beneath the chosen label.', node: <V2 /> },
  { name: 'Hairline editorial', note: 'A serif headline value over a fine rule. Quiet and magazine-like.', node: <V3 /> },
  { name: 'Ruler and needle', note: 'Measuring-tape ticks with a single needle; date range below.', node: <V4 /> },
  { name: 'Detent nodes', note: 'Each stop is a node that fills as time is swept up.', node: <V5 /> },
  { name: 'Capsule fill', note: 'Apple volume-style capsule; the fill carries the value.', node: <V6 /> },
  { name: 'Growing bars', note: 'Bar height grows with the length of memory.', node: <V7 /> },
  { name: 'Look-back scrubber', note: 'Anchored at Now and dragged back in time, with the real start date.', node: <V8 /> },
  { name: 'Glass knob', note: 'A frosted knob that holds its own label as it slides.', node: <V9 /> },
  { name: 'Sea gradient', note: 'Fill deepens from sea-green to ink the further back you look.', node: <V10 /> },
]

export function SliderLab() {
  return (
    <main className="min-h-dvh bg-[#e9e4da] px-6 py-10 text-ink">
      <div className="mx-auto max-w-6xl">
        <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Citizenry · Slider lab</p>
        <h1 className="mt-1 font-serif text-4xl tracking-tight">Ten ways to read time</h1>
        <p className="mt-2 max-w-xl text-sm text-mist">
          Each card is the width of the place panel. Click a label, click the track, drag, or focus and use the arrow keys.
        </p>
        <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-5">
          {VARIANTS.map((v, i) => (
            <section key={v.name} className="rounded-[28px] border border-glass bg-paper/95 p-5 shadow-[0_10px_30px_rgba(0,0,0,0.08)]">
              <div className="flex items-baseline gap-2">
                <span className="font-serif text-lg text-mist">{i + 1}</span>
                <h2 className="text-[15px] font-semibold">{v.name}</h2>
              </div>
              <p className="mt-1 min-h-[2.5rem] text-[12px] leading-snug text-mist">{v.note}</p>
              <p className="mt-4 text-[10px] font-medium tracking-[0.16em] text-mist uppercase">Time</p>
              <div className="mt-2 w-[18.5rem] max-w-full select-none">{v.node}</div>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
