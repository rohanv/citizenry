import { CATEGORY_LIST } from '@/data/categories'
import { CategoryIcon } from '@/components/CategoryIcon'
import { cn } from '@/lib/utils'
import type { IssueCategory } from '@/types/issue'

export function Legend({
  open,
  focus,
  onToggleOpen,
  onToggleCategory,
}: {
  open: boolean
  focus: readonly IssueCategory[] | 'all'
  onToggleOpen: () => void
  onToggleCategory: (category: IssueCategory) => void
}) {
  return (
    <section className="rounded-[22px] border border-glass bg-paper/92 px-3 py-2.5 text-ink shadow-panel backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Key</h2>
        <button
          type="button"
          className="text-xs text-sea underline-offset-2 hover:underline"
          aria-expanded={open}
          onClick={onToggleOpen}
        >
          {open ? 'Hide' : 'Show'}
        </button>
      </div>
      {open ? (
        <ul className="mt-1.5 grid grid-cols-2 gap-0.5">
          {CATEGORY_LIST.map((category) => {
            const on = focus === 'all' || focus.includes(category.id)
            return (
              <li key={category.id}>
                <button
                  type="button"
                  title={category.blurb}
                  aria-pressed={on}
                  onClick={() => onToggleCategory(category.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-xl px-1.5 py-1 text-left text-[13px] transition-opacity hover:bg-elevated/70',
                    !on && 'opacity-40',
                  )}
                >
                  <CategoryIcon category={category.id} className="size-7 shrink-0" />
                  <span className="truncate">{category.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1" aria-hidden="true">
          {CATEGORY_LIST.map((category) => (
            <CategoryIcon key={category.id} category={category.id} className="size-5" />
          ))}
        </div>
      )}
    </section>
  )
}
