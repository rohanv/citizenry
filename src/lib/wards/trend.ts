import { CATEGORIES } from '@/data/categories'
import type { IssueCategory } from '@/types/issue'
import type { TimeWindowId } from '@/types/place'
import type { Ward } from '@/lib/wards/data'

/**
 * Wards lab: simulated issue trends. Every ward gets a deterministic daily series
 * (seeded from its code, index 0 = today) long enough to compare 12 months with the
 * 12 before. A period’s trend compares the sum of its last N days with the N days
 * before, so every number shown (counts, %, sparkline, categories) comes from the
 * same series and adds up.
 *
 * Steady: within ±5%, or a change of at most one issue between two non-zero counts
 * (so 1 → 2 over a week isn’t “+100%”). Appearing from nothing (0 → N) is New/rising;
 * disappearing to nothing (N → 0) is falling — the one-issue guard does not apply there.
 * All time has no earlier equivalent, so it compares the last 12 months with the 12 before.
 */

export type TrendState = 'rising' | 'falling' | 'steady'
export const STEADY_PCT = 5
const SPAN = 740

export interface TrendInfo {
  state: TrendState
  cur: number
  prev: number
  /** Percent change vs the previous period (null when there was nothing before). */
  pct: number | null
  /** Sparkline buckets: previous period then current, same length each. */
  prevBuckets: number[]
  curBuckets: number[]
  /** The category that rose most (or, when nothing rose, fell most). */
  mover: { cat: IssueCategory; label: string; color: string; delta: number } | null
  /** Top categories in the current period (up to 3), with the previous-period count. */
  cats: { cat: IssueCategory; label: string; color: string; cur: number; prev: number; delta: number }[]
  period: string
  vs: string
  range: { cur: string; prev: string }
  /** Short labels for the current-period buckets, oldest first (same order as curBuckets). */
  curLabels: string[]
  windowId: TimeWindowId
  /**
   * The period's natural shape, one value per natural bucket (oldest first): today in 4-hour
   * blocks, 7d by day, 1m by week, 3m/6m/1y/all by month. cur and prev are the same length
   * and each sums to the period total, so every shape adds up to the headline number.
   */
  story: { grain: 'hour' | 'day' | 'week' | 'month'; labels: string[]; cur: number[]; prev: number[] }
  note?: string
}

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
function rng(seed: number) {
  let a = seed || 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const series = new Map<string, Int32Array>()
/** Daily issue counts, index 0 = today, 1 = yesterday … */
export function dailySeries(w: Ward): Int32Array {
  const hit = series.get(w.code)
  if (hit) return hit
  const r = rng(hash(`${w.code}#daily`))
  const base = Math.max(0.15, w.stats.reports6m / 183)
  // a year-scale drift (from the ward’s simulated trend), a seasonal-ish wave, and a couple of bursts
  const drift = Math.max(-0.55, Math.min(0.55, (w.stats.trend / 100) * 1.6 + (r() - 0.5) * 0.3))
  const amp = 0.12 + r() * 0.25
  const period = 45 + r() * 110
  const phase = r() * Math.PI * 2
  const bursts = Array.from({ length: 3 }, () => ({ at: Math.floor(r() * 400), len: 3 + Math.floor(r() * 18), k: 0.35 + r() * 0.8 }))
  const weekOff = Math.floor(r() * 7)
  const out = new Int32Array(SPAN)
  for (let d = 0; d < SPAN; d++) {
    const trend = Math.max(0.25, 1 - drift * (d / 365))
    const wave = 1 + amp * Math.sin((2 * Math.PI * d) / period + phase)
    const week = 1 + 0.14 * Math.cos((2 * Math.PI * (d + weekOff)) / 7)
    const burst = bursts.reduce((k, b) => (d >= b.at && d < b.at + b.len ? k * (1 + b.k) : k), 1)
    const rate = base * trend * wave * week * burst
    out[d] = Math.floor(rate + r())
  }
  series.set(w.code, out)
  return out
}

const DAYS: Record<TimeWindowId, number> = { today: 1, '7d': 7, '1m': 30, '3m': 91, '6m': 183, '1y': 365, all: 365 }
const PERIOD: Record<TimeWindowId, string> = { today: 'today', '7d': 'past 7 days', '1m': 'past month', '3m': 'past 3 months', '6m': 'past 6 months', '1y': 'past year', all: 'all time' }
const VS: Record<TimeWindowId, string> = { today: 'yesterday', '7d': 'previous 7 days', '1m': 'previous month', '3m': 'previous 3 months', '6m': 'previous 6 months', '1y': 'previous year', all: 'the 12 months before' }

const sum = (a: Int32Array, from: number, to: number) => {
  let n = 0
  for (let i = from; i < to; i++) n += a[i]!
  return n
}
/** Largest-remainder split of `total` by weights, so parts always add back up. */
function apportion(total: number, weights: number[]) {
  const s = weights.reduce((a, b) => a + b, 0) || 1
  const raw = weights.map((w) => (w / s) * total)
  const parts = raw.map(Math.floor)
  let left = total - parts.reduce((a, b) => a + b, 0)
  raw.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => {
    if (left-- > 0) parts[i]! += 1
  })
  return parts
}

const DAY = 86_400_000
const fmtDay = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const fmtTick = (d: Date, span: number) =>
  span === 1
    ? d.toLocaleTimeString('en-GB', { hour: 'numeric' }).toLowerCase()
    : span <= 7
      ? d.toLocaleDateString('en-GB', { weekday: 'short' })
      : span <= 31
        ? fmtDay(d)
        : d.toLocaleDateString('en-GB', { month: 'short' })
const TODAY_HOURS = ['12am', '4am', '8am', '12pm', '4pm', '8pm']
const fmtMonth = (d: Date) => `${d.toLocaleDateString('en-GB', { month: 'short' })} \u2019${String(d.getFullYear()).slice(2)}`
function rangeLabel(fromAgo: number, toAgo: number, now: Date) {
  const a = new Date(now.getTime() - fromAgo * DAY)
  const b = new Date(now.getTime() - toAgo * DAY)
  // a year-long span reads as months (Nov ’25–Nov ’26); shorter spans as days (26 Oct–24 Nov)
  const f = fromAgo - toAgo >= 364 ? fmtMonth : fmtDay
  return fromAgo === toAgo ? f(b) : `${f(a)}\u2013${f(b)}`
}

const memo = new Map<string, TrendInfo>()
export function trendFor(w: Ward, win: TimeWindowId, now = new Date()): TrendInfo {
  const key = `${w.code}|${win}|${now.toDateString()}|v4`
  const hit = memo.get(key)
  if (hit) return hit
  const s = dailySeries(w)
  const n = DAYS[win]
  const cur = sum(s, 0, n)
  const prev = sum(s, n, 2 * n)
  const pct = prev === 0 ? (cur === 0 ? 0 : null) : ((cur - prev) / prev) * 100
  // Small-number guard: over a week or more, a change of one issue is noise. A single day's
  // counts are tiny, so Today only reads steady when the two days match exactly.
  const guard = n === 1 ? 0 : 1
  // 0 → N is new/rising and N → 0 is falling; the ±1 guard is only for two non-zero counts.
  const fromNothing = prev === 0 && cur > 0
  const toNothing = cur === 0 && prev > 0
  const steady = !fromNothing && !toNothing && (Math.abs(cur - prev) <= guard || (pct !== null && Math.abs(pct) <= STEADY_PCT))
  const state: TrendState = steady ? 'steady' : cur > prev ? 'rising' : 'falling'

  // sparkline buckets
  const k = n === 7 ? 7 : 6
  let curBuckets: number[], prevBuckets: number[]
  if (n === 1) {
    // split today and yesterday into 4-hour blocks (deterministic weights, busier by day)
    const r = rng(hash(`${w.code}#hours`))
    const shape = [0.4, 0.7, 1.4, 1.5, 1.3, 0.8].map((v) => v * (0.75 + r() * 0.5))
    curBuckets = apportion(cur, shape)
    prevBuckets = apportion(prev, shape.map((v, i) => v * (0.8 + ((i * 7) % 5) * 0.1)))
  } else {
    const bucket = (from: number) => Array.from({ length: k }, (_, i) => {
      const a = from + Math.floor((i * n) / k)
      const b = from + Math.floor(((i + 1) * n) / k)
      return sum(s, a, b)
    }).reverse() // oldest → newest
    curBuckets = bucket(0)
    prevBuckets = bucket(n)
  }

  // categories: seeded shares per ward, with a per-period drift, apportioned so they add up
  const catKeys = Object.keys(CATEGORIES) as IssueCategory[]
  const r = rng(hash(`${w.code}#cats#${win}`))
  const weights = catKeys.map((c) => (c === w.stats.top ? 3 : 0.4 + r() * 1.2))
  const drift = catKeys.map(() => (r() - 0.45) * 0.9)
  const curC = apportion(cur, weights.map((v, i) => v * (1 + drift[i]!)))
  const prevC = apportion(prev, weights)
  const deltas = catKeys.map((c, i) => ({ c, d: curC[i]! - prevC[i]! }))
  const up = [...deltas].sort((a, b) => b.d - a.d)[0]!
  const down = [...deltas].sort((a, b) => a.d - b.d)[0]!
  const pick = state === 'falling' ? (down.d < 0 ? down : up.d > 0 ? up : null) : up.d > 0 ? up : down.d < 0 ? down : null
  const mover = pick ? { cat: pick.c, label: CATEGORIES[pick.c].label, color: CATEGORIES[pick.c].color, delta: pick.d } : null
  const cats = catKeys
    .map((c, i) => ({ cat: c, label: CATEGORIES[c].label, color: CATEGORIES[c].color, cur: curC[i]!, prev: prevC[i]!, delta: curC[i]! - prevC[i]! }))
    .filter((x) => x.cur > 0 || x.delta !== 0)
    .sort((a, b) => b.cur - a.cur || Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 3)

  const curLabels =
    n === 1
      ? TODAY_HOURS.slice(0, curBuckets.length)
      : curBuckets.map((_, i) => {
          const orig = curBuckets.length - 1 - i
          const a = Math.floor((orig * n) / curBuckets.length)
          const b = Math.floor(((orig + 1) * n) / curBuckets.length)
          const midAgo = (a + Math.max(a, b - 1)) / 2
          return fmtTick(new Date(now.getTime() - midAgo * DAY), n)
        })

  // natural-grain story buckets (see TrendInfo.story)
  const sk = n === 1 ? 6 : n === 7 ? 7 : n === 30 ? 4 : n === 91 ? 3 : n === 183 ? 6 : 12
  const grain: 'hour' | 'day' | 'week' | 'month' = n === 1 ? 'hour' : n === 7 ? 'day' : n === 30 ? 'week' : 'month'
  const span = (i: number) => {
    const orig = sk - 1 - i
    return [Math.floor((orig * n) / sk), Math.floor(((orig + 1) * n) / sk)] as const
  }
  const storyBuckets = (from: number) => Array.from({ length: sk }, (_, i) => { const [a, b] = span(i); return sum(s, from + a, from + b) })
  const story = {
    grain,
    cur: n === 1 ? curBuckets : storyBuckets(0),
    prev: n === 1 ? prevBuckets : storyBuckets(n),
    labels:
      n === 1
        ? TODAY_HOURS.slice(0, sk)
        : Array.from({ length: sk }, (_, i) => {
            const [a, b] = span(i)
            if (grain === 'day') return new Date(now.getTime() - a * DAY).toLocaleDateString('en-GB', { weekday: 'short' })
            if (grain === 'week') return fmtDay(new Date(now.getTime() - (b - 1) * DAY))
            return new Date(now.getTime() - ((a + b - 1) / 2) * DAY).toLocaleDateString('en-GB', { month: 'short' })
          }),
  }

  const info: TrendInfo = {
    story,
    state,
    cur,
    prev,
    pct,
    curBuckets,
    prevBuckets,
    mover,
    cats,
    curLabels,
    windowId: win,
    period: PERIOD[win],
    vs: VS[win],
    range: n === 1 ? { cur: 'Today', prev: 'Yesterday' } : { cur: rangeLabel(n - 1, 0, now), prev: rangeLabel(2 * n - 1, n, now) },
    note: win === 'all' ? 'All time has no earlier period, so this compares the last 12 months with the 12 before.' : undefined,
  }
  memo.set(key, info)
  return info
}


/** “New” when issues appear from nothing; otherwise Rising / Steady / Falling. */
export function trendWord(t: Pick<TrendInfo, 'state' | 'pct' | 'cur'>) {
  if (t.pct === null && t.cur > 0) return 'New'
  return t.state === 'rising' ? 'Rising' : t.state === 'falling' ? 'Falling' : 'Steady'
}

/** Leading sentence parts for the tooltip and the expand panel. */
export function trendLead(t: TrendInfo) {
  const noun = t.cur === 1 ? 'issue' : 'issues'
  if (t.pct === null && t.cur > 0) return { noun, verb: null as string | null, pct: 'new' as const }
  const verb = t.state === 'rising' ? 'up from' : t.state === 'falling' ? 'down from' : 'level with'
  return { noun, verb, pct: fmtPct(t.pct) }
}
export function fmtPct(pct: number | null) {
  if (pct === null) return 'new'
  const v = Math.round(pct)
  if (v === 0) return '0%'
  return `${v > 0 ? '+' : '−'}${Math.abs(v)}%`
}

/** Accessible name for the list-row trend chip. No visual tooltip. */
export function trendAriaLabel(t: TrendInfo) {
  const n = `${t.cur} ${t.cur === 1 ? 'issue' : 'issues'}`
  const d = Math.abs(t.cur - t.prev)
  if (t.pct === null && t.cur > 0) return `${n}, new, none in ${t.vs}`
  if (t.state === 'steady') return d === 0 ? `${n}, steady, same as ${t.vs}` : `${n}, steady, about the same as ${t.vs}`
  if (t.state === 'rising') return `${n}, rising, up ${d} vs ${t.vs}`
  return `${n}, falling, down ${d} vs ${t.vs}`
}

/** Rising: biggest increases first. Falling: biggest decreases first. Ties by size. */
export function sortByTrend(wards: Ward[], trends: Map<string, TrendInfo>, by: 'rising' | 'falling') {
  const score = (t: TrendInfo) => (t.pct === null ? 999 : t.pct)
  return [...wards].sort((a, b) => {
    const ta = trends.get(a.code)!, tb = trends.get(b.code)!
    // state first (a tiny-count "steady" with a big % must not outrank a real rise), then size of change
    const rank = (t: TrendInfo) => (t.state === 'steady' ? 1 : (t.state === 'rising') === (by === 'rising') ? 0 : 2)
    const d = by === 'rising' ? score(tb) - score(ta) : score(ta) - score(tb)
    return rank(ta) - rank(tb) || d || tb.cur - ta.cur
  })
}
