import type { Team, TeamMemberId } from '@/lib/team/experts'
import type { IssueCategory } from '@/types/issue'
import type { PlaceCategoryFact, PlaceProfile, PlaceUnderstanding } from '@/types/place'

export type PanelScriptId = 'safety-night' | 'change-year' | 'on-my-street'

export interface EvidenceChip {
  id: string
  /** Short name on the chip, e.g. "police.uk street-level crime". */
  label: string
  /** One or two sentences shown when the chip is opened. Always notes simulated. */
  detail: string
}

export interface ScriptInsight {
  /** Short hook the resident was unlikely to have joined up themselves. */
  hook: string
  /** The joined-up fact, the connection, and why it matters. */
  text: string
}

export interface ClarifyOption {
  id: string
  label: string
  go: string
}

export interface NextChip {
  id: string
  label: string
  /** Continue to another beat in this script. */
  go?: string
  /** Start another Broad Green script. */
  script?: PanelScriptId
  /** Open the "ask this expert directly" stub. */
  ask?: TeamMemberId
}

export interface ScriptCue {
  text: string
  ids?: readonly string[]
  streets?: readonly string[]
  points?: readonly { id: string; longitude: number; latitude: number }[]
}

export interface ScriptTurn {
  id: string
  speaker: TeamMemberId
  /** Chair handoff, spoken in the lead's voice, with a reason. */
  handoff?: { reason: string }
  /** Two or three sentences. */
  text: string
  insights?: readonly ScriptInsight[]
  evidence?: readonly EvidenceChip[]
  cue?: ScriptCue
  clarify?: { prompt: string; options: readonly ClarifyOption[] }
  /** Closes the answer: two lines plus one or two next-step chips. */
  takeaway?: { lines: readonly [string, string]; next: readonly NextChip[] }
  /** Next beat when the user does not need to choose. */
  next?: string
}

export interface PanelScript {
  id: PanelScriptId
  label: string
  crumb: string
  faces: readonly TeamMemberId[]
  start: string
  turns: readonly ScriptTurn[]
}

export interface ScriptContext {
  leadName: string
  placeName: string
  windowPhrase: string
  windowOpening: string
  windowId: string
  isYearish: boolean
  team: Team
  profile: PlaceProfile
  fact: (category: IssueCategory) => PlaceCategoryFact | null
  open: (category: IssueCategory) => number
  streetsFor: (category: IssueCategory) => string[]
  streetNames: readonly string[]
  list: (items: readonly string[]) => string
  num: (n: number) => string
  count: (n: number, one: string, many?: string) => string
}

export function isBroadGreenWard(u: PlaceUnderstanding): boolean {
  return u.place.origin === 'ward' && u.place.borough === 'Croydon' && (u.place.name === 'Broad Green' || u.place.id === 'ward:E05011465')
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'] as const

export function num(n: number): string {
  return n >= 0 && n <= 10 ? WORDS[n]! : String(n)
}

export function count(n: number, one: string, many = `${one}s`): string {
  return `${num(n)} ${n === 1 ? one : many}`
}

export function list(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}


function windowPhraseOf(u: PlaceUnderstanding): string {
  const opening = u.windowOpening
  if (opening.toLowerCase() === 'today') return 'today'
  return opening.replace(/^Over /i, '').replace(/^Across /i, '').replace(/^./, (c) => c.toLowerCase())
}

export function scriptContext(u: PlaceUnderstanding, team: Team): ScriptContext {
  const fact = (category: IssueCategory) => u.profile.categories.find((item) => item.category === category) ?? null
  const open = (category: IssueCategory) => fact(category)?.open ?? 0
  const streetsFor = (category: IssueCategory) => (fact(category)?.streets ?? []).map((item) => item.street)
  const streetNames = [...new Set(u.profile.streets.map((item) => item.street))]
  return {
    leadName: team.lead.firstName,
    placeName: u.place.name,
    windowPhrase: windowPhraseOf(u),
    windowOpening: u.windowOpening,
    windowId: u.windowId,
    isYearish: u.windowId === '1y' || u.windowId === 'all',
    team,
    profile: u.profile,
    fact,
    open,
    streetsFor,
    streetNames,
    list,
    num,
    count,
  }
}
