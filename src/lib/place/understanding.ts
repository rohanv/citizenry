import { BOROUGHS } from '@/data/boroughs'
import { issuesInWard, type Ward } from '@/lib/wards/data'
import { CATEGORIES } from '@/data/categories'
import { councilServiceName } from '@/data/councilGuidance'
import { issuesNear } from '@/lib/fitIssues'
import { haversineMeters, issuesInBounds } from '@/lib/geo'
import type { PlaceResult } from '@/lib/geocode'
import { buildCommunity } from '@/lib/place/community'
import { buildEvidence } from '@/lib/place/evidence'
import { ageInDays, DEFAULT_WINDOW, withinWindow } from '@/lib/place/window'
import type {
  PlaceCategoryFact,
  PlaceConfidence,
  PlaceDimension,
  PlaceHealth,
  PlaceProfile,
  PlaceQuestionId,
  PlaceRef,
  PlaceUnderstanding,
  StreetComparison,
  StreetContext,
  StreetObservation,
  TimeWindow,
  TravelDirection,
} from '@/types/place'
import { ISSUE_CATEGORIES } from '@/types/issue'
import type { Issue, IssueCategory } from '@/types/issue'
import type { BBox } from 'geojson'

const DAY = 86_400_000

export interface PlaceAnchor {
  kind: 'point' | 'borough'
  nameHint: string | null
  boroughHint: string | null
  neighbourhoodHint: string | null
  longitude: number
  latitude: number
  boroughWide: boolean
  origin: PlaceRef['origin']
  /** Search only: the street to read at street level, e.g. "London Road". */
  streetHint?: string | null
  /** Search only: the searched label, e.g. "185 London Road". */
  addressHint?: string | null
  /** Search only: unique per search, so searching the same place again starts a fresh path. */
  key?: string
  /** Search only: the point is outside the 33 London authorities. */
  outside?: boolean
}

function tally(issues: readonly Issue[]): { category: IssueCategory; count: number }[] {
  const counts = new Map<IssueCategory, number>()
  for (const issue of issues) counts.set(issue.category, (counts.get(issue.category) ?? 0) + 1)
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
}

function mode(values: readonly string[]): { value: string; count: number; share: number } | null {
  if (values.length === 0) return null
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  let best = ''
  let n = 0
  for (const [value, count] of counts) {
    if (count > n) {
      best = value
      n = count
    }
  }
  return { value: best, count: n, share: n / values.length }
}

function matchBorough(text: string): string | null {
  const hay = text.toLowerCase()
  return [...BOROUGHS].sort((a, b) => b.name.length - a.name.length).find((borough) =>
    hay.includes(borough.name.toLowerCase()),
  )?.name ?? null
}

/** "185 London Road" → "London Road"; "Flat 2, 10 Foo Street" → "Foo Street". */
export function streetFromAddress(title: string): string | null {
  const last = title.split(',').map((part) => part.trim()).filter(Boolean)
  const line = last.find((part) => /^\d+[a-z]?(\s*[-–]\s*\d+[a-z]?)?\s+\S/i.test(part)) ?? last[0] ?? ''
  const street = line
    .replace(/^(flat|unit|apartment|apt)\s*\w+\s*/i, '')
    .replace(/^\d+[a-z]?(\s*[-–]\s*\d+[a-z]?)?\s+/i, '')
    .trim()
  return street || null
}

export function boroughFromText(text: string): string | null {
  return matchBorough(text)
}

let searchSeq = 0

/**
 * A searched place, read at street level. The borough comes from the point
 * (borough outlines), then the result's text; null means outside London.
 * Only borough-wide results (a borough name at borough zoom) stay area-level.
 */
export function anchorFromSearchAt(place: PlaceResult, borough: string | null, catalog: readonly Issue[]): PlaceAnchor {
  const base = anchorFromSearch(place)
  if (base.boroughWide) return base
  const key = `${++searchSeq}`
  if (!borough) {
    return { ...base, boroughHint: null, nameHint: place.title, addressHint: place.title, streetHint: null, key, outside: true }
  }
  const kind = place.kind.toLowerCase()
  const parsed = kind.includes('address') ? streetFromAddress(place.title) : kind.includes('street') ? place.title : null
  // A place without a street in its name (a station, a postcode, a landmark) reads its nearest seeded street.
  const near = issuesNear(catalog.filter((issue) => issue.borough === borough), place.longitude, place.latitude, 600)
  let nearest: Issue | null = null
  let best = Infinity
  for (const issue of near) {
    const d = haversineMeters(place.latitude, place.longitude, issue.latitude, issue.longitude)
    if (d < best) {
      best = d
      nearest = issue
    }
  }
  const street = parsed ?? nearest?.street ?? place.title
  return {
    ...base,
    kind: 'point',
    boroughWide: false,
    boroughHint: borough,
    nameHint: street,
    neighbourhoodHint: null,
    streetHint: street,
    addressHint: place.title,
    key,
    outside: false,
  }
}

export function anchorFromSearch(place: PlaceResult): PlaceAnchor {
  const titleBorough = matchBorough(place.title)
  const kind = place.kind.toLowerCase()
  const boroughWide =
    place.zoom <= 12.6 &&
    Boolean(titleBorough) &&
    !kind.includes('address') &&
    !kind.includes('postcode') &&
    !kind.includes('street')
  return {
    kind: boroughWide ? 'borough' : 'point',
    nameHint: boroughWide ? titleBorough : place.title,
    boroughHint: titleBorough,
    neighbourhoodHint: null,
    longitude: place.longitude,
    latitude: place.latitude,
    boroughWide,
    origin: 'search',
  }
}

export function anchorFromBorough(name: string): PlaceAnchor {
  const known = BOROUGHS.find((borough) => borough.name === name)
  return {
    kind: 'borough',
    nameHint: name,
    boroughHint: known?.name ?? name,
    neighbourhoodHint: null,
    longitude: known?.lng ?? -0.12,
    latitude: known?.lat ?? 51.5,
    boroughWide: true,
    origin: 'borough',
  }
}

export function anchorFromIssue(issue: Issue): PlaceAnchor {
  return {
    kind: 'point',
    nameHint: issue.neighbourhood,
    boroughHint: issue.borough,
    neighbourhoodHint: issue.neighbourhood,
    longitude: issue.longitude,
    latitude: issue.latitude,
    boroughWide: false,
    origin: 'issue',
  }
}

function issuesFor(anchor: PlaceAnchor | null, issues: readonly Issue[], bounds: BBox | null): readonly Issue[] | null {
  if (anchor?.kind === 'borough' && anchor.boroughHint) {
    return issues.filter((issue) => issue.borough === anchor.boroughHint)
  }
  if (anchor?.kind === 'point') {
    return issuesNear(issues, anchor.longitude, anchor.latitude, anchor.boroughWide ? 4000 : 1400)
  }
  if (!bounds) return null
  return issuesInBounds(issues, bounds)
}

function readingFor(count: number, active: number): PlaceDimension['reading'] {
  if (active === 0 || count === 0) return 'Quiet'
  const share = count / active
  if (share >= 0.4) return 'Strained'
  if (share >= 0.2) return 'Uneven'
  return 'Steady'
}

function dimension(
  name: PlaceDimension['name'],
  count: number,
  active: number,
  note: string,
): PlaceDimension {
  return { name, reading: readingFor(count, active), note }
}

function healthFor(input: {
  opening: string
  active: number
  highOpen: number
  recentOpen: number
  earlierOpen: number
  closed: number
  backed: number
  leadShare: number
}): { health: PlaceHealth; why: string } {
  const { opening, active, highOpen, recentOpen, earlierOpen, closed, backed, leadShare } = input
  if (active === 0) {
    return closed > 0
      ? {
          health: 'Improving',
          why: `${opening}, what falls in the window has been closed. Nothing here is still open.`,
        }
      : {
          health: 'Stable',
          why: `${opening}, nothing was recorded. Older open observations, if any, sit outside this window.`,
        }
  }
  if (earlierOpen > 0 && recentOpen >= 3 && recentOpen >= earlierOpen * 2) {
    return {
      health: 'Rapidly changing',
      why: `${opening}, the later part opened markedly more than the earlier part.`,
    }
  }
  if (leadShare >= 0.5 && recentOpen >= 3) {
    return {
      health: 'Emerging hotspot',
      why: `${opening}, one kind of observation accounts for most of what appeared.`,
    }
  }
  if (highOpen / active >= 0.5 || (recentOpen >= 4 && closed === 0)) {
    return {
      health: 'Needs attention',
      why: `${opening}, a large share of what is open is marked high, or several things opened and nothing closed.`,
    }
  }
  if (backed / active >= 0.55 && closed >= 1 && highOpen <= 1) {
    return {
      health: 'Community-led improvement',
      why: `${opening}, most of what is still open is backed by residents, and something was closed.`,
    }
  }
  if (closed >= recentOpen && highOpen === 0) {
    return {
      health: 'Improving',
      why: `${opening}, as much was closed as was opened, and nothing open is marked high.`,
    }
  }
  return {
    health: 'Stable',
    why: `${opening}, the earlier and later parts sit in the same range. Nothing here is surging.`,
  }
}

function directionFor(input: {
  recentOpen: number
  earlierOpen: number
  closed: number
}): { direction: TravelDirection; why: string } {
  const { recentOpen, earlierOpen, closed } = input
  if (recentOpen === 0 && earlierOpen === 0 && closed === 0) {
    return { direction: 'Stable', why: 'This window is quiet in the seeded set.' }
  }
  if (recentOpen >= 2 && recentOpen > earlierOpen && closed < recentOpen) {
    return { direction: 'Worsening', why: 'More has opened than has closed.' }
  }
  if (closed > recentOpen && recentOpen <= earlierOpen) {
    return { direction: 'Improving', why: 'Closures outweigh what has newly opened.' }
  }
  return { direction: 'Stable', why: 'The balance of new and closed observations looks steady.' }
}

function topStreets(issues: readonly Issue[], limit: number): { street: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const issue of issues) if (issue.street) counts.set(issue.street, (counts.get(issue.street) ?? 0) + 1)
  return [...counts.entries()]
    .map(([street, count]) => ({ street, count }))
    .sort((a, b) => b.count - a.count || a.street.localeCompare(b.street))
    .slice(0, limit)
}

function buildProfile(input: {
  placeIssues: readonly Issue[]
  recentCut: number
  catalog: readonly Issue[]
  timeWindow: TimeWindow
  now: number
  borough: string | null
  neighbourhood: string | null
  neighbourName: string | null
}): PlaceProfile {
  const { placeIssues, recentCut, catalog, timeWindow, now, borough, neighbourhood, neighbourName } = input
  const isOpen = (issue: Issue) => issue.status !== 'resolved'
  const isRecent = (issue: Issue) => Date.parse(issue.dateReported) >= recentCut
  const open = placeIssues.filter(isOpen)
  const categories: PlaceCategoryFact[] = []
  for (const category of ISSUE_CATEGORIES) {
    const all = placeIssues.filter((issue) => issue.category === category)
    if (all.length === 0) continue
    const live = all.filter(isOpen)
    const recent = all.filter(isRecent).length
    const oldest = live.reduce<number | null>((max, issue) => {
      const age = ageInDays(issue.dateReported, now)
      return Number.isFinite(age) && (max === null || age > max) ? age : max
    }, null)
    categories.push({
      category,
      total: all.length,
      open: live.length,
      high: live.filter((issue) => issue.severity === 'high').length,
      backed: live.filter((issue) => issue.residentsConfirming >= 12).length,
      closed: all.length - live.length,
      recent,
      earlier: all.length - recent,
      confirmations: live.reduce((sum, issue) => sum + issue.residentsConfirming, 0),
      oldestOpenDays: oldest === null ? null : Math.round(oldest),
      streets: topStreets(live.length > 0 ? live : all, 3),
      statuses: {
        reported: live.filter((issue) => issue.status === 'reported').length,
        acknowledged: live.filter((issue) => issue.status === 'acknowledged').length,
        inProgress: live.filter((issue) => issue.status === 'in_progress').length,
        scheduled: live.filter((issue) => issue.status === 'scheduled').length,
      },
    })
  }
  categories.sort((a, b) => b.open - a.open || b.total - a.total || a.category.localeCompare(b.category))

  const streetPool = open.length > 0 ? open : placeIssues
  const streets = topStreets(streetPool, 4).map((entry) => ({
    ...entry,
    category: tally(streetPool.filter((issue) => issue.street === entry.street))[0]!.category,
  }))
  const closedStreets = [...new Set(placeIssues.filter((issue) => !isOpen(issue)).map((issue) => issue.street))].slice(0, 3)

  let neighbour: PlaceProfile['neighbour'] = null
  if (neighbourName) {
    const theirs = catalog.filter(
      (issue) =>
        issue.neighbourhood === neighbourName &&
        (!borough || issue.borough === borough) &&
        withinWindow(issue.dateReported, timeWindow, now),
    )
    const theirOpen = theirs.filter(isOpen)
    const ranked = tally(theirOpen.length > 0 ? theirOpen : theirs)
    neighbour = {
      name: neighbourName,
      total: theirs.length,
      open: theirOpen.length,
      high: theirOpen.filter((issue) => issue.severity === 'high').length,
      lead: ranked[0]?.category ?? null,
      categories: ranked.map((entry) => entry.category),
    }
  }

  let boroughFacts: PlaceProfile['borough'] = null
  if (borough && neighbourhood) {
    const inBorough = catalog.filter(
      (issue) => issue.borough === borough && withinWindow(issue.dateReported, timeWindow, now),
    )
    boroughFacts = {
      name: borough,
      open: inBorough.filter(isOpen).length,
      places: new Set(inBorough.map((issue) => issue.neighbourhood)).size,
    }
  }

  return {
    total: placeIssues.length,
    open: open.length,
    closed: placeIssues.length - open.length,
    recent: placeIssues.filter(isRecent).length,
    earlier: placeIssues.filter((issue) => !isRecent(issue)).length,
    recentOpen: open.filter(isRecent).length,
    high: open.filter((issue) => issue.severity === 'high').length,
    backed: open.filter((issue) => issue.residentsConfirming >= 12).length,
    confirmations: open.reduce((sum, issue) => sum + issue.residentsConfirming, 0),
    categories,
    streets,
    closedStreets,
    neighbour,
    borough: boroughFacts,
  }
}

function assemblePlaceUnderstanding(input: {
  catalog: readonly Issue[]
  spatial: readonly Issue[]
  placeIssues: readonly Issue[]
  place: PlaceRef
  hierarchy: string
  name: string
  borough: string | null
  neighbourhood: string | null
  now: number
  timeWindow: TimeWindow
  greeting: string
}): PlaceUnderstanding {
  const { catalog, spatial, placeIssues, place, hierarchy, name, borough, neighbourhood, now, timeWindow, greeting } = input
  const recentCut = now - Math.max(DAY, (timeWindow.days * DAY) / 3)
  const recent = placeIssues.filter((issue) => Date.parse(issue.dateReported) >= recentCut)
  const earlier = placeIssues.filter((issue) => Date.parse(issue.dateReported) < recentCut)
  const active = placeIssues.filter((issue) => issue.status !== 'resolved')
  const closed = placeIssues.filter((issue) => issue.status === 'resolved')
  const recentOpen = recent.filter((issue) => issue.status !== 'resolved')
  const earlierOpen = earlier.filter((issue) => issue.status !== 'resolved')
  const highOpen = active.filter((issue) => issue.severity === 'high')
  const backed = active.filter((issue) => issue.residentsConfirming >= 12)
  const top = tally(active.length > 0 ? active : placeIssues)
  const lead = top[0] ?? null
  const recentTop = tally(recentOpen)
  const leadShare = recentTop[0] && recent.length > 0 ? recentTop[0].count / recent.length : 0
  const { health, why } = healthFor({
    opening: timeWindow.opening,
    active: active.length,
    highOpen: highOpen.length,
    recentOpen: recentOpen.length,
    earlierOpen: earlierOpen.length,
    closed: closed.length,
    backed: backed.length,
    leadShare,
  })
  const direction = directionFor({
    recentOpen: recentOpen.length,
    earlierOpen: earlierOpen.length,
    closed: closed.length,
  })

  const confidence: PlaceConfidence = placeIssues.length >= 10 ? 'Clear' : placeIssues.length >= 4 ? 'Fair' : 'Limited'
  const confidenceWhy =
    placeIssues.length === 0
      ? `${timeWindow.opening}, no seeded observations fall in the window, so the reading is thin.`
      : `This rests on ${placeIssues.length === 1 ? 'one seeded observation' : 'seeded observations'} from ${timeWindow.phrase}. It is not a survey of every street.`

  const trend =
    recent.length > earlier.length && recent.length >= 2
      ? `${timeWindow.opening}, more has been noticed than in the earlier part of the window.`
      : earlier.length > recent.length && earlier.length >= 2
        ? `${timeWindow.opening}, the later part has been quieter than the earlier part.`
        : `${timeWindow.opening}, the pace looks steady.`

  const summary = `${timeWindow.opening}, the outlook for ${name} is ${health}. ${direction.why}`

  const groups = new Map<string, { street: string; category: IssueCategory; count: number }>()
  for (const issue of recentOpen) {
    const key = `${issue.street}·${issue.category}`
    const current = groups.get(key)
    if (current) current.count += 1
    else groups.set(key, { street: issue.street, category: issue.category, count: 1 })
  }
  const emerging = [...groups.values()].sort((a, b) => b.count - a.count)[0]
  const emergingIssues = emerging
    ? emerging.count >= 2
      ? `${timeWindow.opening}, ${emerging.street} is where ${CATEGORIES[emerging.category].label.toLowerCase()} keeps returning.`
      : `${timeWindow.opening}, the clearest note is ${CATEGORIES[emerging.category].label.toLowerCase()} on ${emerging.street}.`
    : `${timeWindow.opening}, no repeating street pattern has shown up.`

  const communityActivity =
    placeIssues.length === 0
      ? `${timeWindow.opening} has been quiet. Confirmations on older observations sit outside this window.`
      : `The community stream lists the simulated reports and confirmations from ${timeWindow.phrase}.`

  const councilActivity = lead
    ? `Illustrative only — no council publication is connected. ${borough ? `${borough}'s` : "The local"} ${councilServiceName(lead.category)} service is the usual home for ${CATEGORIES[lead.category].label.toLowerCase()}.`
    : 'Illustrative only — no council publication is connected for this place.'

  const recentImprovements =
    closed.length === 0
      ? `${timeWindow.opening}, nothing in the window was closed.`
      : closed.length === 1
        ? `${timeWindow.opening}, one observation was closed, on ${closed[0]!.street}.`
        : `${timeWindow.opening}, several observations were closed, including ${closed[0]!.street}.`

  const recentObservations =
    recent.length === 0
      ? `${timeWindow.opening}, nothing new has been recorded.`
      : recent.length === 1
        ? `${timeWindow.opening}, one observation was recorded.`
        : `${timeWindow.opening}, several observations were recorded.`

  const related = [...new Set((borough ? spatial.filter((issue) => issue.borough === borough) : spatial).map((issue) => issue.neighbourhood))]
    .filter((item) => item && item !== name && item !== neighbourhood)
    .slice(0, 3)

  const countOf = (categories: readonly IssueCategory[]) =>
    active.filter((issue) => categories.includes(issue.category)).length

  const env = countOf(['fly_tipping', 'graffiti', 'overgrown_vegetation'])
  const access = countOf(['damaged_pavements'])
  const infra = countOf(['broken_street_lights', 'broken_street_furniture', 'flooding_drainage'])
  const safety = highOpen.length + countOf(['noise_antisocial', 'broken_street_lights'])
  const transport = countOf(['potholes', 'abandoned_vehicles'])
  const realm = countOf(['fly_tipping', 'broken_street_furniture', 'graffiti'])
  const communityReading: PlaceDimension['reading'] =
    active.length === 0 ? 'Quiet' : backed.length / active.length >= 0.45 ? 'Supported' : 'Steady'

  const dimensions: PlaceDimension[] = [
    dimension('Environmental quality', env, active.length, 'Fly-tipping, graffiti and overgrowth among what is still open.'),
    dimension('Accessibility', access, active.length, 'Uneven or broken footways among what is still open.'),
    dimension('Infrastructure', infra, active.length, 'Lights, drainage and street furniture among what is still open.'),
    {
      name: 'Community participation',
      reading: communityReading,
      note: 'How many open observations residents have backed in this seeded set.',
    },
    dimension('Safety', safety, Math.max(active.length, 1), 'Higher-severity observations, noise and dark lights.'),
    dimension('Transport', transport, active.length, 'Potholes and vehicles that appear left behind.'),
    dimension('Public realm', realm, active.length, 'What is left on the street, and the furniture people share.'),
  ]

  const evidence = buildEvidence({
    issues: placeIssues,
    placeName: name,
    opening: timeWindow.opening,
    outlook: health,
    directionWhy: direction.why,
    confidenceWhy,
    windowDays: timeWindow.days,
    now,
  })
  const community = buildCommunity(placeIssues, now)
  const profile = buildProfile({
    placeIssues,
    recentCut,
    catalog,
    timeWindow,
    now,
    borough,
    neighbourhood,
    neighbourName: related[0] ?? null,
  })

  const systemPrompt = [
    `You are the Citizenry place expert for ${name} (${hierarchy}).`,
    `The selected time window is ${timeWindow.phrase}. Speak about that window. Begin with "${timeWindow.opening}".`,
    'You are calm, professional, warm and brief. You are not a council officer and you do not take reports.',
    'The notes below are simulated place understanding, counted from seeded London observations. They are not a live feed.',
    'Separate what was observed, your interpretation, and what is uncertain. Never give a numeric score.',
    'Say when something is uncertain, illustrative, or missing. Never invent a council programme, publication, statistic or fine.',
    'Never present council, police, sensor or planning lines as real documents. Never use a real person\'s name.',
    'Never claim that other agents are running, or that you are connected to a council system.',
    `Outlook: ${health}. ${why}`,
    `Direction of travel: ${direction.direction}. ${direction.why}`,
    `Trend: ${trend}`,
    `Summary: ${summary}`,
    `Recent observations: ${recentObservations}`,
    `Council activity: ${councilActivity}`,
    `Community activity: ${community.updated} ${communityActivity}`,
    `Emerging: ${emergingIssues}`,
    `Recent improvements: ${recentImprovements}`,
    `Observed: ${evidence.observed.map((fact) => `${fact.source}, ${fact.when}: ${fact.text}`).join(' ') || 'none in this window.'}`,
    `Interpretation: ${evidence.interpretation}`,
    `Uncertainty: ${evidence.uncertainty}`,
    `Related places in this set: ${related.length ? related.join(', ') : 'none named'}.`,
    `Confidence: ${confidence}. ${confidenceWhy}`,
    ...dimensions.map((item) => `${item.name}: ${item.reading}. ${item.note}`),
  ].join('\n')

  return {
    place,
    hierarchy,
    health,
    healthWhy: why,
    trend,
    summary,
    greeting,
    systemPrompt,
    recentObservations,
    councilActivity,
    communityActivity,
    emergingIssues,
    recentImprovements,
    relatedPlaces: related,
    dimensions,
    confidence,
    confidenceWhy,
    leadCategory: lead?.category ?? null,
    simulated: true,
    windowId: timeWindow.id,
    windowLabel: timeWindow.label,
    windowOpening: timeWindow.opening,
    direction: direction.direction,
    directionWhy: direction.why,
    evidence,
    communityUpdated: community.updated,
    community: community.events,
    profile,
    street: null,
  }
}


/** Place understanding for a selected ward: issues in the ONS polygon, named as that ward. */
export function buildWardUnderstanding(
  catalog: readonly Issue[],
  ward: Ward,
  now = Date.now(),
  timeWindow: TimeWindow = DEFAULT_WINDOW,
): PlaceUnderstanding {
  const spatial = issuesInWard(catalog, ward)
  const scoped = spatial.filter((issue) => withinWindow(issue.dateReported, timeWindow, now))
  const name = ward.name
  const borough = ward.borough
  const hierarchy = `Ward · ${borough} · London · United Kingdom`
  const place: PlaceRef = {
    id: `ward:${ward.code}`,
    name,
    neighbourhood: null,
    borough,
    city: 'London',
    country: 'United Kingdom',
    longitude: ward.center[0],
    latitude: ward.center[1],
    origin: 'ward',
    kind: 'area',
  }
  const greeting =
    scoped.length === 0
      ? `Hello. I'm the expert for ${name}. ${timeWindow.opening}, very little is recorded in this ward, so I'll be careful about what I can say.`
      : `Hello. I'm the expert for ${name}. ${timeWindow.opening}, here's what is recorded in this ward.`
  return assemblePlaceUnderstanding({
    catalog,
    spatial,
    placeIssues: scoped,
    place,
    hierarchy,
    name,
    borough,
    neighbourhood: null,
    now,
    timeWindow,
    greeting,
  })
}

export function buildPlaceUnderstanding(
  catalog: readonly Issue[],
  anchor: PlaceAnchor | null,
  bounds: BBox | null,
  now = Date.now(),
  timeWindow: TimeWindow = DEFAULT_WINDOW,
): PlaceUnderstanding | null {
  // Outside London there is nothing seeded, and no London borough to speak for.
  const spatial = anchor?.outside ? [] : issuesFor(anchor, catalog, bounds)
  if (!spatial) return null
  const scoped = spatial.filter((issue) => withinWindow(issue.dateReported, timeWindow, now))

  const boroughMode = mode(spatial.map((issue) => issue.borough))
  const neighbourhoodMode = mode(spatial.map((issue) => issue.neighbourhood))
  const borough = anchor?.boroughWide
    ? anchor.boroughHint
    : anchor?.boroughHint && anchor.origin === 'issue'
      ? anchor.boroughHint
      : boroughMode && boroughMode.share >= 0.4
        ? boroughMode.value
        : anchor?.boroughHint ?? boroughMode?.value ?? null
  const neighbourhood =
    anchor?.neighbourhoodHint && !anchor.boroughWide
      ? anchor.neighbourhoodHint
      : !anchor?.boroughWide && neighbourhoodMode && neighbourhoodMode.share >= 0.34
        ? neighbourhoodMode.value
        : null
  const name = anchor?.boroughWide
    ? (anchor.nameHint ?? borough ?? 'London')
    : (neighbourhood ?? borough ?? anchor?.nameHint ?? (spatial.length === 0 ? 'This frame' : 'Greater London'))

  const place: PlaceRef = {
    id: `${anchor?.origin ?? 'view'}:${anchor?.key ? `${anchor.key}:` : ''}${name}:${borough ?? ''}`,
    name,
    neighbourhood,
    borough,
    city: 'London',
    country: 'United Kingdom',
    longitude: anchor?.longitude ?? (spatial[0]?.longitude ?? -0.12),
    latitude: anchor?.latitude ?? (spatial[0]?.latitude ?? 51.5),
    origin: anchor?.origin ?? 'view',
    kind: 'area',
    address: anchor?.outside ? (anchor.addressHint ?? null) : null,
  }

  const hierarchy = anchor?.outside ? 'Outside London · United Kingdom' : [neighbourhood, borough, 'London', 'United Kingdom'].filter(
    (part, index, all) => part && all.indexOf(part) === index,
  ).join(' · ')

  const placeIssues = neighbourhood
    ? scoped.filter((issue) => issue.neighbourhood === neighbourhood)
    : borough
      ? scoped.filter((issue) => issue.borough === borough)
      : scoped


  const greeting = anchor?.outside
    ? `Hello. ${name} is outside the 33 London authorities this prototype covers, so there is nothing seeded to read here and no borough team to hand you to. Search a London address to meet its experts.`
    : `Hello. Here's what I understand about ${name}. ${timeWindow.opening}, this is the reading.`

  return assemblePlaceUnderstanding({
    catalog,
    spatial,
    placeIssues,
    place,
    hierarchy,
    name,
    borough,
    neighbourhood,
    now,
    timeWindow,
    greeting,
  })
}


/* ------------------------------------------------------------------ */
/* Street level                                                        */
/* ------------------------------------------------------------------ */

/** Metres around the selected report that count as "right here". */
export const STREET_RADIUS = 220

const isOpenIssue = (issue: Issue) => issue.status !== 'resolved'

function observationOf(issue: Issue, now: number): StreetObservation {
  const age = ageInDays(issue.dateReported, now)
  return {
    id: issue.id,
    title: issue.title,
    category: issue.category,
    status: issue.status,
    severity: issue.severity,
    days: Number.isFinite(age) ? Math.max(0, Math.round(age)) : 0,
    confirmations: issue.residentsConfirming,
  }
}

function openByCategory(issues: readonly Issue[]): Partial<Record<IssueCategory, number>> {
  const out: Partial<Record<IssueCategory, number>> = {}
  for (const issue of issues) if (isOpenIssue(issue)) out[issue.category] = (out[issue.category] ?? 0) + 1
  return out
}

function centreOf(issues: readonly { longitude: number; latitude: number }[]): { longitude: number; latitude: number } | null {
  if (issues.length === 0) return null
  return {
    longitude: issues.reduce((sum, issue) => sum + issue.longitude, 0) / issues.length,
    latitude: issues.reduce((sum, issue) => sum + issue.latitude, 0) / issues.length,
  }
}

/**
 * What Citizenry understands about one street: the street of the report the
 * user opened. Counted from seeded observations tagged with that street in the
 * same borough, within the window, plus a small radius around the report for
 * nearby context. Simulated throughout.
 */
/** A searched spot read at street level. */
export interface SearchedSpot {
  street: string
  borough: string
  address: string
  longitude: number
  latitude: number
  key: string
}

/**
 * Street-level understanding for a searched address or place. The focus
 * report is the nearest seeded report on that street, or else the nearest
 * one around the point in the same borough. Null if the borough has none.
 */
export function buildSearchUnderstanding(
  catalog: readonly Issue[],
  anchor: PlaceAnchor,
  now = Date.now(),
  timeWindow: TimeWindow = DEFAULT_WINDOW,
): PlaceUnderstanding | null {
  if (!anchor.streetHint || !anchor.boroughHint) return null
  const street = anchor.streetHint
  const borough = anchor.boroughHint
  const pick = (pool: readonly Issue[]) => {
    let nearest: Issue | null = null
    let best = Infinity
    for (const issue of pool) {
      const d = haversineMeters(anchor.latitude, anchor.longitude, issue.latitude, issue.longitude)
      if (d < best) {
        best = d
        nearest = issue
      }
    }
    return nearest
  }
  const inBorough = catalog.filter((issue) => issue.borough === borough)
  const sameStreet = inBorough.filter((issue) => issue.street.toLowerCase() === street.toLowerCase())
  const focus = pick(sameStreet.filter((issue) => haversineMeters(anchor.latitude, anchor.longitude, issue.latitude, issue.longitude) <= 2500)) ?? pick(inBorough)
  if (!focus) return null
  return buildStreetUnderstanding(catalog, focus, now, timeWindow, {
    street: sameStreet.length ? sameStreet[0]!.street : street,
    borough,
    address: anchor.addressHint ?? street,
    longitude: anchor.longitude,
    latitude: anchor.latitude,
    key: anchor.key ?? '0',
  })
}

export function buildStreetUnderstanding(
  catalog: readonly Issue[],
  selected: Issue,
  now = Date.now(),
  timeWindow: TimeWindow = DEFAULT_WINDOW,
  at?: SearchedSpot,
): PlaceUnderstanding {
  const name = at?.street ?? (selected.street || 'This street')
  const borough = at?.borough ?? selected.borough
  // The neighbourhood is the seeded tag of the street's nearest report (simulated).
  const neighbourhood = selected.neighbourhood || null
  // Distances are measured from the searched point, or from the opened report.
  const centre = at ?? selected
  const selectedDistance = at ? Math.round(haversineMeters(at.latitude, at.longitude, selected.latitude, selected.longitude)) : null
  const inWindow = (issue: Issue) => withinWindow(issue.dateReported, timeWindow, now)
  const onStreet = (issue: Issue) => issue.street === name && issue.borough === borough
  const streetAll = catalog.filter(onStreet)
  const placeIssues = streetAll.filter(inWindow)
  const selectedOutsideWindow = !placeIssues.some((issue) => issue.id === selected.id) && (!at || onStreet(selected))

  const place: PlaceRef = {
    id: at ? `search:${at.key}:${borough}:${name}` : `street:${borough}:${name}`,
    name,
    neighbourhood,
    borough,
    city: 'London',
    country: 'United Kingdom',
    longitude: centre.longitude,
    latitude: centre.latitude,
    origin: at ? 'search' : 'issue',
    kind: 'street',
    address: at?.address ?? null,
  }
  const hierarchy = [at && at.address !== name ? name : null, neighbourhood, borough, 'London'].filter(
    (part, index, all) => part && all.indexOf(part) === index,
  ).join(' · ')

  const recentCut = now - Math.max(DAY, (timeWindow.days * DAY) / 3)
  const recent = placeIssues.filter((issue) => Date.parse(issue.dateReported) >= recentCut)
  const earlier = placeIssues.filter((issue) => Date.parse(issue.dateReported) < recentCut)
  const active = placeIssues.filter(isOpenIssue)
  const closed = placeIssues.filter((issue) => !isOpenIssue(issue))
  const recentOpen = recent.filter(isOpenIssue)
  const earlierOpen = earlier.filter(isOpenIssue)
  const highOpen = active.filter((issue) => issue.severity === 'high')
  const backed = active.filter((issue) => issue.residentsConfirming >= 12)
  const top = tally(active.length > 0 ? active : placeIssues)
  const lead = top[0] ?? null
  const recentTop = tally(recentOpen)
  const leadShare = recentTop[0] && recent.length > 0 ? recentTop[0].count / recent.length : 0
  const { health, why } = healthFor({
    opening: timeWindow.opening,
    active: active.length,
    highOpen: highOpen.length,
    recentOpen: recentOpen.length,
    earlierOpen: earlierOpen.length,
    closed: closed.length,
    backed: backed.length,
    leadShare,
  })
  const direction = directionFor({
    recentOpen: recentOpen.length,
    earlierOpen: earlierOpen.length,
    closed: closed.length,
  })

  const thin = placeIssues.length < 3
  const confidence: PlaceConfidence = placeIssues.length >= 6 ? 'Clear' : placeIssues.length >= 3 ? 'Fair' : 'Limited'
  const confidenceWhy =
    placeIssues.length === 0
      ? `${timeWindow.opening}, nothing tagged to ${name} falls in the window, so there is little to read.`
      : placeIssues.length < 3
        ? `This rests on ${placeIssues.length === 1 ? 'a single seeded observation' : 'two seeded observations'} on ${name} from ${timeWindow.phrase}. That is too little to call a pattern.`
        : `This rests on ${placeIssues.length} seeded observations on ${name} from ${timeWindow.phrase}. It is not a survey of the street.`

  const trend =
    recent.length > earlier.length && recent.length >= 2
      ? `${timeWindow.opening}, more has been noticed on ${name} lately than earlier in the window.`
      : earlier.length > recent.length && earlier.length >= 2
        ? `${timeWindow.opening}, ${name} has been quieter lately than earlier in the window.`
        : `${timeWindow.opening}, the pace on ${name} looks steady.`

  const words = (n: number) => (n >= 0 && n <= 10 ? ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n]! : String(n))
  const stillOpen =
    placeIssues.length === 1
      ? active.length === 1 ? 'and it is still open' : 'and it has been closed'
      : active.length === 0 ? 'none still open' : active.length === placeIssues.length ? 'all still open' : `${words(active.length)} still open`
  const summary =
    placeIssues.length === 0
      ? `${timeWindow.opening}, nothing is recorded on ${name} in this simulated set.`
      : placeIssues.length < 3
        ? `${timeWindow.opening}, ${name} has ${placeIssues.length === 1 ? 'one observation' : 'two observations'}, ${stillOpen}. That is too little to call an outlook.`
        : `${timeWindow.opening}, ${name} has ${words(placeIssues.length)} observations, ${stillOpen}. The outlook reads ${health.toLowerCase()}. ${direction.why}`

  const groups = new Map<IssueCategory, number>()
  for (const issue of recentOpen) groups.set(issue.category, (groups.get(issue.category) ?? 0) + 1)
  const emerging = [...groups.entries()].sort((a, b) => b[1] - a[1])[0]
  const emergingIssues = emerging
    ? emerging[1] >= 2
      ? `${timeWindow.opening}, ${CATEGORIES[emerging[0]].label.toLowerCase()} keeps returning on ${name}.`
      : `${timeWindow.opening}, the newest note on ${name} is ${CATEGORIES[emerging[0]].label.toLowerCase()}.`
    : `${timeWindow.opening}, nothing new is repeating on ${name}.`

  const recentObservations =
    recent.length === 0
      ? `${timeWindow.opening}, nothing new has been recorded on ${name}.`
      : recent.length === 1
        ? `${timeWindow.opening}, one new observation was recorded on ${name}.`
        : `${timeWindow.opening}, ${words(recent.length)} new observations were recorded on ${name}.`
  const recentImprovements =
    closed.length === 0
      ? `${timeWindow.opening}, nothing on ${name} was closed.`
      : closed.length === 1
        ? `${timeWindow.opening}, one observation on ${name} was closed.`
        : `${timeWindow.opening}, ${words(closed.length)} observations on ${name} were closed.`
  const councilActivity = lead
    ? `Illustrative only — no council publication is connected. ${borough}'s ${councilServiceName(lead.category)} service is the usual home for ${CATEGORIES[lead.category].label.toLowerCase()}.`
    : 'Illustrative only — no council publication is connected for this street.'
  const communityActivity =
    placeIssues.length === 0
      ? `${timeWindow.opening} has been quiet on ${name}.`
      : `Simulated reports and confirmations on ${name} from ${timeWindow.phrase}.`

  /* Nearby: a small radius around the report, any street. */
  const windowed = catalog.filter(inWindow)
  const around = windowed.filter(
    (issue) =>
      !onStreet(issue) &&
      haversineMeters(centre.latitude, centre.longitude, issue.latitude, issue.longitude) <= STREET_RADIUS,
  )
  const aroundOpen = around.filter(isOpenIssue)

  /* Other streets in the borough, nearest first. */
  const byStreet = new Map<string, Issue[]>()
  for (const issue of windowed) {
    if (issue.borough !== borough || !issue.street || issue.street === name) continue
    const bucket = byStreet.get(issue.street)
    if (bucket) bucket.push(issue)
    else byStreet.set(issue.street, [issue])
  }
  const comparisons: StreetComparison[] = [...byStreet.entries()]
    .map(([street, issues]) => {
      let distance = Infinity
      let nearest = issues[0]!
      for (const issue of issues) {
        const d = haversineMeters(centre.latitude, centre.longitude, issue.latitude, issue.longitude)
        if (d < distance) {
          distance = d
          nearest = issue
        }
      }
      const open = issues.filter(isOpenIssue)
      return {
        street,
        total: issues.length,
        open: open.length,
        high: open.filter((issue) => issue.severity === 'high').length,
        lead: tally(open.length > 0 ? open : issues)[0]?.category ?? null,
        distance: Math.round(distance),
        longitude: nearest.longitude,
        latitude: nearest.latitude,
        ids: issues.slice(0, 12).map((issue) => issue.id),
        categories: openByCategory(issues),
      }
    })
    .sort((a, b) => a.distance - b.distance || a.street.localeCompare(b.street))
  // "Nearby" means within a few kilometres. Otherwise keep only the closest, and say how far it is.
  const closeStreets = comparisons.filter((item) => item.distance <= 3000).slice(0, 3)
  comparisons.splice(0, comparisons.length, ...(closeStreets.length > 0 ? closeStreets : comparisons.slice(0, 1)))

  /* Borough and neighbourhood readings per tagged street. */
  const boroughWindow = windowed.filter((issue) => issue.borough === borough)
  const openByStreet = new Map<string, number>()
  for (const issue of boroughWindow) {
    if (!issue.street) continue
    if (!openByStreet.has(issue.street)) openByStreet.set(issue.street, 0)
    if (isOpenIssue(issue)) openByStreet.set(issue.street, openByStreet.get(issue.street)! + 1)
  }
  openByStreet.set(name, active.length)
  const rankedStreets = [...openByStreet.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const rank = 1 + rankedStreets.filter(([street, open]) => street !== name && open > active.length).length
  const neighbourhoodWindow = neighbourhood ? boroughWindow.filter((issue) => issue.neighbourhood === neighbourhood) : []
  const neighbourhoodFacts = neighbourhood
    ? {
        name: neighbourhood,
        open: neighbourhoodWindow.filter(isOpenIssue).length,
        streets: new Set(neighbourhoodWindow.map((issue) => issue.street)).size,
      }
    : null

  const oldest = [...active].sort((a, b) => Date.parse(a.dateReported) - Date.parse(b.dateReported))[0]
  const newest = [...placeIssues].sort((a, b) => Date.parse(b.dateReported) - Date.parse(a.dateReported))[0]
  const ground: Partial<Record<IssueCategory, number>> = {}
  for (const category of ISSUE_CATEGORIES) {
    const n = active.filter((issue) => issue.category === category).length
    if (n > 0) ground[category] = n
  }
  const frame = placeIssues.filter(
    (issue) => haversineMeters(centre.latitude, centre.longitude, issue.latitude, issue.longitude) <= 600,
  )
  const framePoints = (frame.some((issue) => issue.id === selected.id) ? frame : [selected, ...frame])
    .slice(0, 12)
    .map((issue) => ({ id: issue.id, longitude: issue.longitude, latitude: issue.latitude }))

  const street: StreetContext = {
    name,
    borough,
    neighbourhood,
    origin: at ? 'search' : 'issue',
    selected: observationOf(selected, now),
    selectedDistance,
    selectedOutsideWindow,
    ids: placeIssues.map((issue) => issue.id),
    framePoints,
    oldestOpen: oldest ? observationOf(oldest, now) : null,
    newest: newest ? observationOf(newest, now) : null,
    thin,
    allTime: streetAll.length,
    radius: STREET_RADIUS,
    nearby: {
      total: around.length,
      open: aroundOpen.length,
      lead: tally(aroundOpen.length > 0 ? aroundOpen : around)[0]?.category ?? null,
      categories: openByCategory(around),
      streets: [...new Set(around.map((issue) => issue.street))].slice(0, 3),
      ids: around.slice(0, 12).map((issue) => issue.id),
    },
    comparisons,
    neighbourhoodFacts,
    boroughFacts: {
      name: borough,
      open: boroughWindow.filter(isOpenIssue).length,
      streets: openByStreet.size,
      rank: Math.max(1, rank),
      ranked: rankedStreets.length,
    },
    ground,
  }

  const countOf = (categories: readonly IssueCategory[]) =>
    active.filter((issue) => categories.includes(issue.category)).length
  const communityReading: PlaceDimension['reading'] =
    active.length === 0 ? 'Quiet' : backed.length / active.length >= 0.45 ? 'Supported' : 'Steady'
  const dimensions: PlaceDimension[] = [
    dimension('Environmental quality', countOf(['fly_tipping', 'graffiti', 'overgrown_vegetation']), active.length, 'Fly-tipping, graffiti and overgrowth still open on the street.'),
    dimension('Accessibility', countOf(['damaged_pavements']), active.length, 'Uneven or broken footway still open on the street.'),
    dimension('Infrastructure', countOf(['broken_street_lights', 'broken_street_furniture', 'flooding_drainage']), active.length, 'Lights, drainage and street furniture still open on the street.'),
    { name: 'Community participation', reading: communityReading, note: 'How many open observations on the street residents have backed.' },
    dimension('Safety', highOpen.length + countOf(['noise_antisocial', 'broken_street_lights']), Math.max(active.length, 1), 'Higher-severity observations, noise and dark lights.'),
    dimension('Transport', countOf(['potholes', 'abandoned_vehicles']), active.length, 'Potholes and vehicles that appear left behind.'),
    dimension('Public realm', countOf(['fly_tipping', 'broken_street_furniture', 'graffiti']), active.length, 'What is left on the street, and the furniture people share.'),
  ]

  const evidence = buildEvidence({
    issues: placeIssues,
    placeName: name,
    opening: timeWindow.opening,
    outlook: thin ? 'Too thin to call' : health,
    directionWhy: direction.why,
    confidenceWhy,
    windowDays: timeWindow.days,
    now,
  })
  const community = buildCommunity(placeIssues, now)
  const profile = buildProfile({
    placeIssues,
    recentCut,
    catalog,
    timeWindow,
    now,
    borough,
    neighbourhood,
    neighbourName: null,
  })
  const nearestStreet = comparisons[0]
  const withNeighbour: PlaceProfile = {
    ...profile,
    neighbour: nearestStreet
      ? {
          name: nearestStreet.street,
          total: nearestStreet.total,
          open: nearestStreet.open,
          high: nearestStreet.high,
          lead: nearestStreet.lead,
          categories: tally(
            windowed.filter((issue) => issue.borough === borough && issue.street === nearestStreet.street && isOpenIssue(issue)),
          ).map((entry) => entry.category),
        }
      : null,
  }

  const around_ = at && at.address !== name ? `, around ${at.address}` : ''
  const greeting =
    placeIssues.length === 0
      ? `Hello. I'm the expert for ${name}${around_}. ${timeWindow.opening}, very little is recorded on this street, so I'll lean on what sits around it.`
      : `Hello. I'm the expert for ${name}${around_}. ${timeWindow.opening}, here's what is recorded on this street.`
  const related = comparisons.map((item) => item.street)
  const systemPrompt = [
    `You are the Citizenry street expert for ${name} (${hierarchy}).`,
    'Speak about this one street, not the wider area, unless asked to compare.',
    `The selected time window is ${timeWindow.phrase}. Speak about that window. Begin with "${timeWindow.opening}".`,
    'You are calm, professional, warm and brief. You are not a council officer and you do not take reports.',
    'The notes below are simulated street understanding, counted from seeded London observations. They are not a live feed.',
    'Separate what was observed, your interpretation, and what is uncertain. Never give a numeric score.',
    'Say when something is uncertain, illustrative, or missing. Never invent a council programme, publication, statistic or fine.',
    'Never present council, police, sensor or planning lines as real documents. No police data is connected. Never use a real person\'s name.',
    'Never claim that other agents are running, or that you are connected to a council system.',
    at
      ? `Searched: ${at.address}. Nearest seeded report, ${selectedDistance} metres away: ${selected.title} (${CATEGORIES[selected.category].label}, ${selected.status.replace('_', ' ')}).`
      : `Report opened: ${selected.title} (${CATEGORIES[selected.category].label}, ${selected.status.replace('_', ' ')}).`,
    `Outlook: ${health}. ${why}`,
    `Direction of travel: ${direction.direction}. ${direction.why}`,
    `Summary: ${summary}`,
    `Recent observations: ${recentObservations}`,
    `Council activity: ${councilActivity}`,
    `Emerging: ${emergingIssues}`,
    `Recent improvements: ${recentImprovements}`,
    `Within ${STREET_RADIUS} metres: ${around.length} other observations, ${aroundOpen.length} open.`,
    `Nearby streets in this set: ${related.length ? related.join(', ') : 'none named'}.`,
    `Observed: ${evidence.observed.map((fact) => `${fact.source}, ${fact.when}: ${fact.text}`).join(' ') || 'none in this window.'}`,
    `Interpretation: ${evidence.interpretation}`,
    `Uncertainty: ${evidence.uncertainty}`,
    `Confidence: ${confidence}. ${confidenceWhy}`,
  ].join('\n')

  return {
    place,
    hierarchy,
    health,
    healthWhy: why,
    trend,
    summary,
    greeting,
    systemPrompt,
    recentObservations,
    councilActivity,
    communityActivity,
    emergingIssues,
    recentImprovements,
    relatedPlaces: related,
    dimensions,
    confidence,
    confidenceWhy,
    leadCategory: lead?.category ?? selected.category,
    simulated: true,
    windowId: timeWindow.id,
    windowLabel: timeWindow.label,
    windowOpening: timeWindow.opening,
    direction: direction.direction,
    directionWhy: direction.why,
    evidence,
    communityUpdated: community.updated,
    community: community.events,
    profile: withNeighbour,
    street,
  }
}

/** Centre of a street's seeded observations near the report. */
export function streetFrameCentre(u: PlaceUnderstanding): { longitude: number; latitude: number } {
  const points = u.street?.framePoints ?? []
  return centreOf(points) ?? { longitude: u.place.longitude, latitude: u.place.latitude }
}

export function answerPlaceQuestion(place: PlaceUnderstanding, id: PlaceQuestionId): string {
  const observed = place.evidence.observed
    .slice(0, 2)
    .map((fact) => `${fact.text} ${fact.source}, ${fact.when}. ${fact.sourceNote}`)
    .join(' ')
  switch (id) {
    case 'about':
      return `${place.greeting} ${place.summary}`
    case 'changed':
      return `${place.windowOpening}, ${place.directionWhy} ${place.trend} ${place.emergingIssues}`
    case 'improving':
      return `Direction of travel: ${place.direction}. ${place.directionWhy} The outlook is ${place.health}. ${place.healthWhy} ${place.recentImprovements}`
    case 'challenges': {
      const strained = place.dimensions.filter((item) => item.reading === 'Strained' || item.reading === 'Uneven')
      return strained.length
        ? `${place.windowOpening}, the readings that ask for care are ${strained.map((item) => item.name.toLowerCase()).join(' and ')}. ${place.emergingIssues}`
        : `${place.windowOpening}, nothing in the dimension readings is marked strained. ${place.emergingIssues}`
    }
    case 'compare':
      return place.relatedPlaces.length
        ? `${place.windowOpening}, in this seeded set, ${place.place.name} sits beside ${place.relatedPlaces.join(', ')}. A full comparison would need the same window for each of them. This card is only ${place.place.name}.`
        : `This frame does not name a neighbouring place clearly enough to compare.`
    case 'evidence':
      return `Observed. ${observed || `Nothing was recorded ${place.windowOpening.toLowerCase()}.`} Interpretation. ${place.evidence.interpretation} Uncertainty. ${place.evidence.uncertainty}`
    default:
      return place.summary
  }
}
