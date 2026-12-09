import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Paperclip } from 'lucide-react'
import type { PanelCard, StepInfo } from './script'

const TONE: Record<PanelCard['tone'], string> = {
  linq: 'bg-[#1d3a63] text-[#9cc4ff]',
  ai: 'bg-[#3a2a66] text-[#c9b4ff]',
  geo: 'bg-[#16423f] text-[#8fe0d4]',
  mail: 'bg-[#52391a] text-[#ffcd8a]',
  db: 'bg-[#2c3038] text-[#c4c9d2]',
  map: 'bg-[#173f2a] text-[#9be5b9]',
}

function Code({ code }: { code: string }) {
  const lines = code.split('\n')
  return (
    <pre className="m-0 overflow-x-auto rounded-lg bg-[#0d1014] p-2.5 font-mono text-[11px] leading-[1.5] text-[#cdd3dc]">
      {lines.map((l, i) => (
        <div key={i}>
          {l.split(/("(?:[^"\\]|\\.)*"\s*:|"(?:[^"\\]|\\.)*"|\b-?\d[\d.]*\b|\btrue\b|\bfalse\b)/g).map((p, j) => {
            if (!p) return null
            if (/^".*"\s*:$/.test(p)) return <span key={j} className="text-[#8ab4f8]">{p}</span>
            if (/^"/.test(p)) return <span key={j} className="text-[#f2c283]">{p}</span>
            if (/^-?\d/.test(p) || p === 'true' || p === 'false') return <span key={j} className="text-[#8fe0a8]">{p}</span>
            return <span key={j}>{p}</span>
          })}
        </div>
      ))}
    </pre>
  )
}

function Card({ c, i }: { c: PanelCard; i: number }) {
  return (
    <div className="rc-card-in rounded-xl border border-white/8 bg-[#1a1e25] p-3" style={{ animationDelay: `${i * 140}ms` }} data-testid="panel-card">
      <div className="mb-2 flex items-center gap-2">
        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${TONE[c.tone]}`}>{c.tag}</span>
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[#eceff4]">{c.title}</span>
        <span className="rounded border border-white/12 px-1 text-[9px] tracking-wider text-[#8b93a1] uppercase">sim</span>
      </div>
      {c.kind === 'code' && c.code && <Code code={c.code} />}
      {c.kind === 'kv' && c.rows && (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px] leading-snug">
          {c.rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-[#8b93a1]">{k}</dt>
              <dd className="m-0 text-[#e4e8ee]">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {c.kind === 'email' && c.email && (
        <div className="rounded-lg bg-[#f6f3ec] p-2.5 text-[11.5px] leading-snug text-[#1c1915]">
          <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 border-b border-black/10 pb-2 text-[11px]">
            <span className="text-[#85807a]">From</span><span className="break-all font-medium">{c.email.from}</span>
            <span className="text-[#85807a]">To</span><span className="break-all">{c.email.to}</span>
            {c.email.replyTo && (<><span className="text-[#85807a]">Reply-To</span><span className="break-all font-semibold text-[#1f6f6a]">{c.email.replyTo}</span></>)}
            <span className="text-[#85807a]">Subject</span><span className="font-medium">{c.email.subject}</span>
          </div>
          <p className="m-0 mt-2 whitespace-pre-line">{c.email.body}</p>
          {c.email.attach && (
            <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-black/6 px-2 py-1 text-[11px]"><Paperclip size={11} />{c.email.attach}</div>
          )}
        </div>
      )}
      {c.note && <p className="m-0 mt-2 text-[11px] leading-snug text-[#8b93a1]">{c.note}</p>}
    </div>
  )
}

export function SidePanel({ steps, active, running, totals, kind }: { steps: StepInfo[]; active: number; running: boolean; totals?: { returning: import('./script').Totals; firstTime: import('./script').Totals }; kind?: 'returning' | 'new' }) {
  const [open, setOpen] = useState<Set<number>>(new Set())
  const scroller = useRef<HTMLDivElement>(null)
  const activeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const sc = scroller.current
    const el = activeRef.current
    if (!sc || !el) return
    sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8, behavior: 'smooth' })
  }, [active])

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-white/8 bg-[#12151a] text-[#eceff4]" aria-label="Behind the scenes" data-testid="side-panel">
      <header className="flex-none border-b border-white/8 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="m-0 font-serif text-[1.05rem] font-medium tracking-tight">Behind the scenes</h2>
          <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-amber-200 uppercase">Simulated</span>
        </div>
        <p className="m-0 mt-1 text-[11.5px] leading-snug text-[#8b93a1]">No messages sent, no APIs called, no real addresses. Names, numbers, refs and counts are demo data.</p>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 py-3" style={{ scrollbarWidth: 'thin' }}>
        {totals && (
          <div className="rc-totals" data-testid="message-totals">
            <table>
              <caption>Visible chat bubbles, default path (voice, tap Send, confirmed gone). First-time costs one extra bubble: the welcome how-to, shown on first use only. After that the report flow matches a returning user.</caption>
              <thead>
                <tr><th>Count</th><th className={kind !== 'new' ? 'on' : ''}>Returning</th><th className={kind === 'new' ? 'on' : ''}>First time</th></tr>
              </thead>
              <tbody>
                <tr><td>Through the card</td><td data-testid="tot-ret-card">{totals.returning.throughCard}</td><td data-testid="tot-new-card">{totals.firstTime.throughCard}</td></tr>
                <tr><td>Through Send</td><td data-testid="tot-ret-send">{totals.returning.throughSend}</td><td data-testid="tot-new-send">{totals.firstTime.throughSend}</td></tr>
                <tr><td>Through filed</td><td data-testid="tot-ret-filed">{totals.returning.throughFiled}</td><td data-testid="tot-new-filed">{totals.firstTime.throughFiled}</td></tr>
                <tr><td>To close</td><td data-testid="tot-ret-end">{totals.returning.end}</td><td data-testid="tot-new-end">{totals.firstTime.end}</td></tr>
              </tbody>
            </table>
          </div>
        )}
        {active < 0 && (
          <div className="rounded-xl border border-dashed border-white/15 p-4 text-[12.5px] leading-relaxed text-[#9aa2b0]">
            Press <b className="text-white">Play</b> or <b className="text-white">Step</b>. Each step on the phone shows what the system is doing here: vision, geocoding, ward lookup, the duplicate check, the email from the council’s Citizenry inbox, the council reply being parsed and the text going out through Linq.
          </div>
        )}
        {steps.slice(0, active + 1).map((s, i) => {
          const isActive = i === active
          const expanded = isActive || open.has(i)
          return (
            <section key={i} ref={isActive ? activeRef : undefined} className={`mb-3 scroll-mt-1 ${isActive ? '' : 'opacity-80'}`} data-step={i}>
              <button
                type="button"
                onClick={() => setOpen((o) => { const n = new Set(o); if (n.has(i)) n.delete(i); else n.add(i); return n })}
                className="flex w-full items-center gap-2 text-left"
                disabled={isActive}
              >
                <span className={`grid size-5 flex-none place-items-center rounded-full text-[10.5px] font-semibold ${isActive ? 'bg-[#2a8f88] text-white' : 'bg-white/10 text-[#aeb6c4]'}`}>{i + 1}</span>
                <span className="min-w-0 flex-1 text-[13px] font-semibold">{s.title}</span>
                {isActive && running && <span className="size-1.5 animate-pulse rounded-full bg-[#2a8f88]" />}
                {!isActive && <ChevronDown size={14} className={`text-[#8b93a1] transition-transform ${expanded ? 'rotate-180' : ''}`} />}
              </button>
              {expanded && (
                <div className="mt-2 flex flex-col gap-2">
                  {isActive && <p className="m-0 px-0.5 text-[12px] leading-snug text-[#aab2c0]">{s.blurb}</p>}
                  {s.cards.map((c, k) => <Card key={`${i}-${k}`} c={c} i={isActive ? k : 0} />)}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </aside>
  )
}
