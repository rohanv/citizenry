import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronsLeft, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { Mark } from '@/components/BrandMark'
import { Phone, type Skin } from './Phone'
import { EntryScene } from './EntryScene'
import { SidePanel } from './SidePanel'
import { buildScript, compareTotals, parseEntry, type Approve, type Choice, type Entry, type Extra, type ScriptOpts, type UserKind } from './script'
import './reportchat.css'

const BEZEL_W = 414
const BEZEL_H = 868

function useViewport() {
  const [v, setV] = useState({ w: window.innerWidth, h: window.innerHeight })
  useEffect(() => {
    const on = () => setV({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return v
}

function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-full border border-line bg-elevated p-0.5 text-[12.5px]">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`rounded-full px-3 py-1 font-medium transition-colors ${value === v ? 'bg-ink text-paper' : 'text-mist hover:text-ink'}`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function ReportChatLab() {
  const q = useMemo(() => new URLSearchParams(window.location.search), [])
  const [skin, setSkin] = useState<Skin>(q.get('skin') === 'wa' ? 'wa' : 'ios')
  const [opts, setOpts] = useState<ScriptOpts>({
    approve: q.get('approve') === 'thumb' ? 'thumb' : 'tap',
    final: (['yes', 'no', 'photo'] as Choice[]).includes(q.get('final') as Choice) ? (q.get('final') as Choice) : 'yes',
    extra: (['voice', 'text', 'none'] as Extra[]).includes(q.get('extra') as Extra) ? (q.get('extra') as Extra) : 'voice',
    kind: q.get('user') === 'new' ? 'new' : 'returning',
    entry: parseEntry(q.get('entry')),
    consent: q.get('consent') === 'off' ? false : true,
    digest: null,
  })
  const { events, steps } = useMemo(() => buildScript(opts), [opts])
  const totals = useMemo(() => compareTotals(opts), [opts.extra, opts.approve, opts.final])
  const stepEnds = useMemo(() => steps.map((_, s) => events.reduce((n, e, i) => (e.step === s ? i + 1 : n), 0)), [events, steps])

  const [pos, setPos] = useState(() => {
    const s = q.get('step')
    if (s === null) return 0
    const extra: Extra = (['voice', 'text', 'none'] as Extra[]).includes(q.get('extra') as Extra) ? (q.get('extra') as Extra) : 'voice'
    const { events: ev } = buildScript({
      approve: q.get('approve') === 'thumb' ? 'thumb' : 'tap',
      final: (['yes', 'no', 'photo'] as Choice[]).includes(q.get('final') as Choice) ? (q.get('final') as Choice) : 'yes',
      extra,
      kind: q.get('user') === 'new' ? 'new' : 'returning',
      entry: parseEntry(q.get('entry')),
      consent: q.get('consent') === 'off' ? false : true,
    })
    const n = Number(s)
    return Number.isFinite(n) ? ev.reduce((c, e, i) => (e.step <= n ? i + 1 : c), 0) : 0
  })
  const [playing, setPlaying] = useState(q.get('autoplay') === '1')
  const [speed, setSpeed] = useState(1)
  /** after a tap in the chat, play the reply and then pause at the end of that step */
  const [haltAt, setHaltAt] = useState<number | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const toastTimer = useRef<number | undefined>(undefined)
  const { w, h } = useViewport()
  useEffect(() => {
    const root = document.documentElement
    const before = root.dataset.uiTheme
    root.dataset.uiTheme = 'day'
    return () => {
      if (before) root.dataset.uiTheme = before
    }
  }, [])

  const framed = w >= 760
  const scale = Math.max(0.6, Math.min(1, (h - 250) / BEZEL_H))

  const len = events.length
  const applied = useMemo(() => events.slice(0, pos), [events, pos])
  const pending = playing && pos < len ? events[pos]! : null

  // playback
  useEffect(() => {
    if (!playing) return
    if (pos >= len || (haltAt !== null && pos >= haltAt)) {
      setPlaying(false)
      setHaltAt(null)
      return
    }
    const t = window.setTimeout(() => setPos((p) => p + 1), Math.max(250, events[pos]!.delay / speed))
    return () => window.clearTimeout(t)
  }, [playing, pos, len, speed, events, haltAt])

  // the user "typing" a reply
  useEffect(() => {
    setDraft(null)
    if (!pending || pending.kind !== 'msg' || pending.from !== 'me' || pending.body.t !== 'text') return
    const text = pending.body.text
    const t = window.setTimeout(() => setDraft(text), Math.max(0, pending.delay / speed - 900))
    return () => window.clearTimeout(t)
  }, [pending, speed])

  const active = pending ? pending.step : applied.length ? applied[applied.length - 1]!.step : -1

  const selected = useMemo(() => {
    const ids = new Set(applied.map((e) => e.id))
    const s: Record<string, string> = {}
    if (ids.has('locreply')) s.askloc = 'loc'
    if (ids.has('extra') && opts.extra === 'none') s.askextra = 'asis'
    if (ids.has('send')) s.card = 'send'
    if (ids.has('answer')) s.confirm = opts.final
    if (opts.digest === 'yes') s.closed = 'digest-yes'
    if (opts.digest === 'no') s.closed = 'digest-no'
    return s
  }, [applied, opts.final, opts.extra, opts.digest])

  const jumpToStepEnd = useCallback((s: number) => {
    setPlaying(false)
    setPos(stepEnds[s] ?? 0)
  }, [stepEnds])

  const stepBack = () => {
    setPlaying(false)
    const prev = [...stepEnds].reverse().find((e) => e < pos)
    setPos(prev ?? 0)
  }
  const stepFwd = () => {
    setPlaying(false)
    const next = stepEnds.find((e) => e > pos)
    setPos(next ?? len)
  }
  const restart = () => {
    setHaltAt(null)
    setPlaying(false)
    setPos(0)
  }
  const play = () => {
    setHaltAt(null)
    if (pos >= len) setPos(0)
    setPlaying(true)
  }

  const flash = (m: string) => {
    setToast(m)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }

  const onAction = (msgId: string, actionId: string) => {
    if (actionId === 'edit') return flash('Edit is not wired up in this mockup. Citizenry would ask “What should I change?” and redraft the card.')
    if (actionId === 'digest-yes' || actionId === 'digest-no') {
      setOpts((o) => ({ ...o, digest: actionId === 'digest-yes' ? 'yes' : 'no' }))
      return
    }
    const next: ScriptOpts = actionId === 'asis'
      ? { ...opts, extra: 'none' }
      : ['yes', 'no', 'photo'].includes(actionId)
        ? { ...opts, final: actionId as Choice }
        : opts
    const { events: ev2 } = buildScript(next)
    const src = ev2.find((e) => e.kind === 'msg' && e.id === msgId)
    const answerId = src && src.kind === 'msg' ? src.choice : undefined
    const j = ev2.findIndex((e) => e.id === answerId)
    if (j < 0) return
    setOpts(next)
    setPos(Math.max(pos, j + 1))
    if (!playing) {
      const reply = ev2.slice(j + 1).find((e) => e.kind === 'msg' && e.from === 'them')
      const stepOf = reply ? reply.step : ev2[j]!.step
      setHaltAt(ev2.reduce((n, e, i) => (e.step === stepOf ? i + 1 : n), 0))
      setPlaying(true)
    }
  }

  const phone = (
    <Phone
      skin={skin}
      framed={framed}
      applied={applied}
      pending={pending}
      selected={selected}
      onAction={onAction}
      draft={draft}
      toast={toast}
      consent={opts.consent !== false}
      onConsent={(v) => setOpts((o) => ({ ...o, consent: v }))}
      onPrivacy={() => setPrivacyOpen(true)}
      onAddContact={() => flash('Saved to contacts — demo only, nothing was stored.')}
      empty={
        <div className="rc-playcover">
          <Mark className="size-10" ink={skin === 'wa' ? '#54656f' : '#8e8e93'} />
          <div>{skin === 'wa' ? 'WhatsApp' : 'iMessage'} with <b>Citizenry</b><br />A fly-tipped mattress, reported by text.</div>
          <button type="button" onClick={play} data-testid="cover-play"><Play size={16} fill="currentColor" />Play the report</button>
        </div>
      }
    />
  )

  const transport = (
    <div className="flex flex-col items-center gap-2" data-testid="transport">
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={restart} title="Restart" aria-label="Restart" className="rc-ctl"><ChevronsLeft size={18} /></button>
        <button type="button" onClick={stepBack} title="Step back" aria-label="Step back" className="rc-ctl"><SkipBack size={17} /></button>
        <button type="button" onClick={() => (playing ? setPlaying(false) : play())} title={playing ? 'Pause' : 'Play'} aria-label={playing ? 'Pause' : 'Play'} className="rc-ctl rc-ctl-main" data-testid="play">
          {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
        </button>
        <button type="button" onClick={stepFwd} title="Step forward" aria-label="Step forward" className="rc-ctl"><SkipForward size={17} /></button>
        <button type="button" onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))} className="rc-ctl w-12 text-[12px] font-semibold" aria-label="Playback speed" title="Playback speed">{speed}×</button>
      </div>
      <div className="flex items-center gap-1.5" role="group" aria-label="Steps">
        {steps.map((s, i) => (
          <button
            key={i}
            type="button"
            onClick={() => jumpToStepEnd(i)}
            title={`${i + 1}. ${s.title}`}
            aria-label={`Go to step ${i + 1}: ${s.title}`}
            className={`h-2 rounded-full transition-all ${i === active ? 'w-6 bg-sea' : pos >= (stepEnds[i] ?? 0) ? 'w-2 bg-sea/60' : 'w-2 bg-ink/20'}`}
          />
        ))}
      </div>
      <div className="text-[12px] text-mist" data-testid="step-label">{active < 0 ? 'Ready' : `Step ${active + 1} of ${steps.length} · ${steps[active]!.title}`}</div>
    </div>
  )

  const skinToggle = <Seg<Skin> label="Chat app" value={skin} onChange={setSkin} options={[['ios', 'iMessage'], ['wa', 'WhatsApp']]} />

  const optionsRow = (
    <div className={`mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-5 gap-y-2 px-4 text-[12px] text-mist md:px-6 ${framed ? 'pb-3' : 'pt-2 pb-4'}`}>
        {!framed && skinToggle}
        <span className="flex items-center gap-2">User is <Seg<UserKind> label="User type" value={opts.kind === 'new' ? 'new' : 'returning'} onChange={(kind) => setOpts((o) => ({ ...o, kind, digest: null }))} options={[['returning', 'Returning'], ['new', 'First time']]} /></span>
        {opts.kind === 'new' && (
          <span className="flex items-center gap-2">Found us via <Seg<Entry> label="Entry point" value={opts.entry === 'cold' ? 'cold' : 'friend'} onChange={(entry) => setOpts((o) => ({ ...o, entry }))} options={[['friend', 'A friend'], ['cold', 'Cold text']]} /></span>
        )}
        <span className="flex items-center gap-2">User approves with <Seg<Approve> label="Approval" value={opts.approve} onChange={(approve) => setOpts((o) => ({ ...o, approve }))} options={[['tap', 'Tap Send'], ['thumb', '👍 tapback']]} /></span>
        <span className="flex items-center gap-2">Adds extra info by <Seg<Extra> label="Extra info" value={opts.extra} onChange={(extra) => setOpts((o) => ({ ...o, extra }))} options={[['voice', 'Voice note'], ['text', 'Text'], ['none', 'Nothing']]} /></span>
        <span className="flex items-center gap-2">Closes the loop with <Seg<Choice> label="Final answer" value={opts.final} onChange={(final) => setOpts((o) => ({ ...o, final }))} options={[['yes', 'Yes'], ['no', 'No'], ['photo', 'A photo']]} /></span>
        <span className="hidden lg:inline">Tap the buttons in the chat to drive it yourself.</span>
      </div>
  )

  return (
    <div className="min-h-dvh bg-[#ece7dd] text-ink" data-testid="report-chat" data-pos={pos} data-active={active} data-skin={skin} data-playing={playing ? '1' : '0'} data-kind={opts.kind === 'new' ? 'new' : 'returning'} data-entry={opts.entry === 'cold' ? 'cold' : 'friend'} data-consent={opts.consent !== false ? 'on' : 'off'}>
      <style>{`.rc-ctl{display:grid;place-items:center;height:36px;min-width:36px;border-radius:18px;border:1px solid var(--color-line);background:var(--color-elevated);color:var(--color-ink);cursor:pointer;transition:transform .12s}
.rc-ctl:hover{transform:scale(1.06)}.rc-ctl-main{background:var(--color-ink);color:var(--color-paper);width:46px;height:46px;border-radius:23px;border-color:transparent}`}</style>
      <header className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-4 pb-2 md:px-6">
        <div className="flex items-center gap-3">
          <Mark className="size-8 text-ink" />
          <div>
            <h1 className="m-0 font-serif text-[1.35rem] leading-none tracking-tight">Report it by text</h1>
            <p className="m-0 mt-1 hidden text-[12px] text-mist sm:block">CIT-7 · a fly-tipped mattress, reported to Croydon through Citizenry</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-amber-500/40 bg-amber-100/70 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-amber-900 uppercase" data-testid="demo-banner">Simulated · demo data · nothing is sent</span>
          {framed && skinToggle}
        </div>
      </header>
      {framed && optionsRow}

      <main className={`mx-auto flex max-w-[1180px] gap-6 px-4 pb-8 md:px-6 ${framed ? 'items-start justify-center' : 'flex-col'}`}>
        <div className="flex flex-col items-center gap-4">
          {opts.kind === 'new' && (
            <EntryScene entry={opts.entry === 'cold' ? 'cold' : 'friend'} compact={pos > 0} skin={skin} />
          )}
          {framed ? (
            <div style={{ width: BEZEL_W * scale, height: BEZEL_H * scale }} data-testid="phone-wrap">
              <div className="rc-bezel" style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <div className="rc-inner">{phone}</div>
              </div>
            </div>
          ) : (
            <div className="w-full overflow-hidden rounded-3xl shadow-panel" style={{ height: 'min(78dvh, 720px)' }} data-testid="phone-wrap">{phone}</div>
          )}
          {transport}
          {!framed && optionsRow}
        </div>
        <div className={framed ? 'w-[400px] flex-none' : 'w-full'} style={{ height: framed ? BEZEL_H * scale + 116 : 'min(80dvh, 760px)' }}>
          <SidePanel steps={steps} active={active} running={playing} totals={totals} kind={opts.kind === 'new' ? 'new' : 'returning'} />
        </div>
      </main>
      {privacyOpen && (
        <div className="rc-privacy-sheet" role="dialog" aria-modal="true" aria-labelledby="privacy-title" data-testid="privacy-sheet" onClick={() => setPrivacyOpen(false)}>
          <article onClick={(e) => e.stopPropagation()}>
            <p className="m-0 text-[11px] font-semibold tracking-wide text-amber-800 uppercase">Simulated privacy notice · demo only</p>
            <h2 id="privacy-title">How Citizenry uses your number</h2>
            <p>Citizenry is the organisation that files this report and texts you about it. We hold your phone number (stored as a hash) and the reports you send. We do not ask for your name.</p>
            <p>Reports go to the council from our inbox, such as croydon@citizenry.uk, not from your number. The council does not get your number unless the law requires it.</p>
            <p>You can text us at any time to stop updates or to ask us to delete what we hold. This is a mockup, not a live notice, and nothing is stored from this demo.</p>
            <button type="button" onClick={() => setPrivacyOpen(false)}>Close</button>
          </article>
        </div>
      )}
    </div>
  )
}
