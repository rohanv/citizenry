import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Camera, Check, CheckCheck, ChevronLeft, ChevronRight, Heart, Mic, MoreVertical, Pause, Phone as PhoneIcon, Play, Plus, Smile, ThumbsUp, Video } from 'lucide-react'
import { Mark } from '@/components/BrandMark'
import { CLEARED_SRC, DEMO, PHOTO_SRC, isIllustration } from './config'
import { MiniMap, type PinState } from './MiniMap'
import type { Action, Body, Ev } from './script'
import { BASE_DESC } from './script'

export type Skin = 'ios' | 'wa'
type MsgEv = Extract<Ev, { kind: 'msg' }>

interface Props {
  skin: Skin
  framed: boolean
  applied: Ev[]
  pending: Ev | null
  /** selected action id per message id (once answered) */
  selected: Record<string, string>
  onAction: (msgId: string, actionId: string) => void
  draft: string | null
  toast: string | null
  empty?: ReactNode
  consent?: boolean
  onConsent?: (v: boolean) => void
  onPrivacy?: () => void
  onAddContact?: () => void
}

type Item =
  | { type: 'divider'; id: string; text: string }
  | { type: 'msg'; ev: MsgEv; time: string; tail: boolean; gapTop: boolean; reacts: { from: 'me' | 'them'; icon: 'like' | 'love' }[] }

function tick(clock: string, add: number) {
  const [h, m] = clock.split(':').map(Number) as [number, number]
  const t = h * 60 + m + add
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

export function Phone({ skin, framed, applied, pending, selected, onAction, draft, toast, empty, consent = true, onConsent, onPrivacy, onAddContact }: Props) {
  const scroller = useRef<HTMLDivElement>(null)

  const { items, clock, lastMeId, readUpTo } = useMemo(() => {
    const replaced = new Set<string>()
    for (const e of applied) if (e.kind === 'msg' && e.replaces) replaced.add(e.replaces)
    const reactions = new Map<string, { from: 'me' | 'them'; icon: 'like' | 'love' }[]>()
    for (const e of applied) if (e.kind === 'react') reactions.set(e.target, [...(reactions.get(e.target) ?? []), { from: e.from, icon: e.icon }])
    const out: Item[] = []
    let clk = '10:42'
    let sinceDivider = 0
    let prevFrom: string | null = null
    let lastMe = ''
    let readAt = -1
    applied.forEach((e, i) => {
      if (e.kind === 'divider') {
        if (e.clock) clk = e.clock
        sinceDivider = 0
        prevFrom = null
        out.push({ type: 'divider', id: e.id, text: e.text })
      } else if (e.kind === 'msg' && !replaced.has(e.id)) {
        sinceDivider++
        if (e.from === 'me') lastMe = e.id
        out.push({ type: 'msg', ev: e, time: tick(clk, Math.floor(sinceDivider / 3)), tail: true, gapTop: prevFrom !== null && prevFrom !== e.from, reacts: reactions.get(e.id) ?? [] })
        prevFrom = e.from
      } else if (e.kind === 'msg') {
        // replaced bubble still advances the group tracker
        prevFrom = e.from
      }
      if (e.kind === 'msg' && e.from === 'them') readAt = Math.max(readAt, i)
    })
    // tails only on the last bubble of a run from the same sender
    for (let i = 0; i < out.length; i++) {
      const a = out[i]!
      const b = out[i + 1]
      if (a.type === 'msg') a.tail = !(b && b.type === 'msg' && b.ev.from === a.ev.from)
    }
    const lastMeIdx = applied.findIndex((e) => e.kind === 'msg' && e.id === lastMe)
    return { items: out, clock: clk, lastMeId: lastMe, readUpTo: readAt > lastMeIdx && lastMeIdx >= 0 }
  }, [applied])

  const typing = !!pending && pending.kind === 'msg' && pending.from === 'them' && !!pending.typing
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [applied.length, typing, items.length])

  const wa = skin === 'wa'
  const statusTime = clock

  return (
    <div className={`rc-screen ${wa ? 'rc-wa' : 'rc-ios'} ${framed ? 'rc-framed' : 'rc-bare'}`}>
      {framed && <StatusBar time={statusTime} dark={wa} />}
      {wa ? <WaHeader typing={typing} /> : <IosHeader />}

      <div ref={scroller} className="rc-thread" data-testid="thread">
        {applied.length === 0 && empty}
        {wa && applied.length > 0 && (
          <div className="rc-wa-note">Demo conversation. Nothing is sent and no real accounts are used.</div>
        )}
        {items.map((it) => {
          if (it.type === 'divider') {
            return wa ? (
              <div key={it.id} className="rc-wa-date">{it.text}</div>
            ) : (
              <div key={it.id} className="rc-ios-stamp"><b>iMessage</b><br />{it.text}</div>
            )
          }
          return (
            <Bubble key={it.ev.id} it={it} skin={skin} selected={selected[it.ev.id]} onAction={onAction} read={readUpTo} isLastMe={it.ev.id === lastMeId} consent={consent} onConsent={onConsent} onPrivacy={onPrivacy} onAddContact={onAddContact} />
          )
        })}
        {!wa && typing && (
          <div className="rc-row them" data-testid="typing">
            <div className="rc-b rc-ios-typing tail"><i /><i /><i /></div>
          </div>
        )}
      </div>

      {toast && <div className="rc-toast">{toast}</div>}
      {wa ? <WaComposer draft={draft} /> : <IosComposer draft={draft} />}
      {framed && <div className="rc-home" />}
    </div>
  )
}

/* ---------- chrome ---------- */

function StatusBar({ time, dark }: { time: string; dark: boolean }) {
  return (
    <div className={`rc-status ${dark ? 'on-green' : ''}`}>
      <span className="rc-time">{time}</span>
      <span className="rc-island" />
      <span className="rc-sys">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M1.5 4.2a9.5 9.5 0 0 1 13 0" /><path d="M4 7a6 6 0 0 1 8 0" /><circle cx="8" cy="10" r="1" fill="currentColor" stroke="none" /></svg>
        <svg width="26" height="12" viewBox="0 0 26 12" fill="none"><rect x=".5" y=".5" width="22" height="11" rx="3.5" stroke="currentColor" opacity=".45" /><rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor" /><rect x="24" y="4" width="1.8" height="4" rx=".9" fill="currentColor" opacity=".45" /></svg>
      </span>
    </div>
  )
}

function Avatar({ size }: { size: number }) {
  return (
    <span className="rc-avatar" style={{ width: size, height: size }}>
      <Mark className="rc-avatar-mark" ink="#fff" />
    </span>
  )
}

function IosHeader() {
  return (
    <div className="rc-ios-head">
      <span className="rc-ios-back"><ChevronLeft size={26} strokeWidth={2.4} /><i>2</i></span>
      <div className="rc-ios-contact">
        <Avatar size={44} />
        <span>{DEMO.contact} <ChevronRight size={11} strokeWidth={3} /></span>
      </div>
      <span className="rc-ios-facetime"><Video size={22} strokeWidth={1.8} /></span>
    </div>
  )
}

function WaHeader({ typing }: { typing: boolean }) {
  return (
    <div className="rc-wa-head">
      <ArrowLeft size={22} />
      <Avatar size={36} />
      <div className="rc-wa-name">
        <b>{DEMO.contact} <svg width="14" height="14" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#25d366" /><path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></b>
        <span>{typing ? 'typing…' : 'Business account'}</span>
      </div>
      <Video size={21} />
      <PhoneIcon size={19} />
      <MoreVertical size={19} />
    </div>
  )
}

function IosComposer({ draft }: { draft: string | null }) {
  return (
    <div className="rc-ios-composer">
      <span className="rc-ios-plus"><Plus size={20} strokeWidth={2.4} /></span>
      <div className="rc-ios-input">
        <span className={draft ? 'has' : ''}>{draft ?? 'iMessage'}</span>
        <Mic size={18} strokeWidth={1.8} />
      </div>
    </div>
  )
}

function WaComposer({ draft }: { draft: string | null }) {
  return (
    <div className="rc-wa-composer">
      <div className="rc-wa-input">
        <Smile size={22} />
        <span className={draft ? 'has' : ''}>{draft ?? 'Message'}</span>
        <Camera size={21} />
      </div>
      <span className="rc-wa-mic"><Mic size={20} /></span>
    </div>
  )
}

/* ---------- bubbles ---------- */

function Bubble({ it, skin, selected, onAction, read, isLastMe, consent, onConsent, onPrivacy, onAddContact }: { it: Extract<Item, { type: 'msg' }>; skin: Skin; selected?: string; onAction: Props['onAction']; read: boolean; isLastMe: boolean; consent?: boolean; onConsent?: (v: boolean) => void; onPrivacy?: () => void; onAddContact?: () => void }) {
  const { ev } = it
  const rich = ev.body.t !== 'text' && ev.body.t !== 'voice'
  const wa = skin === 'wa'
  const insideActions = ev.body.t === 'card'
  const actions = ev.actions
  return (
    <div className={`rc-row ${ev.from} ${it.gapTop ? 'gap' : ''} ${it.reacts.length ? 'has-react' : ''} rc-in`} data-msg={ev.id}>
      <div className={`rc-b ${rich ? 'rich' : ''} ${it.tail && !rich ? 'tail' : ''}`}>
        <BodyView body={ev.body} wa={wa} time={it.time} from={ev.from} read={read} actions={ev.body.t === 'card' || ev.body.t === 'closed' || ev.body.t === 'filed' ? actions : undefined} selected={selected} onAction={(a) => onAction(ev.id, a)} msgId={ev.id} consent={consent} onConsent={onConsent} onPrivacy={onPrivacy} onAddContact={onAddContact} />
        {wa && !rich && <Meta time={it.time} me={ev.from === 'me'} read={read} />}
        {it.reacts.map((r, i) => (
          <span key={i} className={`rc-react ${r.from === 'me' ? 'mine' : 'theirs'}`}>
            {wa ? (r.icon === 'like' ? '👍' : '❤️') : r.icon === 'like' ? <ThumbsUp size={13} strokeWidth={2.4} fill="currentColor" /> : <Heart size={13} strokeWidth={2.4} fill="currentColor" />}
          </span>
        ))}
      </div>
      {actions && !insideActions && ev.body.t !== 'closed' && ev.body.t !== 'filed' && (
        <div className="rc-actions">
          {actions.map((a) => <ActionBtn key={a.id} a={a} selected={selected} onClick={() => onAction(ev.id, a.id)} />)}
        </div>
      )}
      {ev.hint && <p className="rc-hint">{ev.hint}</p>}
      {!wa && isLastMe && ev.from === 'me' && <div className="rc-receipt">{read ? <><b>Read</b> {it.time}</> : <b>Delivered</b>}</div>}
    </div>
  )
}

function Meta({ time, me, read }: { time: string; me: boolean; read: boolean }) {
  return (
    <span className="rc-meta">
      {time}
      {me && (read ? <CheckCheck size={15} className="seen" /> : <CheckCheck size={15} />)}
    </span>
  )
}

function ActionBtn({ a, selected, onClick }: { a: Action; selected?: string; onClick: () => void }) {
  const answered = selected !== undefined
  const chosen = selected === a.id
  return (
    <button type="button" disabled={answered} onClick={onClick} className={`rc-act ${a.primary ? 'primary' : ''} ${chosen ? 'chosen' : ''} ${answered && !chosen ? 'dim' : ''}`} data-action={a.id}>
      {a.id === 'loc' && <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" /></svg>}
      {a.id === 'photo' && <Camera size={13} />}
      {chosen && <Check size={13} strokeWidth={3} />}
      {a.label}
    </button>
  )
}

function Photo({ which, time, wa, from, read }: { which: 'mattress' | 'cleared'; time: string; wa: boolean; from: 'me' | 'them'; read: boolean }) {
  const src = which === 'mattress' ? PHOTO_SRC : CLEARED_SRC
  return (
    <div className="rc-photo">
      <img src={src} alt={which === 'mattress' ? 'Illustration of a mattress on the pavement' : 'Illustration of the cleared pavement'} draggable={false} />
      {isIllustration(src) && <span className="rc-illus">Illustration</span>}
      {wa && <span className="rc-photo-time"><Meta time={time} me={from === 'me'} read={read} /></span>}
    </div>
  )
}

function VoiceNote({ seconds }: { seconds: number }) {
  const bars = [2, 5, 8, 12, 9, 6, 11, 16, 18, 13, 7, 10, 17, 20, 14, 8, 6, 12, 19, 16, 9, 5, 11, 18, 21, 15, 8, 4, 9, 14, 19, 12, 7, 5, 10, 16, 13, 8, 4, 6]
  const [playing, setPlaying] = useState(false)
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!playing) return
    const origin = performance.now() - t * 1000
    let raf = 0
    const tick = (now: number) => {
      const s = (now - origin) / 1000
      if (s >= seconds) {
        setT(0)
        setPlaying(false)
        return
      }
      setT(s)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, seconds])
  const shown = playing || t > 0 ? t : seconds
  const label = `0:${String(Math.min(seconds, Math.floor(shown))).padStart(2, '0')}`
  const progress = playing || t > 0 ? t / seconds : 1
  return (
    <div className="rc-voice" data-testid="voice-note" data-playing={playing ? '1' : '0'}>
      <button type="button" className="rc-voice-play" data-testid="voice-play" aria-label={playing ? 'Pause voice note' : 'Play voice note'} onClick={() => setPlaying((v) => !v)}>
        {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
      </button>
      <span className={`rc-wave ${playing ? 'playing' : ''}`} aria-hidden="true">
        {bars.map((h, i) => (
          <b key={i} className={i / bars.length <= progress ? 'on' : ''} style={{ height: 4 + h }} />
        ))}
      </span>
      <span className="rc-voice-t">{label}</span>
    </div>
  )
}

function BodyView({ body, wa, time, from, read, actions, selected, onAction, msgId, consent, onConsent, onPrivacy, onAddContact }: { body: Body; wa: boolean; time: string; from: 'me' | 'them'; read: boolean; actions?: Action[]; selected?: string; onAction: (id: string) => void; msgId: string; consent?: boolean; onConsent?: (v: boolean) => void; onPrivacy?: () => void; onAddContact?: () => void }) {
  void msgId
  switch (body.t) {
    case 'welcome':
      return (
        <div className="rc-welcome" data-testid="welcome">
          <span className="rc-text">{body.intro}</span>
          <ol className="rc-howto">
            {body.steps.map((step, i) => <li key={step}><span className="rc-howto-n">{i + 1}.</span> {step}</li>)}
          </ol>
          {body.privacy && (
            <span className="rc-privacy">
              Your number stays private; reports go from Citizenry, not you.{' '}
              <button type="button" className="rc-privacy-link" data-testid="privacy-link" onClick={onPrivacy}>Privacy notice</button>
            </span>
          )}
          <span className="rc-text">{body.closer}</span>
        </div>
      )
    case 'text':
      return (
        <>
          <span className="rc-text">{body.text}</span>
          {body.privacy && (
            <span className="rc-privacy">
              Your number stays private; reports go from Citizenry, not you.{' '}
              <button type="button" className="rc-privacy-link" data-testid="privacy-link" onClick={onPrivacy}>Privacy notice</button>
            </span>
          )}
          {body.foot && <span className="rc-foot">{body.foot}</span>}
        </>
      )
    case 'voice':
      return <VoiceNote seconds={body.seconds} />
    case 'photo':
      return <Photo which={body.which} time={time} wa={wa} from={from} read={read} />
    case 'location':
      return (
        <div className="rc-loc">
          <MiniMap className="rc-loc-map" />
          <div className="rc-loc-cap"><b>Location</b><span>Shared once · accurate to 8 m</span></div>
          {wa && <span className="rc-photo-time"><Meta time={time} me read={read} /></span>}
        </div>
      )
    case 'card':
      return <ReportCard intro={body.intro} extra={body.extra} showConsent={body.consent} consent={consent} onConsent={onConsent} actions={actions} selected={selected} onAction={onAction} time={time} wa={wa} />
    case 'filed':
      return (
        <div className="rc-filed" data-testid="filed-bubble">
          <span className="rc-text">{body.text}</span>
          {body.contact && <ContactCard wa={wa} onAdd={onAddContact} />}
          <a className="rc-link" href={DEMO.mapLink} target="_blank" rel="noreferrer" data-testid="street-link">
            <MiniMap className="rc-link-map" ward />
            <span className="rc-link-body">
              <b>{body.streetLink ? "See what's happening on your street" : 'Your report on the Citizenry map'}</b>
              <span>citizenry.uk · {DEMO.ward}, {DEMO.council}</span>
            </span>
          </a>
          {wa && <span className="rc-meta-pad"><Meta time={time} me={false} read={false} /></span>}
        </div>
      )
    case 'status':
      return (
        <div className={`rc-status-b ${body.tone}`}>
          <span className="rc-chip">{body.label}</span>
          <span className="rc-text">{body.text}</span>
          {wa && <Meta time={time} me={false} read={false} />}
        </div>
      )
    case 'closed': {
      const st: PinState = body.state === 'resolved' ? 'resolved' : 'reopened'
      return (
        <div className="rc-place">
          <p className="rc-closed-text">{body.text}</p>
          <MiniMap className="rc-place-map" ward state={st} />
          <div className="rc-place-body">
            <small>{body.state === 'resolved' ? 'Ward map updated' : 'Reopened on the ward map'}</small>
            <b>{DEMO.ward} · {body.state === 'resolved' ? 'Resolved ✓' : 'Open again'}</b>
            <span>{body.state === 'resolved' ? 'Open issues 105 → 104' : 'Open issues 105'} · demo figures</span>
          </div>
          {body.digest && (
            <div className="rc-digest" data-testid="digest-offer">
              <p>Want a monthly note on what's fixed near you?</p>
              <div className="rc-actions rc-digest-actions">
                {(actions ?? []).map((a) => <ActionBtn key={a.id} a={a} selected={selected} onClick={() => onAction(a.id)} />)}
              </div>
            </div>
          )}
          {wa && <span className="rc-meta-pad"><Meta time={time} me={false} read={false} /></span>}
        </div>
      )
    }
  }
}

function ContactCard({ wa, onAdd }: { wa: boolean; onAdd?: () => void }) {
  return (
    <div className={`rc-vcard ${wa ? 'wa' : ''}`} data-testid="vcard">
      <div className="rc-vcard-row">
        <span className="rc-vcard-avatar"><Mark className="rc-avatar-mark" ink="#fff" /></span>
        <div className="rc-vcard-body">
          <b>Citizenry</b>
          <span>{wa ? 'WhatsApp contact' : 'iMessage contact'}</span>
        </div>
      </div>
      <button type="button" className="rc-vcard-add" data-testid="vcard-add" onClick={onAdd}>{wa ? 'Add contact' : 'Add to Contacts'}</button>
    </div>
  )
}

function ReportCard({ intro, extra, showConsent, consent, onConsent, actions, selected, onAction, time, wa }: { intro: string; extra?: string; showConsent?: boolean; consent?: boolean; onConsent?: (v: boolean) => void; actions?: Action[]; selected?: string; onAction: (id: string) => void; time: string; wa: boolean }) {
  return (
    <div className="rc-card-wrap">
      <p className="rc-card-intro">{intro}</p>
      <div className="rc-card" data-testid="report-card">
        <div className="rc-card-photo">
          <img src={PHOTO_SRC} alt="" draggable={false} />
          {isIllustration(PHOTO_SRC) && <span className="rc-illus">Illustration</span>}
          <span className="rc-card-badge">Report ready · demo data</span>
        </div>
        <MiniMap className="rc-card-map" duplicate ward />
        <div className="rc-card-body">
          <div className="rc-card-tags">
            <span className="rc-tag primary"><img src="/icons/fly_tipping-spilled.png?v=rip1" alt="" />Fly-tipping</span>
            <span className="rc-tag">Large item</span>
            <span className="rc-tag">Obstruction</span>
          </div>
          <p>{BASE_DESC}</p>
          {extra && (
            <blockquote className="rc-quote" data-testid="extra-quote">
              <small>From you</small>
              “{extra}”
            </blockquote>
          )}
          <dl>
            <div><dt>Where</dt><dd>{DEMO.place}, near 109 Mitcham Rd · {DEMO.ward}</dd></div>
            <div><dt>Goes to</dt><dd>{DEMO.council} Council · Street Cleansing</dd></div>
            <div><dt>Filed via</dt><dd>{DEMO.councilAccount}</dd></div>
            <div><dt>Nearby</dt><dd>1 other report this week (simulated)</dd></div>
          </dl>
        </div>
        {showConsent && (
          <label className="rc-consent" data-testid="consent-row">
            <input
              type="checkbox"
              checked={!!consent}
              disabled={selected !== undefined}
              data-testid="consent-updates"
              onChange={(e) => onConsent?.(e.target.checked)}
            />
            <span>Text me updates on this</span>
          </label>
        )}
        {actions && (
          <div className="rc-card-actions">
            {actions.map((a) => <ActionBtn key={a.id} a={a} selected={selected} onClick={() => onAction(a.id)} />)}
          </div>
        )}
        {wa && <span className="rc-meta-pad"><Meta time={time} me={false} read={false} /></span>}
      </div>
    </div>
  )
}
