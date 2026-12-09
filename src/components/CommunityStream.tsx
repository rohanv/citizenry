import { useState } from 'react'
import type { CommunityEvent, CommunityKind } from '@/types/place'

const KIND_LABEL: Record<CommunityKind, string> = {
  observation: 'Observation',
  confirmation: 'Confirmation',
  correction: 'Correction',
  agreement: 'Agreement',
  context: 'Context',
  flag: 'Flag',
}

export function CommunityStream({
  updated,
  events,
}: {
  updated: string
  events: readonly CommunityEvent[]
}) {
  const [local, setLocal] = useState<CommunityEvent[]>([])
  const [draft, setDraft] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [flagged, setFlagged] = useState(false)
  const shown = [...local, ...events]

  const add = (event: CommunityEvent) => setLocal((current) => [event, ...current])

  return (
    <div className="mt-4" data-community>
      <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Community</p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink/85">{updated}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-mist">
        Simulated community record. Agreement, context and flags stay on this device.
      </p>

      <ul className="mt-2 space-y-2">
        {shown.length === 0 ? (
          <li className="text-[13px] text-ink/70">No contributions in this window.</li>
        ) : (
          shown.map((event) => (
            <li key={event.id} className="text-[13px] leading-snug">
              <p className="text-ink/90">{event.text}</p>
              <p className="text-[11px] text-mist">
                {KIND_LABEL[event.kind]} · {event.when}
              </p>
            </li>
          ))
        )}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className="rounded-full bg-elevated px-2.5 py-1 text-[11px] text-ink disabled:opacity-50"
          disabled={agreed}
          onClick={() => {
            setAgreed(true)
            add({
              id: `local-agree-${Date.now()}`,
              kind: 'agreement',
              when: 'just now',
              text: 'You agreed with this interpretation.',
            })
          }}
        >
          {agreed ? 'Agreed' : 'Agree'}
        </button>
        <button
          type="button"
          className="rounded-full bg-elevated px-2.5 py-1 text-[11px] text-ink disabled:opacity-50"
          disabled={flagged}
          onClick={() => {
            setFlagged(true)
            add({
              id: `local-flag-${Date.now()}`,
              kind: 'flag',
              when: 'just now',
              text: 'You flagged this interpretation. It is not sent anywhere.',
            })
          }}
        >
          {flagged ? 'Flagged' : 'Flag'}
        </button>
      </div>
      <form
        className="mt-2 flex gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          const text = draft.trim()
          if (!text) return
          add({
            id: `local-context-${Date.now()}`,
            kind: 'context',
            when: 'just now',
            text: `You added context: ${text.slice(0, 140)}`,
          })
          setDraft('')
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={140}
          placeholder="Add context"
          aria-label="Add context to this interpretation"
          className="min-w-0 flex-1 rounded-full border border-glass bg-paper px-3 py-1 text-[12px] text-ink outline-none placeholder:text-mist"
        />
        <button type="submit" className="rounded-full bg-ink px-2.5 py-1 text-[11px] text-paper">
          Add
        </button>
      </form>
    </div>
  )
}
