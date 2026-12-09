import { CATEGORIES } from '@/data/categories'
import { ageInDays } from '@/lib/place/window'
import type { CommunityEvent } from '@/types/place'
import type { Issue } from '@/types/issue'

const DAY = 86_400_000

function whenLabel(iso: string, now: number): string {
  const days = Math.round(ageInDays(iso, now))
  if (days <= 0) return 'today'
  if (days === 1) return '1 day ago'
  if (days < 50) return `${days} days ago`
  if (days < 400) return `${Math.max(2, Math.round(days / 30))} months ago`
  const years = Math.max(1, Math.round(days / 365))
  return years === 1 ? '1 year ago' : `${years} years ago`
}

/**
 * A calm, deterministic stream. Counts come from the seeded observations.
 * Nothing here is a named person.
 */
export function buildCommunity(issues: readonly Issue[], now = Date.now()): {
  updated: string
  events: CommunityEvent[]
} {
  const dated = issues
    .map((issue) => ({ issue, at: Date.parse(issue.dateReported) }))
    .filter((item) => Number.isFinite(item.at))
    .sort((a, b) => b.at - a.at)

  if (dated.length === 0) {
    return {
      updated: 'Nothing in this window has moved the understanding.',
      events: [],
    }
  }

  const newest = dated[0]!.at
  const days = Math.max(0, Math.round((now - newest) / DAY))
  const burst = dated.filter((item) => newest - item.at <= 2 * DAY).length
  const when = days === 0 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`
  const arrived = burst === 1 ? '1 new observation' : `${burst} new observations`
  const updated = `Understanding updated ${when} after ${arrived}.`

  const events: CommunityEvent[] = []
  for (const { issue } of dated.slice(0, 4)) {
    const label = CATEGORIES[issue.category].label.toLowerCase()
    events.push({
      id: `${issue.id}-saw`,
      kind: 'observation',
      when: whenLabel(issue.dateReported, now),
      text: `A resident reported ${label} on ${issue.street}.`,
    })
    if (issue.residentsConfirming >= 2) {
      const people = issue.residentsConfirming === 1 ? '1 neighbour' : `${issue.residentsConfirming} neighbours`
      events.push({
        id: `${issue.id}-confirm`,
        kind: 'confirmation',
        when: whenLabel(issue.dateReported, now),
        text: `${people} also saw this.`,
      })
    }
    if (issue.status === 'resolved') {
      events.push({
        id: `${issue.id}-closed`,
        kind: 'correction',
        when: whenLabel(issue.dateReported, now),
        text: 'Marked closed in the simulated record.',
      })
    }
  }

  return { updated, events: events.slice(0, 7) }
}
