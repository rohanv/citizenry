import { CATEGORIES } from '@/data/categories'
import { ageInDays } from '@/lib/place/window'
import type { EvidenceFact, EvidenceReading, EvidenceSource } from '@/types/place'
import type { Issue } from '@/types/issue'

const SOURCES: readonly { source: EvidenceSource; note: string }[] = [
  { source: 'Resident report', note: 'Simulated resident report.' },
  { source: 'Resident report', note: 'Simulated resident report.' },
  { source: 'Resident report', note: 'Simulated resident report.' },
  { source: 'Council data', note: 'Simulated council-style record, not a publication.' },
  { source: 'Police data', note: 'Simulated police-style note, not a crime record.' },
  { source: 'Environmental sensor', note: 'Simulated sensor reading.' },
  { source: 'Planning application', note: 'Simulated planning note, not a live application.' },
]

function hashId(id: string): number {
  let hash = 2166136261
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function whenLabel(iso: string, now: number): string {
  const days = Math.round(ageInDays(iso, now))
  if (days <= 0) return 'today'
  if (days === 1) return '1 day ago'
  if (days < 50) return `${days} days ago`
  if (days < 400) {
    const months = Math.max(2, Math.round(days / 30))
    return `${months} months ago`
  }
  const years = Math.max(1, Math.round(days / 365))
  return years === 1 ? '1 year ago' : `${years} years ago`
}

export function sourceForIssue(issue: Issue): { source: EvidenceSource; note: string } {
  return SOURCES[hashId(issue.id) % SOURCES.length]!
}

export function buildEvidence(input: {
  issues: readonly Issue[]
  placeName: string
  opening: string
  outlook: string
  directionWhy: string
  confidenceWhy: string
  windowDays: number
  now?: number
}): EvidenceReading {
  const now = input.now ?? Date.now()
  const observed: EvidenceFact[] = [...input.issues]
    .sort((a, b) => Date.parse(b.dateReported) - Date.parse(a.dateReported))
    .slice(0, 4)
    .map((issue) => {
      const source = sourceForIssue(issue)
      const label = CATEGORIES[issue.category].label
      return {
        id: issue.id,
        source: source.source,
        sourceNote: source.note,
        when: whenLabel(issue.dateReported, now),
        text: `${label} on ${issue.street}, ${issue.neighbourhood}.`,
      }
    })

  const interpretation =
    observed.length === 0
      ? `${input.opening}, ${input.placeName} has nothing new in this seeded window. That is not the same as a clean street.`
      : `${input.opening}, ${input.placeName} reads as ${input.outlook.toLowerCase()}. ${input.directionWhy} This is a reading of seeded notes, not a survey finding.`

  const spanNote =
    input.windowDays <= 30
      ? 'A shorter window hides older open observations. They are not closed. They sit outside this frame.'
      : input.windowDays >= 365
        ? 'Notes older than the live seed are simulated memory on the same streets, not a retrieved archive.'
        : 'The live seed reaches back several weeks. Anything older than that is outside this window.'

  const uncertainty = `${input.confidenceWhy} ${spanNote} Council-style, police-style, sensor and planning lines are simulated. None of them is a publication.`

  return { observed, interpretation, uncertainty }
}
