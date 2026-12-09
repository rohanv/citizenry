/**
 * The place expert's team for the live left panel. The lead is the current
 * authority's Anam persona (personas.ts); the six specialists are shared
 * across London for now and speak about whichever street or area is open.
 *
 * Specialists are simulated: no Anam persona is created for them and their
 * portraits are local stills. Each expert names the open datasets that could
 * answer their questions, but nothing is fetched; every answer is simulated.
 */
import { BOROUGHS } from '@/data/boroughs'
import { personaPortrait, type AuthorityPersona } from '@/lib/place/personas'

export type SpecialistId = 'council' | 'safety' | 'transport' | 'environment' | 'planning' | 'housing'
export type TeamMemberId = 'lead' | SpecialistId

export interface TeamAction {
  label: string
  /** What the live version would do. Shown in a simulated toast. */
  hint: string
}

export interface TeamMember {
  id: TeamMemberId
  firstName: string
  surname: string
  /** One-line roster tag. */
  tag: string
  /** Full domain name. */
  domain: string
  /** Avatar title before "for <place>", e.g. "Council expert". */
  role: string
  /** CSS colour (a var() so light and dark themes both read). */
  color: string
  portrait: string
  focus: string
  /** "What I know". */
  sources: readonly string[]
  /** One-line uppercase role on the avatar stage, e.g. "Safety expert". */
  stageRole: string
  /** "What I know" for the avatar stage: short enough to show in full in three lines. */
  knows: string
  action: TeamAction
}

/** Short council names for source lines. Defaults to the borough name. */
const SHORT: Record<string, string> = {
  kensington: 'RBKC',
  hammersmith: 'LBHF',
  'city-of-london': 'City of London',
  westminster: 'Westminster',
  greenwich: 'Royal Greenwich',
  'kingston-upon-thames': 'Kingston',
  'richmond-upon-thames': 'Richmond',
  'barking-and-dagenham': 'Barking & Dagenham',
}

export interface Authority {
  id: string
  /** e.g. "Royal Borough of Kensington and Chelsea", or "your council" London-wide. */
  name: string
  /** e.g. "RBKC". */
  short: string
  /** False for a London-wide frame with no single borough. */
  single: boolean
}

export function authorityFor(persona: AuthorityPersona): Authority {
  const seed = BOROUGHS.find((b) => b.id === persona.authorityId)
  if (!seed) return { id: 'london', name: 'your council', short: 'London councils', single: false }
  return { id: seed.id, name: seed.authority, short: SHORT[seed.id] ?? seed.name, single: true }
}

const SPECIALISTS: Record<SpecialistId, (a: Authority) => TeamMember> = {
  council: (a) => ({
    id: 'council',
    firstName: 'Daniel',
    surname: 'Wong',
    tag: 'Council',
    domain: 'Council & democracy',
    role: 'Council expert',
    color: 'var(--tm-council)',
    portrait: '/experts/team/council.jpg',
    focus: '50% 35%',
    sources: [`${a.single ? a.short : 'council'} ModernGov minutes and agendas`, 'ward councillor directory', 'council spending over £500', 'council consultations portal', 'Local Government & Social Care Ombudsman decisions'],
    stageRole: 'Council expert',
    knows: `${a.single ? a.short : 'Council'} minutes and agendas, ward councillors, spending over £500, consultations and Ombudsman decisions.`,
    action: { label: 'Email your councillor', hint: 'draft an email to your ward councillors for you to review. Nothing is sent' },
  }),
  safety: () => ({
    id: 'safety',
    firstName: 'Desmond',
    surname: 'Okafor',
    tag: 'Safety',
    domain: 'Community safety',
    role: 'Community safety expert',
    color: 'var(--tm-safety)',
    portrait: '/experts/team/safety.jpg',
    focus: '50% 35%',
    sources: ['police.uk street-level crime by month', 'crime outcomes', 'neighbourhood team and priorities'],
    stageRole: 'Safety expert',
    knows: 'police.uk street crime by month, crime outcomes, and the neighbourhood team and its priorities.',
    action: { label: 'Contact neighbourhood team', hint: 'show the local Safer Neighbourhood Team’s contact details from police.uk' },
  }),
  transport: () => ({
    id: 'transport',
    firstName: 'Priya',
    surname: 'Shah',
    tag: 'Transport',
    domain: 'Getting around',
    role: 'Getting around expert',
    color: 'var(--tm-transport)',
    portrait: '/experts/team/transport.jpg',
    focus: '50% 35%',
    sources: ['TfL Unified API: disruption, roadworks, bus and Tube status, cycle hire', 'DfT STATS19 collisions', 'street-works registers'],
    stageRole: 'Getting around expert',
    knows: 'TfL disruption, roadworks, bus and Tube status, cycle hire, STATS19 collisions and street works.',
    action: { label: 'See live disruption', hint: 'show live TfL disruption and roadworks nearby' },
  }),
  environment: () => ({
    id: 'environment',
    firstName: 'Niamh',
    surname: 'Doyle',
    tag: 'Environment',
    domain: 'Environment & health',
    role: 'Environment & health expert',
    color: 'var(--tm-environment)',
    portrait: '/experts/team/environment.jpg',
    focus: '50% 35%',
    sources: ['London Air Quality Network and Breathe London', 'Environment Agency flood monitoring and flood risk maps', 'noise mapping', 'tree canopy'],
    stageRole: 'Environment expert',
    knows: 'London Air Quality Network, Breathe London, Environment Agency flood risk, noise mapping and tree canopy.',
    action: { label: 'Get flood alerts', hint: 'sign up to Environment Agency flood alerts for this postcode' },
  }),
  planning: () => ({
    id: 'planning',
    firstName: 'Eleanor',
    surname: 'Hughes',
    tag: 'Planning',
    domain: 'Planning & development',
    role: 'Planning expert',
    color: 'var(--tm-planning)',
    portrait: '/experts/team/planning.jpg',
    focus: '50% 35%',
    sources: ['planning.data.gov.uk', 'Planning London Datahub: applications, decisions, conservation areas, listed buildings'],
    stageRole: 'Planning expert',
    knows: 'Planning London Datahub and planning.data.gov.uk: applications, decisions, conservation areas and listed buildings.',
    action: { label: 'Comment on application', hint: 'open the live application on the council’s planning portal to comment' },
  }),
  housing: (a) => ({
    id: 'housing',
    firstName: 'Callum',
    surname: 'Reid',
    tag: 'Housing',
    domain: 'Housing & homes',
    role: 'Housing expert',
    color: 'var(--tm-housing)',
    portrait: '/experts/team/housing.jpg',
    focus: '50% 35%',
    sources: ['HM Land Registry Price Paid', 'EPC register', 'ONS private rents', `${a.single ? a.short : 'council'} licensing registers`],
    stageRole: 'Housing expert',
    knows: `Land Registry prices, the EPC register, ONS private rents and ${a.single ? a.short : 'council'} licensing registers.`,
    action: { label: 'Check a property’s EPC', hint: 'look up a home’s energy certificate on the EPC register' },
  }),
}

export const TEAM_ORDER: readonly TeamMemberId[] = ['lead', 'council', 'safety', 'transport', 'environment', 'planning', 'housing']

export type Team = Record<TeamMemberId, TeamMember>

export function buildTeam(persona: AuthorityPersona): Team {
  const a = authorityFor(persona)
  return {
    lead: {
      id: 'lead',
      firstName: persona.firstName,
      surname: '',
      tag: 'Lead',
      domain: persona.title,
      role: persona.title,
      color: 'var(--color-ink)',
      portrait: personaPortrait(persona),
      focus: '50% 28%',
      stageRole: 'Lead expert',
      knows: `FixMyStreet reports, ${a.single ? a.short : 'council'} open data, London borough profiles and this map’s seeded observations.`,
      sources: ['FixMyStreet reports', `${a.single ? a.short : 'council'} open data`, 'London Datastore borough profiles', 'the seeded observations on this map'],
      action: { label: 'Report it', hint: 'open a FixMyStreet report pinned to this place' },
    },
    council: SPECIALISTS.council(a),
    safety: SPECIALISTS.safety(a),
    transport: SPECIALISTS.transport(a),
    environment: SPECIALISTS.environment(a),
    planning: SPECIALISTS.planning(a),
    housing: SPECIALISTS.housing(a),
  }
}

/** "a, b and c." */
export function whatTheyKnow(m: TeamMember): string {
  const s = m.sources
  return s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s[s.length - 1]}` : (s[0] ?? '')
}

/** "Council expert for Egerton Gardens". The lead keeps the persona title. */
export function memberTitle(m: TeamMember, placeName: string): string {
  return m.id === 'lead' ? m.role : `${m.role} for ${placeName}`
}

/** Mix a CSS colour with transparency. Works with var() colours. */
export function alpha(color: string, pct: number): string {
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`
}
