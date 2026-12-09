import { DEMO } from './config'

export type Choice = 'yes' | 'no' | 'photo'
export type Approve = 'tap' | 'thumb'
export type Extra = 'voice' | 'text' | 'none'
export type UserKind = 'returning' | 'new'
export type Entry = 'friend' | 'cold'

export function parseEntry(v: string | null | undefined): Entry {
  return v === 'cold' ? 'cold' : 'friend'
}

export interface ScriptOpts {
  approve: Approve
  final: Choice
  extra: Extra
  kind?: UserKind
  entry?: Entry
  /** First-time only. Defaults to true. "Text me updates on this." */
  consent?: boolean
  /** First-time only, after the report is closed. */
  digest?: 'yes' | 'no' | null
}

export interface Totals {
  throughCard: number
  throughSend: number
  throughFiled: number
  end: number
}

export const BASE_DESC =
  'A white double mattress lying flat in the middle of the footpath, blocking it. More bags of clothes and rubbish behind the railings on the left.'
export const EXTRA_TEXT = "It's been here since Thursday, and there are more bags behind the railings."

/** First-use welcome copy. ~51 words excluding the Privacy notice link. */
export const WELCOME = {
  intro: "Hi, I'm Citizenry — I get local problems to the right council.",
  steps: [
    'Send a photo or video of the problem',
    'Drop a pin',
    "I'll file it and text you updates",
  ] as const,
  closer: 'Try it whenever you spot something.',
  privacy: 'Your number stays private; reports go from Citizenry, not you.',
}

export type Body =
  | { t: 'text'; text: string; foot?: string; privacy?: boolean }
  | { t: 'welcome'; intro: string; steps: readonly string[]; closer: string; privacy?: boolean }
  | { t: 'photo'; which: 'mattress' | 'cleared' }
  | { t: 'location' }
  | { t: 'voice'; seconds: number }
  | { t: 'card'; intro: string; extra?: string; consent?: boolean }
  | { t: 'filed'; text: string; contact?: boolean; streetLink?: boolean }
  | { t: 'status'; label: string; tone: 'scheduled' | 'resolved' | 'reopened'; text: string }
  | { t: 'closed'; text: string; state: 'resolved' | 'reopened'; digest?: boolean }

export interface Action {
  id: string
  label: string
  primary?: boolean
}

export type Ev =
  | {
      kind: 'msg'
      id: string
      from: 'me' | 'them'
      step: number
      delay: number
      typing?: boolean
      body: Body
      actions?: Action[]
      choice?: string
      replaces?: string
      clock?: string
      hint?: string
    }
  | { kind: 'react'; id: string; target: string; from: 'me' | 'them'; icon: 'like' | 'love'; step: number; delay: number; choice?: string }
  | { kind: 'divider'; id: string; step: number; delay: number; text: string; clock?: string }

export type CardKind = 'code' | 'kv' | 'email'
export interface PanelCard {
  kind: CardKind
  tag: string
  tone: 'linq' | 'ai' | 'geo' | 'mail' | 'db' | 'map'
  title: string
  code?: string
  rows?: Array<readonly [string, string] | [string, string] | string[]>
  email?: { from: string; to: string; replyTo?: string; subject: string; body: string; attach?: string }
  note?: string
}
export interface StepInfo {
  title: string
  blurb: string
  cards: PanelCard[]
}

const ACT_LOC: Action = { id: 'loc', label: 'Share my location', primary: true }
const ACT_ASIS: Action = { id: 'asis', label: 'Send as is' }

export function buildScript(opts: ScriptOpts): { events: Ev[]; steps: StepInfo[] } {
  const E: Ev[] = []
  const msg = (e: Omit<Extract<Ev, { kind: 'msg' }>, 'kind'>) => E.push({ kind: 'msg', ...e })
  const isNew = opts.kind === 'new'
  const consent = opts.consent !== false
  // First-time inserts a Hi / welcome step at 0, then the report flow is the same as returning, offset by 1.
  const s = (n: number) => (isNew ? n + 1 : n)

  if (isNew) {
    E.push({ kind: 'divider', id: 'd-hi', step: 0, delay: 400, text: 'Today 10:42', clock: '10:42' })
    msg({ id: 'hi', from: 'me', step: 0, delay: 900, body: { t: 'text', text: 'Hi' } })
    msg({
      id: 'welcome',
      from: 'them',
      step: 0,
      delay: 2200,
      typing: true,
      body: {
        t: 'welcome',
        intro: WELCOME.intro,
        steps: WELCOME.steps,
        closer: WELCOME.closer,
        privacy: true,
      },
    })
    E.push({ kind: 'divider', id: 'd0', step: 1, delay: 900, text: 'Later today 14:18', clock: '14:18' })
    msg({ id: 'm1', from: 'me', step: 1, delay: 900, body: { t: 'photo', which: 'mattress' } })
  } else {
    E.push({ kind: 'divider', id: 'd0', step: 0, delay: 400, text: 'Today 10:42', clock: '10:42' })
    msg({ id: 'm1', from: 'me', step: 0, delay: 900, body: { t: 'photo', which: 'mattress' } })
    msg({ id: 'm2', from: 'me', step: 0, delay: 1000, body: { t: 'text', text: 'another one' } })
  }

  // pin ask — same wording for both; first-time already had the intro, so it is not repeated
  msg({
    id: 'askloc',
    from: 'them',
    step: s(1),
    delay: 1800,
    typing: true,
    choice: 'locreply',
    actions: [ACT_LOC],
    hint: isNew ? 'Tip: tap + and choose Location.' : undefined,
    body: {
      t: 'text',
      text: "This looks like fly-tipping — a mattress on the pavement. Can you drop a pin so I know exactly where it is?",
    },
  })

  // pin in, confirm + duplicate + anything to add
  msg({ id: 'locreply', from: 'me', step: s(2), delay: 2200, body: { t: 'location' } })
  E.push({ kind: 'react', id: 'r-loc', target: 'locreply', from: 'them', icon: 'like', step: s(2), delay: 600 })
  msg({
    id: 'askextra',
    from: 'them',
    step: s(2),
    delay: 2000,
    typing: true,
    choice: 'extra',
    actions: [ACT_ASIS],
    body: {
      t: 'text',
      text: isNew
        ? "Got it, Mitcham Road by the Kingsley Road lights — that's Croydon Council's patch. There's 1 other report here this week (demo), a mattress logged on Thursday — I'll file yours as new and mention it. Anything to add? A short text or a voice note is fine, or tap Send as is."
        : "Got it, Mitcham Road by the Kingsley Road lights. There's 1 other report here this week (demo), a mattress logged on Thursday — I'll file yours as new and mention it. Anything to add? Type or send a voice note, or tap Send as is.",
    },
  })

  // 3 · extra details
  if (opts.extra === 'voice') {
    msg({ id: 'extra', from: 'me', step: s(3), delay: 2800, body: { t: 'voice', seconds: 7 } })
  } else if (opts.extra === 'text') {
    msg({ id: 'extra', from: 'me', step: s(3), delay: 2400, body: { t: 'text', text: EXTRA_TEXT } })
  } else {
    msg({ id: 'extra', from: 'me', step: s(3), delay: 1600, body: { t: 'text', text: 'Send as is' } })
  }

  // 4 · one report card (transcript folded into the description when present)
  const hasExtra = opts.extra !== 'none'
  msg({
    id: 'card',
    from: 'them',
    step: s(4),
    delay: 1800,
    typing: true,
    choice: 'send',
    actions: [
      { id: 'send', label: 'Send', primary: true },
      { id: 'edit', label: 'Edit' },
    ],
    body: {
      t: 'card',
      intro: hasExtra
        ? "I've added what you said. Here's the report — tap Send or give it a 👍."
        : "Here's the report, ready to go. Tap Send or give it a 👍 and I'll file it with Croydon.",
      extra: hasExtra ? EXTRA_TEXT : undefined,
      consent: isNew || undefined,
    },
  })

  // 5 · approve → one tight confirmation
  if (opts.approve === 'tap') msg({ id: 'send', from: 'me', step: s(5), delay: 2200, body: { t: 'text', text: 'Send' } })
  else E.push({ kind: 'react', id: 'send', target: 'card', from: 'me', icon: 'like', step: s(5), delay: 2200 })
  msg({
    id: 'filed',
    from: 'them',
    step: s(5),
    delay: 1800,
    typing: true,
    body: isNew
      ? {
          t: 'filed',
          streetLink: true,
          text: consent
            ? `Filed. Croydon's reference is ${DEMO.ref}. You'll get updates here — I'll text you what they say, in plain words. Next time, just send a photo.`
            : `Filed. Croydon's reference is ${DEMO.ref}. I won't send updates, except if I need you to confirm something. Next time, just send a photo.`,
        }
      : {
          t: 'filed',
          text: `Filed. Croydon's reference is ${DEMO.ref}. You'll get updates here — I'll text you what they say, in plain words.`,
        },
  })

  // 6 · council reply
  E.push({ kind: 'divider', id: 'd6', step: s(6), delay: 1200, text: 'Tue 8 Dec 09:14', clock: '09:14' })
  msg({
    id: 'sched',
    from: 'them',
    step: s(6),
    delay: 2000,
    typing: true,
    body: {
      t: 'status',
      label: 'Scheduled for collection',
      tone: 'scheduled',
      text: `Update on ${DEMO.ref}: Croydon have booked a crew to collect the mattress and the bags. They're aiming for Thursday.`,
    },
  })
  E.push({ kind: 'react', id: 'r-sched', target: 'sched', from: 'me', icon: 'like', step: s(6), delay: 1600 })

  // 7 · cleared + confirm, one message
  E.push({ kind: 'divider', id: 'd7', step: s(7), delay: 1200, text: 'Thu 10 Dec 15:40', clock: '15:40' })
  msg({
    id: 'confirm',
    from: 'them',
    step: s(7),
    delay: 2000,
    typing: true,
    choice: 'answer',
    actions: [
      { id: 'yes', label: "Yes, it's gone", primary: true },
      { id: 'no', label: 'Not yet' },
      { id: 'photo', label: 'Send a photo' },
    ],
    body: {
      t: 'status',
      label: 'Cleared',
      tone: 'resolved',
      text: "Croydon have marked your report as cleared. Can you confirm it's gone?",
    },
  })

  // 8 · loop closed, text + map in one bubble
  if (opts.final === 'yes') {
    msg({ id: 'answer', from: 'me', step: s(8), delay: 2400, body: { t: 'text', text: 'Yes, all gone' } })
    msg({
      id: 'closed',
      from: 'them',
      step: s(8),
      delay: 1800,
      typing: true,
      actions: isNew ? [{ id: 'digest-yes', label: 'Yes, please' }, { id: 'digest-no', label: 'No thanks' }] : undefined,
      body: {
        t: 'closed',
        state: 'resolved',
        text: "Brilliant, thank you. I've closed the report and the pin on the Broad Green map is now green. Two days from report to cleared.",
        digest: isNew,
      },
    })
  } else if (opts.final === 'photo') {
    msg({ id: 'answer', from: 'me', step: s(8), delay: 2400, body: { t: 'photo', which: 'cleared' } })
    msg({
      id: 'closed',
      from: 'them',
      step: s(8),
      delay: 2200,
      typing: true,
      actions: isNew ? [{ id: 'digest-yes', label: 'Yes, please' }, { id: 'digest-no', label: 'No thanks' }] : undefined,
      body: {
        t: 'closed',
        state: 'resolved',
        text: "Thanks. Your photo shows a clear pavement, so I've closed the report and the pin on the Broad Green map is now green.",
        digest: isNew,
      },
    })
  } else {
    msg({ id: 'answer', from: 'me', step: s(8), delay: 2400, body: { t: 'text', text: 'Not yet' } })
    msg({
      id: 'closed',
      from: 'them',
      step: s(8),
      delay: 1800,
      typing: true,
      body: {
        t: 'closed',
        state: 'reopened',
        text: "Thanks for checking. I've told Croydon it's still there and reopened the report. I'll text you as soon as they reply.",
      },
    })
  }

  return { events: E, steps: buildSteps(opts) }
}

export function visibleCount(events: Ev[], until?: (e: Ev) => boolean): number {
  const replaced = new Set<string>()
  for (const e of events) if (e.kind === 'msg' && e.replaces) replaced.add(e.replaces)
  let n = 0
  for (const e of events) {
    if (e.kind === 'msg' && !replaced.has(e.id)) n++
    if (until && until(e)) break
  }
  return n
}

export function totalsFor(partial: ScriptOpts): Totals {
  const { events } = buildScript(partial)
  return {
    throughCard: visibleCount(events, (e) => e.kind === 'msg' && e.id === 'card'),
    throughSend: visibleCount(events, (e) => e.id === 'send'),
    throughFiled: visibleCount(events, (e) => e.kind === 'msg' && e.id === 'filed'),
    end: visibleCount(events),
  }
}

/** Side-by-side counts for the default voice + tap-Send + yes path. */
export function compareTotals(base: Pick<ScriptOpts, 'extra' | 'approve' | 'final'>): { returning: Totals; firstTime: Totals } {
  const shared = { extra: base.extra ?? 'voice', approve: base.approve ?? 'tap', final: base.final ?? 'yes' }
  return {
    returning: totalsFor({ ...shared, kind: 'returning' }),
    firstTime: totalsFor({ ...shared, kind: 'new', entry: 'friend', consent: true }),
  }
}


const LAT = DEMO.lat
const LON = DEMO.lon

function buildSteps(opts: ScriptOpts): StepInfo[] {
  const finalWord = opts.final === 'yes' ? 'Yes, all gone' : opts.final === 'no' ? 'Not yet' : '[image] (photo of pavement)'
  const resolved = opts.final !== 'no'
  const hasExtra = opts.extra !== 'none'
  const emailExtra = hasExtra ? `\n\nThe reporter added: "${EXTRA_TEXT}"` : ''
  const isNew = opts.kind === 'new'
  const consent = opts.consent !== false
  const entry = opts.entry === 'cold' ? 'cold' : 'friend'
  const referred = entry === 'friend'
  const welcomeStep: StepInfo = {
    title: 'They say Hi',
    blurb: 'A new number texts Hi. No sign-up, no form, no name. Citizenry introduces itself and shows how to use it — first use only.',
    cards: [
      {
        kind: 'kv',
        tag: 'Identity · new number',
        tone: 'db',
        title: 'New number detected',
        rows: [
          ['From', DEMO.userPhone],
          ['Known user', 'no'],
          ['Action', 'create a bare profile'],
        ],
      },
      {
        kind: 'kv',
        tag: referred ? 'Referral' : 'Entry',
        tone: 'db',
        title: referred ? 'Referral via shared contact' : 'Number found elsewhere',
        rows: referred
          ? [
              ['From', 'Maya (simulated friend)'],
              ['What they sent', 'Citizenry contact card + “Use this to report stuff to the council, it\'s brilliant”'],
              ['Kind', 'iMessage / WhatsApp contact share (simulated)'],
            ]
          : [
              ['Source', 'got the number elsewhere (simulated)'],
              ['First message', 'Hi'],
            ],
        note: referred ? 'Simulated referral. The contact was already shared, so Citizenry does not send another contact card later.' : 'Simulated. No friend intro, still no form or name.',
      },
      {
        kind: 'kv',
        tag: 'Profile',
        tone: 'db',
        title: 'Account created',
        rows: [
          ['id', 'u_7f3a (new)'],
          ['Name', 'not asked, not stored'],
          ['Held', 'hashed phone number only'],
        ],
        note: 'No sign-up gate. A hello is enough to start.',
      },
      {
        kind: 'kv',
        tag: 'Linq · outbound',
        tone: 'linq',
        title: 'Welcome and how-to sent',
        rows: [
          ['Flag', 'first use only — returning users never see this'],
          ['How-to', '1. photo or video  2. drop a pin  3. filed with the council, updates by text'],
          ['Invite', WELCOME.closer],
        ],
      },
      {
        kind: 'kv',
        tag: 'Privacy',
        tone: 'db',
        title: 'Privacy notice shown',
        rows: [
          ['In the chat', 'one short line, same welcome bubble, with a link'],
          ['Line', WELCOME.privacy],
          ['Notice', 'citizenry.uk/privacy (demo page)'],
          ['Shown at', 'today 10:42:18'],
        ],
        note: 'Lightweight UK GDPR notice: identity of the organisation, what is held (the number and the report), that the council sees the Citizenry inbox not the reporter, and a way to read more.',
      },
      {
        kind: 'code',
        tag: 'Linq · inbound',
        tone: 'linq',
        title: 'Webhook: message.received',
        code: `{
  "event": "message.received",
  "channel": "imessage",
  "from": "${DEMO.userPhone}",
  "text": "Hi"
}`,
        note: 'Same payload shape for RCS, SMS or WhatsApp; only the channel field changes.',
      },
    ],
  }
  const reportSteps: StepInfo[] = [
    {
      title: 'A photo arrives',
      blurb: isNew
        ? 'Later, they send a photo of the problem. No description needed. The how-to has already been sent, so the next reply matches a returning user.'
        : 'The user texts a photo, no description needed. No app involved.',
      cards: [
        {
          kind: 'code',
          tag: 'Linq · inbound',
          tone: 'linq',
          title: 'Webhook: message.received',
          code: `{
  "event": "message.received",
  "channel": "imessage",
  "from": "${DEMO.userPhone}",
  "text": ${isNew ? '""' : '"another one"'},
  "attachments": [
    { "type": "image/heic", "bytes": 2481920 }
  ]
}`,
          note: 'Same payload shape for RCS, SMS or WhatsApp; only the channel field changes.',
        },
        ...(!isNew
          ? [
              {
                kind: 'kv' as const,
                tag: 'Identity',
                tone: 'db' as const,
                title: 'Who is this?',
                rows: [
                  ['Reporter', 'returning · u_7f3a (hashed number)'],
                  ['Shared with council', 'no, Citizenry files on their behalf'],
                  ['Earlier reports', '3 · all via croydon@citizenry.uk'],
                ],
              },
            ]
          : []),
      ],
    },
    {
      title: 'Identified, asking for a pin',
      blurb: isNew
        ? 'Same reply as a returning user: the photo is identified and a pin is asked for, in one message. A first-use hint under the button shows how to share a location. The welcome is not repeated.'
        : 'Vision reads the photo and names the category. The only question in the chat is for a location pin.',
      cards: [
        {
          kind: 'code',
          tag: 'AI vision',
          tone: 'ai',
          title: 'Photo analysis',
          code: `{
  "scene": "wide pavement beside a busy road",
  "objects": [
    { "label": "double mattress", "conf": 0.97, "on_footpath": true },
    { "label": "refuse bags / clothes", "conf": 0.91, "count": "6+" },
    { "label": "iron railing and gate", "conf": 0.94 }
  ],
  "category": "fly_tipping",
  "subtype": "large_item",
  "flags": ["obstruction"],
  "severity": "medium",
  "people_or_plates": "none found"
}`,
          note: 'A coarse location in the photo file may be used internally to prepare the map. It is never mentioned in the chat.',
        },
        {
          kind: 'code',
          tag: 'Linq · outbound',
          tone: 'linq',
          title: 'One message, with a share-location reply',
          code: `POST /v1/messages
{
  "to": "${DEMO.userPhone}",
  "text": "This looks like fly-tipping — a mattress on the pavement. Can you drop a pin so I know exactly where it is?",${isNew ? '\n  "location_hint": "tap + and choose Location",' : ''}
  "quick_replies": [
    { "id": "loc", "type": "share_location" }
  ]
}`,
        },
        {
          kind: 'kv',
          tag: 'Conversation state',
          tone: 'db',
          title: 'Report draft · r4821',
          rows: [
            ['category', 'fly_tipping ✓'],
            ['description', 'drafted by AI ✓'],
            ['photo', 'attached ✓'],
            ['location', 'missing, asking user'],
          ],
        },
      ],
    },
    {
      title: 'Pin in, asking if there is more',
      blurb: isNew
        ? 'The pin becomes a landmark, the council is named in plain text, a duplicate check runs, and the user is asked if they want to add a text or voice note — all in one message.'
        : 'The pin becomes a landmark, the ward and council are resolved, a duplicate check runs, and the user is asked if they want to add anything — all confirmed in one message.',
      cards: [
        {
          kind: 'code',
          tag: 'Linq · inbound',
          tone: 'linq',
          title: 'Location share',
          code: `{ "event": "message.received",
  "location": { "lat": ${LAT}, "lon": ${LON}, "accuracy_m": 8 } }`,
        },
        {
          kind: 'kv',
          tag: 'Geocode',
          tone: 'geo',
          title: 'Reverse geocode',
          rows: [
            ['Landmark', 'Mitcham Rd / Kingsley Rd traffic lights'],
            ['Nearest address', '109 Mitcham Rd'],
            ['Postcode', 'CR0 3NP (nearest)'],
            ['Said in the chat as', 'Mitcham Road by the Kingsley Road lights'],
          ],
        },
        {
          kind: 'kv',
          tag: 'Ward lookup',
          tone: 'geo',
          title: 'Point in polygon',
          rows: [
            ['Ward', 'Broad Green (E05011465)'],
            ['Council', 'Croydon (E09000008)'],
            ['Filing account', DEMO.councilAccount],
          ],
        },
        {
          kind: 'kv',
          tag: 'Simulated data',
          tone: 'db',
          title: 'Nearby reports (demo)',
          rows: [
            ['Query', 'fly_tipping · ≤ 60 m · last 7 days'],
            ['Matches', '1 (sim_0412, 41 m away, Thursday)'],
            ['Decision', 'file as new, link as related'],
          ],
          note: 'Not real data. A live version would query the same index that feeds the Citizenry map.',
        },
      ],
    },
    {
      title: 'Extra details',
      blurb:
        opts.extra === 'voice'
          ? 'The user sends a short voice note. It is transcribed and folded into the report.'
          : opts.extra === 'text'
            ? 'The user types a short extra note. It is folded into the report.'
            : 'The user has nothing to add, so the draft description stands.',
      cards:
        opts.extra === 'none'
          ? [
              {
                kind: 'kv',
                tag: 'Linq · inbound',
                tone: 'linq',
                title: 'Send as is',
                rows: [
                  ['Action', 'send_as_is'],
                  ['Description', 'unchanged, drafted from the photo'],
                ],
              },
            ]
          : [
              {
                kind: 'code',
                tag: opts.extra === 'voice' ? 'Linq · inbound' : 'Linq · inbound',
                tone: 'linq',
                title: opts.extra === 'voice' ? 'Voice note received' : 'Text received',
                code:
                  opts.extra === 'voice'
                    ? `{ "event": "message.received",
  "attachments": [{ "type": "audio/m4a", "duration_s": 7 }] }`
                    : `{ "event": "message.received",
  "text": ${JSON.stringify(EXTRA_TEXT)} }`,
              },
              {
                kind: 'code',
                tag: 'Transcription',
                tone: 'ai',
                title: opts.extra === 'voice' ? 'Voice note → text' : 'Text kept as given',
                code: `{
  "source": "${opts.extra === 'voice' ? 'voice_note' : 'text'}",
  ${opts.extra === 'voice' ? '"duration_s": 7,\n  "confidence": 0.94,\n  "language": "en-GB",\n  ' : ''}"transcript": ${JSON.stringify(EXTRA_TEXT)},
  "added_to": "report description"
}`,
              },
            ],
    },
    {
      title: 'One report card',
      blurb: 'Everything the council will receive, in a single card the user can approve with one tap.',
      cards: [
        {
          kind: 'code',
          tag: 'Draft',
          tone: 'db',
          title: 'Report r4821 (pending approval)',
          code: `{
  "id": "${DEMO.reportId}",
  "council": "Croydon",
  "category": "fly_tipping",
  "tags": ["large_item", "obstruction"],
  "location": { "lat": ${LAT}, "lon": ${LON},
    "text": "Mitcham Road by the Kingsley Road lights, near 109 Mitcham Rd",
    "ward": "Broad Green" },
  "related": ["sim_0412"],
  "photos": ["img_9f31.heic"],
  "reporter_note": ${hasExtra ? JSON.stringify(EXTRA_TEXT) : 'null'},
  "via": "${DEMO.councilAccount}",
  "approval": "required"${isNew ? ',\n  "updates_consent": ' + (consent ? 'true' : 'false') + ',\n  "updates_consent_default": true' : ''}
}`,
        },
        {
          kind: 'kv',
          tag: 'Routing',
          tone: 'geo',
          title: 'Where it goes',
          rows: [
            ['Team', 'Street Cleansing · fly-tipping'],
            ['Route', 'registered Citizenry account, email'],
            ['Priority hint', 'standard + obstruction'],
          ],
        },
      ],
    },
    {
      title: 'Approved, filed, ref returned',
      blurb: "Every report goes out from the council's Citizenry inbox, with a reply address unique to this report.",
      cards: [
        {
          kind: 'email',
          tag: 'Email · outbound',
          tone: 'mail',
          title: 'Sent from croydon@citizenry.uk',
          email: {
            from: `Citizenry for Croydon <${DEMO.councilAccount}>`,
            to: 'street.cleansing@croydon.example (demo address)',
            replyTo: DEMO.replyAddress,
            subject: `Fly-tipping (large item): ${DEMO.place}, Broad Green [${DEMO.reportId}]`,
            body: `Hello Street Cleansing team,

A resident has reported fly-tipped waste at the ${DEMO.place}, near 109 Mitcham Rd, CR0 (Broad Green ward). Map: ${LAT}, ${LON} (±8 m).

What is there: a white double mattress lying flat in the middle of the footpath, blocking it, and several bags of clothes and rubbish dumped behind the railings to the left.${emailExtra}

Category: fly-tipping · large item · obstruction.
Note: one other report was logged nearby this week.

Photo attached. Please reply to this email with a reference or any update; it goes straight back to the reporter.`,
            attach: 'img_9f31.jpg',
          },
        },
        {
          kind: 'kv',
          tag: 'Email · inbound',
          tone: 'mail',
          title: 'Council auto-reply parsed',
          rows: [
            ['Matched by', `plus-address +${DEMO.reportId}`],
            ['Reference found', `${DEMO.ref}`],
            ['Status set', 'submitted'],
          ],
        },
        ...(isNew
          ? [
              {
                kind: 'kv' as const,
                tag: 'Consent',
                tone: 'db' as const,
                title: 'Updates consent recorded',
                rows: [
                  ['Choice', consent ? 'on — text me updates on this' : 'off — no ongoing updates'],
                  ['Captured at', '2026-12-05T10:45:12Z (demo)'],
                  ['Where', 'on the report card, default on, no extra bubble'],
                  ['Lawful basis (demo)', 'consent, withdraw any time by text'],
                ],
              },
              {
                kind: 'kv' as const,
                tag: 'Linq · outbound',
                tone: 'db' as const,
                title: 'Contact card not re-sent',
                rows: [
                  ['Reason', referred ? 'the friend already shared the Citizenry contact' : 'they already had the number'],
                  ['Instead', 'street map link in the same filed message'],
                ],
              },
            ]
          : []),
        {
          kind: 'code',
          tag: 'Linq · outbound',
          tone: 'linq',
          title: 'Confirmation text',
          code: `{ "to": "${DEMO.userPhone}",
  "text": "Filed. Croydon's reference is ${DEMO.ref}. You'll get updates here.",
  "preview": "citizenry.uk map link"${isNew ? ',\n  "street_link": true,\n  "contact_card": false' : ''} }`,
        },
      ],
    },
    {
      title: 'Council replies, relayed in plain words',
      blurb: 'The reply arrives at the per-report address. It is parsed, matched, rewritten and texted onwards.',
      cards: [
        {
          kind: 'email',
          tag: 'Email · inbound',
          tone: 'mail',
          title: 'Received Tue 8 Dec 09:12',
          email: {
            from: 'noreply@croydon.example (demo)',
            to: DEMO.replyAddress,
            subject: `Re: [${DEMO.reportId}] Fly-tipping, ${DEMO.place}. Ref ${DEMO.ref}`,
            body: `Your report ${DEMO.ref} has been passed to Street Cleansing. Status: SCHEDULED. Collection of bulky waste (1 mattress, 6 bags) is planned for 10/12/2026.`,
          },
        },
        {
          kind: 'code',
          tag: 'Parser',
          tone: 'ai',
          title: 'Email → status',
          code: `{
  "report": "${DEMO.reportId}",
  "matched_by": ["plus_address", "ref"],
  "status": "scheduled",
  "target_date": "2026-12-10",
  "confidence": 0.95,
  "plain": "booked a crew, aiming for Thursday"
}`,
        },
        {
          kind: 'code',
          tag: 'Linq · outbound',
          tone: 'linq',
          title: 'Text to the user',
          code: `{ "to": "${DEMO.userPhone}",
  "text": "Update on ${DEMO.ref}: Croydon have booked a crew…",
  "status_chip": "Scheduled for collection" }`,
        },
      ],
    },
    {
      title: 'Cleared, and a request to confirm',
      blurb: "Council closure is a claim, not a fact. Citizenry asks the person who was there, in the same message.",
      cards: [
        {
          kind: 'email',
          tag: 'Email · inbound',
          tone: 'mail',
          title: 'Received Thu 10 Dec 15:37',
          email: {
            from: 'noreply@croydon.example (demo)',
            to: DEMO.replyAddress,
            subject: `[${DEMO.reportId}] ${DEMO.ref} CLOSED, work completed`,
            body: `Report ${DEMO.ref} is now closed. Bulky waste collected from Mitcham Rd by Street Cleansing at 14:05.`,
          },
        },
        {
          kind: 'code',
          tag: 'Parser',
          tone: 'ai',
          title: 'Email → status',
          code: `{ "report": "${DEMO.reportId}", "status": "cleared",
  "closed_by": "council", "confidence": 0.97,
  "action": "ask_reporter_to_confirm" }`,
        },
        {
          kind: 'code',
          tag: 'Linq · outbound',
          tone: 'linq',
          title: 'One text, with quick replies',
          code: `{ "text": "Croydon have marked your report as cleared. Can you confirm it's gone?",
  "quick_replies": ["yes", "no", "photo"] }`,
        },
      ],
    },
    {
      title: 'Loop closed, ward map updated',
      blurb: resolved
        ? "The reporter's answer confirms the council's claim and the public map changes."
        : 'The reporter disagrees, so the report reopens and the council is told.',
      cards: [
        {
          kind: 'code',
          tag: 'Linq · inbound',
          tone: 'linq',
          title: 'Reporter replied',
          code: `{ "event": "message.received",
  "text": ${JSON.stringify(finalWord)}${opts.final === 'photo' ? ',\n  "attachments": [{ "type": "image/jpeg" }]' : ''} }`,
        },
        ...(opts.final === 'photo'
          ? [
              {
                kind: 'code' as const,
                tag: 'AI vision',
                tone: 'ai' as const,
                title: 'Photo check',
                code: `{ "same_location": true, "mattress": false,
  "bags": 0, "pavement_clear": true, "conf": 0.96 }`,
              },
            ]
          : []),
        resolved
          ? {
              kind: 'kv' as const,
              tag: 'Database · map',
              tone: 'map' as const,
              title: 'Report closed',
              rows: [
                ['Status', 'cleared → resolved (confirmed by reporter)'],
                ['Time to clear', '2 days'],
                ['Ward map', 'Broad Green pin turns green, tile cache refreshed'],
                ['Ward open count', '105 → 104 (demo figures)'],
                ...(isNew
                  ? ([['Monthly digest', opts.digest === 'yes' ? 'opted in' : opts.digest === 'no' ? 'declined' : 'offered in the same bubble, not yet answered']] as [string, string][])
                  : []),
              ],
            }
          : {
              kind: 'email' as const,
              tag: 'Email · outbound',
              tone: 'mail' as const,
              title: 'Reopen sent to council',
              email: {
                from: `Citizenry for Croydon <${DEMO.councilAccount}>`,
                to: 'street.cleansing@croydon.example (demo address)',
                replyTo: DEMO.replyAddress,
                subject: `Re: [${DEMO.reportId}] ${DEMO.ref}: reporter says it is still there`,
                body: 'The resident has checked and reports the waste is still in place. Please re-inspect.',
              },
            },
      ],
    },
  ]
  return isNew ? [welcomeStep, ...reportSteps] : reportSteps
}
