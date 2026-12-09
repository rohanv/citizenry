import type { PanelScript, PanelScriptId, ScriptContext } from '@/lib/experts/scripts/types'

/** Real points inside Broad Green, used to light the map when a turn is said. */
export const BROAD_GREEN_POINTS = {
  green: { id: 'bg-green', longitude: -0.1064, latitude: 51.3834 },
  westCroydon: { id: 'bg-west-croydon', longitude: -0.1026, latitude: 51.3793 },
  mitcham: { id: 'bg-mitcham', longitude: -0.11, latitude: 51.382 },
  purleyWay: { id: 'bg-purley-way', longitude: -0.121, latitude: 51.3788 },
} as const


const NOUN: Record<string, string> = {
  fly_tipping: 'fly-tipping',
  potholes: 'potholes',
  broken_street_lights: 'broken street lights',
  graffiti: 'graffiti',
  damaged_pavements: 'damaged pavements',
  overgrown_vegetation: 'overgrowth',
  abandoned_vehicles: 'abandoned vehicles',
  flooding_drainage: 'drainage trouble',
  broken_street_furniture: 'broken street furniture',
  noise_antisocial: 'noise and antisocial behaviour',
}

function noun(category: string): string {
  return NOUN[category] ?? category.replaceAll('_', ' ')
}

const SIM = 'This is a simulated reading from the seeded map, not a live official statistic.'

function streetsOf(ctx: ScriptContext, category: Parameters<ScriptContext['streetsFor']>[0], fallback: string): string {
  const names = ctx.streetsFor(category)
  return names.length ? ctx.list(names) : fallback
}

function openLine(ctx: ScriptContext, category: Parameters<ScriptContext['open']>[0], one: string, many: string): string {
  const n = ctx.open(category)
  const streets = ctx.streetsFor(category)
  const where = streets.length ? ` — mainly on ${ctx.list(streets)}` : ''
  return `${ctx.count(n, one, many)} still open${where}`
}

function windowNote(ctx: ScriptContext): string {
  return ctx.isYearish
    ? `Looking across ${ctx.windowPhrase}`
    : `${ctx.windowOpening}. If you want the full year, switch the period at the top to 1 year`
}

function buildSafety(ctx: ScriptContext): PanelScript {
  const lights = ctx.open('broken_street_lights')
  const noise = ctx.open('noise_antisocial')
  const lightStreets = streetsOf(ctx, 'broken_street_lights', 'the main streets through the ward')
  const noiseStreets = streetsOf(ctx, 'noise_antisocial', 'London Road')
  const paveStreets = streetsOf(ctx, 'damaged_pavements', 'London Road and Sumner Road')
  const pave = ctx.open('damaged_pavements')

  return {
    id: 'safety-night',
    label: 'Is Broad Green safe to walk at night?',
    crumb: 'Walking at night',
    faces: ['lead', 'safety', 'transport'],
    start: 'lead-frame',
    turns: [
      {
        id: 'lead-frame',
        speaker: 'lead',
        text: `I'll treat this as a question about how the streets feel after dark, not a crime score — we don't have a live police.uk feed in this prototype. Desmond, this is really a safety question: can you start with what is actually reported on the lighting and the noise, ${ctx.windowPhrase}?`,
        next: 'desmond-read',
      },
      {
        id: 'desmond-read',
        speaker: 'safety',
        handoff: { reason: 'this is really a safety question' },
        text: `${ctx.windowOpening}, this simulated set has ${openLine(ctx, 'broken_street_lights', 'street light', 'street lights')} and ${openLine(ctx, 'noise_antisocial', 'noise or antisocial report', 'noise or antisocial reports')}. That is not a crime rate, and I won't invent one. What I can say is that a dark stretch on a main road is exactly where I would look next on a live police.uk map.`,
        insights: [
          {
            hook: 'The dark stretch is also the busy night corridor',
            text: `The lighting reports sit on ${lightStreets}, and the open noise reports sit on ${noiseStreets}. London Road is the A235 through the ward, past the green and down to West Croydon — so the same street people walk at night is the one showing both in this seeded set.`,
          },
        ],
        evidence: [
          {
            id: 'police-uk',
            label: 'police.uk street-level crime',
            detail: `Desmond would read police.uk street-level crime and the neighbourhood team's priorities here. No live police feed is connected, so this prototype does not show a crime count. ${SIM}`,
          },
          {
            id: 'lighting',
            label: 'Seeded street lighting reports',
            detail: `${ctx.count(lights, 'open street-light report')} in this simulated FixMyStreet-style set for Broad Green, ${ctx.windowPhrase}. ${SIM}`,
          },
          {
            id: 'noise',
            label: 'Seeded noise reports',
            detail: `${ctx.count(noise, 'open noise or antisocial report')} in the same simulated set. ${SIM}`,
          },
        ],
        cue: {
          text: 'Street lights and noise after dark',
          streets: [...new Set([...ctx.streetsFor('broken_street_lights'), ...ctx.streetsFor('noise_antisocial'), 'London Road'])],
          points: [BROAD_GREEN_POINTS.green, BROAD_GREEN_POINTS.westCroydon],
        },
        next: 'lead-clarify',
      },
      {
        id: 'lead-clarify',
        speaker: 'lead',
        text: `That already changes the picture: it isn't "is the ward safe", it's "which stretch, and at what time". Is this on your walk to school, or being out at night?`,
        clarify: {
          prompt: 'Which walk should we take this as?',
          options: [
            { id: 'school', label: 'The walk to school', go: 'priya-school' },
            { id: 'night', label: 'Being out at night', go: 'priya-night' },
          ],
        },
      },
      {
        id: 'priya-school',
        speaker: 'transport',
        handoff: { reason: 'this is really a getting-around question on the school walk' },
        text: `If it's the school walk, I'd watch the side streets that feed London Road — Sumner Road and Campbell Road — as much as the A235 itself. ${ctx.windowOpening}, this simulated set has ${ctx.count(pave, 'damaged pavement report')} still open, clustered on ${paveStreets}. The 60, 109, 250 and 264 run along London Road, so the crossings near West Croydon matter as much as the lamps.`,
        insights: [
          {
            hook: 'The school walk is a crossing problem as much as a lighting one',
            text: 'Those bus routes are real, even though no live TfL feed is connected. A broken light on a side street and a damaged pavement on the main road add up at the same junctions children have to cross.',
          },
        ],
        evidence: [
          {
            id: 'tfl-day',
            label: 'TfL bus routes on London Road',
            detail: "Priya's brief includes the TfL Unified API for disruption, roadworks and bus status. Routes 60, 109, 250 and 264 really do use London Road; nothing here is a live arrival time. Simulated.",
          },
          {
            id: 'pavements',
            label: 'Seeded pavement reports',
            detail: `${ctx.count(pave, 'open damaged-pavement report')} in this simulated set, ${ctx.windowPhrase}, mainly on ${paveStreets}. ${SIM}`,
          },
        ],
        cue: {
          text: 'School walk along Sumner Road and London Road',
          streets: ['Sumner Road', 'Campbell Road', 'London Road'],
          points: [BROAD_GREEN_POINTS.westCroydon],
        },
        next: 'lead-take-school',
      },
      {
        id: 'lead-take-school',
        speaker: 'lead',
        takeaway: {
          lines: [
            `For a school walk, the live question in this simulated set is the side streets and the London Road crossings, not a single safety score for the ward.`,
            `Confirm the open lighting and pavement reports you still see, and ask Priya if you want the bus-corridor view in more detail.`,
          ],
          next: [
            { id: 'to-night', label: 'What about after dark?', go: 'priya-night' },
            { id: 'ask-priya', label: 'Ask Priya directly', ask: 'transport' },
          ],
        },
        text: `Here's the takeaway from that school-walk reading.`,
      },
      {
        id: 'priya-night',
        speaker: 'transport',
        handoff: { reason: 'this is really a getting-around question after dark' },
        text: `I'd add the transport picture to what Desmond said, rather than treat lighting as only a pavement problem. London Road is a night bus corridor as well as a dark stretch in this simulated set — the 264 and the N109 still run after hours, down to West Croydon. A light out there is the walk between the stop and home.`,
        insights: [
          {
            hook: 'A lamp out on London Road is a last-mile problem',
            text: `With ${ctx.count(lights, 'street light')} reported out on ${lightStreets}, the gap isn't only "is it dark" — it's dark on the same road the night buses use. That is the join I'd want a live TfL and police.uk reading to test, and we don't have those feeds here.`,
          },
        ],
        evidence: [
          {
            id: 'tfl-night',
            label: 'TfL night buses on London Road',
            detail: 'The 264 and N109 are real night services along this corridor. No live TfL disruption feed is connected in this prototype. Simulated.',
          },
          {
            id: 'lighting-night',
            label: 'Seeded street lighting reports',
            detail: `${ctx.count(lights, 'open street-light report')} in this simulated set, ${ctx.windowPhrase}, on ${lightStreets}. ${SIM}`,
          },
        ],
        cue: {
          text: 'Night walking on London Road',
          streets: [...new Set([...ctx.streetsFor('broken_street_lights'), 'London Road', 'Mitcham Road'])],
          points: [BROAD_GREEN_POINTS.westCroydon, BROAD_GREEN_POINTS.green],
        },
        next: 'lead-take-night',
      },
      {
        id: 'lead-take-night',
        speaker: 'lead',
        takeaway: {
          lines: [
            `After dark, this simulated reading points to London Road — a night-bus corridor with open lighting and noise reports on the same stretch — not to a single score for Broad Green.`,
            `If you walk a side street instead, ask Desmond to look at the lamps there, or switch the question to how the ward has been changing.`,
          ],
          next: [
            { id: 'to-change', label: 'How has Broad Green changed?', script: 'change-year' },
            { id: 'ask-desmond', label: 'Ask Desmond directly', ask: 'safety' },
          ],
        },
        text: `Here's the takeaway from that night-time reading.`,
      },
    ],
  }
}

function buildChange(ctx: ScriptContext): PanelScript {
  const top = ctx.profile.categories[0]
  const second = ctx.profile.categories[1]
  const streets = ctx.streetNames.length ? ctx.list(ctx.streetNames) : 'a handful of streets'
  const leadCat = top ? noun(top.category) : 'reports'
  const recent = ctx.profile.recent
  const closed = ctx.profile.closed
  const open = ctx.profile.open
  const earlier = ctx.profile.earlier

  return {
    id: 'change-year',
    label: 'How has Broad Green changed in the past year?',
    crumb: 'Change over time',
    faces: ['lead', 'council', 'planning'],
    start: 'lead-frame',
    turns: [
      {
        id: 'lead-frame',
        speaker: 'lead',
        text: `${windowNote(ctx)}. I won't give you a single "getting better or worse" headline, because the seeded reports are not spread evenly through the ward. Daniel, can you start with what the council-side picture in this simulated set actually shows?`,
        next: 'daniel-split',
      },
      {
        id: 'daniel-split',
        speaker: 'council',
        handoff: { reason: 'this is a question about what the council has been dealing with, and where' },
        text: `${ctx.windowOpening}, this simulated set has ${ctx.num(open)} still open in Broad Green and ${ctx.num(closed)} marked resolved. ${recent === 0 ? 'Very little of that opened in the later part of the window.' : `${ctx.num(recent)} opened later in the window, against ${ctx.num(earlier)} from earlier on.`} The most common open group is ${top ? leadCat : 'evenly spread'}${second ? `, then ${noun(second.category)}` : ''}.`,
        insights: [
          {
            hook: 'The ward headline would hide a street-level split',
            text: `The open reports cluster on ${streets}, especially London Road through the middle of the ward and Purley Way on the A23 edge, not evenly across Broad Green. A single "the ward has changed" line would flatten that.`,
          },
        ],
        evidence: [
          {
            id: 'seeded-change',
            label: 'Seeded ward observations',
            detail: `${ctx.profile.total} simulated observations in this window, ${ctx.num(open)} still open, ${ctx.num(closed)} resolved. ${SIM}`,
          },
          {
            id: 'moderngov',
            label: 'Croydon Council ModernGov minutes',
            detail: "Daniel would normally read Croydon Council's ModernGov minutes, spending over £500 and the consultations portal. None of those feeds are connected here, so there is no budget figure in this answer. Simulated.",
          },
        ],
        cue: {
          text: 'Where Broad Green has been changing',
          streets: [...ctx.streetNames, 'London Road', 'Purley Way'],
          points: [BROAD_GREEN_POINTS.green, BROAD_GREEN_POINTS.purleyWay],
        },
        next: 'eleanor-challenge',
      },
      {
        id: 'eleanor-challenge',
        speaker: 'planning',
        handoff: { reason: 'I want Eleanor to keep us honest about what this seeded set cannot see' },
        text: `I'd be careful not to read those street reports as a planning story, Daniel. New homes or a town-centre scheme would show up in the Planning London Datahub and Croydon Council's planning portal, and we don't have those applications in this prototype. A cluster of potholes and fly-tipping on London Road can sit next to change that this seeded set cannot see.`,
        insights: [
          {
            hook: 'The map can miss the change residents actually feel',
            text: 'If a permission or a demolition is the thing that changed your street this year, it will not appear in these FixMyStreet-style reports. The honest read is: this is what has been reported on the ground, not a complete account of development.',
          },
        ],
        evidence: [
          {
            id: 'planning-datahub',
            label: 'Planning London Datahub',
            detail: 'Eleanor would read planning.data.gov.uk and the Planning London Datahub for applications, decisions and conservation areas. No live planning feed is connected, so this answer does not include an application count. Simulated.',
          },
          {
            id: 'croydon-planning',
            label: 'Croydon Council planning portal',
            detail: "The live comments would go on the council's planning portal. This mockup cannot open a real application. Simulated.",
          },
        ],
        cue: {
          text: 'London Road and the A23 edge',
          streets: ['London Road', 'Purley Way', 'Mitcham Road'],
          points: [BROAD_GREEN_POINTS.green, BROAD_GREEN_POINTS.purleyWay],
        },
        next: 'lead-take',
      },
      {
        id: 'lead-take',
        speaker: 'lead',
        text: `So the fair summary is narrower than "how has the ward changed".`,
        takeaway: {
          lines: [
            `${ctx.windowOpening}, this simulated set shows ${ctx.num(open)} open reports clustering on ${streets}, with ${ctx.num(closed)} resolved — an uneven picture, not a single trend for Broad Green.`,
            `Treat that as the street-level view only. For development, you would still need the council planning portal, which is not connected here.`,
          ],
          next: [
            { id: 'to-street', label: "What's happening on London Road?", script: 'on-my-street' },
            { id: 'ask-daniel', label: 'Ask Daniel directly', ask: 'council' },
          ],
        },
      },
    ],
  }
}

function buildStreet(ctx: ScriptContext): PanelScript {
  const holes = ctx.open('potholes')
  const pave = ctx.open('damaged_pavements')
  const lights = ctx.open('broken_street_lights')
  const tips = ctx.open('fly_tipping')
  const tipStreets = streetsOf(ctx, 'fly_tipping', 'London Road')
  const london = ctx.profile.streets.find((item) => item.street === 'London Road')
  const topCount = ctx.profile.streets[0]?.count ?? 0
  const londonLine =
    london && london.count > 0
      ? `London Road carries ${ctx.count(london.count, 'seeded report')} in this window${london.count === topCount ? ', as many as anywhere in the ward' : ''}. `
      : ''

  return {
    id: 'on-my-street',
    label: "What's actually happening on my street?",
    crumb: 'On London Road',
    faces: ['lead', 'transport', 'safety'],
    start: 'lead-frame',
    turns: [
      {
        id: 'lead-frame',
        speaker: 'lead',
        text: `I'll take that as London Road — the A235 through Broad Green, past the green itself and down to West Croydon. It's a high street and a bus corridor at once, which is why the reports pile up there in this simulated set. Priya, this is really a getting-around question: what is the street being asked to do?`,
        cue: {
          text: 'London Road',
          streets: ['London Road'],
          points: [BROAD_GREEN_POINTS.green, BROAD_GREEN_POINTS.westCroydon],
        },
        next: 'priya-corridor',
      },
      {
        id: 'priya-corridor',
        speaker: 'transport',
        handoff: { reason: 'this is really a getting-around question — London Road has to work as a high street and a bus corridor' },
        text: `${ctx.windowOpening}, this simulated set has ${openLine(ctx, 'potholes', 'pothole report', 'pothole reports')} and ${openLine(ctx, 'damaged_pavements', 'damaged pavement report', 'damaged pavement reports')}. The 60, 109, 250 and 264 share that same carriageway down to the West Croydon interchange, so a hole in the surface isn't only a driver's complaint — it sits on a bus lane people rely on all day.`,
        insights: [
          {
            hook: 'The bus corridor and the broken surface are the same street',
            text: `${londonLine}That join matters because TfL and the council split responsibility on a road like this, and a resident often cannot tell which one should act.`,
          },
        ],
        evidence: [
          {
            id: 'tfl-corridor',
            label: 'TfL bus and road-status feeds',
            detail: "Priya would read the TfL Unified API for disruption, roadworks and bus status, plus DfT STATS19 collisions. No live TfL or STATS19 feed is connected, and this answer does not invent a collision count. Simulated.",
          },
          {
            id: 'potholes',
            label: 'Seeded road and pavement reports',
            detail: `${ctx.count(holes, 'open pothole report')} and ${ctx.count(pave, 'open pavement report')} in this simulated FixMyStreet-style set, ${ctx.windowPhrase}. ${SIM}`,
          },
        ],
        cue: {
          text: 'Potholes and pavements on London Road',
          streets: [...new Set([...ctx.streetsFor('potholes'), ...ctx.streetsFor('damaged_pavements'), 'London Road'])],
          points: [BROAD_GREEN_POINTS.westCroydon, BROAD_GREEN_POINTS.green],
        },
        next: 'desmond-same-street',
      },
      {
        id: 'desmond-same-street',
        speaker: 'safety',
        handoff: { reason: "look at the same stretch through a safety lens" },
        text: `I'd put a safety lens on the same stretch, Priya, rather than treat it as only a transport story. ${ctx.windowOpening}, ${openLine(ctx, 'broken_street_lights', 'street light', 'street lights')} and ${openLine(ctx, 'fly_tipping', 'fly-tipping report', 'fly-tipping reports')} — and on London Road those sit on the same corridor as the buses and the holes. A main road doing too many jobs starts to feel uncared for, even when each report looks small on its own.`,
        insights: [
          {
            hook: 'One street is carrying the lighting, the buses and the fly-tipping',
            text: `Fly-tipping in this set shows on ${tipStreets}. Next to open lamps and a busy bus corridor, that is a "this street is on the edge" signal, not three separate problems. I would still want a live police.uk and council waste reading before I went further than that.`,
          },
        ],
        evidence: [
          {
            id: 'fms-street',
            label: 'FixMyStreet-style seeded reports',
            detail: `${ctx.count(lights, 'open street-light report')} and ${ctx.count(tips, 'open fly-tipping report')} in this simulated set, ${ctx.windowPhrase}. ${SIM}`,
          },
          {
            id: 'police-street',
            label: 'police.uk street-level crime',
            detail: 'A live safety reading would add police.uk street-level crime along London Road. That feed is not connected, so there is no crime figure here. Simulated.',
          },
        ],
        cue: {
          text: 'Lighting and fly-tipping on London Road',
          streets: [...new Set([...ctx.streetsFor('broken_street_lights'), ...ctx.streetsFor('fly_tipping'), 'London Road'])],
          points: [BROAD_GREEN_POINTS.green],
        },
        next: 'lead-take',
      },
      {
        id: 'lead-take',
        speaker: 'lead',
        text: `That's the joined-up picture for London Road in this simulated set.`,
        takeaway: {
          lines: [
            `London Road is being asked to be a high street, a bus corridor and a walking route at once — and the seeded reports (surface, lighting, fly-tipping) all land on that same stretch.`,
            `If the worry is after dark, take it as a lighting-and-night-bus question. If it's about whether things are easing, look at how those reports have moved over the period.`,
          ],
          next: [
            { id: 'to-night', label: 'Is it safe to walk at night?', script: 'safety-night' },
            { id: 'to-change', label: 'How has this been changing?', script: 'change-year' },
          ],
        },
      },
    ],
  }
}

export const PANEL_SCRIPT_IDS: readonly PanelScriptId[] = ['safety-night', 'change-year', 'on-my-street']

export function buildBroadGreenScripts(ctx: ScriptContext): readonly PanelScript[] {
  return [buildSafety(ctx), buildChange(ctx), buildStreet(ctx)]
}

export function buildBroadGreenScript(id: PanelScriptId, ctx: ScriptContext): PanelScript {
  if (id === 'safety-night') return buildSafety(ctx)
  if (id === 'change-year') return buildChange(ctx)
  return buildStreet(ctx)
}
