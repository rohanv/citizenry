import type { Issue } from '@/types/issue'

const DAY = 86_400_000

function hashId(id: string): number {
  let hash = 2166136261
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/**
 * Older simulated memory on the same streets.
 * Every echo is at least 210 days old, so the six-month window is unchanged.
 * One-year echoes stop before a year. Five-year echoes sit further back.
 * They are not an archive and they do not rename the live observations.
 */
export function historicalObservations(issues: readonly Issue[], now = Date.now()): Issue[] {
  const memory: Issue[] = []
  for (const issue of issues) {
    const hash = hashId(issue.id)
    const slot = hash % 3
    if (slot === 2) continue
    const ageDays = slot === 0 ? 210 + (hash % 140) : 420 + (hash % 1200)
    memory.push({
      ...issue,
      id: `mem-${issue.id}`,
      status: 'resolved',
      residentsConfirming: hash % 5,
      dateReported: new Date(now - ageDays * DAY).toISOString(),
      description: 'An earlier simulated observation on this street. It is not a retrieved archive.',
      aiAssessment: undefined,
      photos: undefined,
    })
  }
  return memory
}
