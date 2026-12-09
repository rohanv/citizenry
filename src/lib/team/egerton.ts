/**
 * Expert team lab: the six-expert team for one real street, Egerton Gardens in
 * Kensington and Chelsea. Each expert is tied to the open datasets that could
 * genuinely answer their questions, but every answer, figure and date here is
 * written for the prototype and is SIMULATED. Nothing is fetched from those
 * sources, and no Anam persona is created for these faces.
 *
 * `{when}` / `{When}` are replaced with the chosen time window's phrase.
 */

export type ExpertId = 'lead' | 'council' | 'safety' | 'transport' | 'environment' | 'planning' | 'housing'
export type Specialist = Exclude<ExpertId, 'lead'>

export interface ExpertAction {
  /** The one primary action in this expert's answers. */
  label: string
  /** What the live version would do. Shown in the simulated toast. */
  hint: string
}

export interface TeamExpert {
  id: ExpertId
  firstName: string
  surname: string
  /** Roster / tab label. May wrap to two lines. */
  tag: string
  /** Full domain name, e.g. "Getting around". */
  domain: string
  /** Avatar title, e.g. "Getting around expert". */
  role: string
  /** Domain colour: roster ring, chips and timeline dots. */
  color: string
  /** Soft tint of the colour, for chips on paper. */
  tint: string
  portrait: string
  /** Object-position for the circular crop. */
  focus: string
  /** "What I know": the datasets this expert reads. */
  sources: readonly string[]
  action: ExpertAction
}

export const STREET = {
  id: 'egerton-gardens',
  name: 'Egerton Gardens',
  hierarchy: 'Hans Town · Kensington and Chelsea · London',
  borough: 'Kensington and Chelsea',
  longitude: -0.1683,
  latitude: 51.4959,
} as const

export const TEAM: Record<ExpertId, TeamExpert> = {
  lead: {
    id: 'lead',
    firstName: 'Arthur',
    surname: '',
    tag: 'Street lead',
    domain: 'Street lead',
    role: 'Street lead',
    color: '#1c1915',
    tint: '#ebe6dc',
    // The live Kensington and Chelsea persona's portrait, so the lead matches the main app.
    portrait: '/experts/6f7d4c45-4b5a-4258-9518-b48c2e92be1b.jpg',
    focus: '50% 28%',
    sources: ['FixMyStreet reports', 'council open data', 'London Datastore borough profiles'],
    action: { label: 'Report it', hint: 'open a FixMyStreet report pinned to Egerton Gardens' },
  },
  council: {
    id: 'council',
    firstName: 'Daniel',
    surname: 'Wong',
    tag: 'Council',
    domain: 'Council & democracy',
    role: 'Council & democracy expert',
    color: '#4d6a80',
    tint: '#e5ecf1',
    portrait: '/experts/team/council.jpg',
    focus: '50% 35%',
    sources: ['council ModernGov committee minutes and agendas', 'ward councillor directory', 'council spending over £500', 'council consultations portal', 'Local Government & Social Care Ombudsman decisions'],
    action: { label: 'Email your councillor', hint: 'draft an email to your Hans Town ward councillors for you to review. Nothing is sent' },
  },
  safety: {
    id: 'safety',
    firstName: 'Desmond',
    surname: 'Okafor',
    tag: 'Safety',
    domain: 'Community safety',
    role: 'Community safety expert',
    color: '#6a4a9c',
    tint: '#ece6f5',
    portrait: '/experts/team/safety.jpg',
    focus: '50% 35%',
    sources: ['police.uk street-level crime by month', 'crime outcomes', 'neighbourhood team and priorities'],
    action: { label: 'Contact neighbourhood team', hint: 'show the Hans Town Safer Neighbourhood Team’s contact details from police.uk' },
  },
  transport: {
    id: 'transport',
    firstName: 'Priya',
    surname: 'Shah',
    tag: 'Transport',
    domain: 'Getting around',
    role: 'Getting around expert',
    color: '#2f5d9e',
    tint: '#e4ebf5',
    portrait: '/experts/team/transport.jpg',
    focus: '50% 35%',
    sources: ['TfL Unified API: disruption, roadworks, bus and Tube status, cycle hire', 'DfT STATS19 collisions', 'street-works registers'],
    action: { label: 'See live disruption', hint: 'show live TfL disruption and roadworks around Egerton Gardens' },
  },
  environment: {
    id: 'environment',
    firstName: 'Niamh',
    surname: 'Doyle',
    tag: 'Environment',
    domain: 'Environment & health',
    role: 'Environment & health expert',
    color: '#2f7a4f',
    tint: '#e3f1e8',
    portrait: '/experts/team/environment.jpg',
    focus: '50% 35%',
    sources: ['London Air Quality Network and Breathe London', 'Environment Agency flood monitoring and flood risk maps', 'noise mapping', 'tree canopy'],
    action: { label: 'Get flood alerts', hint: 'sign up to Environment Agency flood alerts for this postcode' },
  },
  planning: {
    id: 'planning',
    firstName: 'Eleanor',
    surname: 'Hughes',
    tag: 'Planning',
    domain: 'Planning & development',
    role: 'Planning & development expert',
    color: '#9b3346',
    tint: '#f5e4e7',
    portrait: '/experts/team/planning.jpg',
    focus: '50% 35%',
    sources: ['planning.data.gov.uk', 'Planning London Datahub: applications, decisions, conservation areas, listed buildings'],
    action: { label: 'Comment on application', hint: 'open the live application on the council’s planning portal to comment' },
  },
  housing: {
    id: 'housing',
    firstName: 'Callum',
    surname: 'Reid',
    tag: 'Housing',
    domain: 'Housing & homes',
    role: 'Housing & homes expert',
    color: '#9a5b22',
    tint: '#f4eadf',
    portrait: '/experts/team/housing.jpg',
    focus: '50% 35%',
    sources: ['HM Land Registry Price Paid', 'EPC register', 'ONS private rents', 'council licensing registers'],
    action: { label: 'Check a property’s EPC', hint: 'look up a flat’s energy certificate on the EPC register' },
  },
}

export const ROSTER: readonly ExpertId[] = ['lead', 'council', 'safety', 'transport', 'environment', 'planning', 'housing']
export const SPECIALISTS: readonly Specialist[] = ['council', 'safety', 'transport', 'environment', 'planning', 'housing']

/** "Sources: a, b and c." */
export function whatIKnow(id: ExpertId): string {
  const s = TEAM[id].sources
  return s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s[s.length - 1]}` : (s[0] ?? '')
}

/** Who a question is addressed to. 'team' is the round table. */
export type Audience = ExpertId | 'team'

export interface Part {
  expert: Specialist
  text: string
  /** Dataset and freshness, e.g. "police.uk · Sep 2026". The UI adds "· simulated". */
  source: string
}

export interface TeamNode {
  id: string
  /** The question as the resident asks it. */
  label: string
  /** Short form for Branch off links. */
  crumb: string
  to: Audience
  /** Specialist contributions. For the lead these are handoffs; for the team, the round table. */
  parts?: readonly Part[]
  /** The answer the resident hears: composed by the lead, or given directly by a specialist. */
  answer: string
  /** Dataset and freshness behind the answer itself. */
  source: string
  next: readonly string[]
}

const n = (node: TeamNode): TeamNode => node

const FMS = 'FixMyStreet · to 9 Nov 2026'
const POLICE = 'police.uk · Sep 2026'
const TFL = 'TfL Unified API · live'
const STATS19 = 'DfT STATS19 · 2025'
const WORKS = 'Street-works register · Nov 2026'
const LAQN = 'LAQN + Breathe London · hourly'
const EA = 'Environment Agency · flood risk map 2025'
const NOISE = 'Defra noise mapping · 2022'
const CANOPY = 'GLA tree canopy · 2024'
const PLAN = 'Planning London Datahub · Nov 2026'
const PLAN_GOV = 'planning.data.gov.uk · Nov 2026'
const PPD = 'HM Land Registry Price Paid · Sep 2026'
const EPC = 'EPC register · Oct 2026'
const RENTS = 'ONS private rents · Sep 2026'
const LICENCE = 'Council licensing register · Oct 2026'
const PROFILES = 'London Datastore borough profiles · 2025'
const MODGOV = 'RBKC ModernGov · Oct 2026'
const MEMBERS = 'RBKC ward councillor directory · Nov 2026'
const SPEND = 'RBKC spending over £500 · Sep 2026'
const CONSULT = 'RBKC consultations portal · Nov 2026'
const LGSCO = 'LGSCO decisions · Oct 2026'
const PERF = 'RBKC ModernGov performance report · Q2 2026'

const NODES: readonly TeamNode[] = [
  /* --------------------------- Street lead: Arthur --------------------------- */
  n({
    id: 'reports',
    label: 'What gets reported most on Egerton Gardens?',
    crumb: 'Most reported',
    to: 'lead',
    answer: '{When}, the simulated FixMyStreet reports for the street are led by fly-tipping, then overgrown hedges narrowing the pavement, then a flickering lamp near the crescent. Most were closed by the council, but fly-tipping keeps being reopened at the same spot.',
    source: FMS,
    next: ['fly-tipping', 'safe-night', 'borough'],
  }),
  n({
    id: 'fly-tipping',
    label: 'Why does fly-tipping keep coming back here?',
    crumb: 'Fly-tipping',
    to: 'lead',
    parts: [
      { expert: 'housing', text: 'The licensing register shows a high share of privately rented flats on the street, several licensed as houses in multiple occupation. Rented streets turn over more, and furniture leaves at the end of tenancies.', source: LICENCE },
      { expert: 'safety', text: 'Police.uk has only a handful of antisocial behaviour reports here, none linked to dumping. This reads as a waste problem, not a crime pattern.', source: POLICE },
      { expert: 'council', text: 'The council’s latest performance report puts fly-tip clearance inside its target across the borough, but this corner is reopened faster than it is cleared.', source: PERF },
    ],
    answer: 'FixMyStreet shows the same corner by the Brompton Road end reported again and again {when}. Callum links it to the street’s high share of rented flats and end-of-tenancy clear-outs, Desmond finds no crime pattern, and Daniel sees the council clearing it on time, only for it to return. A bulky-waste reminder through managing agents would do more than faster clearance.',
    source: FMS,
    next: ['escalate', 'licensing', 'targets'],
  }),
  n({
    id: 'safe-night',
    label: 'Does the street feel safe at night?',
    crumb: 'Safety at night',
    to: 'lead',
    parts: [
      { expert: 'safety', text: 'Street-level crime on police.uk is low for central London and flat month to month. Most incidents are thefts near South Kensington station, not on the street itself.', source: POLICE },
      { expert: 'transport', text: 'STATS19 records no recent collisions on Egerton Gardens. The Brompton Road junction is where they cluster, mostly in the evening peak.', source: STATS19 },
    ],
    answer: 'Mostly, yes. Desmond sees low, steady crime on the street, with thefts concentrated near the station, and Priya places the collisions at the Brompton Road junction rather than here. The one thing residents report is lighting: a flickering lamp near the crescent is still open on FixMyStreet.',
    source: FMS,
    next: ['crime-trend', 'collisions', 'targets'],
  }),
  n({
    id: 'changing',
    label: 'What is changing on the street?',
    crumb: 'What is changing',
    to: 'lead',
    parts: [
      { expert: 'planning', text: 'The Datahub lists a steady trickle of applications: basement extensions, window replacements and roof terraces. The street sits inside a conservation area, so frontages barely change.', source: PLAN },
      { expert: 'housing', text: 'Price Paid shows few sales each year, mostly flats. New EPCs are being lodged as flats are refurbished between tenancies.', source: PPD },
    ],
    answer: 'Change here happens inside and below the buildings. Eleanor sees basement, window and roof applications in a conservation area that keeps the frontages fixed, and Callum sees refurbishments showing up as new energy certificates. Expect skips and scaffolding rather than new buildings.',
    source: PROFILES,
    next: ['live-apps', 'epc', 'works'],
  }),
  n({
    id: 'dug-up',
    label: 'Why is the road dug up so often?',
    crumb: 'Roadworks',
    to: 'lead',
    parts: [
      { expert: 'transport', text: 'The street-works register shows utility works and basement construction permits overlapping on the crescent. Most are short, but they add up.', source: WORKS },
      { expert: 'planning', text: 'Each approved basement comes with a construction traffic plan. Two simulated basement schemes on the street overlapped this year.', source: PLAN },
      { expert: 'council', text: 'A committee paper in the latest minutes proposes tighter coordination of street-works permits. It has not been decided yet.', source: MODGOV },
    ],
    answer: 'Two things stack up. Priya sees utility works and construction permits overlapping on the register, and Eleanor traces many of them back to approved basement schemes. Daniel found a committee proposal to coordinate permits better, still undecided, so now is the moment to tell your councillors.',
    source: WORKS,
    next: ['decisions-council', 'works', 'live-apps'],
  }),
  n({
    id: 'flooding',
    label: 'Could the street flood?',
    crumb: 'Flooding',
    to: 'lead',
    parts: [
      { expert: 'environment', text: 'Environment Agency maps put the street at low risk from rivers but show pockets of surface-water risk at the low end after heavy rain.', source: EA },
      { expert: 'planning', text: 'Basement applications in surface-water risk areas need a flood risk assessment, and the conditions are on the Datahub.', source: PLAN },
    ],
    answer: 'River flooding is unlikely, but heavy rain is a real risk at the low end. Niamh reads surface-water risk on the Environment Agency maps, and Eleanor notes that basements there must carry flood conditions. Blocked gullies show up on FixMyStreet each autumn, so reporting them matters.',
    source: FMS,
    next: ['flood-risk', 'decisions', 'reports'],
  }),
  n({
    id: 'live-here',
    label: 'What is it like to live here?',
    crumb: 'Living here',
    to: 'lead',
    parts: [
      { expert: 'housing', text: 'Mostly flats in mansion blocks, a high share privately rented. Sale prices and rents sit well above the London average.', source: RENTS },
      { expert: 'environment', text: 'Air on the street is cleaner than on Brompton Road, and the garden square gives good tree cover for the area.', source: LAQN },
      { expert: 'safety', text: 'Crime is low and steady. Theft near the station is the main thing to watch.', source: POLICE },
    ],
    answer: 'A quiet, green, expensive street close to a busy one. Callum sees mostly rented mansion flats at high prices, Niamh finds the air cleaner than on Brompton Road, and Desmond sees low crime. The borough profile describes a similar mix across Hans Town.',
    source: PROFILES,
    next: ['rents', 'air', 'crime-types'],
  }),
  n({
    id: 'borough',
    label: 'How does the street compare with the borough?',
    crumb: 'Versus the borough',
    to: 'lead',
    answer: 'Against the London Datastore borough profile, Egerton Gardens has more renters, fewer children and older buildings than the borough average. Its reports per home on FixMyStreet are below the borough rate, apart from fly-tipping.',
    source: PROFILES,
    next: ['live-here', 'fly-tipping', 'targets'],
  }),

  n({
    id: 'escalate',
    label: 'A problem keeps coming back. How do I escalate it?',
    crumb: 'Escalating',
    to: 'lead',
    parts: [
      { expert: 'council', text: 'Use the council’s complaints process first: two stages, with written replies. If that fails, the Local Government & Social Care Ombudsman can investigate. Its decisions show it often upholds complaints about repeated missed services.', source: LGSCO },
      { expert: 'housing', text: 'If the source is a licensed rental block, the council can enforce the licence’s waste conditions against the landlord. Naming the block in the complaint helps.', source: LICENCE },
    ],
    answer: 'Keep reporting each time on FixMyStreet, so the record stays complete. Then, as Daniel sets out, complain formally to the council, and go to the Ombudsman if the two stages fail. Callum adds that naming a licensed block lets the council act on the landlord. Your ward councillors can push it along at any point.',
    source: FMS,
    next: ['councillors', 'complaints', 'licensing'],
  }),

  /* ------------------------- Council & democracy: Daniel ------------------------- */
  n({ id: 'councillors', label: 'Who are my ward councillors?', crumb: 'Councillors', to: 'council', answer: 'Egerton Gardens is in Hans Town ward, which elects councillors to the borough council. The directory lists their names, surgeries and contact details. In this prototype the names are withheld and the details are simulated.', source: MEMBERS, next: ['votes', 'decisions-council'] }),
  n({ id: 'votes', label: 'How did my councillors vote recently?', crumb: 'Votes', to: 'council', answer: 'ModernGov records recorded votes at full council and committee. In this simulation, the ward’s councillors voted with the majority on the latest parking charges and asked for the street-works permit paper to come back with resident views.', source: MODGOV, next: ['councillors', 'decisions-council'] }),
  n({ id: 'decisions-council', label: 'What has the council decided recently that affects this street?', crumb: 'Recent decisions', to: 'council', answer: 'The latest simulated minutes show three items touching Egerton Gardens: a change to residents’ parking charges, a new contract for street cleaning, and a paper on coordinating street works that is still to be decided.', source: MODGOV, next: ['spending', 'consultations', 'votes'] }),
  n({ id: 'targets', label: 'Is the council hitting its targets here?', crumb: 'Targets', to: 'council', answer: 'The council’s performance report shows most street reports closed within target {when}. Against FixMyStreet, Egerton Gardens is mostly on time, apart from the lamp near the crescent, which is past its repair target.', source: PERF, next: ['complaints', 'spending', 'reports'] }),
  n({ id: 'consultations', label: 'What consultations are open near me?', crumb: 'Consultations', to: 'council', answer: 'The consultations portal shows two simulated consultations open near the street: one on residents’ parking zones and one on a new street-cleaning schedule. Both close within the month.', source: CONSULT, next: ['decisions-council', 'live-apps'] }),
  n({ id: 'spending', label: 'What does the council spend on keeping streets clean?', crumb: 'Spending', to: 'council', answer: 'Spending over £500 lists the payments to the borough’s street-cleaning contractor each month. It is published borough-wide, so the share for one street cannot be read off it. Amounts here are simulated.', source: SPEND, next: ['targets', 'decisions-council'] }),
  n({ id: 'complaints', label: 'How do I complain, and when does the Ombudsman step in?', crumb: 'Complaints', to: 'council', answer: 'Complain to the council first and give it time to reply at both stages. If you are still unhappy, the Local Government & Social Care Ombudsman will look at it, and its published decisions show what remedies it usually asks for.', source: LGSCO, next: ['councillors', 'targets'] }),

  /* ------------------------- Community safety: Desmond ------------------------- */
  n({ id: 'crime-trend', label: 'How has crime changed month by month?', crumb: 'Crime trend', to: 'safety', answer: 'On police.uk’s street-level data, crime around Egerton Gardens is low and flat {when}, with small summer peaks. There is no rising trend to point to. Police.uk publishes about two months behind, so the latest month here is September.', source: POLICE, next: ['crime-types', 'outcomes'] }),
  n({ id: 'crime-types', label: 'What are the most common crimes near here?', crumb: 'Crime types', to: 'safety', answer: 'Other theft and bike theft lead, mostly near South Kensington station, then antisocial behaviour, mostly late noise. Burglary is rare. Police.uk moves each crime to a nearby point to protect privacy, so read it as an area, not an address.', source: POLICE, next: ['outcomes', 'priorities'] }),
  n({ id: 'outcomes', label: 'What usually happens after a crime is reported?', crumb: 'Outcomes', to: 'safety', answer: 'For thefts like these, the most common police.uk outcome is that the investigation closed without a suspect being identified. Reports still count: they shape where the neighbourhood team patrols.', source: POLICE, next: ['priorities', 'crime-trend'] }),
  n({ id: 'priorities', label: 'What are the neighbourhood team’s priorities?', crumb: 'Team priorities', to: 'safety', answer: 'Police.uk lists the Hans Town team’s current priorities. In this simulation they are theft near the station and late-night noise. Priorities are set at ward panel meetings, which residents can attend.', source: POLICE, next: ['crime-types', 'safe-night'] }),

  /* --------------------------- Getting around: Priya --------------------------- */
  n({ id: 'disruption', label: 'Is anything disrupting travel near here right now?', crumb: 'Disruption now', to: 'transport', answer: 'In this simulated snapshot of the TfL feed, the Tube lines at South Kensington run a good service and one Brompton Road bus stop is closed for works. Nothing is reported on Egerton Gardens itself.', source: TFL, next: ['works', 'cycle-hire'] }),
  n({ id: 'collisions', label: 'Where do road collisions happen nearby?', crumb: 'Collisions', to: 'transport', answer: 'STATS19 places collisions at the Brompton Road junction and along the main road, mostly slight and mostly involving cyclists or pedestrians crossing. The street itself has had none in the latest simulated year.', source: STATS19, next: ['cycle-hire', 'safe-night'] }),
  n({ id: 'works', label: 'Are roadworks planned on the street?', crumb: 'Planned works', to: 'transport', answer: 'The street-works register shows one simulated utility permit next month at the crescent, for about a week, and a basement construction licence still running. Permits list the promoter, so complaints can go to the right company.', source: WORKS, next: ['disruption', 'dug-up'] }),
  n({ id: 'cycle-hire', label: 'Where is the nearest cycle hire dock?', crumb: 'Cycle hire', to: 'transport', answer: 'The TfL feed shows docks a few minutes’ walk away near the station and on the main road. Live bike and space counts would show here; in this prototype they are simulated.', source: TFL, next: ['collisions', 'disruption'] }),

  /* ------------------------ Environment & health: Niamh ------------------------ */
  n({ id: 'air', label: 'How clean is the air here?', crumb: 'Air quality', to: 'environment', answer: 'The nearest simulated LAQN and Breathe London sensors read cleaner air on Egerton Gardens than on Brompton Road, where traffic pushes nitrogen dioxide up at rush hour. Readings are hourly, so the time of day matters.', source: LAQN, next: ['noise', 'canopy'] }),
  n({ id: 'flood-risk', label: 'Is Egerton Gardens at risk of flooding?', crumb: 'Flood risk', to: 'environment', answer: 'Low from rivers. Environment Agency surface-water maps show low-to-medium risk at the lower end of the street after intense rain. Flood alerts for the area are free to sign up to.', source: EA, next: ['flooding', 'canopy'] }),
  n({ id: 'noise', label: 'How noisy is the street?', crumb: 'Noise', to: 'environment', answer: 'Defra’s road noise maps show the crescent noticeably quieter than Brompton Road, which sits in a louder band day and night. The maps model traffic noise, not neighbours or parties.', source: NOISE, next: ['air', 'crime-types'] }),
  n({ id: 'canopy', label: 'How much tree cover is there?', crumb: 'Tree cover', to: 'environment', answer: 'The garden square lifts the street’s simulated canopy cover above the borough average. Shade helps on hot days, and the square’s trees are protected by the conservation area.', source: CANOPY, next: ['conservation', 'air'] }),

  /* ----------------------- Planning & development: Eleanor ----------------------- */
  n({ id: 'live-apps', label: 'Are there live planning applications on the street?', crumb: 'Live applications', to: 'planning', answer: 'The Datahub shows two simulated live applications: a roof terrace and a basement extension. Both are in their comment period, and comments about the effect on the street carry weight.', source: PLAN, next: ['decisions', 'conservation', 'councillors'] }),
  n({ id: 'conservation', label: 'Is this a conservation area, and what does that mean?', crumb: 'Conservation area', to: 'planning', answer: 'planning.data.gov.uk places the street inside a conservation area. Outside changes to windows, doors, railings and roofs need care and often consent, and trees are protected.', source: PLAN_GOV, next: ['listed', 'live-apps'] }),
  n({ id: 'listed', label: 'Are any buildings listed?', crumb: 'Listed buildings', to: 'planning', answer: 'The simulated listed-building layer shows no listed blocks on the street itself, though several nearby buildings toward the Oratory are. Conservation-area rules still apply to every frontage here.', source: PLAN_GOV, next: ['conservation', 'decisions'] }),
  n({ id: 'decisions', label: 'What usually gets approved here?', crumb: 'Decisions', to: 'planning', answer: 'Datahub decisions for the street mostly approve like-for-like windows and internal works, approve basements with conditions, and refuse roof additions visible from the street.', source: PLAN, next: ['live-apps', 'flooding'] }),

  /* -------------------------- Housing & homes: Callum -------------------------- */
  n({ id: 'prices', label: 'What have homes sold for recently?', crumb: 'Sale prices', to: 'housing', answer: 'Price Paid lists a few flat sales on the street each year, at prices well above the London average. Sales register a couple of months late, so the newest ones will not show yet.', source: PPD, next: ['rents', 'epc'] }),
  n({ id: 'epc', label: 'How energy-efficient are the flats?', crumb: 'EPC ratings', to: 'housing', answer: 'Most certificates on the EPC register for the street sit in the middle bands, which is typical for solid-walled Victorian blocks. Refurbished flats score higher. Anyone can check a flat’s certificate.', source: EPC, next: ['prices', 'licensing'] }),
  n({ id: 'rents', label: 'What do private rents look like?', crumb: 'Rents', to: 'housing', answer: 'ONS private rents for the borough are among the highest in London and still rising. Street-level rents are not published, so this is a borough figure, simulated here.', source: RENTS, next: ['licensing', 'prices'] }),
  n({ id: 'licensing', label: 'Are rented flats here licensed?', crumb: 'Licensing', to: 'housing', answer: 'The council licensing register lists several licensed houses in multiple occupation on the street. A licence sets rules on bins and repairs, and that is a lever for the fly-tipping problem.', source: LICENCE, next: ['fly-tipping', 'epc'] }),

  /* -------------------------------- Round table -------------------------------- */
  n({
    id: 'team-improve',
    label: 'What one change would most improve Egerton Gardens?',
    crumb: 'One change',
    to: 'team',
    parts: [
      { expert: 'safety', text: 'Fix the flickering lamp. Dark stretches are where people feel least safe.', source: POLICE },
      { expert: 'transport', text: 'Stop basement and utility permits overlapping on the crescent.', source: WORKS },
      { expert: 'environment', text: 'Keep the low-end gullies clear before winter rain.', source: EA },
      { expert: 'planning', text: 'A shared calendar for basement works, so they do not stack up.', source: PLAN },
      { expert: 'housing', text: 'Use HMO licence conditions to require bulky-waste plans at move-out.', source: LICENCE },
      { expert: 'council', text: 'Answer the open street-cleaning consultation. It decides the collection times.', source: CONSULT },
    ],
    answer: 'Most of these are coordination, not money. If we pick one, it is waste: Callum’s licence conditions tackle the street’s most repeated FixMyStreet report at its source.',
    source: FMS,
    next: ['fly-tipping', 'dug-up', 'flood-risk'],
  }),
  n({
    id: 'team-month',
    label: 'What should residents watch over the next month?',
    crumb: 'Next month',
    to: 'team',
    parts: [
      { expert: 'safety', text: 'Darker evenings usually bring a small rise in theft near the station.', source: POLICE },
      { expert: 'transport', text: 'A week of utility works at the crescent is on the register.', source: WORKS },
      { expert: 'environment', text: 'Leaf fall plus heavy rain is the surface-water risk to watch.', source: EA },
      { expert: 'planning', text: 'Two simulated applications close for comment soon.', source: PLAN },
      { expert: 'housing', text: 'Month-end move-outs, as ever.', source: LICENCE },
      { expert: 'council', text: 'The parking consultation closes this month, and the next ward surgery is on the calendar.', source: CONSULT },
    ],
    answer: 'Darker evenings and leaf fall are the seasonal pair. Watch the gullies, expect a week of works at the crescent, and comment on the two live applications before they close.',
    source: FMS,
    next: ['consultations', 'works', 'flood-risk'],
  }),
]

const BY_ID = new Map(NODES.map((node) => [node.id, node]))

export function nodeById(id: string): TeamNode {
  const node = BY_ID.get(id)
  if (!node) throw new Error(`Unknown team question: ${id}`)
  return node
}

/** Opening questions for whoever is in focus. The lead's cross into specialist domains. */
export const ROOTS: Record<Audience, readonly string[]> = {
  lead: ['fly-tipping', 'escalate', 'safe-night', 'dug-up', 'flooding', 'live-here'],
  council: ['councillors', 'decisions-council', 'targets', 'consultations'],
  safety: ['crime-trend', 'crime-types', 'outcomes', 'priorities'],
  transport: ['disruption', 'collisions', 'works', 'cycle-hire'],
  environment: ['air', 'flood-risk', 'noise', 'canopy'],
  planning: ['live-apps', 'conservation', 'listed', 'decisions'],
  housing: ['prices', 'epc', 'rents', 'licensing'],
  team: ['team-improve', 'team-month', 'live-here'],
}

export const GREETINGS: Record<Audience, string> = {
  lead: 'I’m Arthur, the street lead for Egerton Gardens. Ask me anything. When a question crosses into a specialist’s data, I’ll bring them in and put the answer together for you.',
  council: 'I’m Daniel. I cover the council and local democracy: your ward councillors and how they vote, decisions and spending, service targets, open consultations and how to complain.',
  safety: 'I’m Desmond. I read police.uk for Egerton Gardens: crime by month, what happened next, and what the neighbourhood team is focused on.',
  transport: 'I’m Priya. I cover getting around: live TfL disruption and roadworks, road collisions and the street-works register.',
  environment: 'I’m Niamh. I cover environment and health: air quality, flood risk, noise and tree cover.',
  planning: 'I’m Eleanor. I cover planning and development: live applications, decisions, the conservation area and listed buildings.',
  housing: 'I’m Callum. I cover housing and homes: sale prices, energy certificates, rents and licensed rentals.',
  team: 'The whole team is here. Ask one question and each specialist answers from their own data, then Arthur sums it up.',
}

export function fill(text: string, phrase: string, opening: string): string {
  return text.replace(/\{When\}/g, opening).replace(/\{when\}/g, phrase)
}

export function audienceName(a: Audience): string {
  return a === 'team' ? 'The team' : TEAM[a].firstName
}

/** "Getting around expert for Egerton Gardens". */
export function titleFor(a: Audience): string {
  if (a === 'team') return `Expert team for ${STREET.name}`
  return `${TEAM[a].role} for ${STREET.name}`
}
