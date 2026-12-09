import { Mark } from '@/components/BrandMark'
import type { Entry } from './script'

/** How a first-time user found Citizenry, shown before (and as a slim caption during) the chat. Simulated. */
export function EntryScene({ entry, compact, skin }: { entry: Entry; compact?: boolean; skin?: 'ios' | 'wa' }) {
  const label = entry === 'cold' ? 'They got the number elsewhere' : 'A friend shared the contact'
  if (compact) {
    return (
      <div className="rc-entry-slim" data-testid="entry-scene" data-entry={entry} data-compact="1">
        <span>Arrived via</span>
        <b>{label}</b>
        <em>demo</em>
      </div>
    )
  }
  return (
    <div className="rc-entry" data-testid="entry-scene" data-entry={entry}>
      {entry === 'cold' ? <ColdText /> : <FriendShare skin={skin} />}
    </div>
  )
}

function FriendShare({ skin }: { skin?: 'ios' | 'wa' }) {
  const wa = skin === 'wa'
  return (
    <div className="rc-entry-card">
      <div className={`rc-friend-thread ${wa ? 'wa' : ''}`}>
        <header>
          <span className="rc-friend-pill">Maya</span>
          <span className="rc-friend-when">Today 10:31 · demo</span>
        </header>
        <p className="rc-friend-bubble">Use this to report stuff to the council, it&apos;s brilliant</p>
        <div className="rc-vcard-preview" data-testid="entry-vcard">
          <Mark className="size-10" ink="#fff" />
          <div>
            <b>Citizenry</b>
            <span>{wa ? 'WhatsApp contact' : 'iMessage contact'}</span>
          </div>
        </div>
      </div>
      <div className="rc-entry-copy">
        <small>How they found us</small>
        <b>A friend shared the contact card</b>
        <p>Maya sent them Citizenry as a contact. They opened the thread and said Hi — no sign-up, no form, no name.</p>
        <p className="rc-entry-meta">Simulated friend share · not a real contact</p>
      </div>
    </div>
  )
}

function ColdText() {
  return (
    <div className="rc-entry-card">
      <div className="rc-cold-art">
        <p>They got the number elsewhere and messaged Hi. No friend intro, no form, no name.</p>
        <span className="rc-entry-meta">Simulated · not a real number</span>
      </div>
      <div className="rc-entry-copy">
        <small>How they found us</small>
        <b>They messaged the number</b>
        <p>Some people will just text Hi. Citizenry still introduces itself and shows how to use it, once, before they send a photo.</p>
      </div>
    </div>
  )
}
