import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { QuestionLists, QuestionOffer, QuestionStep } from '@/lib/place/questions'
import { cn } from '@/lib/utils'
import type { PlaceUnderstanding } from '@/types/place'

/**
 * Design V7 "Path card": the question journey as a vertical timeline that
 * ends in the current answer, with next steps as tiles below, Branch off
 * links and New path. Shared by the Question lab and the live left panel so
 * the two cannot drift apart. Motion classes (.ql-*) live in index.css.
 */

export interface PathCardModel {
  u: PlaceUnderstanding
  path: readonly QuestionStep[]
  lists: QuestionLists
  roots: readonly QuestionOffer[]
  asked: ReadonlySet<string>
  /** Changes whenever the path changes. */
  sig: string
  deeper: (offer: QuestionOffer) => void
  sideways: (offer: QuestionOffer) => void
  topic: (offer: QuestionOffer) => void
  /** Keep the first n steps. 0 returns to the start. */
  to: (n: number) => void
}

const stagger = (i: number): CSSProperties => ({ animationDelay: `${i * 32}ms` })

function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[11px] font-medium tracking-[0.16em] text-mist uppercase', className)}>{children}</p>
}

/** The current answer, clamped to a few lines with Read more. */
export function ClampedAnswer({ text, lines = 4 }: { text: string; lines?: number }) {
  const [open, setOpen] = useState(false)
  const [over, setOver] = useState(false)
  const ref = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => setOpen(false), [text])
  useLayoutEffect(() => {
    const el = ref.current
    if (el && !open) setOver(el.scrollHeight > el.clientHeight + 1)
  }, [text, open])
  const clamp: CSSProperties | undefined = open
    ? undefined
    : { display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical', overflow: 'hidden' }
  return (
    <div key={text} className="ql-fade">
      <p ref={ref} style={clamp} className="text-[15px] leading-relaxed text-ink">
        {text}
      </p>
      {(over || open) && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-1 rounded-[6px] text-xs font-medium text-sea hover:underline"
        >
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  )
}

const TILE =
  'flex w-full items-start gap-2 rounded-[6px] border border-line bg-elevated/45 px-2.5 py-2 text-left text-sm leading-snug transition-all duration-200 hover:-translate-y-px hover:border-ink/15 hover:bg-elevated hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)]'

/**
 * The scrolling question area: path card, then next steps. Fills the rest of
 * its column and scrolls inside it, returning to the top when the path changes.
 */
export function PathCard({ t, footer, className }: { t: PathCardModel; footer?: ReactNode; className?: string }) {
  const depth = t.path.length
  const scrollRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [t.sig])
  let n = 0
  return (
    <div ref={scrollRef} className={cn('ql-scope panel-scroll flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto', className)}>
      <div className="shrink-0 rounded-[10px] border border-line bg-elevated/60 px-3 py-2.5">
        <Eyebrow>Your path</Eyebrow>
        <ol className="relative mt-2" aria-label="Question path">
          <span aria-hidden className="absolute top-1.5 bottom-1.5 left-[4.5px] w-px bg-line" />
          <li className="relative flex items-center gap-2.5 pb-1.5">
            <span className={cn('relative size-2.5 shrink-0 rounded-[3px]', depth === 0 ? 'ql-here bg-sea' : 'bg-ink/30')} />
            <button
              type="button"
              aria-current={depth === 0 ? 'step' : undefined}
              onClick={() => t.to(0)}
              className={cn('text-sm', depth === 0 ? 'font-semibold text-ink' : 'text-mist hover:text-ink')}
            >
              {t.u.place.name}
            </button>
          </li>
          {t.path.map((step, i) => {
            const here = i === depth - 1
            return (
              <li key={step.key} className="ql-rise relative flex items-start gap-2.5 pb-1.5" style={stagger(0)}>
                <span className={cn('relative mt-1 size-2.5 shrink-0 rounded-[3px]', here ? 'ql-here bg-sea' : 'bg-ink/30')} />
                <div className="min-w-0 flex-1">
                  {here ? (
                    <>
                      <p aria-current="step" className="text-sm leading-snug font-semibold text-ink">
                        {step.label}
                      </p>
                      <div className="mt-1">
                        <ClampedAnswer text={step.answer} lines={4} />
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      title={step.label}
                      onClick={() => t.to(i + 1)}
                      className="block max-w-full truncate text-left text-sm text-mist hover:text-ink"
                    >
                      {step.label}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
        {depth === 0 && <p className="text-[15px] leading-relaxed text-ink">{t.u.greeting}</p>}
        {footer && <div className="mt-2 border-t border-line pt-1.5">{footer}</div>}
      </div>
      <div key={t.sig} className="flex flex-col gap-1.5 pb-1">
        <Eyebrow className="px-1">
          {depth === 0 ? 'Begin with' : t.lists.deeper.length ? 'Continue this path' : 'This path ends here'}
        </Eyebrow>
        {(depth === 0 ? t.roots : t.lists.deeper).map((o) => (
          <button
            key={o.key}
            type="button"
            data-question={o.id}
            onClick={() => (depth === 0 ? t.topic(o) : t.deeper(o))}
            className={cn(TILE, 'ql-rise', t.asked.has(o.key) ? 'text-ink/55' : 'text-ink')}
            style={stagger(n++)}
          >
            <span className="flex-1">{o.label}</span>
            <span aria-hidden className="text-sea">{t.asked.has(o.key) ? '✓' : '›'}</span>
          </button>
        ))}
        {depth > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 px-1 text-xs">
            {t.lists.related.length > 0 && <span className="text-mist">Branch off:</span>}
            {t.lists.related.map((o) => (
              <button
                key={o.key}
                type="button"
                title={o.label}
                data-question={o.id}
                onClick={() => t.sideways(o)}
                className="ql-rise text-left text-sea hover:underline"
                style={stagger(n++)}
              >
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
