import type { IssueCategory } from '@/types/issue'

/**
 * Interface-independent instructions for the map.
 * Today's place understanding produces them. A later agent can return the same shapes.
 */
export type MapDirective =
  | {
      type: 'focusPlace'
      longitude: number
      latitude: number
      zoom: number
      label: string
    }
  | {
      type: 'highlightObservations'
      ids: readonly string[]
      label: string
    }
  | {
      type: 'pulseHotspots'
      points: readonly { id: string; longitude: number; latitude: number }[]
    }
  | {
      type: 'illuminateRelatedPlaces'
      /** Observation ids that sit in neighbouring places. */
      ids: readonly string[]
    }
  | {
      type: 'showEvidenceCard'
      id: string
      title: string
      body: string
      /** Relative heights for a quiet four-week trace. Empty when there is nothing to draw. */
      weeks: readonly number[]
      observed?: string
      interpretation?: string
      uncertainty?: string
    }
  | {
      type: 'compareAreas'
      primary: { name: string; longitude: number; latitude: number }
      other: { name: string; longitude: number; latitude: number }
      /** Closest the frame may get. Areas default to a district view. */
      maxZoom?: number
    }
  | {
      /** Frame a few points, such as one street's reports, keeping pitch and bearing. */
      type: 'fitPoints'
      points: readonly { id: string; longitude: number; latitude: number }[]
      maxZoom: number
      label: string
    }
  | { type: 'clear' }

export interface ChoreographyStep {
  /** Milliseconds from the start of this choreography. */
  at: number
  directive: MapDirective
}

export interface Choreography {
  id: string
  /** Why this sequence exists. Useful when a later tool-call layer replaces the planner. */
  reason: string
  steps: readonly ChoreographyStep[]
}

export type ConversationIntent =
  | 'about'
  | 'changed'
  | 'improving'
  | 'challenges'
  | 'compare'
  | 'evidence'
  | 'category'

export interface PlannedFocus {
  category: IssueCategory | null
}
