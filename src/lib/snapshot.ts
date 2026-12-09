import { CATEGORIES } from '@/data/categories'
import { startOfMonth } from '@/lib/time'
import type { Issue, IssueCategory } from '@/types/issue'

export interface CategoryTally {
  category: IssueCategory
  count: number
}

export interface AreaSnapshot {
  title: string
  eyebrow: string
  insight: string
  tempo: string
  total: number
  active: number
  resolvedThisMonth: number
  confirmations: number
  top: CategoryTally[]
  pending: boolean
}

function tallyCategories(issues: readonly Issue[]): CategoryTally[] {
  const counts = new Map<IssueCategory, number>()
  for (const issue of issues) {
    counts.set(issue.category, (counts.get(issue.category) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
}

function dominantBorough(issues: readonly Issue[]): { name: string; share: number } | null {
  if (issues.length === 0) return null
  const counts = new Map<string, number>()
  for (const issue of issues) {
    counts.set(issue.borough, (counts.get(issue.borough) ?? 0) + 1)
  }
  let name = ''
  let best = 0
  for (const [borough, count] of counts) {
    if (count > best) {
      name = borough
      best = count
    }
  }
  return { name, share: best / issues.length }
}

function tempoFor(active: number): string {
  if (active <= 4) return 'Quiet'
  if (active <= 16) return 'Steady'
  return 'Lively'
}

function insightFor(
  total: number,
  active: number,
  resolvedThisMonth: number,
  top: CategoryTally[],
): string {
  if (total === 0) {
    return 'Nothing reported in this frame. Zoom out, or search another neighbourhood.'
  }
  if (active === 0) {
    return 'Everything in view has been closed. A quiet stretch of the map.'
  }
  const leading = top[0]
  if (leading && leading.count / Math.max(active, 1) >= 0.34) {
    return `${CATEGORIES[leading.category].label} is the pattern in this view. It is ordinary, visible, and already with the authority.`
  }
  if (resolvedThisMonth > active) {
    return 'More reports were closed this month than are still open. The patch is catching up.'
  }
  return 'Everyday care, reported by people who live here and passed to the authority that looks after the street.'
}

export function buildSnapshot(issues: readonly Issue[] | null, now = Date.now()): AreaSnapshot {
  if (!issues) {
    return {
      title: 'London',
      eyebrow: 'Exploring',
      insight: 'The neighbourhood summary appears as the map settles.',
      tempo: 'Reading',
      total: 0,
      active: 0,
      resolvedThisMonth: 0,
      confirmations: 0,
      top: [],
      pending: true,
    }
  }

  const monthStart = startOfMonth(now)
  const activeIssues = issues.filter((issue) => issue.status !== 'resolved')
  const resolvedThisMonth = issues.filter(
    (issue) => issue.status === 'resolved' && Date.parse(issue.dateReported) >= monthStart,
  ).length
  const top = tallyCategories(activeIssues.length > 0 ? activeIssues : issues).slice(0, 3)
  const dominant = dominantBorough(issues)
  const title =
    dominant && dominant.share >= 0.45
      ? dominant.name
      : dominant && dominant.share >= 0.28
        ? `${dominant.name} and nearby`
        : issues.length === 0
          ? 'Open map'
          : 'Greater London'

  return {
    title,
    eyebrow: 'Exploring',
    insight: insightFor(issues.length, activeIssues.length, resolvedThisMonth, top),
    tempo: tempoFor(activeIssues.length),
    total: issues.length,
    active: activeIssues.length,
    resolvedThisMonth,
    confirmations: issues.reduce((sum, issue) => sum + issue.residentsConfirming, 0),
    top,
    pending: false,
  }
}
