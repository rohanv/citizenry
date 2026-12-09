import { CATEGORIES } from '@/data/categories'
import { councilCategoryNotes } from '@/data/councilGuidance'
import { windowById } from '@/lib/place/window'
import type { IssueCategory } from '@/types/issue'
import type { PlaceCategoryFact, PlaceCue, PlaceQuestionId, PlaceUnderstanding, StreetObservation } from '@/types/place'

/**
 * The place expert's question graph.
 *
 * Each node knows its text, the map intent it cues, the category it sets the
 * path following, the deeper questions under it, and how to compose an answer
 * from the simulated place understanding. Nothing here calls a model, and no
 * answer presents a council, police or planning line as a real publication.
 */

interface Ctx {
  u: PlaceUnderstanding
  /** The category this path is following, if any. */
  focus: IssueCategory | null
}

/** A place question intent, or a category the path is following. */
export type QuestionIntent = PlaceQuestionId | 'category'

interface QuestionNode {
  id: string
  intent: QuestionIntent
  /** Pick the category this question is about. Defaults to the path's focus. */
  focus?: (ctx: Ctx) => IssueCategory | null
  /** True when the question needs a focus category to make sense. */
  needsFocus?: boolean
  available?: (ctx: Ctx) => boolean
  label: (ctx: Ctx) => string
  crumb: (ctx: Ctx) => string
  answer: (ctx: Ctx) => string
  children?: readonly string[]
}

export interface QuestionOffer {
  /** Node id plus focus. Stable across renders. */
  key: string
  id: string
  focus: IssueCategory | null
  intent: QuestionIntent
  label: string
  crumb: string
}

export interface QuestionStep extends QuestionOffer {
  answer: string
}

export interface QuestionLists {
  deeper: readonly QuestionOffer[]
  related: readonly QuestionOffer[]
  explore: readonly QuestionOffer[]
}

/* ------------------------------------------------------------------ */
/* Wording helpers                                                     */
/* ------------------------------------------------------------------ */

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const num = (n: number) => (n >= 0 && n <= 10 ? WORDS[n]! : String(n))
const count = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`
const cap = (text: string) => (text ? text[0]!.toUpperCase() + text.slice(1) : text)
const list = (items: readonly string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

const NOUN: Record<IssueCategory, string> = {
  fly_tipping: 'fly-tipping',
  potholes: 'potholes',
  broken_street_lights: 'broken street lights',
  graffiti: 'graffiti',
  damaged_pavements: 'damaged pavements',
  overgrown_vegetation: 'overgrowth',
  abandoned_vehicles: 'abandoned vehicles',
  flooding_drainage: 'drainage trouble',
  broken_street_furniture: 'broken street furniture',
  noise_antisocial: 'noise and antisocial behaviour',
}
const PLURAL = new Set<IssueCategory>(['potholes', 'broken_street_lights', 'damaged_pavements', 'abandoned_vehicles'])
const noun = (c: IssueCategory) => NOUN[c]
const isAre = (c: IssueCategory) => (PLURAL.has(c) ? 'are' : 'is')

const REPORT: Record<IssueCategory, string> = {
  fly_tipping: 'fly-tipping',
  potholes: 'pothole',
  broken_street_lights: 'street light',
  graffiti: 'graffiti',
  damaged_pavements: 'pavement',
  overgrown_vegetation: 'overgrowth',
  abandoned_vehicles: 'abandoned vehicle',
  flooding_drainage: 'drainage',
  broken_street_furniture: 'street furniture',
  noise_antisocial: 'noise',
}

/** "within 1 working day" or "in 5 to 10 working days". */
const span = ([lo, hi]: readonly [number, number]) =>
  lo === hi ? `within ${count(lo, 'working day')}` : `in ${lo} to ${hi} working days`

/** Drop the window opening from a sentence that follows one already using it. */
function tail(u: PlaceUnderstanding, sentence: string): string {
  const prefix = `${u.windowOpening}, `
  return sentence.startsWith(prefix) ? cap(sentence.slice(prefix.length)) : sentence
}

function during(u: PlaceUnderstanding): string {
  if (u.windowId === 'today') return 'today'
  if (u.windowId === 'all') return 'across everything recorded'
  return `in ${windowById(u.windowId).phrase}`
}

const fact = (u: PlaceUnderstanding, c: IssueCategory | null): PlaceCategoryFact | null =>
  c ? (u.profile.categories.find((item) => item.category === c) ?? null) : null
const top = (u: PlaceUnderstanding, rank = 0): IssueCategory | null => u.profile.categories[rank]?.category ?? null
const name = (ctx: Ctx) => ctx.u.place.name
const isStreet = (u: PlaceUnderstanding) => u.place.kind === 'street' && Boolean(u.street)
/** "on South Norwood Hill" for a street, "in Camden" for an area. */
const at = (ctx: Ctx) => `${isStreet(ctx.u) ? 'on' : 'in'} ${name(ctx)}`
const focusOf = (ctx: Ctx) => ctx.focus ?? top(ctx.u) ?? ctx.u.street?.selected.category ?? 'fly_tipping'
const neighbour = (ctx: Ctx) => ctx.u.profile.neighbour
const borough = (ctx: Ctx) => ctx.u.place.borough

function byRecent(u: PlaceUnderstanding): IssueCategory | null {
  const ranked = [...u.profile.categories].filter((item) => item.recent > 0).sort((a, b) => b.recent - a.recent || b.open - a.open)
  return ranked[0]?.category ?? null
}

function byEmerging(u: PlaceUnderstanding): IssueCategory | null {
  const ranked = [...u.profile.categories]
    .filter((item) => item.recent > 0)
    .sort((a, b) => b.recent - b.earlier - (a.recent - a.earlier) || b.recent - a.recent)
  return ranked[0]?.category ?? top(u)
}

function byHigh(u: PlaceUnderstanding): IssueCategory | null {
  const ranked = [...u.profile.categories].filter((item) => item.high > 0).sort((a, b) => b.high - a.high || b.open - a.open)
  return ranked[0]?.category ?? top(u)
}

function byClosed(u: PlaceUnderstanding): IssueCategory | null {
  const ranked = [...u.profile.categories].filter((item) => item.closed > 0).sort((a, b) => b.closed - a.closed)
  return ranked[0]?.category ?? null
}

/** A short count-led reading of one category in the place. */
function categoryReading(ctx: Ctx, c: IssueCategory): string {
  const f = fact(ctx.u, c)
  const label = noun(c)
  if (!f) return `${ctx.u.windowOpening}, nothing about ${label} is recorded ${at(ctx)} in this simulated set.`
  if (f.open === 0) {
    return `${ctx.u.windowOpening}, ${count(f.total, 'observation')} of ${label} ${f.total === 1 ? 'was' : 'were'} recorded ${at(ctx)}, and ${f.total === 1 ? 'it has' : 'all have'} been closed.`
  }
  const share = ctx.u.profile.open > 0 ? Math.round((f.open / ctx.u.profile.open) * 100) : 0
  const lead =
    f.open === ctx.u.profile.open
      ? ' That is everything open here.'
      : share >= 30
        ? ` That is ${share >= 60 ? 'most' : share >= 45 ? 'about half' : 'about a third'} of what is open here.`
        : ''
  const high = f.high > 0 ? ` ${cap(num(f.high))} ${f.high === 1 ? 'is' : 'are'} marked high.` : ''
  const street = f.streets[0] && !isStreet(ctx.u) ? ` ${f.streets[0].street} comes up most.` : ''
  return `${ctx.u.windowOpening}, ${name(ctx)} has ${count(f.open, 'open observation')} of ${label}.${lead}${high}${street}`
}

/* ------------------------------------------------------------------ */
/* The graph                                                           */
/* ------------------------------------------------------------------ */

const CATEGORY_CHILDREN = ['cat.where', 'cat.trend', 'cat.council', 'cat.help'] as const

const NODES: readonly QuestionNode[] = [
  /* ---- Overview ---- */
  {
    id: 'about',
    intent: 'about',
    label: (ctx) => `Tell me about ${name(ctx)}`,
    crumb: () => 'Overview',
    answer: (ctx) => {
      const [a, b] = ctx.u.profile.categories
      const mix = a
        ? ` The most common open issue is ${noun(a.category)}${b ? `, followed by ${noun(b.category)}` : ''}.`
        : ''
      return `${ctx.u.summary}${mix} ${ctx.u.confidenceWhy}`
    },
    children: ['about.mix', 'about.streets', 'about.residents', 'about.confidence'],
  },
  {
    id: 'about.mix',
    intent: 'about',
    focus: (ctx) => top(ctx.u),
    available: (ctx) => ctx.u.profile.categories.length > 0,
    label: (ctx) => `What kind of issues define ${name(ctx)}?`,
    crumb: () => 'Issue mix',
    answer: (ctx) => {
      const ranked = ctx.u.profile.categories.filter((item) => item.open > 0).slice(0, 3)
      if (ranked.length === 0) return `${ctx.u.windowOpening}, nothing in ${name(ctx)} is still open in this simulated set.`
      const parts = ranked.map((item) => `${noun(item.category)} (${num(item.open)})`)
      return `Of ${count(ctx.u.profile.open, 'open observation')} ${during(ctx.u)}, the biggest groups are ${list(parts)}. Together they shape most of the reading for ${name(ctx)}. Counts come from the seeded set, not a survey.`
    },
    children: ['cat.where', 'cat.trend', 'challenges.second', 'cat.council'],
  },
  {
    id: 'about.streets',
    intent: 'about',
    available: (ctx) => ctx.u.profile.streets.length > 0,
    label: (ctx) => `Which streets come up most in ${name(ctx)}?`,
    crumb: () => 'Streets',
    answer: (ctx) => {
      const streets = ctx.u.profile.streets.slice(0, 3).map((item) => `${item.street} (${count(item.count, 'observation')}, mostly ${noun(item.category)})`)
      return `${ctx.u.windowOpening}, the streets that come up most are ${list(streets)}. A street can come up often simply because more people walk it and report.`
    },
    children: ['about.street1', 'about.street2', 'cat.where'],
  },
  ...[0, 1].map<QuestionNode>((rank) => ({
    id: `about.street${rank + 1}`,
    intent: 'category',
    focus: (ctx) => ctx.u.profile.streets[rank]?.category ?? null,
    available: (ctx) => Boolean(ctx.u.profile.streets[rank]),
    label: (ctx) => `What is happening on ${ctx.u.profile.streets[rank]?.street ?? 'this street'}?`,
    crumb: (ctx) => ctx.u.profile.streets[rank]?.street ?? 'Street',
    answer: (ctx) => {
      const entry = ctx.u.profile.streets[rank]
      if (!entry) return `No single street stands out ${during(ctx.u)}.`
      const f = fact(ctx.u, entry.category)
      const status = f && f.open > 0 && f.statuses.reported > 0
        ? ` Across ${name(ctx)}, ${count(f.statuses.reported, 'report')} of ${noun(entry.category)} ${f.statuses.reported === 1 ? 'is' : 'are'} still only reported, with no simulated acknowledgement yet.`
        : ''
      return `${entry.street} has ${count(entry.count, 'observation')} ${during(ctx.u)}, mostly ${noun(entry.category)}.${status} The seeded set records what was noticed, not why it happens there.`
    },
    children: ['cat.trend', 'cat.council', 'cat.help'],
  })),
  {
    id: 'about.residents',
    intent: 'about',
    label: (ctx) => `How involved are residents ${at(ctx)}?`,
    crumb: () => 'Residents',
    answer: (ctx) => {
      const p = ctx.u.profile
      if (p.open === 0) return `${ctx.u.windowOpening}, there is nothing open for residents to back ${at(ctx)}.`
      const reading = ctx.u.dimensions.find((item) => item.name === 'Community participation')?.reading ?? 'Steady'
      return `${ctx.u.windowOpening}, open observations here carry ${num(p.confirmations)} simulated resident confirmations, and ${count(p.backed, 'observation')} ${p.backed === 1 ? 'is' : 'are'} backed by twelve or more people. Community participation reads ${reading.toLowerCase()}.`
    },
    children: ['help.confirm', 'evidence.backed', 'help'],
  },
  {
    id: 'about.confidence',
    intent: 'evidence',
    label: (ctx) => `How sure can we be about ${name(ctx)}?`,
    crumb: () => 'Confidence',
    answer: (ctx) => `Confidence is ${ctx.u.confidence.toLowerCase()}. ${ctx.u.confidenceWhy} ${ctx.u.evidence.uncertainty}`,
    children: ['evidence.fill', 'evidence.sources', 'evidence.observed'],
  },

  /* ---- Change ---- */
  {
    id: 'changed',
    intent: 'changed',
    label: (ctx) => `What has changed ${during(ctx.u)}?`,
    crumb: () => 'What changed',
    answer: (ctx) => `${ctx.u.trend} ${ctx.u.directionWhy} ${tail(ctx.u, ctx.u.emergingIssues)}`,
    children: ['changed.new', 'changed.pace', 'changed.emerging', 'improving.closed'],
  },
  {
    id: 'changed.new',
    intent: 'changed',
    focus: (ctx) => byRecent(ctx.u),
    label: (ctx) => `What is newest in ${name(ctx)}?`,
    crumb: () => 'Newest',
    answer: (ctx) => {
      const c = byRecent(ctx.u)
      const p = ctx.u.profile
      if (!c) return `Nothing has opened in the later part of the window. ${ctx.u.recentObservations}`
      return `In the later part of the window, ${count(p.recentOpen, 'observation')} opened and ${p.recentOpen === 1 ? 'is' : 'are'} still open. ${cap(noun(c))} leads what is new, with ${num(fact(ctx.u, c)?.recent ?? 0)} of them.`
    },
    children: ['cat.where', 'cat.trend', 'cat.council'],
  },
  {
    id: 'changed.pace',
    intent: 'changed',
    label: () => 'Is the pace picking up or slowing?',
    crumb: () => 'Pace',
    answer: (ctx) => {
      const p = ctx.u.profile
      const verdict = p.recent > p.earlier ? 'picking up' : p.recent < p.earlier ? 'slowing' : 'holding steady'
      return `Splitting the window into its earlier two thirds and its latest third, ${num(p.earlier)} observations came earlier and ${num(p.recent)} came later. Allowing for the shorter span, the pace looks ${verdict}. It is a simple split of seeded dates, not a forecast.`
    },
    children: ['improving.direction', 'changed.emerging'],
  },
  {
    id: 'changed.emerging',
    intent: 'challenges',
    focus: (ctx) => byEmerging(ctx.u),
    label: () => 'Is a new pattern emerging?',
    crumb: () => 'Emerging',
    answer: (ctx) => {
      const c = byEmerging(ctx.u)
      const f = fact(ctx.u, c)
      const extra = c && f ? ` ${cap(noun(c))} had ${num(f.recent)} in the latest part against ${num(f.earlier)} before.` : ''
      return `${ctx.u.emergingIssues}${extra} One repeat is a hint, not a trend.`
    },
    children: ['cat.where', 'cat.trend', 'cat.council'],
  },

  /* ---- Direction ---- */
  {
    id: 'improving',
    intent: 'improving',
    label: (ctx) => `Is ${name(ctx)} improving?`,
    crumb: () => 'Improving?',
    answer: (ctx) => `Direction of travel: ${ctx.u.direction}. ${ctx.u.directionWhy} The outlook is ${ctx.u.health}. ${ctx.u.healthWhy}`,
    children: ['improving.direction', 'improving.closed', 'improving.risk', 'improving.watch'],
  },
  {
    id: 'improving.direction',
    intent: 'improving',
    label: () => 'What is driving the direction of travel?',
    crumb: () => 'Drivers',
    answer: (ctx) => {
      const p = ctx.u.profile
      return `Two things set it: ${count(p.recentOpen, 'observation')} opened recently and ${p.recentOpen === 1 ? 'is' : 'are'} still open, while ${num(p.closed)} in the window ${p.closed === 1 ? 'has' : 'have'} been closed. ${ctx.u.directionWhy}`
    },
    children: ['changed.pace', 'improving.risk'],
  },
  {
    id: 'improving.closed',
    intent: 'improving',
    label: (ctx) => `What has been put right ${during(ctx.u)}?`,
    crumb: () => 'Put right',
    answer: (ctx) => {
      const p = ctx.u.profile
      if (p.closed === 0) return `${ctx.u.windowOpening}, nothing ${at(ctx)} has been closed in this simulated set.`
      const where = p.closedStreets.length && !isStreet(ctx.u) ? `, including on ${list(p.closedStreets)}` : ''
      return `${ctx.u.windowOpening}, ${count(p.closed, 'observation')} ${p.closed === 1 ? 'was' : 'were'} closed${where}. Closed means marked resolved in the seeded data, not verified on the street.`
    },
    children: ['improving.eased', 'improving.watch'],
  },
  {
    id: 'improving.eased',
    intent: 'improving',
    focus: (ctx) => byClosed(ctx.u),
    needsFocus: true,
    label: () => 'Which issue has eased the most?',
    crumb: (ctx) => CATEGORIES[focusOf(ctx)].label,
    answer: (ctx) => {
      const f = fact(ctx.u, ctx.focus)
      if (!f || !ctx.focus) return 'Nothing has been closed often enough to call it easing.'
      return `${cap(noun(ctx.focus))} has the most closures, with ${num(f.closed)} closed and ${num(f.open)} still open. ${f.open > f.closed ? 'More is open than closed, so it is not settled yet.' : 'Closures are keeping pace for now.'}`
    },
    children: ['cat.trend', 'cat.council'],
  },
  {
    id: 'improving.risk',
    intent: 'challenges',
    focus: (ctx) => byHigh(ctx.u),
    label: (ctx) => `What could tip ${name(ctx)} the wrong way?`,
    crumb: () => 'Risks',
    answer: (ctx) => {
      const c = byHigh(ctx.u)
      const f = fact(ctx.u, c)
      if (!c || !f) return `Nothing open ${at(ctx)} stands out as a risk ${during(ctx.u)}.`
      const old = f.oldestOpenDays !== null ? ` The oldest open one has been waiting about ${f.oldestOpenDays} days.` : ''
      return `${cap(noun(c))} ${isAre(c)} the thing to watch: ${num(f.open)} open, ${num(f.high)} marked high.${old} If new reports keep arriving faster than closures, the direction would turn.`
    },
    children: ['cat.where', 'cat.council', 'challenges.urgent'],
  },
  {
    id: 'improving.watch',
    intent: 'changed',
    focus: (ctx) => byEmerging(ctx.u),
    label: () => 'What should I keep an eye on next?',
    crumb: () => 'Watch next',
    answer: (ctx) => {
      const c = byEmerging(ctx.u)
      return c
        ? `Watch ${noun(c)}. It is the category gaining most in the latest part of the window. ${tail(ctx.u, ctx.u.emergingIssues)}`
        : `Nothing is gaining ground ${during(ctx.u)}. ${ctx.u.emergingIssues}`
    },
    children: ['cat.trend', 'help.confirm'],
  },

  /* ---- Challenges ---- */
  {
    id: 'challenges',
    intent: 'challenges',
    label: (ctx) => `What are the biggest challenges in ${name(ctx)}?`,
    crumb: () => 'Challenges',
    answer: (ctx) => {
      const strained = ctx.u.dimensions.filter((item) => item.reading === 'Strained' || item.reading === 'Uneven')
      const lead = top(ctx.u)
      const head = strained.length
        ? `${ctx.u.windowOpening}, the readings that ask for care are ${list(strained.map((item) => item.name.toLowerCase()))}.`
        : `${ctx.u.windowOpening}, nothing in the dimension readings is marked strained.`
      return `${head}${lead ? ` The largest open group is ${noun(lead)}.` : ''} ${tail(ctx.u, ctx.u.emergingIssues)}`
    },
    children: ['challenges.worst', 'challenges.urgent', 'challenges.second', 'challenges.strain'],
  },
  {
    id: 'challenges.worst',
    intent: 'category',
    focus: (ctx) => top(ctx.u),
    needsFocus: true,
    label: (ctx) => `Which issue is worst in ${name(ctx)}?`,
    crumb: (ctx) => CATEGORIES[focusOf(ctx)].label,
    answer: (ctx) => `${cap(noun(focusOf(ctx)))} ${isAre(focusOf(ctx))} the largest open group. ${categoryReading(ctx, focusOf(ctx))}`,
    children: CATEGORY_CHILDREN,
  },
  {
    id: 'challenges.second',
    intent: 'category',
    focus: (ctx) => (top(ctx.u) === ctx.focus || !ctx.focus ? top(ctx.u, 1) : top(ctx.u)),
    needsFocus: true,
    label: (ctx) => `What about ${noun(focusOf(ctx))}?`,
    crumb: (ctx) => CATEGORIES[focusOf(ctx)].label,
    answer: (ctx) => categoryReading(ctx, focusOf(ctx)),
    children: CATEGORY_CHILDREN,
  },
  {
    id: 'challenges.urgent',
    intent: 'challenges',
    focus: (ctx) => (ctx.u.profile.high > 0 ? byHigh(ctx.u) : null),
    label: () => 'What needs attention most urgently?',
    crumb: () => 'Urgent',
    answer: (ctx) => {
      const p = ctx.u.profile
      const c = byHigh(ctx.u)
      if (p.high === 0 || !c) return `${ctx.u.windowOpening}, nothing open ${at(ctx)} is marked high. That is a seeded severity, not an inspection.`
      const f = fact(ctx.u, c)
      const spot = f?.streets[0] && !isStreet(ctx.u) ? `, with ${f.streets[0].street} the clearest spot` : ''
      return `${cap(count(p.high, 'open observation'))} ${p.high === 1 ? 'is' : 'are'} marked high, ${p.high === 1 ? 'and it is' : 'most of them'} ${noun(c)}${spot}. Severity is part of the simulated record, not an inspection.`
    },
    children: ['cat.where', 'cat.council', 'cat.time'],
  },
  {
    id: 'challenges.strain',
    intent: 'challenges',
    label: () => 'Which parts of daily life are under strain?',
    crumb: () => 'Under strain',
    answer: (ctx) => {
      const rows = ctx.u.dimensions.filter((item) => item.reading !== 'Quiet' && item.reading !== 'Steady' && item.reading !== 'Supported')
      if (rows.length === 0) return `${ctx.u.windowOpening}, every dimension for ${name(ctx)} reads steady or quiet.`
      return rows.map((item) => `${item.name} reads ${item.reading.toLowerCase()}: ${item.note.charAt(0).toLowerCase()}${item.note.slice(1)}`).join(' ')
    },
    children: ['around', 'dark'],
  },

  /* ---- Category deep dives (follow the path's focus) ---- */
  {
    id: 'cat.where',
    intent: 'category',
    needsFocus: true,
    available: (ctx) => Boolean(fact(ctx.u, ctx.focus)),
    label: (ctx) => `Where ${isAre(focusOf(ctx))} ${noun(focusOf(ctx))} concentrated?`,
    crumb: () => 'Where',
    answer: (ctx) => {
      const c = focusOf(ctx)
      const f = fact(ctx.u, c)
      if (!f || f.streets.length === 0) return `No street stands out for ${noun(c)} ${during(ctx.u)}.`
      const streets = f.streets.map((item) => `${item.street} (${num(item.count)})`)
      return `${cap(noun(c))} in ${name(ctx)} gathers on ${list(streets)}. The pulsing points on the map are the clearest of them. Simulated locations.`
    },
    children: ['cat.street', 'cat.neighbour', 'cat.council'],
  },
  {
    id: 'cat.street',
    intent: 'category',
    needsFocus: true,
    available: (ctx) => Boolean(fact(ctx.u, ctx.focus)?.streets[0]),
    label: (ctx) => `Why does ${fact(ctx.u, ctx.focus)?.streets[0]?.street ?? 'one street'} keep coming up?`,
    crumb: (ctx) => fact(ctx.u, ctx.focus)?.streets[0]?.street ?? 'Street',
    answer: (ctx) => {
      const c = focusOf(ctx)
      const f = fact(ctx.u, c)
      const s = f?.streets[0]
      if (!f || !s) return 'No street repeats clearly enough to say.'
      return `${s.street} carries ${count(s.count, 'observation')} of ${noun(c)}. The seeded set records where things were noticed, not why. Busy frontages, tucked-away corners and how often people pass all shape what gets reported. Of what is open for ${noun(c)}, ${num(f.backed)} ${f.backed === 1 ? 'is' : 'are'} strongly backed by residents.`
    },
    children: ['cat.council', 'cat.help'],
  },
  {
    id: 'cat.neighbour',
    intent: 'compare',
    needsFocus: true,
    available: (ctx) => Boolean(neighbour(ctx)),
    label: (ctx) => `${cap(isAre(focusOf(ctx)))} ${noun(focusOf(ctx))} a problem in ${neighbour(ctx)?.name ?? 'the next area'} too?`,
    crumb: (ctx) => neighbour(ctx)?.name ?? 'Next door',
    answer: (ctx) => {
      const c = focusOf(ctx)
      const n = neighbour(ctx)
      if (!n) return 'This frame does not name a neighbouring place clearly enough to compare.'
      const rank = n.categories.indexOf(c)
      const where =
        rank === 0
          ? `it is the largest open group there too`
          : rank > 0
            ? `it ranks ${['', 'second', 'third', 'fourth', 'fifth'][rank] ?? 'lower'} among what is open there`
            : 'nothing of it is recorded there'
      return `In ${n.name}, ${where}${n.lead && rank !== 0 ? `, where ${noun(n.lead)} leads instead` : ''}. Both readings use the same window and the same simulated set, but this is not a measured comparison.`
    },
    children: ['compare', 'cat.council'],
  },
  {
    id: 'cat.trend',
    intent: 'category',
    needsFocus: true,
    available: (ctx) => Boolean(fact(ctx.u, ctx.focus)),
    label: (ctx) => `${cap(isAre(focusOf(ctx)))} ${noun(focusOf(ctx))} getting worse?`,
    crumb: () => 'Trend',
    answer: (ctx) => {
      const c = focusOf(ctx)
      const f = fact(ctx.u, c)
      if (!f) return `Nothing about ${noun(c)} is recorded ${during(ctx.u)}.`
      const verdict =
        f.recent > f.earlier / 2 && f.recent >= 2
          ? 'arriving faster lately'
          : f.closed >= f.open && f.closed > 0
            ? 'easing, with closures keeping pace'
            : 'holding roughly steady'
      return `${cap(noun(c))} looks ${verdict}. ${cap(num(f.recent))} came in the latest third of the window against ${num(f.earlier)} before, and ${num(f.closed)} ${f.closed === 1 ? 'has' : 'have'} been closed.`
    },
    children: ['cat.where', 'cat.council', 'cat.time'],
  },
  {
    id: 'cat.council',
    intent: 'category',
    needsFocus: true,
    label: (ctx) => `What is the council doing about ${noun(focusOf(ctx))}?`,
    crumb: () => 'Council',
    answer: (ctx) => {
      const c = focusOf(ctx)
      const f = fact(ctx.u, c)
      const notes = councilCategoryNotes(c)
      const owner = `${borough(ctx) ? `${borough(ctx)}'s` : 'The local'} ${notes.service} service is the usual home for ${noun(c)}.`
      if (!f || f.open === 0) return `Illustrative only. No council publication is connected. ${owner} Nothing about it is open here ${during(ctx.u)}.`
      const s = f.statuses
      const parts = [
        [s.acknowledged, 'acknowledged'],
        [s.inProgress, 'in progress'],
        [s.scheduled, 'scheduled'],
        [s.reported, 'still at the reported stage'],
      ] as const
      const shown = parts.filter(([n]) => n > 0)
      const states =
        f.open === 1
          ? `The one open report in this simulated set is ${shown[0]?.[1] ?? 'reported'}.`
          : `Of the ${num(f.open)} open reports in this simulated set, ${list(shown.map(([n, text], index) => `${num(n)} ${index === 0 ? (n === 1 ? 'is ' : 'are ') : ''}${text}`))}.`
      return `Illustrative only. No council publication is connected. ${owner} ${states}`
    },
    children: ['cat.time', 'cat.help', 'cat.escalate'],
  },
  {
    id: 'cat.time',
    intent: 'category',
    needsFocus: true,
    label: () => 'How long does a fix usually take?',
    crumb: () => 'Timescales',
    answer: (ctx) => {
      const c = focusOf(ctx)
      const notes = councilCategoryNotes(c)
      const f = fact(ctx.u, c)
      const old = f?.oldestOpenDays != null && f.open > 0 ? ` In the simulated set, the oldest open one here has waited about ${f.oldestOpenDays} days.` : ''
      return `As an illustrative London norm, not a published target${borough(ctx) ? ` for ${borough(ctx)}` : ''}, urgent ${noun(c)} ${isAre(c) === 'are' ? 'are' : 'is'} typically dealt with ${span(notes.sla.high)}, and lower-priority cases ${span(notes.sla.low)}.${old}`
    },
    children: ['cat.escalate', 'cat.help'],
  },
  {
    id: 'cat.escalate',
    intent: 'category',
    needsFocus: true,
    label: () => 'What if nothing happens?',
    crumb: () => 'No progress',
    answer: (ctx) => {
      const notes = councilCategoryNotes(focusOf(ctx))
      return `If a report stalls, the usual route is to ask the ${notes.service} team for an update quoting the reference, add a fresh photo, and if it still sits, raise it with a local ward councillor. Citizenry does not contact the council for you, and this is general guidance, not council advice.`
    },
    children: ['cat.help'],
  },
  {
    id: 'cat.help',
    intent: 'category',
    needsFocus: true,
    label: (ctx) => `How can residents help with ${noun(focusOf(ctx))}?`,
    crumb: () => 'How to help',
    answer: (ctx) => {
      const c = focusOf(ctx)
      const notes = councilCategoryNotes(c)
      return `Confirm the ones you can still see, add a photo when it is safe, and report new ones to the council's ${notes.service} service. Useful details are ${list(notes.evidence.slice(0, 2))}. One rule: ${notes.safety}.`
    },
    children: ['cat.report', 'help.confirm'],
  },
  {
    id: 'cat.report',
    intent: 'category',
    needsFocus: true,
    label: (ctx) => `What makes a good ${REPORT[focusOf(ctx)]} report?`,
    crumb: () => 'Good report',
    answer: (ctx) => {
      const notes = councilCategoryNotes(focusOf(ctx))
      return `A good report gives ${list(notes.evidence)}. Note the nearest door number or landmark so a crew can find it. And ${notes.safety}.`
    },
  },

  /* ---- Getting around ---- */
  {
    id: 'around',
    intent: 'challenges',
    label: (ctx) => `How easy is it to get around ${name(ctx)}?`,
    crumb: () => 'Getting around',
    answer: (ctx) => {
      const pick = (n: string) => ctx.u.dimensions.find((item) => item.name === n)?.reading.toLowerCase() ?? 'quiet'
      const parts = (['damaged_pavements', 'potholes', 'flooding_drainage', 'abandoned_vehicles'] as const)
        .map((c) => ({ c, n: fact(ctx.u, c)?.open ?? 0 }))
        .filter((item) => item.n > 0)
        .map((item) => `${noun(item.c)} (${num(item.n)})`)
      return `Accessibility reads ${pick('Accessibility')} and transport reads ${pick('Transport')}. ${parts.length ? `What is open on the ground: ${list(parts)}.` : `Nothing about footways, roads or drainage is open ${during(ctx.u)}.`}`
    },
    children: ['around.pavements', 'around.roads', 'around.drainage', 'around.vehicles'],
  },
  ...(
    [
      ['around.pavements', 'damaged_pavements', 'Are the pavements easy to walk on?', 'Pavements'],
      ['around.roads', 'potholes', 'What state are the roads in?', 'Roads'],
      ['around.drainage', 'flooding_drainage', 'Does water collect when it rains?', 'Drainage'],
      ['around.vehicles', 'abandoned_vehicles', 'Are abandoned vehicles a problem?', 'Vehicles'],
    ] as const
  ).map<QuestionNode>(([id, c, text, crumb]) => ({
    id,
    intent: 'category',
    focus: () => c,
    label: () => text,
    crumb: () => crumb,
    answer: (ctx) => categoryReading(ctx, c),
    children: ['cat.where', 'cat.council', 'cat.help'],
  })),

  /* ---- After dark ---- */
  {
    id: 'dark',
    intent: 'challenges',
    label: (ctx) => `How does ${name(ctx)} feel after dark?`,
    crumb: () => 'After dark',
    answer: (ctx) => {
      const lights = fact(ctx.u, 'broken_street_lights')?.open ?? 0
      const noise = fact(ctx.u, 'noise_antisocial')?.open ?? 0
      return `I can only speak to what is reported: ${count(lights, 'street light')} out and ${count(noise, 'noise report')} still open ${during(ctx.u)}. No police data is connected, so this says nothing about crime.`
    },
    children: ['dark.lights', 'dark.noise', 'dark.safer'],
  },
  {
    id: 'dark.lights',
    intent: 'category',
    focus: () => 'broken_street_lights',
    label: () => 'Which streets have lights out?',
    crumb: () => 'Street lights',
    answer: (ctx) => {
      const f = fact(ctx.u, 'broken_street_lights')
      if (!f || f.open === 0) return `No street lights are reported out ${at(ctx)} ${during(ctx.u)}.`
      if (isStreet(ctx.u)) return `${cap(count(f.open, 'light'))} ${f.open === 1 ? 'is' : 'are'} reported out ${at(ctx)}. Simulated reports.`
      return `${cap(count(f.open, 'light'))} ${f.open === 1 ? 'is' : 'are'} reported out, on ${list(f.streets.map((item) => item.street))}. Simulated reports.`
    },
    children: ['cat.council', 'cat.time', 'cat.help'],
  },
  {
    id: 'dark.noise',
    intent: 'category',
    focus: () => 'noise_antisocial',
    label: () => 'Is noise a recurring problem?',
    crumb: () => 'Noise',
    answer: (ctx) => categoryReading(ctx, 'noise_antisocial'),
    children: ['cat.where', 'cat.council', 'cat.help'],
  },
  {
    id: 'dark.safer',
    intent: 'category',
    focus: () => 'broken_street_lights',
    label: () => 'What would help streets feel safer?',
    crumb: () => 'Feeling safer',
    answer: () =>
      'The most practical step in this map is getting dark lights reported and confirmed, because a lit street changes how a walk feels. If you ever feel unsafe, call 999. The map is not a safety rating.',
    children: ['cat.help', 'cat.report'],
  },

  /* ---- Comparison ---- */
  {
    id: 'compare',
    intent: 'compare',
    label: (ctx) => (neighbour(ctx) ? `How does ${name(ctx)} compare with ${neighbour(ctx)!.name}?` : `What sits around ${name(ctx)}?`),
    crumb: (ctx) => (neighbour(ctx) ? `vs ${neighbour(ctx)!.name}` : 'Nearby'),
    answer: (ctx) => {
      const n = neighbour(ctx)
      if (!n) return 'This frame does not name a neighbouring place clearly enough to compare.'
      return `${ctx.u.windowOpening}, ${name(ctx)} has ${count(ctx.u.profile.open, 'open observation')} and ${n.name} has ${num(n.open)}. ${n.lead ? `${n.name} is led by ${noun(n.lead)}.` : ''} It is the same window and simulated set for both, not a measured comparison.`
    },
    children: ['compare.busier', 'compare.different', 'compare.shared', 'compare.borough'],
  },
  {
    id: 'compare.busier',
    intent: 'compare',
    available: (ctx) => Boolean(neighbour(ctx)),
    label: () => 'Which of the two is busier?',
    crumb: () => 'Busier',
    answer: (ctx) => {
      const n = neighbour(ctx)!
      const p = ctx.u.profile
      const busier = p.open === n.open ? 'They carry about the same load.' : `${p.open > n.open ? name(ctx) : n.name} carries more.`
      return `${busier} ${name(ctx)}: ${num(p.open)} open, ${num(p.high)} marked high. ${n.name}: ${num(n.open)} open, ${num(n.high)} marked high. Busier can mean more reporting, not worse streets.`
    },
    children: ['compare.different', 'compare.shared'],
  },
  {
    id: 'compare.different',
    intent: 'compare',
    focus: (ctx) => neighbour(ctx)?.lead ?? null,
    available: (ctx) => Boolean(neighbour(ctx)?.lead),
    label: (ctx) => `What stands out in ${neighbour(ctx)?.name ?? 'the next area'}?`,
    crumb: (ctx) => neighbour(ctx)?.name ?? 'Next door',
    answer: (ctx) => {
      const n = neighbour(ctx)!
      const lead = n.lead!
      const here = fact(ctx.u, lead)?.open ?? 0
      return `${cap(noun(lead))} leads in ${n.name}. In ${name(ctx)} there ${here === 1 ? 'is' : 'are'} ${num(here)} open of the same kind. Simulated set, same window.`
    },
    children: ['cat.where', 'compare.shared'],
  },
  {
    id: 'compare.shared',
    intent: 'compare',
    available: (ctx) => Boolean(neighbour(ctx)),
    label: (ctx) => `What do ${name(ctx)} and ${neighbour(ctx)?.name ?? 'its neighbour'} share?`,
    crumb: () => 'In common',
    answer: (ctx) => {
      const n = neighbour(ctx)!
      const mine = new Set(ctx.u.profile.categories.filter((item) => item.open > 0).map((item) => item.category))
      const shared = n.categories.filter((c) => mine.has(c)).slice(0, 3)
      return shared.length
        ? `Both have open ${list(shared.map(noun))} ${during(ctx.u)}. Shared issues across a boundary often share a cause, but the seeded set cannot show that.`
        : `They have no open issue type in common ${during(ctx.u)}.`
    },
    children: ['compare.borough'],
  },
  {
    id: 'compare.borough',
    intent: 'compare',
    available: (ctx) => Boolean(ctx.u.profile.borough),
    label: (ctx) => `How does ${name(ctx)} sit within ${ctx.u.profile.borough?.name ?? 'the borough'}?`,
    crumb: (ctx) => ctx.u.profile.borough?.name ?? 'Borough',
    answer: (ctx) => {
      const b = ctx.u.profile.borough!
      return `${ctx.u.windowOpening}, ${b.name} has ${count(b.open, 'open observation')} across ${count(b.places, 'named place')} in this set, and ${name(ctx)} holds ${num(ctx.u.profile.open)} of them. Simulated counts.`
    },
  },

  /* ---- Evidence ---- */
  {
    id: 'evidence',
    intent: 'evidence',
    label: () => 'What evidence supports your reading?',
    crumb: () => 'Evidence',
    answer: (ctx) => `Interpretation. ${ctx.u.evidence.interpretation} Uncertainty. ${ctx.u.evidence.uncertainty}`,
    children: ['evidence.observed', 'evidence.uncertain', 'evidence.sources', 'evidence.backed'],
  },
  {
    id: 'evidence.observed',
    intent: 'evidence',
    label: () => 'What was actually observed?',
    crumb: () => 'Observed',
    answer: (ctx) => {
      const facts = ctx.u.evidence.observed.slice(0, 3)
      if (facts.length === 0) return `Nothing was recorded ${during(ctx.u)}.`
      return facts.map((item) => `${item.text} ${item.source}, ${item.when}. ${item.sourceNote}`).join(' ')
    },
    children: ['evidence.sources', 'evidence.uncertain'],
  },
  {
    id: 'evidence.uncertain',
    intent: 'evidence',
    label: () => 'What are you unsure about?',
    crumb: () => 'Uncertain',
    answer: (ctx) => `${ctx.u.evidence.uncertainty} Confidence is ${ctx.u.confidence.toLowerCase()}.`,
    children: ['evidence.fill'],
  },
  {
    id: 'evidence.fill',
    intent: 'evidence',
    label: () => 'What would make this reading clearer?',
    crumb: () => 'Clearer',
    answer: (ctx) =>
      `More confirmations from residents, photos on older reports, and ${ctx.u.confidence === 'Limited' ? 'a longer time window, since this one is thin' : 'real council and sensor feeds, which are not connected here'}. Until then, treat the reading as a starting point.`,
    children: ['help.confirm'],
  },
  {
    id: 'evidence.sources',
    intent: 'evidence',
    label: () => 'Where does this data come from?',
    crumb: () => 'Sources',
    answer: () =>
      'Everything here is simulated: seeded London observations made for this prototype. No council, police, sensor or planning feed is connected, and any line labelled that way is illustrative, not a publication.',
  },
  {
    id: 'evidence.backed',
    intent: 'evidence',
    label: () => 'How many residents back these reports?',
    crumb: () => 'Backing',
    answer: (ctx) => {
      const p = ctx.u.profile
      return `${ctx.u.windowOpening}, open reports here carry ${num(p.confirmations)} simulated confirmations in total. ${cap(count(p.backed, 'report'))} ${p.backed === 1 ? 'has' : 'have'} twelve or more, which is where the reading is firmest.`
    },
    children: ['help.confirm'],
  },

  /* ---- Help ---- */
  {
    id: 'help',
    intent: 'about',
    focus: (ctx) => top(ctx.u),
    label: (ctx) => `How can I help improve ${name(ctx)}?`,
    crumb: () => 'Helping',
    answer: (ctx) => {
      const c = top(ctx.u)
      return `Start with what is already there: confirm open reports you can still see, and add photos. ${c ? `${cap(noun(c))} is the biggest open group, so that is where an extra confirmation counts most.` : ''} Citizenry does not take reports itself; the council does.`
    },
    children: ['help.confirm', 'cat.report', 'cat.council', 'cat.help'],
  },
  {
    id: 'help.confirm',
    intent: 'evidence',
    label: () => 'Which reports are worth confirming?',
    crumb: () => 'Confirming',
    answer: (ctx) => {
      const thin = ctx.u.profile.categories.filter((item) => item.open > item.backed).slice(0, 2)
      if (thin.length === 0) return `${ctx.u.profile.open === 0 ? `Nothing ${at(ctx)} is open to confirm` : `Everything open ${at(ctx)} is already well backed`} ${during(ctx.u)}.`
      const where = (item: PlaceCategoryFact) => (item.streets[0] && !isStreet(ctx.u) ? `, around ${item.streets[0].street}` : '')
      return `The thinnest are ${list(thin.map((item) => `${noun(item.category)} (${num(item.open - item.backed)} with little backing${where(item)})`))}. A confirmation tells the council it is still there.`
    },
  },
]


/* ------------------------------------------------------------------ */
/* Street level                                                        */
/* ------------------------------------------------------------------ */

const STATUS: Record<StreetObservation['status'], string> = {
  reported: 'still at the reported stage',
  acknowledged: 'acknowledged',
  in_progress: 'in progress',
  scheduled: 'scheduled',
  resolved: 'closed',
}
const ago = (days: number) =>
  days <= 0 ? 'today' : days === 1 ? 'a day ago' : days < 50 ? `${days} days ago` : days < 400 ? `about ${Math.round(days / 30)} months ago` : `about ${Math.round(days / 365)} ${Math.round(days / 365) === 1 ? 'year' : 'years'} ago`
const metres = (m: number) => (m < 1000 ? `about ${Math.max(10, Math.round(m / 10) * 10)} metres` : `about ${(m / 1000).toFixed(1)} km`)
const howMany = (n: number) => (n === 0 ? 'none' : num(n))
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']
const ordinal = (n: number) => ORDINAL[n] ?? `${n}th`
const reportKind = (c: IssueCategory) => `${/^[aeiou]/.test(REPORT[c]) ? 'an' : 'a'} ${REPORT[c]} report`
const st = (ctx: Ctx) => ctx.u.street!
const confirmed = (n: number) =>
  n === 0 ? 'No resident has confirmed it yet.' : `${cap(count(n, 'resident'))} ${n === 1 ? 'has' : 'have'} confirmed it.`

/** Honest pointer to what sits around a quiet street. */
function aroundHint(ctx: Ctx): string {
  const s = st(ctx)
  if (s.nearby.total > 0) {
    return `Within ${metres(s.radius)} of this report there ${s.nearby.total === 1 ? 'is' : 'are'} ${count(s.nearby.total, 'other observation')}${s.nearby.lead ? `, mostly ${noun(s.nearby.lead)}` : ''}.`
  }
  const c = s.comparisons[0]
  if (c) return `The nearest other street in the set is ${c.street}, ${metres(c.distance)} away, with ${count(c.open, 'open observation')}.`
  return ''
}

function openStatuses(u: PlaceUnderstanding) {
  const sum = { reported: 0, acknowledged: 0, inProgress: 0, scheduled: 0 }
  for (const item of u.profile.categories) {
    sum.reported += item.statuses.reported
    sum.acknowledged += item.statuses.acknowledged
    sum.inProgress += item.statuses.inProgress
    sum.scheduled += item.statuses.scheduled
  }
  return sum
}

const ST_CAT_CHILDREN = ['cat.trend', 'st.cat.nearby', 'cat.council', 'cat.help'] as const
const streetOnly = (ctx: Ctx) => isStreet(ctx.u)
const stFocus = (ctx: Ctx) => top(ctx.u) ?? st(ctx).selected.category

const STREET_NODES: readonly QuestionNode[] = [
  {
    id: 'st.happening',
    intent: 'about',
    available: streetOnly,
    label: (ctx) => `What's happening on ${name(ctx)}?`,
    crumb: () => 'On this street',
    answer: (ctx) => {
      const s = st(ctx)
      const p = ctx.u.profile
      if (p.total === 0) {
        const outside = s.selectedOutsideWindow ? ` The ${s.origin === 'search' ? 'nearest report' : 'report you opened'} is from ${ago(s.selected.days)}, outside this window.` : ''
        return `${ctx.u.windowOpening}, nothing tagged to ${name(ctx)} is recorded.${outside} ${aroundHint(ctx)} A longer time window shows more of this street's history.`
      }
      const [a, b] = p.categories.filter((item) => item.open > 0)
      const mix = a ? ` Most of what is open is ${noun(a.category)}${b ? `, then ${noun(b.category)}` : ''}.` : ''
      const thin = s.thin ? ` That is very little to go on, so treat it as a first look. ${aroundHint(ctx)}` : ''
      return `${ctx.u.summary}${mix}${thin}`
    },
    children: ['st.this', 'st.newest', 'about.residents', 'about.confidence'],
  },
  {
    id: 'st.this',
    intent: 'category',
    focus: (ctx) => st(ctx).selected.category,
    available: streetOnly,
    label: (ctx) => (st(ctx).origin === 'search' ? `What's the nearest report to ${ctx.u.place.address ?? name(ctx)}?` : 'Tell me about the report I opened'),
    crumb: (ctx) => (st(ctx).origin === 'search' ? 'Nearest report' : 'This report'),
    answer: (ctx) => {
      const s = st(ctx)
      const o = s.selected
      const high = o.severity === 'high' ? ' It is marked high severity in the simulated record.' : ''
      const outside = s.selectedOutsideWindow ? ' It sits outside the chosen window, so it is not counted in the street reading.' : ''
      const where = s.origin === 'search' && s.selectedDistance !== null ? `The nearest seeded report, ${metres(s.selectedDistance)} away, is ` : ''
      const lead = where ? `${where}"${o.title}": ${reportKind(o.category)}` : `"${o.title}" is ${reportKind(o.category)}`
      return `${lead} from ${ago(o.days)}, and it is ${STATUS[o.status]}. ${confirmed(o.confirmations)}${high}${outside}`
    },
    children: ST_CAT_CHILDREN,
  },
  {
    id: 'st.newest',
    intent: 'changed',
    focus: (ctx) => st(ctx).newest?.category ?? null,
    available: (ctx) => streetOnly(ctx) && Boolean(st(ctx).newest),
    label: (ctx) => `What was reported most recently on ${name(ctx)}?`,
    crumb: () => 'Newest',
    answer: (ctx) => {
      const o = st(ctx).newest!
      return `The newest is "${o.title}", from ${ago(o.days)}. It is ${STATUS[o.status]}. ${tail(ctx.u, ctx.u.recentObservations)}`
    },
    children: ['changed.pace', 'improving.watch', 'cat.council'],
  },
  {
    id: 'st.issues',
    intent: 'challenges',
    focus: (ctx) => top(ctx.u),
    available: streetOnly,
    label: (ctx) => `What are the main issues on ${name(ctx)}?`,
    crumb: () => 'Main issues',
    answer: (ctx) => {
      const p = ctx.u.profile
      const ranked = p.categories.filter((item) => item.open > 0).slice(0, 3)
      if (ranked.length === 0) {
        return p.total > 0
          ? `${ctx.u.windowOpening}, everything recorded on ${name(ctx)} has been closed. ${aroundHint(ctx)}`
          : `${ctx.u.windowOpening}, nothing is open on ${name(ctx)} in this simulated set. ${aroundHint(ctx)}`
      }
      const parts = ranked.map((item) => `${noun(item.category)} (${num(item.open)})`)
      const thin = st(ctx).thin ? ' With so few reports, that is a snapshot rather than a pattern.' : ''
      return `${ctx.u.windowOpening}, what is still open on ${name(ctx)} is ${list(parts)}.${thin}`
    },
    children: ['st.cat.lead', 'st.cat.second', 'challenges.urgent', 'st.cat.nearby'],
  },
  {
    id: 'st.cat.lead',
    intent: 'category',
    focus: (ctx) => top(ctx.u),
    needsFocus: true,
    available: streetOnly,
    label: (ctx) => `Tell me more about the ${noun(focusOf(ctx))} here`,
    crumb: (ctx) => CATEGORIES[focusOf(ctx)].label,
    answer: (ctx) => categoryReading(ctx, focusOf(ctx)),
    children: ST_CAT_CHILDREN,
  },
  {
    id: 'st.cat.second',
    intent: 'category',
    focus: (ctx) => (top(ctx.u) === ctx.focus || !ctx.focus ? top(ctx.u, 1) : top(ctx.u)),
    needsFocus: true,
    available: (ctx) => streetOnly(ctx) && Boolean(fact(ctx.u, ctx.focus)),
    label: (ctx) => `What about the ${noun(focusOf(ctx))} here?`,
    crumb: (ctx) => CATEGORIES[focusOf(ctx)].label,
    answer: (ctx) => categoryReading(ctx, focusOf(ctx)),
    children: ST_CAT_CHILDREN,
  },
  {
    id: 'st.cat.nearby',
    intent: 'compare',
    needsFocus: true,
    available: (ctx) => streetOnly(ctx) && (st(ctx).comparisons.length > 0 || st(ctx).nearby.total > 0),
    label: (ctx) => `${cap(isAre(focusOf(ctx)))} ${noun(focusOf(ctx))} showing up on nearby streets too?`,
    crumb: () => 'Nearby streets',
    answer: (ctx) => {
      const c = focusOf(ctx)
      const s = st(ctx)
      const here = s.nearby.categories[c] ?? 0
      const radius = `Within ${metres(s.radius)} of this report, ${here > 0 ? `${count(here, 'other open observation')} ${here === 1 ? 'is' : 'are'} ${noun(c)}` : `nothing else open is ${noun(c)}`}.`
      const matches = s.comparisons.filter((item) => (item.categories[c] ?? 0) > 0)
      const streets = s.comparisons.length === 0
        ? ''
        : matches.length > 0
          ? ` Of the nearest streets in the set, ${list(matches.map((item) => `${item.street} (${num(item.categories[c] ?? 0)})`))} ${matches.length === 1 ? 'has' : 'have'} it open too.`
          : ` None of the nearest streets in the set, ${list(s.comparisons.map((item) => item.street))}, has it open.`
      return `${radius}${streets} Same window, simulated set.`
    },
    children: ['st.compare.nearest', 'cat.council'],
  },
  {
    id: 'st.direction',
    intent: 'improving',
    available: streetOnly,
    label: (ctx) => `Is ${name(ctx)} getting better or worse?`,
    crumb: () => 'Better or worse?',
    answer: (ctx) => {
      if (ctx.u.profile.total === 0) return `${ctx.u.windowOpening}, there is nothing on ${name(ctx)} to judge a direction by. ${aroundHint(ctx)}`
      const thin = st(ctx).thin ? ' With this few reports, one new one could swing it.' : ''
      return `Direction of travel: ${ctx.u.direction}. ${ctx.u.directionWhy} ${ctx.u.trend}${thin}`
    },
    children: ['improving.direction', 'improving.closed', 'changed.pace', 'improving.watch'],
  },
  {
    id: 'st.oldest',
    intent: 'category',
    focus: (ctx) => st(ctx).oldestOpen?.category ?? st(ctx).selected.category,
    available: streetOnly,
    label: () => "What's the oldest open issue here?",
    crumb: () => 'Oldest open',
    answer: (ctx) => {
      const o = st(ctx).oldestOpen
      if (!o) return `${ctx.u.windowOpening}, nothing on ${name(ctx)} is still open. ${tail(ctx.u, ctx.u.recentImprovements)}`
      const notes = councilCategoryNotes(o.category)
      const working = Math.round((o.days * 5) / 7)
      const norm = working > notes.sla.low[1]
        ? 'That is longer than the illustrative norm for this kind of issue'
        : 'That is within the illustrative norm for this kind of issue'
      return `The oldest still open is "${o.title}", from ${ago(o.days)}, and it is ${STATUS[o.status]}. ${confirmed(o.confirmations)} ${norm}, which is not a published target.`
    },
    children: ['st.oldest.why', 'cat.time', 'cat.escalate', 'help.confirm'],
  },
  {
    id: 'st.oldest.why',
    intent: 'category',
    needsFocus: true,
    available: (ctx) => streetOnly(ctx) && Boolean(st(ctx).oldestOpen),
    label: () => 'Why might it still be open?',
    crumb: () => 'Why still open',
    answer: (ctx) => {
      const o = st(ctx).oldestOpen!
      const stage = o.status === 'reported' ? ', with no simulated acknowledgement yet' : ''
      return `The seeded record does not say why. Its simulated status is ${STATUS[o.status]}${stage}. In general, repairs get batched, some issues belong to another owner such as a utility, and thin reports are harder to act on. That is general context, not what happened here.`
    },
    children: ['cat.escalate', 'help.confirm'],
  },
  {
    id: 'st.compare',
    intent: 'compare',
    available: streetOnly,
    label: (ctx) => `How does ${name(ctx)} compare with nearby streets?`,
    crumb: () => 'vs nearby',
    answer: (ctx) => {
      const s = st(ctx)
      const mine = `${ctx.u.windowOpening}, ${name(ctx)} has ${count(ctx.u.profile.open, 'open observation')}.`
      if (s.comparisons.length === 0) return `${mine} No other street nearby is tagged in this simulated set, so there is nothing fair to compare with.`
      const only = s.comparisons[0]!
      if (only.distance > 3000) return `${mine} The closest other street with reports in this simulated set is ${only.street}, ${metres(only.distance)} away, with ${howMany(only.open)} open. That is too far to call a neighbouring street.`
      const others = list(s.comparisons.map((item) => `${item.street}, ${metres(item.distance)} away, has ${howMany(item.open)}`))
      return `${mine} ${cap(others)}. Same window, same simulated set, not a measured comparison.`
    },
    children: ['st.compare.nearest', 'st.compare.area', 'st.compare.borough', 'st.nearby'],
  },
  {
    id: 'st.compare.nearest',
    intent: 'compare',
    available: (ctx) => streetOnly(ctx) && Boolean(st(ctx).comparisons[0]),
    label: (ctx) => `What's happening on ${st(ctx).comparisons[0]?.street ?? 'the next street'}?`,
    crumb: (ctx) => st(ctx).comparisons[0]?.street ?? 'Next street',
    answer: (ctx) => {
      const c = st(ctx).comparisons[0]!
      const high = c.high > 0 ? `, ${num(c.high)} marked high` : ''
      const lead = c.lead ? `, mostly ${noun(c.lead)}` : ''
      return `${c.street} is ${metres(c.distance)} from this report. ${ctx.u.windowOpening}, it has ${count(c.total, 'observation')}, ${howMany(c.open)} still open${high}${lead}. Simulated set, same window.`
    },
    children: ['st.compare.area', 'st.compare.borough'],
  },
  {
    id: 'st.compare.area',
    intent: 'compare',
    available: (ctx) => streetOnly(ctx) && Boolean(st(ctx).neighbourhoodFacts),
    label: (ctx) => `How does ${name(ctx)} sit within ${st(ctx).neighbourhoodFacts?.name ?? 'the neighbourhood'}?`,
    crumb: (ctx) => st(ctx).neighbourhoodFacts?.name ?? 'Neighbourhood',
    answer: (ctx) => {
      const n = st(ctx).neighbourhoodFacts!
      return `${ctx.u.windowOpening}, ${n.name} has ${count(n.open, 'open observation')} across ${count(n.streets, 'tagged street')} in this set. ${name(ctx)} has ${howMany(ctx.u.profile.open)} open. Simulated counts, not a survey.`
    },
    children: ['st.compare.borough'],
  },
  {
    id: 'st.compare.borough',
    intent: 'compare',
    available: streetOnly,
    label: (ctx) => `Is ${name(ctx)} busier than most of ${st(ctx).borough}?`,
    crumb: (ctx) => st(ctx).borough,
    answer: (ctx) => {
      const b = st(ctx).boroughFacts
      const place =
        b.ranked <= 1
          ? `${name(ctx)} is the only street in ${b.name} with anything recorded in this window`
          : b.rank === 1
            ? `${name(ctx)} has as many open reports as any of the ${num(b.ranked)} tagged streets in ${b.name}`
            : `${name(ctx)} ranks ${ordinal(b.rank)} of ${num(b.ranked)} tagged streets in ${b.name} for open reports`
      return `${ctx.u.windowOpening}, ${place}. ${b.name} has ${count(b.open, 'open observation')} in all. Busier can mean more people walk it and report, not a worse street.`
    },
  },
  {
    id: 'st.nearby',
    intent: 'about',
    available: streetOnly,
    label: () => "What's right around this spot?",
    crumb: () => 'Right here',
    answer: (ctx) => {
      const n = st(ctx).nearby
      if (n.total === 0) return `Within ${metres(st(ctx).radius)} of the report you opened, nothing else is recorded ${during(ctx.u)}. Simulated locations.`
      return `Within ${metres(st(ctx).radius)} of the report you opened, ${count(n.total, 'other observation')} ${n.total === 1 ? 'is' : 'are'} recorded, ${num(n.open)} open${n.lead ? `, mostly ${noun(n.lead)}` : ''}, tagged to ${list(n.streets)}. Simulated locations.`
    },
    children: ['st.compare.nearest'],
  },
  {
    id: 'st.council',
    intent: 'category',
    focus: stFocus,
    needsFocus: true,
    available: streetOnly,
    label: (ctx) => `What is the council doing on ${name(ctx)}?`,
    crumb: () => 'Council',
    answer: (ctx) => {
      const open = ctx.u.profile.open
      const owner = `${cap(noun(focusOf(ctx)))} would sit with ${st(ctx).borough}'s ${councilCategoryNotes(focusOf(ctx)).service} service.`
      if (open === 0) return `Illustrative only. No council publication is connected. Nothing on ${name(ctx)} is open ${during(ctx.u)}. ${owner}`
      const s = openStatuses(ctx.u)
      const parts = (
        [
          [s.acknowledged, 'acknowledged'],
          [s.inProgress, 'in progress'],
          [s.scheduled, 'scheduled'],
          [s.reported, 'still at the reported stage'],
        ] as const
      ).filter(([n]) => n > 0)
      const states =
        open === 1
          ? `The one open report on ${name(ctx)} in this simulated set is ${parts[0]?.[1] ?? 'reported'}.`
          : `Of ${count(open, 'open report')} on ${name(ctx)} in this simulated set, ${list(parts.map(([n, text], index) => `${num(n)} ${index === 0 ? (n === 1 ? 'is ' : 'are ') : ''}${text}`))}.`
      return `Illustrative only. No council publication is connected. ${states} ${owner}`
    },
    children: ['cat.council', 'cat.time', 'cat.escalate'],
  },
  {
    id: 'st.walk',
    intent: 'challenges',
    available: streetOnly,
    label: (ctx) => `Is ${name(ctx)} safe to walk or cycle?`,
    crumb: () => 'Walk or cycle',
    answer: (ctx) => {
      const g = st(ctx).ground
      const parts = (['damaged_pavements', 'potholes', 'flooding_drainage', 'broken_street_lights', 'abandoned_vehicles', 'overgrown_vegetation'] as const)
        .filter((c) => (g[c] ?? 0) > 0)
        .map((c) => `${noun(c)} (${num(g[c] ?? 0)})`)
      const ground = parts.length
        ? `What is open on the ground: ${list(parts)}.`
        : `Nothing about pavements, roads, drainage, lights or vehicles is open ${during(ctx.u)}.`
      return `I can only speak to what is reported here, not to traffic or crime. ${ground} No police or collision data is connected, so this is not a safety rating.`
    },
    children: ['around.pavements', 'around.roads', 'st.walk.cycle', 'around.drainage'],
  },
  {
    id: 'st.walk.cycle',
    intent: 'category',
    focus: () => 'potholes',
    available: streetOnly,
    label: () => 'What about cycling here?',
    crumb: () => 'Cycling',
    answer: (ctx) => {
      const g = st(ctx).ground
      const parts = (['potholes', 'flooding_drainage', 'abandoned_vehicles', 'overgrown_vegetation'] as const)
        .filter((c) => (g[c] ?? 0) > 0)
        .map((c) => `${noun(c)} (${num(g[c] ?? 0)})`)
      return parts.length
        ? `For cycling, the reports that matter most here are ${list(parts)}. Surface problems are easier to avoid in daylight. No collision data is connected.`
        : `Nothing that usually troubles cyclists, such as potholes, standing water or vehicles left in the road, is open ${at(ctx)} ${during(ctx.u)}. No collision data is connected.`
    },
    children: ['around.roads', 'cat.council'],
  },
  {
    id: 'st.dark',
    intent: 'challenges',
    available: streetOnly,
    label: (ctx) => `What is ${name(ctx)} like after dark?`,
    crumb: () => 'After dark',
    answer: (ctx) => {
      const lights = fact(ctx.u, 'broken_street_lights')?.open ?? 0
      const noise = fact(ctx.u, 'noise_antisocial')?.open ?? 0
      return `I can only speak to what is reported ${at(ctx)}: ${count(lights, 'street light')} out and ${count(noise, 'noise report')} still open ${during(ctx.u)}. No police data is connected, so this says nothing about crime.`
    },
    children: ['dark.lights', 'dark.noise', 'dark.safer'],
  },
  {
    id: 'st.help',
    intent: 'about',
    focus: stFocus,
    available: streetOnly,
    label: () => 'How can residents here help?',
    crumb: () => 'Helping',
    answer: (ctx) => {
      const c = top(ctx.u)
      const lead = c ? ` ${cap(noun(c))} ${isAre(c)} the biggest open group ${at(ctx)}, so that is where a confirmation counts most.` : ''
      const thin = st(ctx).thin ? ' With so little recorded here, a careful new report adds real signal.' : ''
      return `Start with the report you opened: if you can still see it, confirm it and add a photo.${lead}${thin} Citizenry does not take reports itself; the council does.`
    },
    children: ['help.confirm', 'cat.report', 'cat.help'],
  },
  {
    id: 'st.evidence',
    intent: 'evidence',
    available: streetOnly,
    label: () => 'What is this street reading based on?',
    crumb: () => 'Evidence',
    answer: (ctx) => {
      const facts = ctx.u.evidence.observed.slice(0, 2).map((item) => `${item.text} ${item.source}, ${item.when}. ${item.sourceNote}`).join(' ')
      return `Observed. ${facts || `Nothing on ${name(ctx)} was recorded ${during(ctx.u)}.`} Interpretation. ${ctx.u.evidence.interpretation} Uncertainty. ${ctx.u.confidenceWhy}`
    },
    children: ['evidence.observed', 'evidence.uncertain', 'evidence.sources', 'st.evidence.thin'],
  },
  {
    id: 'st.evidence.thin',
    intent: 'evidence',
    available: (ctx) => streetOnly(ctx) && st(ctx).thin,
    label: (ctx) => `Why is so little recorded on ${name(ctx)}?`,
    crumb: () => 'Little recorded',
    answer: (ctx) => {
      const all = st(ctx).allTime
      return `This prototype seeds a few hundred simulated observations across London, so most streets carry only a handful. Across everything recorded, ${count(all, 'observation')} ${all === 1 ? 'is' : 'are'} tagged to ${name(ctx)}. Quiet in the set does not mean quiet on the street. ${aroundHint(ctx)}`
    },
    children: ['evidence.fill'],
  },
]

/** Area questions that have a street-shaped equivalent. */
const STREET_SWAP: Record<string, string> = {
  about: 'st.happening',
  'cat.where': 'st.cat.nearby',
  'cat.street': 'st.cat.nearby',
  'cat.neighbour': 'st.cat.nearby',
  'challenges.second': 'st.cat.second',
  compare: 'st.compare',
  'compare.borough': 'st.compare.borough',
  around: 'st.walk',
  dark: 'st.dark',
  help: 'st.help',
  evidence: 'st.evidence',
}

const BY_ID = new Map([...NODES, ...STREET_NODES].map((node) => [node.id, node]))
const ROOTS = ['about', 'changed', 'improving', 'challenges', 'around', 'dark', 'compare', 'evidence', 'help'] as const
const STREET_ROOTS = [
  'st.happening',
  'st.issues',
  'st.direction',
  'st.oldest',
  'st.compare',
  'st.council',
  'st.walk',
  'st.dark',
  'st.help',
  'st.evidence',
] as const

/* ------------------------------------------------------------------ */
/* Offers and lists                                                    */
/* ------------------------------------------------------------------ */

function offerFor(u: PlaceUnderstanding, id: string, prevFocus: IssueCategory | null): QuestionOffer | null {
  const node = BY_ID.get(id)
  if (!node) return null
  if (id.startsWith('st.') && !isStreet(u)) return null
  const base: Ctx = { u, focus: prevFocus }
  const focus = node.focus ? node.focus(base) : prevFocus
  const ctx: Ctx = { u, focus }
  if (node.needsFocus && !focus) return null
  if (node.available && !node.available(ctx)) return null
  return {
    key: `${id}|${focus ?? ''}`,
    id,
    focus,
    intent: node.intent,
    label: node.label(ctx),
    crumb: node.crumb(ctx),
  }
}

/** Compose the answer for an offered question. */
export function askQuestion(u: PlaceUnderstanding, offer: QuestionOffer): QuestionStep {
  const node = BY_ID.get(offer.id)
  const answer = node ? node.answer({ u, focus: offer.focus }) : u.summary
  return { ...offer, answer: answer.replace(/\s+/g, ' ').trim() }
}

export function rootQuestions(u: PlaceUnderstanding): QuestionOffer[] {
  const ids: readonly string[] = isStreet(u) ? STREET_ROOTS : ROOTS
  return ids.map((id) => offerFor(u, id, null)).filter((item): item is QuestionOffer => Boolean(item))
}

function childrenOf(u: PlaceUnderstanding, step: QuestionStep): QuestionOffer[] {
  const node = BY_ID.get(step.id)
  const street = isStreet(u)
  const ids = (node?.children ?? []).map((id) => (street ? (STREET_SWAP[id] ?? id) : id))
  return [...new Set(ids)]
    .map((id) => offerFor(u, id, step.focus))
    .filter((item): item is QuestionOffer => Boolean(item))
}

/**
 * What to offer after a path of questions.
 * Deeper questions first, then siblings, then fresh topics, so the list
 * always fills the panel without repeating anything already on the path.
 */
export function nextQuestions(u: PlaceUnderstanding, path: readonly QuestionStep[], target = 9): QuestionLists {
  const last = path[path.length - 1]
  if (!last) return { deeper: [], related: [], explore: rootQuestions(u) }
  const seen = new Set(path.map((step) => step.key))
  const fresh = (item: QuestionOffer) => {
    if (seen.has(item.key)) return false
    seen.add(item.key)
    return true
  }
  const deeper = childrenOf(u, last).filter(fresh).slice(0, 5)
  const parent = path[path.length - 2]
  const siblings = parent ? childrenOf(u, parent) : []
  const related = siblings.filter(fresh).slice(0, deeper.length === 0 ? 4 : 3)
  const roots = rootQuestions(u)
  const start = Math.max(0, roots.findIndex((item) => item.id === path[0]!.id)) + path.length
  const rotated = [...roots.slice(start % roots.length), ...roots.slice(0, start % roots.length)]
  const room = Math.min(4, Math.max(2, target - deeper.length - related.length))
  const explore = rotated.filter(fresh).slice(0, room)
  return { deeper, related, explore }
}

/** Text and intent for the map choreography. Category paths cue the category itself. */
export function cueForStep(step: QuestionStep, u?: PlaceUnderstanding): PlaceCue {
  const s = u && isStreet(u) ? u.street : null
  const ids =
    !s
      ? undefined
      : step.id === 'st.this'
        ? [s.selected.id]
        : step.id === 'st.oldest' || step.id === 'st.oldest.why'
          ? s.oldestOpen
            ? [s.oldestOpen.id]
            : undefined
          : step.id === 'st.newest'
            ? s.newest
              ? [s.newest.id]
              : undefined
            : step.id === 'st.nearby'
              ? [...s.nearby.ids]
              : undefined
  const base: PlaceCue =
    step.intent === 'category' && step.focus
      ? { text: CATEGORIES[step.focus].label, questionId: 'challenges' }
      : { text: step.intent, questionId: step.intent === 'category' ? 'challenges' : step.intent }
  return ids && ids.length > 0 ? { ...base, ids } : base
}
