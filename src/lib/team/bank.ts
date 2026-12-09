/**
 * Generates the team's questions for whatever place the panel is reading:
 * an area report or a street report (an issue clicked). Driven by the seeded
 * place understanding and the time window. Everything is simulated; sources
 * name the datasets a live version would read, with a plausible freshness.
 */
import { CATEGORIES } from '@/data/categories'
import { windowById } from '@/lib/place/window'
import type { AuthorityPersona } from '@/lib/place/personas'
import { authorityFor, type Authority, type SpecialistId, type Team, type TeamMemberId } from '@/lib/team/experts'
import type { IssueCategory } from '@/types/issue'
import type { PlaceCue, PlaceUnderstanding } from '@/types/place'

export interface TeamPart {
  expert: SpecialistId
  text: string
  /** Dataset and freshness. The UI adds "· simulated". */
  source: string
}

export interface TeamNode {
  id: string
  label: string
  crumb: string
  to: TeamMemberId
  parts?: readonly TeamPart[]
  answer: string
  source: string
  next: readonly string[]
  /** Optional map cue. Only set where the map has something to show. */
  cue?: PlaceCue
}

export interface TeamBank {
  nodes: ReadonlyMap<string, TeamNode>
  /** Opening questions per specialist. */
  roots: Record<SpecialistId, readonly string[]>
  /** Cross-domain questions for the lead (handoffs). */
  cross: readonly string[]
  greetings: Record<SpecialistId, string>
}

const NOUN: Record<IssueCategory, string> = {
  fly_tipping: 'fly-tipping',
  potholes: 'potholes',
  broken_street_lights: 'broken street lights',
  graffiti: 'graffiti',
  damaged_pavements: 'damaged pavements',
  overgrown_vegetation: 'overgrown vegetation',
  abandoned_vehicles: 'abandoned vehicles',
  flooding_drainage: 'blocked drains and flooding',
  broken_street_furniture: 'broken street furniture',
  noise_antisocial: 'noise and antisocial behaviour',
}

/** Which specialist best explains a category. */
const OWNER: Record<IssueCategory, SpecialistId> = {
  fly_tipping: 'housing',
  potholes: 'transport',
  broken_street_lights: 'transport',
  graffiti: 'safety',
  damaged_pavements: 'transport',
  overgrown_vegetation: 'environment',
  abandoned_vehicles: 'transport',
  flooding_drainage: 'environment',
  broken_street_furniture: 'transport',
  noise_antisocial: 'safety',
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function month(now: number, back: number): string {
  const d = new Date(now)
  d.setDate(1)
  d.setMonth(d.getMonth() - back)
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

function sources(a: Authority, now: number) {
  const y = new Date(now).getFullYear()
  const q = Math.floor(new Date(now).getMonth() / 3)
  const council = a.single ? a.short : 'Council'
  return {
    fms: `FixMyStreet · ${month(now, 0)}`,
    seed: `Seeded observations · ${month(now, 0)}`,
    police: `police.uk · ${month(now, 2)}`,
    tfl: 'TfL Unified API · live',
    stats19: `DfT STATS19 · ${y - 1}`,
    works: `Street-works register · ${month(now, 0)}`,
    laqn: 'LAQN + Breathe London · hourly',
    ea: `Environment Agency flood maps · ${y - 1}`,
    noise: 'Defra noise mapping · 2022',
    canopy: 'GLA tree canopy · 2024',
    plan: `Planning London Datahub · ${month(now, 0)}`,
    planGov: `planning.data.gov.uk · ${month(now, 0)}`,
    ppd: `HM Land Registry Price Paid · ${month(now, 2)}`,
    epc: `EPC register · ${month(now, 1)}`,
    rents: `ONS private rents · ${month(now, 2)}`,
    licence: `${council} licensing register · ${month(now, 1)}`,
    profiles: `London Datastore borough profiles · ${y - 1}`,
    modgov: `${council} ModernGov · ${month(now, 1)}`,
    members: `${council} councillor directory · ${month(now, 0)}`,
    spend: `${council} spending over £500 · ${month(now, 2)}`,
    consult: `${council} consultations portal · ${month(now, 0)}`,
    lgsco: `LGSCO decisions · ${month(now, 1)}`,
    perf: `${council} performance report · Q${q === 0 ? 4 : q} ${q === 0 ? y - 1 : y}`,
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function buildTeamBank(u: PlaceUnderstanding, persona: AuthorityPersona, team: Team, now = Date.now()): TeamBank {
  const a = authorityFor(persona)
  const S = sources(a, now)
  const w = windowById(u.windowId)
  const P = u.place.name
  const street = u.place.kind === 'street'
  const where = street ? `on ${P}` : `in ${P}`
  const around = street ? `around ${P}` : `across ${P}`
  const ward = u.place.neighbourhood ?? (street ? u.street?.neighbourhood ?? null : null)
  const wardText = ward ? `${ward} ward` : 'your ward'
  const council = a.single ? a.name : 'your council'
  const N = (id: SpecialistId) => team[id].firstName
  const h = hash(u.place.id)
  const conservation = h % 3 !== 0
  const lowFlood = h % 4 !== 0

  const prof = u.profile
  const top = prof.categories[0] ?? null
  const cat: IssueCategory | null =
    street && u.street && u.street.origin === 'issue' ? u.street.selected.category : (top?.category ?? u.street?.selected.category ?? null)
  const noun = cat ? NOUN[cat] : 'repeat problems'
  const owner: SpecialistId = cat ? OWNER[cat] : 'council'
  const fact = cat ? prof.categories.find((c) => c.category === cat) ?? null : null
  const total = fact?.total ?? 0
  const open = fact?.open ?? 0
  const closed = fact?.closed ?? 0
  const oldest = fact?.oldestOpenDays ?? null

  /** Why a category recurs, from the owning specialist's data. */
  const ownerWhy: Record<IssueCategory, string> = {
    fly_tipping: `The ${S.licence.split(' · ')[0]} shows a high share of privately rented homes ${around}. Rented streets turn over more, and furniture leaves at the end of tenancies.`,
    potholes: `The street-works register shows repeated utility openings ${around}. Patched trenches are where new potholes most often form.`,
    broken_street_lights: `Lighting sits with highways. The street-works register shows lantern work booked ${around}, but faults reopen when columns are old.`,
    graffiti: `Police.uk records most criminal damage ${around} on routes to the station and late at night, often on shutters and utility boxes.`,
    damaged_pavements: `STATS19 has no serious pedestrian collisions here, but the street-works register shows frequent footway openings, and reinstatements wear fast.`,
    overgrown_vegetation: `Tree canopy data shows a lot of private planting ${around}. Hedges on private land are the owner’s to cut, so the council can only ask.`,
    abandoned_vehicles: `Long-stay parking and few enforcement visits let untaxed vehicles sit. TfL and council data both show heavy kerbside demand ${around}.`,
    flooding_drainage: `Environment Agency maps show ${lowFlood ? 'low river risk but pockets of surface-water risk' : 'a band of surface-water risk'} ${around}. Gullies blocked by leaves make it worse after heavy rain.`,
    broken_street_furniture: `The street-works register shows frequent works ${around}, and bins, bollards and benches are often damaged during them.`,
    noise_antisocial: `Police.uk antisocial behaviour reports ${around} are low and mostly late-night noise. They cluster near licensed premises rather than homes.`,
  }

  const nodes: TeamNode[] = []
  const add = (n: TeamNode) => nodes.push(n)

  /* ----------------------------- Lead: cross-domain ----------------------------- */
  add({
    id: 't.x.top',
    label: cat ? `Why does ${noun} keep coming up ${where}?` : `Why do the same problems keep coming back ${where}?`,
    crumb: cat ? cap(noun) : 'Repeat problems',
    to: 'lead',
    parts: [
      ...(cat && owner !== 'council' ? [{ expert: owner, text: ownerWhy[cat], source: owner === 'housing' ? S.licence : owner === 'transport' ? S.works : owner === 'safety' ? S.police : S.ea }] : []),
      { expert: 'council', text: `${a.single ? a.short : 'The council'}’s latest performance report puts ${noun} response inside target across the borough. ${total > 0 ? `Here, ${closed} of ${total} simulated reports were closed ${w.phrase}${oldest !== null ? `, and the oldest open one is ${oldest} days old` : ''}.` : 'There is little recorded here to compare.'}`, source: S.perf },
    ],
    answer: cat
      ? `${w.opening}, ${noun} ${total > 0 ? `leads the simulated reports ${where}, with ${open} still open` : `is what this report is about ${where}`}. ${owner !== 'council' ? `${N(owner)} traces it to ${owner === 'housing' ? 'how often rented homes turn over' : owner === 'transport' ? 'repeated works on the road and footway' : owner === 'safety' ? 'a late-night pattern near the station' : 'the ground and the planting'}, and ` : ''}${N('council')} sees the council mostly on time, only for it to come back. Fixing the cause will do more than faster clearance.`
      : `There is little recorded ${where} ${w.phrase}. ${N('council')} can still show how the council is performing nearby.`,
    source: S.seed,
    next: ['t.x.escalate', 't.c.targets', owner === 'council' ? 't.c.complaints' : ROOT_OF[owner]],
    cue: cat ? { text: CATEGORIES[cat].label, questionId: 'challenges' } : undefined,
  })
  add({
    id: 't.x.escalate',
    label: 'A problem keeps coming back. How do I escalate it?',
    crumb: 'Escalating',
    to: 'lead',
    parts: [
      { expert: 'council', text: `Use ${council}’s complaints process first: two stages, with written replies. If that fails, the Local Government & Social Care Ombudsman can investigate, and its decisions often uphold complaints about repeated missed services.`, source: S.lgsco },
      { expert: owner === 'council' ? 'housing' : owner, text: owner === 'housing' || owner === 'council' ? 'If the source is a licensed rental, the council can enforce the licence’s conditions against the landlord. Naming the property helps.' : `Attach the history from my data: ${team[owner].sources[0]}. A dated pattern is harder to close without action.`, source: owner === 'housing' || owner === 'council' ? S.licence : owner === 'transport' ? S.works : owner === 'safety' ? S.police : S.ea },
    ],
    answer: `Keep reporting each time on FixMyStreet so the record stays complete. Then, as ${N('council')} sets out, complain formally, and go to the Ombudsman if both stages fail. ${N(owner === 'council' ? 'housing' : owner)} adds evidence that makes the complaint stick. Your ${wardText} councillors can push it along at any point.`,
    source: S.fms,
    next: ['t.c.councillors', 't.c.complaints', 't.x.top'],
  })
  add({
    id: 't.x.safe',
    label: `Does ${P} feel safe at night?`,
    crumb: 'Safety at night',
    to: 'lead',
    parts: [
      { expert: 'safety', text: `Street-level crime on police.uk ${around} is ${h % 2 ? 'low and flat' : 'steady, with small summer peaks'} month to month. Most incidents are thefts near transport hubs, not on residential streets.`, source: S.police },
      { expert: 'transport', text: `STATS19 places the nearby collisions at main-road junctions, mostly in the evening peak. ${prof.categories.some((c) => c.category === 'broken_street_lights' && c.open > 0) ? 'Open street-light faults here leave darker stretches.' : 'No open lighting faults are recorded here.'}`, source: S.stats19 },
    ],
    answer: `Mostly, yes, in this simulation. ${N('safety')} sees low, steady crime with thefts concentrated near transport hubs, and ${N('transport')} places collisions at main-road junctions rather than ${where}. Lighting is the thing residents can act on: report any dark stretch.`,
    source: S.seed,
    next: ['t.s.trend', 't.t.collisions', 't.c.targets'],
  })
  add({
    id: 't.x.change',
    label: `What is changing ${around}?`,
    crumb: 'What is changing',
    to: 'lead',
    parts: [
      { expert: 'planning', text: `The Datahub lists a steady trickle of applications ${around}: extensions, window replacements and change-of-use. ${conservation ? 'Much of it sits in a conservation area, so frontages barely change.' : 'Outside a conservation area, larger schemes come forward more often.'}`, source: S.plan },
      { expert: 'housing', text: 'Price Paid shows sales registering slowly, and new energy certificates are lodged as homes are refurbished between owners or tenancies.', source: S.ppd },
    ],
    answer: `Change ${around} is gradual. ${N('planning')} sees small applications ${conservation ? 'within a conservation area that keeps frontages fixed' : 'and the odd larger scheme'}, and ${N('housing')} sees refurbishments showing up as new energy certificates. Expect skips and scaffolding more than new buildings.`,
    source: S.profiles,
    next: ['t.p.live', 't.h.epc', 't.c.decisions'],
  })
  add({
    id: 't.x.live',
    label: `What is it like to live ${where}?`,
    crumb: 'Living here',
    to: 'lead',
    parts: [
      { expert: 'housing', text: `ONS rents for ${a.single ? persona.borough : 'London'} sit ${h % 2 ? 'well above' : 'around'} the London average, and Price Paid shows ${h % 3 ? 'mostly flats' : 'a mix of flats and houses'} changing hands.`, source: S.rents },
      { expert: 'environment', text: `The nearest simulated air sensors read ${h % 2 ? 'cleaner air off the main roads' : 'nitrogen dioxide rising at rush hour near main roads'}, and canopy cover is ${h % 3 ? 'good for inner London' : 'patchy'}.`, source: S.laqn },
      { expert: 'safety', text: 'Crime is low and steady. Theft near transport hubs is the main thing to watch.', source: S.police },
    ],
    answer: `${N('housing')} sees ${h % 2 ? 'high' : 'typical London'} rents and prices, ${N('environment')} finds ${h % 2 ? 'cleaner air off the main roads' : 'air that dips at rush hour'}, and ${N('safety')} sees low, steady crime. The borough profile describes a similar mix across ${a.single ? persona.borough : 'London'}.`,
    source: S.profiles,
    next: ['t.h.rents', 't.e.air', 't.s.types'],
  })

  /* ----------------------------- Council: Daniel ----------------------------- */
  add({ id: 't.c.councillors', label: `Who are my ward councillors${ward ? ` for ${ward}` : ''}?`, crumb: 'Councillors', to: 'council', answer: `${P} sits in ${wardText}, which elects councillors to ${council}. The directory lists their names, surgeries and contact details. In this prototype the names are withheld and the details are simulated.`, source: S.members, next: ['t.c.votes', 't.c.decisions'] })
  add({ id: 't.c.votes', label: 'How did my councillors vote recently?', crumb: 'Votes', to: 'council', answer: `ModernGov records recorded votes at full council and committee. In this simulation, the ward’s councillors voted with the majority on the latest parking charges and asked for a street-works paper to come back with resident views.`, source: S.modgov, next: ['t.c.councillors', 't.c.decisions'] })
  add({ id: 't.c.decisions', label: `What has the council decided recently that affects ${P}?`, crumb: 'Recent decisions', to: 'council', answer: `The latest simulated minutes show three items touching ${P}: a change to parking charges, a street-cleaning contract, and a paper on coordinating street works that is still to be decided.`, source: S.modgov, next: ['t.c.spending', 't.c.consultations', 't.c.votes'] })
  add({ id: 't.c.targets', label: 'Is the council hitting its targets here?', crumb: 'Targets', to: 'council', answer: `${a.single ? a.short : 'The council'}’s performance report shows most street reports closed within target ${w.phrase}. Against the seeded reports ${where}, ${prof.closed} closed and ${prof.open} are still open${top && top.oldestOpenDays !== null ? `; the oldest open ${NOUN[top.category]} report is ${top.oldestOpenDays} days old` : ''}.`, source: S.perf, next: ['t.c.complaints', 't.c.spending', 't.x.top'] })
  add({ id: 't.c.consultations', label: 'What consultations are open near me?', crumb: 'Consultations', to: 'council', answer: `The consultations portal shows two simulated consultations open near ${P}: one on parking zones and one on a street-cleaning schedule. Both close within the month.`, source: S.consult, next: ['t.c.decisions', 't.p.live'] })
  add({ id: 't.c.spending', label: 'What does the council spend on keeping streets clean?', crumb: 'Spending', to: 'council', answer: `Spending over £500 lists monthly payments to ${council}’s street-cleaning contractor. It is published borough-wide, so one street’s share cannot be read off it. Amounts here are simulated.`, source: S.spend, next: ['t.c.targets', 't.c.decisions'] })
  add({ id: 't.c.complaints', label: 'How do I complain, and when does the Ombudsman step in?', crumb: 'Complaints', to: 'council', answer: `Complain to ${council} first and give it time to reply at both stages. If you are still unhappy, the Local Government & Social Care Ombudsman will look at it, and its decisions show the remedies it usually asks for.`, source: S.lgsco, next: ['t.c.councillors', 't.c.targets'] })

  /* ----------------------------- Safety: Desmond ----------------------------- */
  add({ id: 't.s.trend', label: 'How has crime changed month by month?', crumb: 'Crime trend', to: 'safety', answer: `On police.uk’s street-level data, crime ${around} is ${h % 2 ? 'low and flat' : 'steady with small summer peaks'} ${w.phrase}. Police.uk publishes about two months behind, so the latest month is ${month(now, 2)}.`, source: S.police, next: ['t.s.types', 't.s.outcomes'] })
  add({ id: 't.s.types', label: 'What are the most common crimes near here?', crumb: 'Crime types', to: 'safety', answer: `Other theft and bike theft lead, then antisocial behaviour, mostly late noise. Police.uk moves each crime to a nearby point to protect privacy, so read it as an area, not an address.`, source: S.police, next: ['t.s.outcomes', 't.s.priorities'] })
  add({ id: 't.s.outcomes', label: 'What usually happens after a crime is reported?', crumb: 'Outcomes', to: 'safety', answer: 'For thefts like these, the most common police.uk outcome is that the investigation closed without a suspect identified. Reports still count: they shape where the neighbourhood team patrols.', source: S.police, next: ['t.s.priorities', 't.c.complaints'] })
  add({ id: 't.s.priorities', label: 'What are the neighbourhood team’s priorities?', crumb: 'Team priorities', to: 'safety', answer: `Police.uk lists the ${ward ?? 'local'} team’s priorities. In this simulation they are theft near transport hubs and late-night noise. Priorities are set at ward panel meetings, which residents can attend.`, source: S.police, next: ['t.s.types', 't.x.safe'] })

  /* ---------------------------- Transport: Priya ---------------------------- */
  add({ id: 't.t.disruption', label: 'Is anything disrupting travel near here now?', crumb: 'Disruption now', to: 'transport', answer: `In this simulated snapshot of the TfL feed, nearby Tube lines run a good service and one bus stop ${around} is closed for works. Nothing major is reported ${where}.`, source: S.tfl, next: ['t.t.works', 't.t.cycle'] })
  add({ id: 't.t.collisions', label: 'Where do road collisions happen nearby?', crumb: 'Collisions', to: 'transport', answer: `STATS19 places collisions ${around} at main-road junctions, mostly slight and mostly involving people walking or cycling. ${street ? `${P} itself has had none in the latest simulated year.` : 'Side streets see very few.'}`, source: S.stats19, next: ['t.t.cycle', 't.x.safe'] })
  add({ id: 't.t.works', label: `Are roadworks planned ${where}?`, crumb: 'Planned works', to: 'transport', answer: `The street-works register shows one simulated utility permit next month ${around}, for about a week. Permits name the promoter, so complaints can go to the right company.`, source: S.works, next: ['t.t.disruption', 't.c.decisions'] })
  add({ id: 't.t.cycle', label: 'Where is the nearest cycle hire dock?', crumb: 'Cycle hire', to: 'transport', answer: 'The TfL feed shows docks a few minutes’ walk away. Live bike and space counts would show here; in this prototype they are simulated.', source: S.tfl, next: ['t.t.collisions', 't.t.disruption'] })

  /* --------------------------- Environment: Niamh --------------------------- */
  add({ id: 't.e.air', label: 'How clean is the air here?', crumb: 'Air quality', to: 'environment', answer: `The nearest simulated LAQN and Breathe London sensors read ${h % 2 ? 'cleaner air off the main roads' : 'nitrogen dioxide rising at rush hour'} ${around}. Readings are hourly, so the time of day matters.`, source: S.laqn, next: ['t.e.noise', 't.e.canopy'] })
  add({ id: 't.e.flood', label: `Is ${P} at risk of flooding?`, crumb: 'Flood risk', to: 'environment', answer: `${lowFlood ? 'Low from rivers.' : 'Some risk.'} Environment Agency surface-water maps show ${lowFlood ? 'low-to-medium risk in dips' : 'a medium-risk band'} ${around} after intense rain. Flood alerts are free to sign up to.`, source: S.ea, next: ['t.e.canopy', 't.p.decisions'] })
  add({ id: 't.e.noise', label: 'How noisy is it?', crumb: 'Noise', to: 'environment', answer: `Defra’s road noise maps put ${street ? P : 'the side streets'} in a quieter band than the main roads nearby. The maps model traffic, not neighbours or parties.`, source: S.noise, next: ['t.e.air', 't.s.types'] })
  add({ id: 't.e.canopy', label: 'How much tree cover is there?', crumb: 'Tree cover', to: 'environment', answer: `Simulated canopy cover ${around} is ${h % 3 ? 'above' : 'below'} the borough average. Shade helps on hot days${conservation ? ', and trees in a conservation area are protected' : ''}.`, source: S.canopy, next: ['t.e.air', 't.p.conservation'] })

  /* ---------------------------- Planning: Eleanor ---------------------------- */
  add({ id: 't.p.live', label: `Are there live planning applications ${where}?`, crumb: 'Live applications', to: 'planning', answer: `The Datahub shows two simulated live applications ${around}: a roof extension and a change of use. Both are in their comment period, and comments about the effect on the street carry weight.`, source: S.plan, next: ['t.p.decisions', 't.p.conservation', 't.c.consultations'] })
  add({ id: 't.p.conservation', label: 'Is this a conservation area?', crumb: 'Conservation area', to: 'planning', answer: conservation ? `The simulated planning layer places ${P} inside a conservation area. Outside changes to windows, doors and roofs need care and often consent, and trees are protected.` : `The simulated planning layer shows no conservation area over ${P}. Permitted development rights apply as normal.`, source: S.planGov, next: ['t.p.live', 't.p.decisions'] })
  add({ id: 't.p.decisions', label: 'What usually gets approved here?', crumb: 'Decisions', to: 'planning', answer: `Datahub decisions ${around} mostly approve like-for-like and internal works, approve extensions with conditions, and refuse additions that change how the street looks.`, source: S.plan, next: ['t.p.live', 't.e.flood'] })

  /* ----------------------------- Housing: Callum ----------------------------- */
  add({ id: 't.h.prices', label: 'What have homes sold for recently?', crumb: 'Sale prices', to: 'housing', answer: `Price Paid lists sales ${around} at prices ${h % 2 ? 'well above' : 'close to'} the London average. Sales register a couple of months late, so the newest will not show yet.`, source: S.ppd, next: ['t.h.rents', 't.h.epc'] })
  add({ id: 't.h.epc', label: 'How energy-efficient are the homes?', crumb: 'EPC ratings', to: 'housing', answer: 'Most certificates on the EPC register here sit in the middle bands, typical for older solid-walled buildings. Refurbished homes score higher. Anyone can check a home’s certificate.', source: S.epc, next: ['t.h.prices', 't.h.licensing'] })
  add({ id: 't.h.rents', label: 'What do private rents look like?', crumb: 'Rents', to: 'housing', answer: `ONS private rents for ${a.single ? persona.borough : 'London'} are ${h % 2 ? 'among the highest in London' : 'close to the London middle'} and still rising. Street-level rents are not published, so this is a borough figure, simulated here.`, source: S.rents, next: ['t.h.licensing', 't.h.prices'] })
  add({ id: 't.h.licensing', label: 'Are rented homes here licensed?', crumb: 'Licensing', to: 'housing', answer: `The ${S.licence.split(' · ')[0]} lists several licensed shared homes ${around}. A licence sets rules on bins and repairs, which is a lever on repeat problems.`, source: S.licence, next: ['t.x.top', 't.h.epc'] })

  const map = new Map(nodes.map((n) => [n.id, n]))
  return {
    nodes: map,
    roots: {
      council: ['t.c.councillors', 't.c.decisions', 't.c.targets', 't.c.consultations'],
      safety: ['t.s.trend', 't.s.types', 't.s.outcomes', 't.s.priorities'],
      transport: ['t.t.disruption', 't.t.collisions', 't.t.works', 't.t.cycle'],
      environment: ['t.e.air', 't.e.flood', 't.e.noise', 't.e.canopy'],
      planning: ['t.p.live', 't.p.conservation', 't.p.decisions'],
      housing: ['t.h.prices', 't.h.epc', 't.h.rents', 't.h.licensing'],
    },
    cross: ['t.x.top', 't.x.safe', 't.x.change', 't.x.escalate', 't.x.live'],
    greetings: {
      council: `I’m ${N('council')}. I cover ${council} and local democracy for ${P}: councillors and votes, decisions and spending, service targets, consultations and complaints.`,
      safety: `I’m ${N('safety')}. I read police.uk for ${P}: crime by month, what happened next, and the neighbourhood team’s priorities.`,
      transport: `I’m ${N('transport')}. I cover getting around ${P}: live TfL disruption, roadworks, collisions and cycle hire.`,
      environment: `I’m ${N('environment')}. I cover environment and health ${around}: air quality, flood risk, noise and tree cover.`,
      planning: `I’m ${N('planning')}. I cover planning ${around}: live applications, decisions and conservation areas.`,
      housing: `I’m ${N('housing')}. I cover homes ${around}: sale prices, energy certificates, rents and licensed rentals.`,
    },
  }
}

const ROOT_OF: Record<SpecialistId, string> = {
  council: 't.c.targets',
  safety: 't.s.types',
  transport: 't.t.works',
  environment: 't.e.flood',
  planning: 't.p.live',
  housing: 't.h.licensing',
}
