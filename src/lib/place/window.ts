import type { TimeWindow, TimeWindowId } from '@/types/place'

const DAY = 86_400_000

/**
 * The periods a place can be read across.
 * Six months is the default: the live seed sits inside it, so the map Rohan
 * approved stays put until someone asks for a longer or shorter memory.
 */
export const TIME_WINDOWS: readonly TimeWindow[] = [
  { id: 'today', label: 'Today', short: 'Today', days: 1, opening: 'Today', phrase: 'today' },
  { id: '7d', label: '7 days', short: '7d', days: 7, opening: 'Over the past 7 days', phrase: 'the past 7 days' },
  { id: '1m', label: '1 month', short: '1m', days: 30, opening: 'Over the past month', phrase: 'the past month' },
  { id: '3m', label: '3 months', short: '3m', days: 91, opening: 'Over the past 3 months', phrase: 'the past 3 months' },
  { id: '6m', label: '6 months', short: '6m', days: 183, opening: 'Over the past 6 months', phrase: 'the past 6 months' },
  { id: '1y', label: '1 year', short: '1y', days: 365, opening: 'Over the past year', phrase: 'the past year' },
  { id: 'all', label: 'All time', short: 'All', days: 3650, opening: 'Across everything recorded', phrase: 'everything recorded' },
]

export const DEFAULT_WINDOW: TimeWindow = TIME_WINDOWS[4]!

export function windowById(id: TimeWindowId): TimeWindow {
  return TIME_WINDOWS.find((item) => item.id === id) ?? DEFAULT_WINDOW
}

export function withinWindow(iso: string, timeWindow: TimeWindow, now = Date.now()): boolean {
  const then = Date.parse(iso)
  if (!Number.isFinite(then) || then > now) return false
  return now - then <= timeWindow.days * DAY
}

export function ageInDays(iso: string, now = Date.now()): number {
  const then = Date.parse(iso)
  if (!Number.isFinite(then)) return Number.POSITIVE_INFINITY
  return Math.max(0, (now - then) / DAY)
}
