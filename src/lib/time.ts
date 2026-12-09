const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function startOfMonth(now: number): number {
  const date = new Date(now)
  return new Date(date.getFullYear(), date.getMonth(), 1).getTime()
}

export function formatReported(iso: string, now = Date.now()): string {
  const delta = Math.max(0, now - Date.parse(iso))
  const minutes = Math.round(delta / MINUTE)
  if (minutes < 2) return 'Reported just now'
  if (minutes < 60) {
    return `Reported ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
  }
  const hours = Math.round(delta / HOUR)
  if (hours < 24) return `Reported ${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  const days = Math.round(delta / DAY)
  if (days < 14) return `Reported ${days} ${days === 1 ? 'day' : 'days'} ago`
  const weeks = Math.round(days / 7)
  if (weeks < 8) return `Reported ${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`
  return `Reported ${new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  })}`
}
