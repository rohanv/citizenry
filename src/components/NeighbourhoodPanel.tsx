import { ChevronDown } from 'lucide-react'
import { CATEGORIES } from '@/data/categories'
import { Button } from '@/components/ui/button'
import type { AreaSnapshot } from '@/lib/snapshot'
import { cn } from '@/lib/utils'
import type { IssueCategory } from '@/types/issue'

export function NeighbourhoodPanel({
  snapshot,
  catalogSize,
  sourceLabel,
  sheet = false,
  className,
  onCollapse,
  onFocusCategory,
}: {
  snapshot: AreaSnapshot
  catalogSize: number
  sourceLabel: string
  sheet?: boolean
  className?: string
  onCollapse: () => void
  onFocusCategory: (category: IssueCategory) => void
}) {
  const lead = snapshot.top[0]?.count ?? 1

  return (
    <section
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-[10px] border border-glass bg-paper/92 text-ink shadow-panel backdrop-blur-xl',
        sheet && 'max-h-[72dvh]',
        className,
      )}
      aria-label="Neighbourhood summary"
    >
      {sheet && <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-ink/15" />}
      <header className="flex items-start gap-3 px-4 pt-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
            {snapshot.eyebrow}
          </p>
          <h2 className="mt-1 font-serif text-[1.7rem] leading-[1.05] tracking-tight text-balance">
            {snapshot.title}
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onCollapse}
          aria-label="Collapse neighbourhood panel"
        >
          <ChevronDown className={cn('size-4', !sheet && 'md:-rotate-90')} />
        </Button>
      </header>

      <div className="panel-scroll min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4">
        <p className="font-serif text-[15px] leading-snug text-ink/85 italic">{snapshot.insight}</p>

        <p className="mt-4 text-sm">
          <span className="font-medium">{snapshot.tempo}</span>
          <span className="text-mist">
            {' '}
            civic activity
            {snapshot.pending ? '' : ` · ${snapshot.total} reports in view`}
          </span>
        </p>

        <ul className="mt-3 grid grid-cols-3 gap-2">
          <li className="rounded-2xl bg-elevated/70 px-2.5 py-2.5">
            <p className="text-[10px] tracking-[0.14em] text-mist uppercase">Active</p>
            <p className="mt-1 font-serif text-[1.7rem] leading-none tabular-nums">
              {snapshot.pending ? '–' : snapshot.active}
            </p>
          </li>
          <li className="rounded-2xl bg-elevated/70 px-2.5 py-2.5">
            <p className="text-[10px] tracking-[0.14em] text-mist uppercase">Resolved</p>
            <p className="mt-1 font-serif text-[1.7rem] leading-none tabular-nums">
              {snapshot.pending ? '–' : snapshot.resolvedThisMonth}
            </p>
            <p className="mt-1 text-[10px] leading-tight text-mist">this month</p>
          </li>
          <li className="rounded-2xl bg-sea-soft px-2.5 py-2.5">
            <p className="text-[10px] tracking-[0.14em] text-sea uppercase">Voices</p>
            <p className="mt-1 font-serif text-[1.7rem] leading-none tabular-nums">
              {snapshot.pending ? '–' : snapshot.confirmations}
            </p>
          </li>
        </ul>

        <div className="mt-4">
          <h3 className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
            Most often reported
          </h3>
          {snapshot.top.length === 0 ? (
            <p className="mt-2 text-sm text-mist">No open reports in this frame.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {snapshot.top.map((item) => {
                const meta = CATEGORIES[item.category]
                return (
                  <li key={item.category}>
                    <button
                      type="button"
                      className="w-full rounded-xl px-1 py-1 text-left transition-colors hover:bg-elevated/70"
                      onClick={() => onFocusCategory(item.category)}
                    >
                      <span className="flex items-center justify-between gap-3 text-sm">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="size-2 rounded-full"
                            style={{ background: meta.color }}
                          />
                          {meta.label}
                        </span>
                        <span className="tabular-nums text-mist">{item.count}</span>
                      </span>
                      <span className="mt-1 block h-1 overflow-hidden rounded-full bg-ink/10">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${Math.max(8, (item.count / lead) * 100)}%`,
                            background: meta.color,
                          }}
                        />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="mt-4 rounded-2xl bg-sea-soft px-3 py-3">
          <h3 className="text-[11px] font-medium tracking-[0.16em] text-sea uppercase">
            Community
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink/85">
            {snapshot.pending
              ? 'Resident confirmations appear with the reports in view.'
              : `${snapshot.confirmations.toLocaleString('en-GB')} ${
                  snapshot.confirmations === 1 ? 'confirmation' : 'confirmations'
                } on the reports in this view. That is how a neighbourhood backs what it sees.`}
          </p>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-mist">
          {sourceLabel}. {catalogSize} simulated reports across Greater London. A live council feed
          can replace this data layer without changing the map.
        </p>
      </div>
    </section>
  )
}
