import { CATEGORIES } from '@/data/categories'
import type { ConversationIntent } from '@/lib/map/directives'
import type { PlaceQuestionId } from '@/types/place'
import type { IssueCategory } from '@/types/issue'

const CATEGORY_PATTERNS: readonly { pattern: RegExp; category: IssueCategory }[] = [
  { pattern: /fly[\s-]?tip|rubbish|waste|dump/i, category: 'fly_tipping' },
  { pattern: /pothole|carriageway hole/i, category: 'potholes' },
  { pattern: /street light|lamp/i, category: 'broken_street_lights' },
  { pattern: /graffiti|paint/i, category: 'graffiti' },
  { pattern: /pavement|footway/i, category: 'damaged_pavements' },
  { pattern: /overgrow|vegetation|hedge/i, category: 'overgrown_vegetation' },
  { pattern: /vehicle|car left|abandoned/i, category: 'abandoned_vehicles' },
  { pattern: /drain|flood|gully/i, category: 'flooding_drainage' },
  { pattern: /bench|furniture|bin/i, category: 'broken_street_furniture' },
  { pattern: /noise|antisocial/i, category: 'noise_antisocial' },
]

export function categoryFromText(text: string): IssueCategory | null {
  for (const entry of CATEGORY_PATTERNS) {
    if (entry.pattern.test(text)) return entry.category
  }
  const lower = text.toLowerCase()
  for (const category of Object.values(CATEGORIES)) {
    if (lower.includes(category.label.toLowerCase())) return category.id
  }
  return null
}

/** Map a question id or a spoken transcript onto a choreography intent. */
export function intentFromUtterance(text: string, questionId?: PlaceQuestionId): ConversationIntent {
  if (categoryFromText(text)) return 'category'
  if (questionId && questionId !== 'about') return questionId
  const lower = text.toLowerCase()
  if (/compar|neighbour/.test(lower)) return 'compare'
  if (/evidenc|support|why|conclusion/.test(lower)) return 'evidence'
  if (/chang|recent|lately|fortnight/.test(lower)) return 'changed'
  if (/improv/.test(lower)) return 'improving'
  if (/challeng|problem|worst|strain/.test(lower)) return 'challenges'
  if (questionId) return questionId
  return 'about'
}
