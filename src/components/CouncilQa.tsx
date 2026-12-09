import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, ChevronRight, Landmark, MessageCircleQuestion } from 'lucide-react'
import {
  CONFIDENCE_LABEL,
  getCouncilGuidance,
  type QaAction,
  type QaConfidence,
  type QaItem,
} from '@/data/councilGuidance'
import { cn } from '@/lib/utils'
import type { Issue } from '@/types/issue'

/** Render `**bold**` spans from guidance copy. */
function rich(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  )
}

const CONFIDENCE_DOT: Record<QaConfidence, string> = {
  high: 'bg-sea',
  'medium-high': 'bg-sea/70',
  medium: 'bg-mist',
}

/**
 * Concept E — curated, council-informed Q&A for the selected issue.
 * Mount with `key={issue.id}` so open state resets per report.
 */
export function CouncilQa({
  issue,
  similarCount,
  nearest,
  onFocusNearest,
  onToast,
}: {
  issue: Issue
  similarCount: number
  nearest: Issue | null
  onFocusNearest: (issue: Issue) => void
  onToast: (message: string) => void
}) {
  const guidance = useMemo(
    () => getCouncilGuidance(issue, { similarCount }),
    [issue, similarCount],
  )
  const [openId, setOpenId] = useState<string | null>(guidance.items[0]?.id ?? null)
  const [composeOpen, setComposeOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const baseId = useId()

  const runAction = (action: QaAction) => {
    switch (action.kind) {
      case 'open_council':
        if (guidance.councilUrl) {
          window.open(guidance.councilUrl, '_blank', 'noopener,noreferrer')
        } else {
          onToast(`${issue.borough} council links arrive with live data`)
        }
        return
      case 'notify':
        onToast(`You’ll hear when ${issue.authority} updates this`)
        return
      case 'add_photo':
        onToast('Photo uploads are coming soon')
        return
      case 'confirm_still_there':
        onToast('Thanks — marked as still there')
        return
      case 'show_nearby':
        if (nearest) onFocusNearest(nearest)
        else onToast('No similar reports nearby')
        return
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!draft.trim()) return
    onToast('Guide replies are coming soon')
    setDraft('')
  }

  return (
    <section className="mt-5 border-t border-line pt-4" aria-labelledby={`${baseId}-title`}>
      <div className="rounded-2xl border border-line bg-elevated/55 px-3.5 py-3">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-sea uppercase">
          <Landmark className="size-3.5" aria-hidden="true" />
          {guidance.kicker}
        </p>
        <h3 id={`${baseId}-title`} className="mt-1 text-[15px] leading-snug font-semibold text-ink">
          {guidance.title}
        </h3>
        <p className="mt-1 text-[13px] leading-relaxed text-mist">{guidance.remit}</p>
        <p className="mt-2 text-[11px] font-medium text-mist">{guidance.agentName}</p>
      </div>

      <ul className="mt-2.5 flex flex-col gap-2">
        {guidance.items.map((item) => (
          <QaRow
            key={item.id}
            item={item}
            baseId={baseId}
            open={openId === item.id}
            onToggle={() => setOpenId((cur) => (cur === item.id ? null : item.id))}
            onAction={runAction}
            nearbyAvailable={Boolean(nearest)}
          />
        ))}
      </ul>

      <p className="mt-3 text-center text-[11px] text-mist">
        Questions change by council and category.
      </p>

      {!composeOpen ? (
        <button
          type="button"
          className="mx-auto mt-2 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-sea transition-colors hover:bg-sea-soft focus-visible:ring-[3px] focus-visible:ring-sea/30 focus-visible:outline-none"
          onClick={() => setComposeOpen(true)}
          aria-expanded={false}
        >
          <MessageCircleQuestion className="size-4" aria-hidden="true" />
          Ask something else
        </button>
      ) : (
        <div className="animate-rise mt-2">
          <p className="mb-2 text-[12px] text-mist">
            Optional — most residents find the questions above enough for this report.
          </p>
          <form
            onSubmit={submit}
            className="flex items-center gap-1.5 rounded-full border border-line bg-paper-2/80 py-1 pr-1 pl-3.5 focus-within:border-sea/50 focus-within:ring-[3px] focus-within:ring-sea/15"
          >
            <input
              type="text"
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  setComposeOpen(false)
                }
              }}
              placeholder={guidance.composePlaceholder}
              aria-label={`Ask the ${guidance.agentName}`}
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-ink placeholder:text-mist focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send question"
              disabled={!draft.trim()}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-paper transition-opacity disabled:opacity-35"
            >
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </section>
  )
}

function QaRow({
  item,
  baseId,
  open,
  onToggle,
  onAction,
  nearbyAvailable,
}: {
  item: QaItem
  baseId: string
  open: boolean
  onToggle: () => void
  onAction: (action: QaAction) => void
  nearbyAvailable: boolean
}) {
  const qId = `${baseId}-q-${item.id}`
  const aId = `${baseId}-a-${item.id}`
  return (
    <li
      className={cn(
        'overflow-hidden rounded-2xl border bg-elevated/40 transition-colors',
        open ? 'border-sea/35 bg-elevated/70' : 'border-line hover:border-sea/25',
      )}
    >
      <button
        type="button"
        id={qId}
        aria-expanded={open}
        aria-controls={aId}
        onClick={onToggle}
        className={cn(
          'flex w-full items-start justify-between gap-3 px-3.5 py-3 text-left text-[14px] leading-snug font-medium text-ink transition-colors focus-visible:ring-[3px] focus-visible:ring-sea/30 focus-visible:outline-none focus-visible:ring-inset',
          open ? 'bg-sea-soft/60' : 'hover:bg-sea-soft/40',
        )}
      >
        <span>{item.question}</span>
        <ChevronRight
          className={cn(
            'mt-0.5 size-4 shrink-0 text-mist transition-transform duration-200',
            open && 'rotate-90 text-sea',
          )}
          aria-hidden="true"
        />
      </button>
      <div
        id={aId}
        role="region"
        aria-labelledby={qId}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows] duration-250 ease-out motion-reduce:transition-none',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="px-3.5 pt-2.5 pb-3.5">
            <div className="space-y-2.5 text-[13.5px] leading-relaxed text-ink/85">
              {item.answer.map((para, i) => (
                <p key={i}>{rich(para)}</p>
              ))}
            </div>

            {item.actions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.actions.map((action) => {
                  const disabled = action.kind === 'show_nearby' && !nearbyAvailable
                  return (
                    <button
                      key={action.kind}
                      type="button"
                      disabled={disabled}
                      title={disabled ? 'No similar reports nearby' : undefined}
                      onClick={() => onAction(action)}
                      className="rounded-full border border-line bg-paper-2/70 px-3 py-1.5 text-[12.5px] font-medium text-ink transition-colors hover:border-sea/40 hover:bg-sea-soft hover:text-sea focus-visible:ring-[3px] focus-visible:ring-sea/30 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45"
                    >
                      {action.label}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="mt-3 border-t border-line pt-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sea-soft px-2 py-0.5 text-[11px] font-semibold text-sea">
                <span className={cn('size-1.5 rounded-full', CONFIDENCE_DOT[item.confidence])} />
                {CONFIDENCE_LABEL[item.confidence]}
              </span>
              <p className="mt-1.5 text-[11.5px] leading-snug text-mist">{item.sources}</p>
              <p className="mt-1 text-[11px] leading-snug text-mist/80">{item.disclaimer}</p>
            </div>
          </div>
        </div>
      </div>
    </li>
  )
}
