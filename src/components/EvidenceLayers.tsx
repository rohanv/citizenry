import type { EvidenceReading } from '@/types/place'

export function EvidenceLayers({ evidence }: { evidence: EvidenceReading }) {
  return (
    <div className="mt-4" data-evidence-layers>
      <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Evidence</p>
      <p className="mt-1 text-[11px] leading-relaxed text-mist">Simulated evidence. Three layers, kept apart.</p>

      <details open className="group mt-2">
        <summary className="cursor-pointer text-[12px] font-medium text-ink">Observed</summary>
        {evidence.observed.length === 0 ? (
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink/75">Nothing was recorded in this window.</p>
        ) : (
          <ul className="mt-1.5 space-y-2">
            {evidence.observed.map((fact) => (
              <li key={fact.id} className="text-[13px] leading-snug">
                <p className="text-ink/90">{fact.text}</p>
                <p className="text-[11px] text-mist">
                  {fact.source} · {fact.when} · {fact.sourceNote}
                </p>
              </li>
            ))}
          </ul>
        )}
      </details>

      <details open className="mt-2">
        <summary className="cursor-pointer text-[12px] font-medium text-ink">AI interpretation</summary>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink/80">{evidence.interpretation}</p>
      </details>

      <details open className="mt-2">
        <summary className="cursor-pointer text-[12px] font-medium text-ink">Uncertainty</summary>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink/75">{evidence.uncertainty}</p>
      </details>
    </div>
  )
}
