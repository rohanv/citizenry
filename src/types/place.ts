import type { IssueCategory } from '@/types/issue'

/** A place the map is currently speaking about. Later iterations can deepen this. */
export interface PlaceRef {
  id: string
  name: string
  neighbourhood: string | null
  borough: string | null
  /** Always London for this prototype. */
  city: 'London'
  country: 'United Kingdom'
  longitude: number
  latitude: number
  /** How the place was chosen. */
  origin: 'view' | 'search' | 'borough' | 'issue' | 'ward'
  /** Area-level (neighbourhood, borough, frame) or a single street. */
  kind: 'area' | 'street'
  /** The searched address or place, when the street came from a search (e.g. "185 London Road"). */
  address?: string | null
}

export type PlaceHealth =
  | 'Improving'
  | 'Stable'
  | 'Needs attention'
  | 'Rapidly changing'
  | 'Community-led improvement'
  | 'Emerging hotspot'

export interface PlaceDimension {
  name:
    | 'Environmental quality'
    | 'Accessibility'
    | 'Infrastructure'
    | 'Community participation'
    | 'Safety'
    | 'Transport'
    | 'Public realm'
  /** Qualitative only. Never a score. */
  reading: 'Quiet' | 'Steady' | 'Uneven' | 'Strained' | 'Supported' | 'Limited'
  note: string
}

export type PlaceConfidence = 'Limited' | 'Fair' | 'Clear'

export type TimeWindowId = 'today' | '7d' | '1m' | '3m' | '6m' | '1y' | 'all'

export interface TimeWindow {
  id: TimeWindowId
  label: string
  /** Compact label so all six periods fit the report card. */
  short: string
  days: number
  /** Sentence opening, e.g. "Over the past 6 months". */
  opening: string
  /** Trailing phrase, e.g. "the past 6 months". */
  phrase: string
}

export type TravelDirection = 'Improving' | 'Stable' | 'Worsening'

export type EvidenceSource =
  | 'Resident report'
  | 'Council data'
  | 'Police data'
  | 'Environmental sensor'
  | 'Planning application'

export interface EvidenceFact {
  id: string
  source: EvidenceSource
  /** Always states that the source is simulated. */
  sourceNote: string
  when: string
  text: string
}

export interface EvidenceReading {
  observed: readonly EvidenceFact[]
  interpretation: string
  uncertainty: string
}

export type CommunityKind = 'observation' | 'confirmation' | 'correction' | 'agreement' | 'context' | 'flag'

export interface CommunityEvent {
  id: string
  kind: CommunityKind
  when: string
  text: string
}

/** Counts for one category in the place and window. Seeded, simulated. */
export interface PlaceCategoryFact {
  category: IssueCategory
  total: number
  open: number
  high: number
  /** Open observations backed by 12 or more residents. */
  backed: number
  closed: number
  /** Opened in the later third of the window. */
  recent: number
  earlier: number
  confirmations: number
  /** Age in days of the oldest open observation. */
  oldestOpenDays: number | null
  streets: readonly { street: string; count: number }[]
  /** Simulated statuses of what is still open. */
  statuses: { reported: number; acknowledged: number; inProgress: number; scheduled: number }
}

/** The counted detail behind the reading. Feeds the question tree. */
export interface PlaceProfile {
  total: number
  open: number
  closed: number
  recent: number
  earlier: number
  recentOpen: number
  high: number
  backed: number
  confirmations: number
  /** Sorted by open, then total. */
  categories: readonly PlaceCategoryFact[]
  streets: readonly { street: string; count: number; category: IssueCategory }[]
  closedStreets: readonly string[]
  neighbour: {
    name: string
    total: number
    open: number
    high: number
    lead: IssueCategory | null
    categories: readonly IssueCategory[]
  } | null
  borough: { name: string; open: number; places: number } | null
}

/**
 * What Citizenry currently understands about a place.
 * Built from seeded observations. A later iteration can replace the builder
 * without changing this shape.
 */
export interface PlaceUnderstanding {
  place: PlaceRef
  /** Ward, borough, London — as much as we actually know. */
  hierarchy: string
  health: PlaceHealth
  healthWhy: string
  trend: string
  summary: string
  greeting: string
  /** Instructions for the place expert. Labels uncertainty. */
  systemPrompt: string
  recentObservations: string
  councilActivity: string
  communityActivity: string
  emergingIssues: string
  recentImprovements: string
  relatedPlaces: readonly string[]
  dimensions: readonly PlaceDimension[]
  confidence: PlaceConfidence
  confidenceWhy: string
  leadCategory: IssueCategory | null
  simulated: true
  windowId: TimeWindowId
  windowLabel: string
  windowOpening: string
  direction: TravelDirection
  directionWhy: string
  evidence: EvidenceReading
  communityUpdated: string
  community: readonly CommunityEvent[]
  profile: PlaceProfile
  /** Present only when the place is a single street. */
  street: StreetContext | null
}

/** A seeded observation, as the street report refers to it. */
export interface StreetObservation {
  id: string
  title: string
  category: IssueCategory
  status: 'reported' | 'acknowledged' | 'in_progress' | 'scheduled' | 'resolved'
  severity: 'low' | 'medium' | 'high'
  days: number
  confirmations: number
}

/** Another street the report can compare against. Same window, same simulated set. */
export interface StreetComparison {
  street: string
  total: number
  open: number
  high: number
  lead: IssueCategory | null
  /** Metres from the selected report to that street's nearest seeded observation. */
  distance: number
  longitude: number
  latitude: number
  ids: readonly string[]
  /** Open counts by category on that street. */
  categories: Partial<Record<IssueCategory, number>>
}

/**
 * The street-level detail behind a street report. Built from seeded
 * observations tagged with the street, plus a small radius for nearby context.
 */
export interface StreetContext {
  name: string
  borough: string
  neighbourhood: string | null
  /** How the street was opened: a report click, or a search. */
  origin: 'issue' | 'search'
  /** The report that opened the street. For a search, the nearest seeded report. */
  selected: StreetObservation
  /** For a search, metres from the searched point to that nearest report. */
  selectedDistance: number | null
  /** True when the selected report sits outside the chosen window. */
  selectedOutsideWindow: boolean
  /** Observation ids on the street inside the window. */
  ids: readonly string[]
  /** Street observations near the selected report, for framing the map. */
  framePoints: readonly { id: string; longitude: number; latitude: number }[]
  oldestOpen: StreetObservation | null
  newest: StreetObservation | null
  /** Fewer than three observations in the window. */
  thin: boolean
  /** Everything recorded on the street in the whole simulated set. */
  allTime: number
  radius: number
  nearby: {
    total: number
    open: number
    lead: IssueCategory | null
    /** Open counts by category within the radius. */
    categories: Partial<Record<IssueCategory, number>>
    streets: readonly string[]
    ids: readonly string[]
  }
  comparisons: readonly StreetComparison[]
  /** Open counts for the same neighbourhood and borough, per tagged street. */
  neighbourhoodFacts: { name: string; open: number; streets: number } | null
  boroughFacts: { name: string; open: number; streets: number; rank: number; ranked: number }
  /** Open counts that matter for walking and cycling. */
  ground: Partial<Record<IssueCategory, number>>
}

export type PlaceQuestionId =
  | 'about'
  | 'changed'
  | 'improving'
  | 'challenges'
  | 'compare'
  | 'evidence'

/** A spoken or tapped turn the map should follow. */
export interface PlaceCue {
  text: string
  questionId?: PlaceQuestionId
  /** Observations the answer is specifically about, spotlit on the map. */
  ids?: readonly string[]
  /** Seeded reports on these street names should light up. */
  streets?: readonly string[]
  /** Named points (landmarks or streets) to pulse, even without a report. */
  points?: readonly { id: string; longitude: number; latitude: number }[]
}

export interface PlaceQuestion {
  id: PlaceQuestionId
  label: string
}
