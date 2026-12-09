export const ISSUE_CATEGORIES = [
  'fly_tipping',
  'potholes',
  'broken_street_lights',
  'graffiti',
  'damaged_pavements',
  'overgrown_vegetation',
  'abandoned_vehicles',
  'flooding_drainage',
  'broken_street_furniture',
  'noise_antisocial',
] as const

export type IssueCategory = (typeof ISSUE_CATEGORIES)[number]

export type IssueStatus =
  | 'reported'
  | 'acknowledged'
  | 'in_progress'
  | 'scheduled'
  | 'resolved'

export type IssueSeverity = 'low' | 'medium' | 'high'

/**
 * A civic report on the map.
 * `street` is extra location detail so the card can read like a place, not a form.
 * The required fields are stable so a live API can return the same shape.
 */
export interface Issue {
  id: string
  category: IssueCategory
  latitude: number
  longitude: number
  title: string
  description: string
  severity: IssueSeverity
  /** ISO-8601 timestamp. */
  dateReported: string
  residentsConfirming: number
  status: IssueStatus
  authority: string
  /** Ward or local name, e.g. "London Fields". */
  neighbourhood: string
  borough: string
  street: string
  aiAssessment?: string
  /** Public URLs for report evidence photos, e.g. `/photos/pothole-1.jpg`. */
  photos?: readonly string[]
}
