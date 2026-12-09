import { useEffect, useRef, type RefObject } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Wards lab: designs for A7’s ward/council search field (`&search=s0..s6`).
 * Boundaries use ink at ≥50% over the panel (56% where the field is brighter than the panel), which measures ≥3:1 (WCAG 1.4.11) in light
 * and dark; the orange focus edge #d9622b is 3.2:1 light / 4.9:1 dark.
 * Focus motion is transform/opacity only, 150–250ms, and off under reduced motion.
 * Keys: ⌘K / Ctrl+K or “/” focus the field; Esc clears it, then leaves it.
 */

export type SearchId = 's0' | 's1' | 's2' | 's3' | 's4' | 's5' | 's6'
export const SEARCH_DESIGNS: { id: SearchId; name: string; short: string }[] = [
  { id: 's0', name: 'Current', short: 'Today’s field: panel cream with a faint hairline' },
  { id: 's1', name: 'Inset well', short: 'Pressed-in well like the T5 track; brightens and rings on focus' },
  { id: 's2', name: 'Raised field', short: 'Brighter raised field with a soft shadow; lifts 1px on focus' },
  { id: 's3', name: 'Strong outline', short: 'Clear darker outline; orange edge and soft glow on focus' },
  { id: 's4', name: 'Filled tint', short: 'Warm tinted fill with a tonal base line that turns orange from the centre' },
  { id: 's5', name: 'Toolbar', short: 'Search and the Busiest/Health sort merged into one bar' },
  { id: 's6', name: 'Underline', short: 'Minimal: a bottom rule that thickens and turns orange on focus' },
]
export const SEARCH_IDS = SEARCH_DESIGNS.map((d) => d.id) as string[]

export type SortValue = string
interface Props {
  design: SearchId
  value: string
  onChange: (v: string) => void
  placeholder: string
  className?: string
  /** S5 only: the sort control merged into the bar (hidden at London level). */
  sort?: { value: SortValue; onChange: (v: SortValue) => void; hidden?: boolean; options?: { id: SortValue; label: string }[] }
  /** Lab stick k3: shorter, flatter field; S2 still lifts on focus. */
  compact?: boolean
}

const EASE = 'ease-[cubic-bezier(0.2,0.8,0.2,1)]'
const still = 'motion-reduce:transition-none'
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

function useShortcut(ref: RefObject<HTMLInputElement | null>, on: boolean) {
  useEffect(() => {
    if (!on) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        ref.current?.focus()
        ref.current?.select()
      } else if (e.key === '/' && !typing) {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ref, on])
}

const Kbd = ({ className }: { className?: string }) => (
  <kbd
    aria-hidden
    className={cn(
      'pointer-events-none rounded-[4px] border border-ink/20 px-1 font-sans text-[10.5px] leading-[16px] text-mist transition-opacity duration-150',
      still,
      'group-focus-within:opacity-0',
      className,
    )}
    data-kbd
  >
    {isMac ? '⌘K' : 'Ctrl K'}
  </kbd>
)

export function SearchField({ design, value, onChange, placeholder, className, sort, compact }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  useShortcut(ref, design !== 's0')
  const has = value.length > 0
  const input = (cls?: string) => (
    <input
      ref={ref}
      data-ward-search
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          if (value) onChange('')
          else ref.current?.blur()
        }
      }}
      placeholder={placeholder}
      aria-label={placeholder}
      className={cn('min-w-0 flex-1 appearance-none bg-transparent outline-none placeholder:text-mist [&::-webkit-search-cancel-button]:hidden', cls)}
    />
  )
  const clear = (cls?: string) => (
    <button
      type="button"
      aria-label="Clear search"
      tabIndex={has ? 0 : -1}
      onClick={() => {
        onChange('')
        ref.current?.focus()
      }}
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-full bg-ink/10 text-ink/70 transition-[opacity,scale] duration-150 hover:bg-ink/15 hover:text-ink',
        EASE,
        still,
        has ? 'scale-100 opacity-100' : 'pointer-events-none scale-75 opacity-0',
        cls,
      )}
      data-clear
    >
      <X className="size-3" strokeWidth={2.4} />
    </button>
  )
  // the clear button and ⌘K hint share one slot, so typing never shifts the text
  const end = (
    <span className="relative grid shrink-0 place-items-center">
      <span className={cn('col-start-1 row-start-1 transition-opacity duration-150', still, has && 'opacity-0')}>
        <Kbd />
      </span>
      <span className="col-start-1 row-start-1">{clear()}</span>
    </span>
  )
  const icon = (cls?: string, neutral = false) => (
    <span className="relative grid size-4 shrink-0 place-items-center">
      <Search className={cn('col-start-1 row-start-1 size-3.5 text-mist transition-opacity duration-200 group-focus-within:opacity-0', still, cls)} />
      <Search
        aria-hidden
        className={cn('col-start-1 row-start-1 size-3.5 scale-90 opacity-0', neutral ? 'text-ink' : 'text-[#d9622b]', ' transition-[opacity,scale] duration-200 group-focus-within:scale-100 group-focus-within:opacity-100', EASE, still)}
      />
    </span>
  )
  const layer = 'pointer-events-none absolute inset-0'
  const ringFade = cn('transition-[opacity,scale] duration-200', EASE, still, 'scale-[0.985] opacity-0 group-focus-within:scale-100 group-focus-within:opacity-100')

  switch (design) {
    case 's1':
      return (
        <label className={cn('group relative flex h-9 cursor-text items-center gap-2 rounded-[10px] px-2.5 text-[13.5px]', className)} data-search={design}>
          <span className={cn(layer, 'rounded-[10px] border border-ink/50 bg-ink/[0.07] shadow-[inset_0_1px_2px_rgb(0_0_0/0.16),inset_0_-1px_0_rgb(255_255_255/0.4)] group-hover:border-ink/60')} data-boundary />
          {/* focus: the well lifts to the panel colour and an orange ring settles in */}
          <span className={cn(layer, 'm-[1px] rounded-[9px] bg-paper opacity-0 transition-opacity duration-200 group-focus-within:opacity-100', still)} />
          <span className={cn(layer, '-m-[2px] rounded-[12px] shadow-[0_0_0_2px_#d9622b,0_0_0_5px_rgba(255,122,48,0.14)]', ringFade)} />
          <span className="relative flex min-w-0 flex-1 items-center gap-2">
            {icon()}
            {input('placeholder:text-ink/70')}
            {end}
          </span>
        </label>
      )
    case 's2':
      return (
        <label
          className={cn(
            'group relative flex cursor-text items-center gap-2 rounded-[9px] px-2.5 transition-[translate,height] duration-200 focus-within:-translate-y-px',
            EASE,
            still,
            compact ? 'h-8 text-[13px]' : 'h-9 text-[13.5px]',
            className,
          )}
          data-search={design}
          data-compact={compact ? 'true' : undefined}
        >
          <span
            className={cn(
              layer,
              'rounded-[9px] border border-ink/[0.56] bg-elevated group-hover:border-ink/65 group-focus-within:border-ink/75',
              compact ? 'shadow-none' : 'shadow-[0_1px_2px_rgb(0_0_0/0.08)]',
            )}
            data-boundary
          />
          <span className={cn(layer, 'rounded-[9px] shadow-[0_4px_12px_-2px_rgb(0_0_0/0.18)] opacity-0 transition-opacity duration-200 group-focus-within:opacity-100', still)} />
          <span className="relative flex min-w-0 flex-1 items-center gap-2">
            {icon('', true)}
            {input()}
            {end}
          </span>
        </label>
      )
    case 's3':
      return (
        <label className={cn('group relative flex h-9 cursor-text items-center gap-2 rounded-[8px] px-2.5 text-[13.5px]', className)} data-search={design}>
          <span className={cn(layer, 'rounded-[8px] border border-ink/60 transition-opacity duration-150 group-focus-within:opacity-0 group-hover:border-ink/75', still)} data-boundary />
          <span className={cn(layer, 'rounded-[8px] border-[1.5px] border-[#d9622b]', ringFade)} />
          <span className={cn(layer, 'rounded-[8px] shadow-[0_0_0_4px_rgba(255,122,48,0.16),0_0_12px_rgba(255,122,48,0.18)]', ringFade)} />
          <span className="relative flex min-w-0 flex-1 items-center gap-2">
            {icon()}
            {input()}
            {end}
          </span>
        </label>
      )
    case 's4':
      return (
        <label className={cn('group relative flex h-9 cursor-text items-center gap-2 overflow-hidden rounded-t-[8px] rounded-b-[3px] bg-ink/[0.09] px-2.5 text-[13.5px] hover:bg-ink/[0.12]', className)} data-search={design}>
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-ink/55" data-boundary />
          <span className={cn('pointer-events-none absolute inset-x-0 bottom-0 h-[2px] scale-x-0 bg-[#d9622b] transition-[scale] duration-[240ms] group-focus-within:scale-x-100', EASE, still)} />
          {icon()}
          {input('placeholder:text-ink/70')}
          {end}
        </label>
      )
    case 's5': {
      const opts: { id: SortValue; label: string }[] = sort?.options ?? [
        { id: 'reports', label: 'Busiest' },
        { id: 'health', label: 'Health' },
      ]
      const i = sort ? opts.findIndex((o) => o.id === sort.value) : 0
      return (
        <div className={cn('group relative flex h-9 items-center rounded-[10px] text-[13.5px]', className)} data-search={design}>
          <span className={cn(layer, 'rounded-[10px] border border-ink/[0.56] bg-elevated shadow-[0_1px_2px_rgb(0_0_0/0.06)] group-hover:border-ink/65')} data-boundary />
          <span className={cn(layer, '-m-[2px] rounded-[12px] shadow-[0_0_0_2px_#d9622b]', 'transition-[opacity,scale] duration-200', EASE, still, 'scale-[0.985] opacity-0 group-has-[input:focus]:scale-100 group-has-[input:focus]:opacity-100')} />
          <label className="relative flex h-full min-w-0 flex-1 cursor-text items-center gap-2 pr-2 pl-2.5">
            {icon()}
            {input()}
            {end}
          </label>
          {sort && !sort.hidden && (
            <>
              <span className="relative h-5 w-px bg-ink/15" aria-hidden />
              <div className="relative mr-[3px] ml-[3px] grid h-[28px] grid-cols-2 rounded-[7px] text-[11.5px]" role="group" aria-label="Sort">
                <span
                  aria-hidden
                  className={cn('absolute inset-y-0 left-0 w-1/2 rounded-[7px] bg-ink transition-transform duration-[220ms]', EASE, still)}
                  style={{ transform: `translateX(${i * 100}%)` }}
                />
                {opts.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={sort.value === o.id}
                    onClick={() => sort.onChange(o.id)}
                    className={cn('relative px-2.5 transition-opacity duration-200', still, sort.value === o.id ? 'font-medium text-paper' : 'text-mist hover:text-ink')}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )
    }
    case 's6':
      return (
        <label className={cn('group relative flex h-9 cursor-text items-center gap-2 px-0.5 text-[13.5px]', className)} data-search={design}>
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-ink/50 group-hover:bg-ink/70" data-boundary />
          <span className={cn('pointer-events-none absolute inset-x-0 -bottom-px h-[2px] origin-left scale-x-0 rounded-full bg-[#d9622b] transition-[scale] duration-[240ms] group-focus-within:scale-x-100', EASE, still)} />
          {icon()}
          {input()}
          {end}
        </label>
      )
    default:
      return (
        <label className={cn('flex h-9 items-center gap-2 rounded-[8px] border border-ink/10 bg-paper px-2.5 text-[13.5px]', className)} data-search={design}>
          <Search className="size-3.5 text-mist" />
          {input()}
          {value && (
            <button type="button" aria-label="Clear" onClick={() => onChange('')}>
              <X className="size-3.5 text-mist" />
            </button>
          )}
        </label>
      )
  }
}

