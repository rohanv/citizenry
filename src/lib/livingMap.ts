import type { Issue } from '@/types/issue'

export type LivingCue = 'settled' | 'arriving' | 'recent' | 'resolving'

const DAY = 86_400_000
const SLOT_MS = 14_000

function hashId(id: string): number {
  let hash = 2166136261
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/**
 * Deterministic life of a pin. The slot advances every 14 seconds.
 * A selected observation is never faded out from under the reader.
 */
export function livingCue(issue: Issue, now: number, selected: boolean): LivingCue {
  const age = Math.max(0, now - Date.parse(issue.dateReported))
  const recent = issue.status !== 'resolved' && age < 2 * DAY
  if (selected) return recent ? 'recent' : 'settled'
  const slot = Math.floor(now / SLOT_MS) % 4
  const bucket = hashId(issue.id) % 4
  if (issue.status === 'resolved') return bucket === slot ? 'resolving' : 'settled'
  if (issue.status === 'reported' && age < 5 * DAY && bucket === slot) return 'arriving'
  if (recent) return 'recent'
  return 'settled'
}
