import { CATEGORIES } from '@/data/categories'
import { categoryFromText, intentFromUtterance } from '@/lib/map/intent'
import type { Choreography, ConversationIntent, MapDirective } from '@/lib/map/directives'
import type { PlaceCue, PlaceUnderstanding } from '@/types/place'
import type { Issue } from '@/types/issue'

const DAY = 86_400_000

function withinDays(iso: string, now: number, days: number): boolean {
  const then = Date.parse(iso)
  return Number.isFinite(then) && then <= now && now - then <= days * DAY
}

function centroid(issues: readonly Issue[]): { longitude: number; latitude: number } | null {
  if (issues.length === 0) return null
  const longitude = issues.reduce((sum, issue) => sum + issue.longitude, 0) / issues.length
  const latitude = issues.reduce((sum, issue) => sum + issue.latitude, 0) / issues.length
  return { longitude, latitude }
}

function weekCounts(issues: readonly Issue[], now: number): number[] {
  return [21, 14, 7, 0].map((start, index, all) => {
    const end = index === 0 ? 28 : all[index - 1]!
    return issues.filter((issue) => {
      const age = now - Date.parse(issue.dateReported)
      return age <= end * DAY && age > start * DAY
    }).length
  })
}

function inPlace(issues: readonly Issue[], place: PlaceUnderstanding): Issue[] {
  if (place.place.borough && (place.place.origin === 'borough' || !place.place.neighbourhood)) {
    const borough = issues.filter((issue) => issue.borough === place.place.borough)
    if (borough.length > 0) return borough
  }
  if (place.place.neighbourhood) {
    const local = issues.filter(
      (issue) =>
        issue.neighbourhood === place.place.neighbourhood &&
        (!place.place.borough || issue.borough === place.place.borough),
    )
    if (local.length > 0) return local
  }
  return [...issues]
}

function relatedIds(issues: readonly Issue[], place: PlaceUnderstanding): string[] {
  const names = new Set(place.relatedPlaces)
  return issues.filter((issue) => names.has(issue.neighbourhood)).slice(0, 12).map((issue) => issue.id)
}

function layersFrom(place: PlaceUnderstanding): {
  observed?: string
  interpretation?: string
  uncertainty?: string
} {
  const fact = place.evidence.observed[0]
  return {
    observed: fact ? `${fact.text} ${fact.source}, ${fact.when}. Simulated.` : 'Nothing recorded in this window.',
    interpretation: place.evidence.interpretation,
    uncertainty: place.evidence.uncertainty,
  }
}

function card(
  id: string,
  title: string,
  body: string,
  weeks: readonly number[],
  layers?: { observed?: string; interpretation?: string; uncertainty?: string },
): MapDirective {
  return { type: 'showEvidenceCard', id, title, body, weeks, ...layers }
}

/**
 * Build a short, interruptible sequence from the current place understanding.
 * No model call. A later tool layer can return the same Choreography.
 */

function nearPlace(issue: Issue, place: PlaceUnderstanding, km = 1.6): boolean {
  const dlat = (issue.latitude - place.place.latitude) * 111
  const dlng = (issue.longitude - place.place.longitude) * 111 * Math.cos((place.place.latitude * Math.PI) / 180)
  return dlat * dlat + dlng * dlng <= km * km
}

function planExplicitCue(
  input: PlaceCue,
  place: PlaceUnderstanding,
  issues: readonly Issue[],
): Choreography | null {
  if (!input.ids?.length && !input.streets?.length && !input.points?.length) return null
  const wanted = new Set((input.streets ?? []).map((name) => name.toLowerCase()))
  const fromStreets =
    wanted.size === 0
      ? []
      : issues.filter(
          (issue) =>
            wanted.has(issue.street.toLowerCase()) &&
            (!place.place.borough || issue.borough === place.place.borough) &&
            nearPlace(issue, place),
        )
  const ids = [...new Set([...(input.ids ?? []), ...fromStreets.map((issue) => issue.id)])]
  const seen = new Set<string>()
  const points: { id: string; longitude: number; latitude: number }[] = []
  for (const point of input.points ?? []) {
    if (seen.has(point.id)) continue
    seen.add(point.id)
    points.push({ id: point.id, longitude: point.longitude, latitude: point.latitude })
  }
  for (const issue of fromStreets) {
    if (seen.has(issue.id)) continue
    seen.add(issue.id)
    points.push({ id: issue.id, longitude: issue.longitude, latitude: issue.latitude })
  }
  const steps: { at: number; directive: MapDirective }[] = [{ at: 0, directive: { type: 'clear' } }]
  if (points.length > 0) {
    steps.push({
      at: 80,
      directive: { type: 'fitPoints', points, maxZoom: place.place.kind === 'street' ? 17 : 16.2, label: input.text },
    })
  } else {
    steps.push({
      at: 80,
      directive: {
        type: 'focusPlace',
        longitude: place.place.longitude,
        latitude: place.place.latitude,
        zoom: 15,
        label: place.place.name,
      },
    })
  }
  if (ids.length > 0) {
    steps.push({ at: 600, directive: { type: 'highlightObservations', ids, label: input.text } })
  }
  if (points.length > 0) {
    steps.push({ at: 1000, directive: { type: 'pulseHotspots', points: points.slice(0, 8) } })
  }
  return { id: `explicit-${place.place.id}-${input.text}`, reason: input.text, steps }
}

export function planChoreography(
  input: PlaceCue,
  place: PlaceUnderstanding,
  issues: readonly Issue[],
  now = Date.now(),
): Choreography {
  const explicit = planExplicitCue(input, place, issues)
  if (explicit) return explicit
  if (place.place.kind === 'street' && place.street) return planStreetChoreography(input, place, issues, now)
  const intent: ConversationIntent = intentFromUtterance(input.text, input.questionId)
  const local = inPlace(issues, place)
  const spokenCategory = categoryFromText(input.text) ?? (intent === 'category' ? null : place.leadCategory)
  const category = intent === 'category' ? categoryFromText(input.text) : spokenCategory
  const focus = centroid(local) ?? {
    longitude: place.place.longitude,
    latitude: place.place.latitude,
  }
  const steps: { at: number; directive: MapDirective }[] = [
    { at: 0, directive: { type: 'clear' } },
    {
      at: 80,
      directive: {
        type: 'focusPlace',
        longitude: focus.longitude,
        latitude: focus.latitude,
        zoom: place.place.neighbourhood ? 15 : 13.8,
        label: place.place.name,
      },
    },
  ]

  if (intent === 'category' && category) {
    const matched = local.filter((issue) => issue.category === category && issue.status !== 'resolved')
    const recent = matched.filter((issue) => withinDays(issue.dateReported, now, 14))
    const pool = recent.length > 0 ? recent : matched
    const center = centroid(pool) ?? focus
    steps.push({
      at: 80,
      directive: {
        type: 'focusPlace',
        longitude: center.longitude,
        latitude: center.latitude,
        zoom: 14.6,
        label: CATEGORIES[category].label,
      },
    })
    steps.push({
      at: 700,
      directive: { type: 'highlightObservations', ids: pool.slice(0, 16).map((issue) => issue.id), label: CATEGORIES[category].label },
    })
    steps.push({
      at: 1200,
      directive: {
        type: 'pulseHotspots',
        points: pool.slice(0, 4).map((issue) => ({
          id: issue.id,
          longitude: issue.longitude,
          latitude: issue.latitude,
        })),
      },
    })
    steps.push({
      at: 1700,
      directive: card(
        `${place.place.id}-${category}`,
        `${CATEGORIES[category].label} here`,
        pool.length === 0
          ? `No open ${CATEGORIES[category].label.toLowerCase()} sits in this place under the current filter. Simulated.`
          : `${pool.length === 1 ? 'One open observation' : `${pool.length} open observations`} of ${CATEGORIES[category].label.toLowerCase()} in ${place.place.name}. The bars are the seeded counts across four weeks. Simulated.`,
        weekCounts(local.filter((issue) => issue.category === category), now),
        layersFrom(place),
      ),
    })
  } else if (intent === 'compare') {
    const names = place.relatedPlaces
    const otherIssues = names.length
      ? issues.filter((issue) => issue.neighbourhood === names[0])
      : []
    const otherCenter = centroid(otherIssues)
    steps.push({ at: 700, directive: { type: 'illuminateRelatedPlaces', ids: relatedIds(issues, place) } })
    if (otherCenter && names[0]) {
      steps.push({
        at: 1300,
        directive: {
          type: 'compareAreas',
          primary: { name: place.place.name, longitude: focus.longitude, latitude: focus.latitude },
          other: { name: names[0], longitude: otherCenter.longitude, latitude: otherCenter.latitude },
        },
      })
    }
    steps.push({
      at: 1800,
      directive: card(
        `${place.place.id}-compare`,
        'A neighbouring place',
        names[0]
          ? `${place.place.name} sits beside ${names[0]} in this seeded set. This is not a measured comparison of two surveys.`
          : 'This frame does not name a neighbouring place clearly enough to compare.',
        [],
        layersFrom(place),
      ),
    })
  } else if (intent === 'changed' || intent === 'improving') {
    const recent = local.filter((issue) => withinDays(issue.dateReported, now, 14))
    const closed = local.filter((issue) => issue.status === 'resolved')
    const pool = intent === 'improving' && closed.length > 0 ? closed : recent
    steps.push({
      at: 700,
      directive: { type: 'highlightObservations', ids: pool.slice(0, 16).map((issue) => issue.id), label: intent },
    })
    steps.push({
      at: 1400,
      directive: card(
        `${place.place.id}-${intent}`,
        intent === 'improving' ? 'What has eased' : 'What has changed',
        `${place.trend} ${intent === 'improving' ? place.recentImprovements : place.recentObservations} Simulated.`,
        weekCounts(local, now),
        layersFrom(place),
      ),
    })
  } else if (intent === 'challenges') {
    const high = local.filter((issue) => issue.status !== 'resolved' && issue.severity === 'high')
    const pool = high.length > 0 ? high : local.filter((issue) => issue.status !== 'resolved').slice(0, 8)
    steps.push({
      at: 700,
      directive: { type: 'highlightObservations', ids: pool.map((issue) => issue.id), label: 'challenges' },
    })
    steps.push({
      at: 1200,
      directive: {
        type: 'pulseHotspots',
        points: pool.slice(0, 3).map((issue) => ({
          id: issue.id,
          longitude: issue.longitude,
          latitude: issue.latitude,
        })),
      },
    })
    steps.push({
      at: 1700,
      directive: card(
        `${place.place.id}-challenges`,
        'Where it is strained',
        `${place.emergingIssues} Simulated.`,
        [],
        layersFrom(place),
      ),
    })
  } else if (intent === 'evidence') {
    const sample = local.filter((issue) => issue.status !== 'resolved').slice(0, 10)
    steps.push({
      at: 600,
      directive: { type: 'highlightObservations', ids: sample.map((issue) => issue.id), label: 'evidence' },
    })
    steps.push({
      at: 1200,
      directive: card(
        `${place.place.id}-evidence`,
        'What this rests on',
        `${place.confidenceWhy} ${place.councilActivity}`,
        weekCounts(local, now),
        layersFrom(place),
      ),
    })
  } else {
    steps.push({ at: 800, directive: { type: 'illuminateRelatedPlaces', ids: relatedIds(issues, place) } })
    if (category) {
      const lead = local.filter((issue) => issue.category === category && issue.status !== 'resolved')
      steps.push({
        at: 1400,
        directive: {
          type: 'highlightObservations',
          ids: lead.slice(0, 10).map((issue) => issue.id),
          label: CATEGORIES[category].label,
        },
      })
    }
    steps.push({
      at: 1900,
      directive: card(
        `${place.place.id}-about`,
        place.place.name,
        `${place.summary} Simulated.`,
        weekCounts(local, now),
        layersFrom(place),
      ),
    })
  }

  return {
    id: `${place.place.id}:${intent}:${input.text.slice(0, 48)}`,
    reason: intent,
    steps,
  }
}

const STREET_ZOOM = 17.75

function points(issues: readonly Issue[]) {
  return issues.map((issue) => ({ id: issue.id, longitude: issue.longitude, latitude: issue.latitude }))
}

/**
 * Street cues stay on the street: frame its reports near the one that was
 * opened, then light the reports the answer is about. Comparisons reach out
 * to the nearest tagged street, no further than a few blocks.
 */
function planStreetChoreography(input: PlaceCue, place: PlaceUnderstanding, issues: readonly Issue[], now: number): Choreography {
  const s = place.street!
  const intent: ConversationIntent = intentFromUtterance(input.text, input.questionId)
  const onStreet = new Set(s.ids)
  const local = issues.filter((issue) => onStreet.has(issue.id))
  const open = local.filter((issue) => issue.status !== 'resolved')
  const label = place.place.name
  const frame: MapDirective =
    s.framePoints.length >= 2
      ? { type: 'fitPoints', points: s.framePoints, maxZoom: STREET_ZOOM, label }
      : { type: 'focusPlace', longitude: place.place.longitude, latitude: place.place.latitude, zoom: STREET_ZOOM, label }
  const steps: { at: number; directive: MapDirective }[] = [
    { at: 0, directive: { type: 'clear' } },
    { at: 80, directive: frame },
  ]
  const spot = (pool: readonly Issue[], tag: string, pulse = 3) => {
    steps.push({ at: 650, directive: { type: 'highlightObservations', ids: pool.slice(0, 16).map((issue) => issue.id), label: tag } })
    if (pulse > 0 && pool.length > 0) {
      steps.push({ at: 1100, directive: { type: 'pulseHotspots', points: points(pool.slice(0, pulse)) } })
    }
  }

  const named = input.ids?.length ? issues.filter((issue) => input.ids!.includes(issue.id)) : []
  if (named.length > 0) {
    const nearbyAsk = named.some((issue) => !onStreet.has(issue.id))
    if (nearbyAsk) {
      steps.push({ at: 650, directive: { type: 'illuminateRelatedPlaces', ids: named.map((issue) => issue.id) } })
      steps.push({ at: 1100, directive: { type: 'pulseHotspots', points: points(named.slice(0, 4)) } })
      steps.push({ at: 1100, directive: { type: 'highlightObservations', ids: local.slice(0, 16).map((issue) => issue.id), label } })
    } else {
      spot(named, label, 2)
      if (named.length === 1) {
        const only = named[0]!
        steps.splice(1, 1, { at: 80, directive: { type: 'focusPlace', longitude: only.longitude, latitude: only.latitude, zoom: STREET_ZOOM, label } })
      }
    }
  } else if (intent === 'category') {
    const category = categoryFromText(input.text)
    const matched = category ? open.filter((issue) => issue.category === category) : []
    spot(matched.length > 0 ? matched : open, category ? CATEGORIES[category].label : label, 4)
  } else if (intent === 'compare') {
    const nearest = s.comparisons[0]
    steps.push({ at: 600, directive: { type: 'illuminateRelatedPlaces', ids: [...s.comparisons.flatMap((item) => item.ids), ...s.nearby.ids] } })
    steps.push({ at: 600, directive: { type: 'highlightObservations', ids: local.slice(0, 16).map((issue) => issue.id), label } })
    if (nearest) {
      steps.push({
        at: 1200,
        directive: {
          type: 'compareAreas',
          primary: { name: label, longitude: place.place.longitude, latitude: place.place.latitude },
          other: { name: nearest.street, longitude: nearest.longitude, latitude: nearest.latitude },
          maxZoom: 16.5,
        },
      })
    }
  } else if (intent === 'changed' || intent === 'improving') {
    const recent = local.filter((issue) => withinDays(issue.dateReported, now, 14))
    const closed = local.filter((issue) => issue.status === 'resolved')
    const pool = intent === 'improving' && closed.length > 0 ? closed : recent.length > 0 ? recent : local
    spot(pool, intent, 0)
  } else if (intent === 'challenges') {
    const high = open.filter((issue) => issue.severity === 'high')
    spot(high.length > 0 ? high : open, 'challenges', 3)
  } else if (intent === 'evidence') {
    spot(local, 'evidence', 0)
  } else {
    spot(local, label, 0)
    if (s.nearby.ids.length > 0) {
      steps.push({ at: 1000, directive: { type: 'illuminateRelatedPlaces', ids: [...s.nearby.ids] } })
    }
  }

  return {
    id: `${place.place.id}:${intent}:${input.text.slice(0, 48)}:${(input.ids ?? []).join(',').slice(0, 48)}`,
    reason: `street:${intent}`,
    steps,
  }
}
