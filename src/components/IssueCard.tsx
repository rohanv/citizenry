import { useEffect, useMemo, useRef } from 'react'
import { Landmark, Users, X } from 'lucide-react'
import { CATEGORIES } from '@/data/categories'
import { illustrativeMediaFor } from '@/data/issuePhotos'
import { CategoryIcon } from '@/components/CategoryIcon'
import { CouncilQa } from '@/components/CouncilQa'
import { IssuePhotos } from '@/components/IssuePhotos'
import { Button } from '@/components/ui/button'
import { confirmingLabel, SEVERITY_META, similarLabel, STATUS_META } from '@/lib/labels'
import { formatReported } from '@/lib/time'
import type { Issue } from '@/types/issue'

export function IssueCard({
  issue,
  similarCount,
  nearest,
  onClose,
  onFocusNearest,
  onToast,
}: {
  issue: Issue
  similarCount: number
  nearest: Issue | null
  onClose: () => void
  onFocusNearest: (issue: Issue) => void
  onToast: (message: string) => void
}) {
  const ref = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const meta = CATEGORIES[issue.category]
  const status = STATUS_META[issue.status]
  const severity = SEVERITY_META[issue.severity]
  const photos = useMemo(() => illustrativeMediaFor(issue), [issue])

  useEffect(() => {
    // A new issue always opens at the top (photos first), never the old scroll position.
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    ref.current?.focus({ preventScroll: true })
  }, [issue.id])

  return (
    <article
      ref={ref}
      tabIndex={-1}
      className="animate-rise flex max-h-[min(72dvh,680px)] h-full flex-col overflow-hidden rounded-[10px] border border-glass bg-paper text-ink shadow-panel outline-none md:max-h-full"
      aria-labelledby="issue-card-title"
    >
      <div className="h-1.5 shrink-0" style={{ background: meta.color }} />

      <div ref={scrollRef} className="panel-scroll overflow-y-auto px-4 pt-4 pb-4">
        <header className="flex items-start gap-3">
          <span
            className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-paper-2"
            style={{ boxShadow: `0 0 0 1.5px ${meta.ring}55, 0 8px 20px rgb(0 0 0 / 0.12)` }}
          >
            <CategoryIcon category={issue.category} className="size-12" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
              {meta.label}
            </p>
            <h2
              id="issue-card-title"
              className="mt-1 font-serif text-[1.45rem] leading-[1.12] tracking-tight text-balance"
            >
              {issue.title}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close report"
          >
            <X className="size-4" />
          </Button>
        </header>

        <IssuePhotos key={`photos-${issue.id}`} photos={photos} accent={meta.color} label={meta.label} issueId={issue.id} />

        <p className="mt-3 text-sm text-ink">{issue.street}</p>
        <p className="text-sm text-mist">
          {issue.neighbourhood} · {issue.borough}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}>
            {status.label}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-paper-2 px-2.5 py-1 text-xs text-ink">
            <span className="size-1.5 rounded-full" style={{ background: severity.dot }} />
            {severity.label} severity
          </span>
        </div>

        <p className="mt-4 text-[15px] leading-relaxed text-ink/90">{issue.description}</p>

        <dl className="mt-4 space-y-2.5 rounded-2xl bg-paper-2/80 px-3 py-3 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-mist">When</dt>
            <dd className="text-right">{formatReported(issue.dateReported)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="inline-flex items-center gap-1.5 text-mist">
              <Users className="size-3.5" aria-hidden="true" />
              Neighbours
            </dt>
            <dd className="text-right">{confirmingLabel(issue.residentsConfirming)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="inline-flex items-center gap-1.5 text-mist">
              <Landmark className="size-3.5" aria-hidden="true" />
              Authority
            </dt>
            <dd className="max-w-[65%] text-right">{issue.authority}</dd>
          </div>
        </dl>

        {issue.aiAssessment && (
          <div className="mt-3 rounded-2xl border border-line bg-elevated/45 px-3 py-3">
            <p className="text-[11px] font-medium tracking-[0.16em] text-sea uppercase">
              AI assessment
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink">{issue.aiAssessment}</p>
          </div>
        )}

        {similarCount > 0 ? (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-ink px-3.5 py-3 text-sm text-paper">
            <p>{similarLabel(similarCount)}</p>
            {nearest && (
              <button
                type="button"
                className="shrink-0 font-medium underline-offset-4 hover:underline"
                onClick={() => onFocusNearest(nearest)}
              >
                Nearest
              </button>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-mist">{similarLabel(0)}</p>
        )}

        <CouncilQa
          key={`qa-${issue.id}`}
          issue={issue}
          similarCount={similarCount}
          nearest={nearest}
          onFocusNearest={onFocusNearest}
          onToast={onToast}
        />
      </div>
    </article>
  )
}
