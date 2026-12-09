export function EvidenceCards({
  cards,
  onDismiss,
}: {
  cards: readonly {
    id: string
    title: string
    body: string
    weeks: readonly number[]
    observed?: string
    interpretation?: string
    uncertainty?: string
  }[]
  onDismiss: (id: string) => void
}) {
  if (cards.length === 0) return null
  return (
    <div className="pointer-events-auto flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-2">
      {cards.map((card) => {
        const peak = Math.max(1, ...card.weeks)
        return (
          <aside
            key={card.id}
            className="animate-rise rounded-2xl border border-glass bg-paper/95 px-3 py-2.5 text-ink shadow-panel backdrop-blur"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-[10px] font-medium tracking-[0.16em] text-mist uppercase">
                Simulated evidence
              </p>
              <button
                type="button"
                className="text-xs text-mist hover:text-ink"
                onClick={() => onDismiss(card.id)}
                aria-label="Dismiss evidence"
              >
                Close
              </button>
            </div>
            <p className="mt-1 text-sm font-medium leading-snug">{card.title}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-ink/80">{card.body}</p>
            {card.observed && <Layer kicker="Observed" text={card.observed} />}
            {card.interpretation && <Layer kicker="Interpretation" text={card.interpretation} />}
            {card.uncertainty && <Layer kicker="Uncertainty" text={card.uncertainty} />}
            {card.weeks.length > 0 && (
              <div className="mt-2 flex items-end gap-1.5" aria-hidden="true">
                {card.weeks.map((value, index) => (
                  <span
                    key={index}
                    className="w-3 rounded-sm bg-sea/70"
                    style={{ height: `${8 + Math.round((value / peak) * 22)}px` }}
                  />
                ))}
                <span className="ml-1 text-[10px] text-mist">Four weeks, oldest first</span>
              </div>
            )}
          </aside>
        )
      })}
    </div>
  )
}

function Layer({ kicker, text }: { kicker: string; text: string }) {
  return (
    <p className="mt-1.5 text-[12px] leading-snug text-ink/75">
      <span className="text-[10px] font-medium tracking-[0.14em] text-mist uppercase">{kicker}</span>
      <span className="mt-0.5 block line-clamp-3">{text}</span>
    </p>
  )
}
