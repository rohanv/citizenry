import { LONDON, LONDON_BBOX } from '@/data/london'

export interface PlaceResult {
  id: string
  title: string
  subtitle: string
  kind: string
  longitude: number
  latitude: number
  zoom: number
  /** Search Box id — resolve with retrievePlace before flying if coords are provisional. */
  mapboxId?: string
  pending?: boolean
}

/** Well-known London picks used by the empty-state suggestions. */
export const CURATED_PLACES: readonly PlaceResult[] = [
  {
    id: 'curated-downing',
    title: '10 Downing Street',
    subtitle: 'Westminster, London SW1A 2AA',
    kind: 'Address',
    longitude: -0.1276,
    latitude: 51.5034,
    zoom: 17.5,
  },
  {
    id: 'curated-brick-lane',
    title: 'Brick Lane',
    subtitle: 'Spitalfields, London E1',
    kind: 'Place',
    longitude: -0.0718,
    latitude: 51.522,
    zoom: 15,
  },
  {
    id: 'curated-sw1a',
    title: 'SW1A 1AA',
    subtitle: 'Westminster, London',
    kind: 'Postcode',
    longitude: -0.1415,
    latitude: 51.501,
    zoom: 15,
  },
  {
    id: 'curated-kings-cross',
    title: "King's Cross Station",
    subtitle: 'Euston Road, London N1C 4AL',
    kind: 'Station',
    longitude: -0.123338,
    latitude: 51.5309624,
    zoom: 17,
  },
  {
    id: 'curated-covent-garden',
    title: 'Covent Garden',
    subtitle: 'Westminster, London WC2',
    kind: 'Neighbourhood',
    longitude: -0.124,
    latitude: 51.5118,
    zoom: 15,
  },
  {
    id: 'curated-oxford-circus',
    title: 'Oxford Circus',
    subtitle: 'Westminster, London W1',
    kind: 'Station',
    longitude: -0.1415,
    latitude: 51.5152,
    zoom: 17,
  },
]

export function curatedByLabel(label: string): PlaceResult | null {
  const needle = label.trim().toLowerCase()
  return CURATED_PLACES.find((place) => place.title.toLowerCase() === needle) ?? null
}

function zoomFor(featureType: string, categories: readonly string[]): number {
  if (categories.some((c) => c.includes('station') || c.includes('transit'))) return 17
  if (featureType === 'poi' || featureType === 'address') return 17.5
  if (featureType === 'postcode') return 15
  if (featureType === 'neighborhood' || featureType === 'locality') return 14.2
  if (featureType === 'district') return 13.2
  if (featureType === 'place') return 12.4
  return 14.5
}

function kindFor(featureType: string, categories: readonly string[]): string {
  if (categories.some((c) => c.includes('station'))) return 'Station'
  if (featureType === 'postcode') return 'Postcode'
  if (featureType === 'address') return 'Address'
  if (featureType === 'poi') return 'Place'
  if (featureType === 'neighborhood' || featureType === 'locality') return 'Neighbourhood'
  if (featureType === 'district') return 'District'
  if (featureType === 'place') return 'Town'
  return 'Place'
}

interface SuggestItem {
  name?: string
  name_preferred?: string
  mapbox_id?: string
  feature_type?: string
  full_address?: string
  place_formatted?: string
  address?: string
  poi_category_ids?: string[]
  distance?: number
}

function suggestionToPlace(item: SuggestItem): PlaceResult | null {
  if (typeof item.mapbox_id !== 'string' || typeof item.name !== 'string') return null
  const title = (item.name_preferred || item.name).trim()
  if (!title) return null
  const categories = item.poi_category_ids ?? []
  const featureType = item.feature_type || 'place'
  const subtitle =
    item.full_address?.replace(/,?\s*United Kingdom$/i, '').trim() ||
    item.place_formatted?.replace(/,?\s*United Kingdom$/i, '').trim() ||
    item.address ||
    ''
  return {
    id: item.mapbox_id,
    mapboxId: item.mapbox_id,
    title,
    subtitle,
    kind: kindFor(featureType, categories),
    // Provisional — SearchBar resolves via retrievePlace before flying.
    longitude: LONDON.longitude,
    latitude: LONDON.latitude,
    zoom: zoomFor(featureType, categories),
    pending: true,
  }
}

/** Create a session token for a Search Box suggest→retrieve cycle. */
export function newSearchSession(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `cg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export async function geocodePlaces(
  query: string,
  token: string,
  signal: AbortSignal,
  sessionToken: string,
): Promise<PlaceResult[]> {
  const url = new URL('https://api.mapbox.com/search/searchbox/v1/suggest')
  url.searchParams.set('q', query)
  url.searchParams.set('access_token', token)
  url.searchParams.set('session_token', sessionToken)
  url.searchParams.set('country', 'gb')
  url.searchParams.set('language', 'en')
  url.searchParams.set('limit', '6')
  url.searchParams.set('proximity', `${LONDON.longitude},${LONDON.latitude}`)
  url.searchParams.set('bbox', LONDON_BBOX)
  url.searchParams.set(
    'types',
    'poi,address,place,locality,neighborhood,district,postcode,street',
  )

  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`Search failed (${response.status})`)
  }
  const body = (await response.json()) as { suggestions?: SuggestItem[] }
  const suggestions = Array.isArray(body.suggestions) ? body.suggestions : []
  const places: PlaceResult[] = []
  for (const item of suggestions) {
    const place = suggestionToPlace(item)
    if (place) places.push(place)
  }
  return places
}

export async function retrievePlace(
  mapboxId: string,
  token: string,
  sessionToken: string,
  fallback: PlaceResult,
): Promise<PlaceResult> {
  const url = new URL(
    `https://api.mapbox.com/search/searchbox/v1/retrieve/${encodeURIComponent(mapboxId)}`,
  )
  url.searchParams.set('access_token', token)
  url.searchParams.set('session_token', sessionToken)

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Place lookup failed (${response.status})`)
  }
  const body = (await response.json()) as {
    features?: Array<{
      geometry?: { coordinates?: number[] }
      properties?: {
        name?: string
        name_preferred?: string
        full_address?: string
        place_formatted?: string
        feature_type?: string
        poi_category_ids?: string[]
      }
    }>
  }
  const feature = body.features?.[0]
  const coords = feature?.geometry?.coordinates
  if (!feature || !Array.isArray(coords) || coords.length < 2) {
    throw new Error('Place lookup returned no coordinates')
  }
  const [longitude, latitude] = coords
  if (typeof longitude !== 'number' || typeof latitude !== 'number') {
    throw new Error('Place lookup returned invalid coordinates')
  }
  const props = feature.properties ?? {}
  const categories = props.poi_category_ids ?? []
  const featureType = props.feature_type || fallback.kind.toLowerCase()
  const title = (props.name_preferred || props.name || fallback.title).trim()
  const subtitle =
    props.full_address?.replace(/,?\s*United Kingdom$/i, '').trim() ||
    props.place_formatted?.replace(/,?\s*United Kingdom$/i, '').trim() ||
    fallback.subtitle

  return {
    id: mapboxId,
    mapboxId,
    title,
    subtitle,
    kind: kindFor(featureType, categories),
    longitude,
    latitude,
    zoom: zoomFor(featureType, categories),
    pending: false,
  }
}
