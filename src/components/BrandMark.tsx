export function Mark({ className, ink = 'currentColor' }: { className?: string; ink?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="4.5" fill={ink} />
      <circle cx="16" cy="16" r="9.5" fill="none" stroke={ink} strokeWidth="1.6" opacity="0.72" />
      <circle cx="16" cy="16" r="14.2" fill="none" stroke={ink} strokeWidth="1.6" opacity="0.35" />
    </svg>
  )
}

export function BrandMark({ onHome }: { onHome: () => void }) {
  return (
    <button
      type="button"
      onClick={onHome}
      className="flex items-center gap-2.5 rounded-[20px] border border-glass bg-paper/92 py-2 pr-4 pl-2.5 text-left text-ink shadow-panel backdrop-blur-xl transition-colors hover:bg-elevated focus-visible:ring-[3px] focus-visible:ring-sea/40 focus-visible:outline-none"
      aria-label="Back to Greater London"
    >
      <Mark className="size-8 shrink-0 text-ink" />
      <span className="min-w-0">
        <span className="block font-serif text-[1.22rem] leading-none tracking-tight text-ink">
          Common Ground
        </span>
        <span className="mt-1 hidden text-[11px] leading-none text-mist sm:block">
          Neighbourhood care, in the open
        </span>
      </span>
    </button>
  )
}
